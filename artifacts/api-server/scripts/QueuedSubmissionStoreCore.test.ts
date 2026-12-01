import test from "node:test";
import assert from "node:assert/strict";
import { enqueueSubmission, listQueuedSubmissions, removeQueuedSubmission, updateQueuedSubmission, markQueuedSubmissionNeedsAttention, isQueuedSubmissionExpired, MAX_QUEUED_SUBMISSION_AGE_MS, type QueueStorage } from "../../dallyletter-mobile/components/QueuedSubmissionStoreCore.js";
import { listOfflineLearningRecords, putOfflineLearningRecord, pruneOfflineLearningRecords, isOfflineLearnerRole, isOfflineLearningQueryKey, planOfflineMediaEvictions, canReserveOfflineUpload } from "../../dallyletter-mobile/components/OfflineLearningStoreCore.js";
import { contiguousUploadOffset, uploadIsComplete, validateUploadChunk } from "../src/lib/resumable-upload-core.js";
import { classifyIdempotencyRecord, hashIdempotentRequest, isValidIdempotencyKey } from "../src/lib/idempotency-core.js";
import { CLOUD_STORAGE_QUOTA_BYTES, isCloudStorageCategory, safeCloudFileName } from "../src/lib/cloud-storage-core.js";

class MemoryStorage implements QueueStorage {
  values = new Map<string, string>();
  async getItem(key: string) { return this.values.get(key) ?? null; }
  async setItem(key: string, value: string) { this.values.set(key, value); }
}

const item = (userId: number, body: string, targetId = 42) => ({
  userId, kind: "assignment" as const, targetId, path: `/api/assignments/${targetId}/submit`, body,
});

test("queued submissions remain isolated by account", async () => {
  const storage = new MemoryStorage();
  await enqueueSubmission(storage, item(11, "learner A answer"));
  await enqueueSubmission(storage, item(22, "learner B answer"));
  assert.equal((await listQueuedSubmissions(storage, 11))[0].body, "learner A answer");
  assert.equal((await listQueuedSubmissions(storage, 22))[0].body, "learner B answer");
  assert.equal((await listQueuedSubmissions(storage, 11)).length, 1);
});

test("re-enqueueing the identical operation is deduplicated without changing its key", async () => {
  const storage = new MemoryStorage();
  await enqueueSubmission(storage, item(11, "draft 1"));
  const rows = await enqueueSubmission(storage, item(11, "draft 1"));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].body, "draft 1");
  assert.equal(rows[0].attempts, 0);
  assert.equal(rows[0].idempotencyKey, rows[0].id);
});

test("a changed unsent payload is retained as a separate learner attempt", async () => {
  const storage = new MemoryStorage();
  await enqueueSubmission(storage, item(11, "first answer"));
  const first = (await listQueuedSubmissions(storage, 11))[0];
  const rows = await enqueueSubmission(storage, item(11, "second answer"));
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(row => row.body), ["first answer", "second answer"]);
  assert.notEqual(rows[0].idempotencyKey, rows[1].idempotencyKey);
  assert.equal(rows[0].idempotencyKey, first.idempotencyKey);
  assert.equal(rows[1].attempts, 0);
});

test("retry bookkeeping increments attempts and bounds error text", async () => {
  const storage = new MemoryStorage();
  await enqueueSubmission(storage, item(11, "answer"));
  const stableKey = (await listQueuedSubmissions(storage, 11))[0].idempotencyKey;
  const rows = await updateQueuedSubmission(storage, 11, (await listQueuedSubmissions(storage, 11))[0].id, "offline");
  assert.equal(rows[0].attempts, 1);
  assert.equal(rows[0].lastError, "offline");
  assert.equal(rows[0].idempotencyKey, stableKey);
  const again = await updateQueuedSubmission(storage, 11, (await listQueuedSubmissions(storage, 11))[0].id, "x".repeat(400));
  assert.equal(again[0].attempts, 2);
  assert.equal(again[0].lastError?.length, 300);
  assert.equal(again[0].idempotencyKey, stableKey);
});

test("automatic queued retries stop at 90 days without deleting learner work", () => {
  const now = 1_800_000_000_000;
  assert.equal(MAX_QUEUED_SUBMISSION_AGE_MS, 90 * 24 * 60 * 60 * 1000);
  assert.equal(isQueuedSubmissionExpired({ createdAt: new Date(now - 89 * 24 * 60 * 60 * 1000).toISOString() }, now), false);
  assert.equal(isQueuedSubmissionExpired({ createdAt: new Date(now - 90 * 24 * 60 * 60 * 1000).toISOString() }, now), false, "the queue remains retryable at the inclusive 90-day boundary");
  assert.equal(isQueuedSubmissionExpired({ createdAt: new Date(now - 91 * 24 * 60 * 60 * 1000).toISOString() }, now), true);
  assert.equal(isQueuedSubmissionExpired({ createdAt: "invalid" }, now), true);
});

test("expired queue entries remain stored and are marked for manual review", async () => {
  const storage = new MemoryStorage();
  await enqueueSubmission(storage, item(11, "learner answer"));
  const before = (await listQueuedSubmissions(storage, 11))[0];
  const rows = await markQueuedSubmissionNeedsAttention(storage, 11, before.id, "Review before resubmitting");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].needsAttention, true);
  assert.equal(rows[0].body, "learner answer");
  assert.equal(rows[0].idempotencyKey, before.idempotencyKey);
  assert.equal(rows[0].lastError, "Review before resubmitting");
});

test("successful submission removal only changes the owning account queue", async () => {
  const storage = new MemoryStorage();
  await enqueueSubmission(storage, item(11, "A"));
  await enqueueSubmission(storage, item(22, "B"));
  await removeQueuedSubmission(storage, 11, (await listQueuedSubmissions(storage, 11))[0].id);
  assert.equal((await listQueuedSubmissions(storage, 11)).length, 0);
  assert.equal((await listQueuedSubmissions(storage, 22))[0].body, "B");
});

test("malformed stored data fails closed to an empty queue", async () => {
  const storage = new MemoryStorage();
  storage.values.set("dallyletter_pending_submissions_v1_user_11", "{not-json");
  assert.deepEqual(await listQueuedSubmissions(storage, 11), []);
});

test("only learner roles may persist the offline query cache", () => {
  assert.equal(isOfflineLearnerRole("student"), true);
  assert.equal(isOfflineLearnerRole("prefect"), true);
  assert.equal(isOfflineLearnerRole("teacher"), false);
  assert.equal(isOfflineLearnerRole("owner"), false);
  assert.equal(isOfflineLearnerRole("admin"), false);
  assert.equal(isOfflineLearnerRole("manager"), false);
});

test("offline query cache allowlist excludes chat, finance, identity and privileged endpoints", () => {
  for (const key of [["/api/lessons"], ["/api/lessons/12"], ["/api/exercises/lessons/12/exercises"], ["/api/assignments"], ["/api/assignments/12"], ["/api/polls/12"], ["/api/classes"]]) {
    assert.equal(isOfflineLearningQueryKey(key), true, String(key[0]) + " should be cacheable learning content");
  }
  for (const key of [["/api/messages"], ["/api/notifications"], ["/api/payments"], ["/api/users/me"], ["/api/academic-records"], ["/api/dashboard"], ["/api/assignments/12/submissions"], ["/api/exercises/12/result"], ["https://example.test/api/lessons"]]) {
    assert.equal(isOfflineLearningQueryKey(key), false, String(key[0]) + " must not be persisted");
  }
});

test("offline learning records are isolated by account and retained for at least 90 days", async () => {
  const storage = new MemoryStorage();
  const now = 1_800_000_000_000;
  await putOfflineLearningRecord(storage, 11, "draft", "draft-1", { text: "unfinished work" }, { now });
  await putOfflineLearningRecord(storage, 22, "draft", "draft-1", { text: "another learner" }, { now });
  assert.equal((await listOfflineLearningRecords(storage, 11, { now })).length, 1);
  assert.equal((await listOfflineLearningRecords(storage, 22, { now }))[0].value.text, "another learner");
  const retained = await listOfflineLearningRecords(storage, 11, { now: now + 90 * 24 * 60 * 60 * 1000 + 1 });
  assert.equal(retained.length, 1);
  assert.deepEqual(retained[0].value, { text: "unfinished work" });
});

test("unsynced drafts and learner work survive beyond the 90-day lesson-cache window", async () => {
  const storage = new MemoryStorage();
  const now = 1_800_000_000_000;
  await putOfflineLearningRecord(storage, 11, "draft", "draft-long-lived", { text: "unfinished answer" }, { now });
  await putOfflineLearningRecord(storage, 11, "learning", "event-long-lived", { text: "learner work" }, { now });
  const later = now + 120 * 24 * 60 * 60 * 1000;
  const rows = await listOfflineLearningRecords(storage, 11, { now: later });
  assert.equal(rows.some(row => row.id === "draft-long-lived"), true);
  assert.equal(rows.some(row => row.id === "event-long-lived"), true);
});

test("Android lesson cache is available at 59 and exactly 60 days, then expires after 60 days", async () => {
  const storage = new MemoryStorage();
  const now = 1_800_000_000_000;
  const day = 24 * 60 * 60 * 1000;
  storage.values.set("dallyletter_offline_learning_v1_user_11", JSON.stringify([
    { id: "lesson-59", userId: 11, kind: "lesson", value: "59 days", createdAt: now - 59 * day, updatedAt: now - 59 * day, expiresAt: now + day, bytes: 8 },
    { id: "lesson-60", userId: 11, kind: "lesson", value: "60 days", createdAt: now - 60 * day, updatedAt: now - 60 * day, expiresAt: now, bytes: 8 },
    { id: "lesson-60-plus", userId: 11, kind: "lesson", value: "expired", createdAt: now - 60 * day - 1, updatedAt: now - 60 * day - 1, expiresAt: now - 1, bytes: 8 },
  ]));
  const rows = await listOfflineLearningRecords(storage, 11, { now });
  assert.deepEqual(rows.map(row => row.id), ["lesson-59", "lesson-60"]);
});

test("retention pruning removes expired cached lessons deterministically", async () => {
  const storage = new MemoryStorage();
  const now = 1_800_000_000_000;
  await putOfflineLearningRecord(storage, 11, "lesson", "lesson-old", { text: "old" }, { now: now - 91 * 24 * 60 * 60 * 1000 });
  await putOfflineLearningRecord(storage, 11, "lesson", "lesson-new", { text: "new" }, { now });
  const rows = await pruneOfflineLearningRecords(storage, 11, { now });
  assert.deepEqual(rows.map(row => row.id), ["lesson-new"]);
});

test("storage pressure evicts least-recently-used lesson cache before learner drafts", async () => {
  const storage = new MemoryStorage();
  const now = 1_800_000_000_000;
  await putOfflineLearningRecord(storage, 11, "lesson", "lesson-old", "x".repeat(100), { now, maxBytes: 850 });
  await putOfflineLearningRecord(storage, 11, "draft", "draft-keep", { text: "must survive" }, { now: now + 1, maxBytes: 850 });
  await putOfflineLearningRecord(storage, 11, "learning", "event-1", "y".repeat(800), { now: now + 2, maxBytes: 850 });
  const rows = await listOfflineLearningRecords(storage, 11, { now: now + 2 });
  assert.equal(rows.some(row => row.id === "draft-keep"), true);
  assert.equal(rows.some(row => row.id === "lesson-old"), false);
});

test("storage pressure refuses to discard drafts or learner events", async () => {
  const storage = new MemoryStorage();
  const now = 1_800_000_000_000;
  await putOfflineLearningRecord(storage, 11, "draft", "draft-keep", "x".repeat(100), { now, maxBytes: 300 });
  await assert.rejects(() => putOfflineLearningRecord(storage, 11, "learning", "event-2", "y".repeat(1000), { now: now + 1, maxBytes: 300 }), /storage is full/i);
  assert.equal((await listOfflineLearningRecords(storage, 11, { now: now + 1 })).some(row => row.id === "draft-keep"), true);
});

test("offline media storage pressure evicts oldest files first and preserves the replacement target", () => {
  const entries = [
    { url: "old.mp4", bytes: 60, downloadedAt: 1 },
    { url: "middle.pdf", bytes: 30, downloadedAt: 2 },
    { url: "current.mp4", bytes: 20, downloadedAt: 3 },
  ];
  assert.deepEqual(planOfflineMediaEvictions(entries, 40, 100, 3), ["old.mp4"]);
  assert.deepEqual(planOfflineMediaEvictions(entries, 0, 100, 2), ["old.mp4"], "quota-only cleanup should not reserve a phantom incoming item");
  assert.deepEqual(planOfflineMediaEvictions(entries, 50, 100, 3, "current.mp4"), ["old.mp4"]);
});

test("offline media quota refuses to claim space from undeletable files", () => {
  const entries = [
    { url: "protected.mp4", bytes: 80, downloadedAt: 1, evictable: false },
    { url: "old.pdf", bytes: 30, downloadedAt: 2 },
  ];
  assert.throws(() => planOfflineMediaEvictions(entries, 40, 100, 3), /storage is full/i);
  assert.throws(() => planOfflineMediaEvictions([], 101, 100, 3), /larger than/i);
});

test("local interrupted uploads respect device session and byte caps without evicting existing work", () => {
  const hundredMiB = 100 * 1024 * 1024;
  assert.equal(canReserveOfflineUpload(0, 0, 50 * 1024 * 1024), true);
  assert.equal(canReserveOfflineUpload(4, 50 * 1024 * 1024, 50 * 1024 * 1024), true);
  assert.equal(canReserveOfflineUpload(5, 0, 1), false);
  assert.equal(canReserveOfflineUpload(2, 60 * 1024 * 1024, 50 * 1024 * 1024), false);
  assert.equal(canReserveOfflineUpload(0, 0, hundredMiB + 1), false);
});

test("resumable upload resumes at the first missing acknowledged byte offset", () => {
  const received = [{ index: 0, offset: 0, size: 256 }, { index: 2, offset: 512, size: 256 }];
  assert.equal(contiguousUploadOffset(received), 256);
  assert.equal(uploadIsComplete(768, 256, received), false);
});

test("resumable upload accepts duplicate chunks only when their offset and size match", () => {
  assert.equal(validateUploadChunk(600, 256, 0, 0, 256), true);
  assert.equal(validateUploadChunk(600, 256, 2, 512, 88), true);
  assert.equal(validateUploadChunk(600, 256, 2, 256, 88), false);
  assert.equal(validateUploadChunk(600, 256, 2, 512, 256), false);
});

test("resumable upload completes only when every chunk is contiguous and correctly sized", () => {
  assert.equal(uploadIsComplete(600, 256, [
    { index: 0, offset: 0, size: 256 },
    { index: 1, offset: 256, size: 256 },
    { index: 2, offset: 512, size: 88 },
  ]), true);
  assert.equal(uploadIsComplete(600, 256, [
    { index: 0, offset: 0, size: 256 },
    { index: 2, offset: 512, size: 88 },
  ]), false);
});

test("idempotency request fingerprints replay only the same method, route and payload", () => {
  const body = { content: "same answer", fileUrl: null };
  const first = hashIdempotentRequest("POST", "/api/assignments/42/submit", body);
  assert.equal(hashIdempotentRequest("POST", "/api/assignments/42/submit", body), first);
  assert.notEqual(hashIdempotentRequest("POST", "/api/assignments/43/submit", body), first);
  assert.notEqual(hashIdempotentRequest("POST", "/api/assignments/42/submit", { ...body, content: "changed" }), first);
  assert.notEqual(hashIdempotentRequest("PUT", "/api/assignments/42/submit", body), first);
});

test("idempotency keys reject empty, oversized and unsafe input", () => {
  assert.equal(isValidIdempotencyKey("dl:stable-key_123"), true);
  assert.equal(isValidIdempotencyKey(""), false);
  assert.equal(isValidIdempotencyKey("x".repeat(201)), false);
  assert.equal(isValidIdempotencyKey("bad key"), false);
});

test("outbox storage limits reject new work without discarding already queued submissions", async () => {
  const storage = new MemoryStorage();
  await enqueueSubmission(storage, item(11, "keep this pending answer"));
  await assert.rejects(() => enqueueSubmission(storage, item(11, "x".repeat(5 * 1024 * 1024 + 100))), /storage is full/i);
  const rows = await listQueuedSubmissions(storage, 11);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].body, "keep this pending answer");
});

test("duplicate delivery replays the stored acknowledgement without executing the operation again", () => {
  const body = { content: "learner response" };
  const requestHash = hashIdempotentRequest("POST", "/api/assignments/42/submit", body);
  const stored = { requestHash, state: "complete" as const, responseStatus: 201, responseBody: { id: 99, status: "submitted" } };
  let executions = 1;
  const retry = classifyIdempotencyRecord(stored, requestHash);
  if (retry.kind !== "replay") executions += 1;
  assert.equal(retry.kind, "replay");
  if (retry.kind === "replay") {
    assert.equal(retry.status, 201);
    assert.deepEqual(retry.body, stored.responseBody);
  }
  assert.equal(executions, 1);
});

test("Android process restart then reconnect delivers a queued submission exactly once", async () => {
  // The backing map models AsyncStorage's durable on-device database. A new
  // adapter instance represents a fresh app process after the OS killed it.
  const durable = new Map<string, string>();
  const processOne: QueueStorage = {
    async getItem(key) { return durable.get(key) ?? null; },
    async setItem(key, value) { durable.set(key, value); },
  };
  await enqueueSubmission(processOne, item(11, JSON.stringify({ content: "saved before restart" })));
  const savedBeforeCrash = (await listQueuedSubmissions(processOne, 11))[0];
  const stableKey = savedBeforeCrash.idempotencyKey;

  // The server commits the operation, but the app dies before removing its
  // local outbox row. A retry after restart must replay the server response.
  const serverRecords = new Map<string, { hash: string; response: { id: number } }>();
  let businessExecutions = 0;
  const deliver = (queued: { idempotencyKey: string; path: string; body: string }) => {
    const hash = hashIdempotentRequest("POST", queued.path, JSON.parse(queued.body));
    const prior = serverRecords.get(queued.idempotencyKey);
    if (prior) {
      const decision = classifyIdempotencyRecord({
        requestHash: prior.hash, state: "complete" as const,
        responseStatus: 201, responseBody: prior.response,
      }, hash);
      assert.equal(decision.kind, "replay");
      return decision;
    }
    businessExecutions += 1;
    const response = { id: 7001 };
    serverRecords.set(queued.idempotencyKey, { hash, response });
    return { kind: "created" as const, status: 201, body: response };
  };

  const firstDelivery = deliver(savedBeforeCrash);
  assert.equal(firstDelivery.kind, "created");
  assert.equal(businessExecutions, 1);
  // Simulated abrupt process termination: deliberately do not acknowledge
  // or delete the local queue item.

  const processAfterRestart: QueueStorage = {
    async getItem(key) { return durable.get(key) ?? null; },
    async setItem(key, value) { durable.set(key, value); },
  };
  const recovered = (await listQueuedSubmissions(processAfterRestart, 11))[0];
  assert.ok(recovered, "the queued answer must survive process restart");
  assert.equal(recovered.idempotencyKey, stableKey, "the original idempotency key must survive restart");
  const replayed = deliver(recovered);
  assert.equal(replayed.kind, "replay");
  assert.deepEqual(replayed.body, { id: 7001 });
  assert.equal(businessExecutions, 1, "server-side business operation must execute exactly once");
  await removeQueuedSubmission(processAfterRestart, 11, recovered.id);
  assert.equal((await listQueuedSubmissions(processAfterRestart, 11)).length, 0);
});

test("a concurrent duplicate remains pending and a changed payload conflicts", () => {
  const hash = hashIdempotentRequest("POST", "/api/messages", { content: "hello" });
  const pending = classifyIdempotencyRecord({ requestHash: hash, state: "pending", responseStatus: null, responseBody: null }, hash);
  assert.equal(pending.kind, "pending");
  const changed = classifyIdempotencyRecord({ requestHash: hash, state: "complete", responseStatus: 201, responseBody: {} }, hashIdempotentRequest("POST", "/api/messages", { content: "edited" }));
  assert.equal(changed.kind, "conflict");
});

test("per-user cloud storage allowance is 10 GiB and resource categories cover learner work", () => {
  assert.equal(CLOUD_STORAGE_QUOTA_BYTES, 10 * 1024 * 1024 * 1024);
  for (const category of ["video","lesson","assignment","exercise","study_group","message","document","other"]) {
    assert.equal(isCloudStorageCategory(category), true);
  }
  assert.equal(isCloudStorageCategory("another-user-private"), false);
  assert.equal(safeCloudFileName("../../private\0answer.pdf"), ".._.._private_answer.pdf");
});

test("mobile queue stores retry status, HTTP rejection and request correlation without changing idempotency", async () => {
  const storage = new MemoryStorage();
  await enqueueSubmission(storage, item(11, "answer"));
  const queued = (await listQueuedSubmissions(storage, 11))[0];
  const rows = await updateQueuedSubmission(storage, 11, queued.id, "Temporary server error", {
    status: "retry_wait",
    lastStatus: 503,
    lastRequestId: "req-mobile-42",
    nextAttemptAt: 1_800_000_000_000,
    serverResult: { code: "SERVICE_UNAVAILABLE" },
  });
  assert.equal(rows[0].status, "retry_wait");
  assert.equal(rows[0].lastStatus, 503);
  assert.equal(rows[0].lastRequestId, "req-mobile-42");
  assert.deepEqual(rows[0].serverResult, { code: "SERVICE_UNAVAILABLE" });
  assert.equal(rows[0].idempotencyKey, queued.idempotencyKey);
});
