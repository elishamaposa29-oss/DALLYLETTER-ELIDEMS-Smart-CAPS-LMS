import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workerPath = path.join(root, "artifacts/dallyletter/public/sw.js");
const source = await readFile(workerPath, "utf8");
const mobileWorkPath = path.join(root, "artifacts/dallyletter-mobile/app/(student)/work.tsx");
const mobileUploadPath = path.join(root, "artifacts/dallyletter-mobile/components/ResumableUpload.ts");
const uploadRoutePath = path.join(root, "artifacts/api-server/src/routes/resumableUploads.ts");
const idempotencySchemaPath = path.join(root, "artifacts/api-server/src/lib/ensureConnectSchema.ts");
const mobileWorkSource = await readFile(mobileWorkPath, "utf8");
const mobileUploadSource = await readFile(mobileUploadPath, "utf8");
const uploadRouteSource = await readFile(uploadRoutePath, "utf8");
const idempotencySchemaSource = await readFile(idempotencySchemaPath, "utf8");
assert.ok(mobileWorkSource.includes('AppState.addEventListener("change"'), "Android must recover pending submissions when the app returns to foreground after restart or reconnect.");
assert.ok(mobileWorkSource.includes("const retry=queueCount>0?setInterval("), "Android must retry pending work while the app is active and connected.");
assert.ok(mobileWorkSource.includes('"Idempotency-Key":item.idempotencyKey||item.id'), "Android retries must preserve the original idempotency key.");
assert.ok(uploadRouteSource.includes("const SESSION_TTL_DAYS = 60;"), "Server resumable upload sessions must use the aligned 60-day recovery window.");
assert.ok(idempotencySchemaSource.includes("interval '90 days'"), "Server idempotency records must outlive the 90-day web and Android submission retry window.");
assert.ok(source.includes("OFFLINE_MAX_AGE_MS = 90*24*60*60*1000"), "Web drafts and queued submissions must use the shared 90-day retention window.");
assert.ok(mobileUploadSource.includes("if(sourceMismatch)throw new Error("), "Android must stop on a local upload identity collision without replacing saved work.");
assert.ok(!/if\(incomingFingerprint!==storedFingerprint\)\s*\{[^}]*FileSystem\.deleteAsync/s.test(mobileUploadSource), "A different newly selected file must never silently delete an interrupted upload source.");

const syntax = spawnSync(process.execPath, ["--check", workerPath], { encoding: "utf8" });
assert.equal(syntax.status, 0, syntax.stderr || syntax.stdout || "Service worker syntax check failed.");

for (const contract of [
  "DALLYLETTER_REPLAY_OFFLINE_OUTBOX",
  "DALLYLETTER_SAVE_OFFLINE_DRAFT",
  "DALLYLETTER_GET_OFFLINE_DRAFTS",
  "DALLYLETTER_DELETE_OFFLINE_DRAFT",
  "Idempotency-Key",
  "OFFLINE_MAX_AGE_MS = 90*24*60*60*1000",
  "OUTBOX_MAX_BYTES = 5*1024*1024",
  "DRAFT_MAX_BYTES = 2*1024*1024",
  "DALLYLETTER_OFFLINE_SUBMISSION_RESULT",
  "DALLYLETTER_OFFLINE_SUBMISSION_QUEUED",
  "DALLYLETTER_OFFLINE_SYNC_STARTED",
  "DALLYLETTER_OFFLINE_SYNC_COMPLETED",
  "DALLYLETTER_OFFLINE_SUBMISSION_PROGRESS",
  "X-Request-ID",
  "nextAttemptAt",
  "offlineScope(a,userId)",
  "assignments(?:\\/\\d+)?|polls",
  "API_CACHE_MAX_AGE_MS = 60 * 24 * 60 * 60 * 1000",
  "![401,403,408,409,429].includes(r.status)",
  "r.status>=400&&r.status<500&&![401,403,408,409,429].includes(r.status)",
]) assert.ok(source.includes(contract), `Missing offline service-worker contract: ${contract}`);

const entryStart = source.indexOf("const entry={id:key,idempotencyKey:key");
const entryEnd = source.indexOf(";", entryStart);
const entry = source.slice(entryStart, entryEnd);
assert.ok(entryStart >= 0 && !entry.includes("authorization"), "Bearer credentials must never be persisted in the offline outbox.");
const routePolicy = source.match(/const learnerReadRoutes = (\/\^.*?\/i);/)?.[1] || "";
assert.ok(routePolicy && !/(?:messages|notifications|profile-connections|academic-records|attendance|dashboard|users|payments)/i.test(routePolicy), "only the explicit learning-content allowlist may be persisted by the service worker");
assert.ok(source.includes("if(r.ok){") && source.includes("retryable:true") && source.includes("retryable:!x.needsAttention") && source.includes("x.needsAttention=conflict||terminal"), "offline replay must acknowledge only successful server responses, retry transient failures and retain terminal failures for review");

function extractTopLevelFunction(name) {
  const start = source.indexOf(name);
  assert.ok(start >= 0, `Missing service-worker function: ${name}`);
  const open = source.indexOf("{", start);
  const close = source.indexOf("\n}\n", open);
  assert.ok(open >= 0 && close > open, `Could not isolate service-worker function: ${name}`);
  return source.slice(start, close + 2);
}

const cachePolicyContext = {
  self: { location: { origin: "https://dallyletter.test" } },
  URL,
};
cachePolicyContext.isDallyletterApiUrl = vm.runInNewContext("(" + extractTopLevelFunction("function isDallyletterApiUrl") + ")", cachePolicyContext);
const cachePolicy = vm.runInNewContext("(" + extractTopLevelFunction("function isOfflineCacheableApiRequest") + ")", cachePolicyContext);
const authRequest = { method: "GET", headers: { get: name => name.toLowerCase() === "authorization" ? "Bearer learner-token" : null } };
assert.equal(cachePolicy(authRequest, new URL("https://dallyletter.test/api/lessons")), true);
assert.equal(cachePolicy(authRequest, new URL("https://dallyletter.test/api/exercises/lessons/12/exercises")), true);
for (const route of ["/api/messages", "/api/notifications", "/api/academic-records", "/api/dashboard", "/api/payments", "/api/assignments/12/submissions"]) {
  assert.equal(cachePolicy(authRequest, new URL("https://dallyletter.test" + route)), false, route + " must not enter the offline API cache");
}

async function runOutboxWithStatus(status, createdAt = Date.now()) {
  const outbox = new Map([["one", { id:"one", idempotencyKey:"one", scope:"user:11", createdAt, url:"/api/assignments/1/submit", method:"POST", body:"{}", draftKey:"assignment:1" }]]);
  const drafts = new Map([["user:11:assignment:1", { updatedAt:createdAt, body:"saved learner draft" }]]);
  const events = [];
  let fetchCalls = 0;
  const context = {
    OFFLINE_MAX_AGE_MS: 90 * 24 * 60 * 60 * 1000,
    OUTBOX_STORE: "outbox",
    DRAFT_STORE: "drafts",
    offlineScope: async () => "user:11",
    offlineTokenScope: async () => "token:learner",
    offlineStoreAll: async store => store === "outbox" ? [...outbox.values()] : [...drafts.values()],
    offlinePut: async (store, row) => (store === "outbox" ? outbox : drafts).set(row.id, row),
    offlineDelete: async (store, id) => (store === "outbox" ? outbox : drafts).delete(id),
    offlineGet: async (store, id) => (store === "drafts" ? drafts : outbox).get(id) || null,
    notifyClients: async event => events.push(event),
    fetch: async () => { fetchCalls += 1; return { ok: status >= 200 && status < 300, status, headers: { get: name => name === "X-Request-ID" ? "req-test-123" : null }, clone() { return { json: async () => status >= 200 && status < 300 ? { accepted: true, submissionId: 42 } : { code: "SUBMISSION_REJECTED", error: "Validation failed" } }; } }; },
    Date,
  };
  const replay = vm.runInNewContext("(" + extractTopLevelFunction("async function replayOfflineOutbox") + ")", context);
  await replay("Bearer learner-token", 11);
  await replay("Bearer learner-token", 11);
  return { outbox, drafts, events, fetchCalls };
}

async function runOutboxAcrossWorkerRestart() {
  // Model IndexedDB as durable storage shared by two distinct service-worker
  // execution contexts. The first request reaches the server, but its response
  // is lost; the worker is then restarted before the retry.
  const createdAt = Date.now();
  const outbox = new Map([["restart-op", {
    id: "restart-op", idempotencyKey: "dl-restart-exactly-once", scope: "user:11",
    createdAt, url: "/api/assignments/91/submit", method: "POST",
    body: JSON.stringify({ content: "saved before restart" }), draftKey: "assignment:91",
  }]]);
  const drafts = new Map([["user:11:assignment:91", { updatedAt: createdAt, body: "saved before restart" }]]);
  const acceptedKeys = new Set();
  const events = [];
  let requestAttempts = 0;
  let acceptedOperations = 0;
  const serverFetch = async (_url, init) => {
    requestAttempts += 1;
    const key = init?.headers?.["Idempotency-Key"];
    assert.equal(key, "dl-restart-exactly-once", "the same durable idempotency key must be reused after worker restart");
    if (!acceptedKeys.has(key)) {
      acceptedKeys.add(key);
      acceptedOperations += 1;
    }
    if (requestAttempts === 1) throw new Error("connection dropped after server accepted the operation");
    return {
      ok: true, status: 201,
      headers: { get: name => name === "X-Request-ID" ? "req-restart-123" : null },
      clone() { return { json: async () => ({ accepted: true, submissionId: 91 }) }; },
    };
  };
  function makeWorkerContext() {
    return {
      OFFLINE_MAX_AGE_MS: 90 * 24 * 60 * 60 * 1000,
      OUTBOX_STORE: "outbox", DRAFT_STORE: "drafts",
      offlineScope: async () => "user:11",
      offlineTokenScope: async () => "token:learner",
      offlineStoreAll: async store => store === "outbox" ? [...outbox.values()] : [...drafts.values()],
      offlinePut: async (store, row) => (store === "outbox" ? outbox : drafts).set(row.id, row),
      offlineDelete: async (store, id) => (store === "outbox" ? outbox : drafts).delete(id),
      offlineGet: async (store, id) => (store === "drafts" ? drafts : outbox).get(id) || null,
      notifyClients: async event => events.push(event),
      fetch: serverFetch,
      Date,
    };
  }
  const firstWorker = vm.runInNewContext("(" + extractTopLevelFunction("async function replayOfflineOutbox") + ")", makeWorkerContext());
  await firstWorker("Bearer learner-token", 11);
  assert.equal(outbox.size, 1, "a lost acknowledgement must leave the durable submission queued");
  const pending = outbox.get("restart-op");
  pending.nextAttemptAt = 0; // reconnect after the retry backoff has elapsed
  outbox.set("restart-op", pending);

  // A new VM context represents a restarted service worker; only IndexedDB-like
  // storage survives, not the worker's in-memory state.
  const restartedWorker = vm.runInNewContext("(" + extractTopLevelFunction("async function replayOfflineOutbox") + ")", makeWorkerContext());
  await restartedWorker("Bearer learner-token", 11);
  await restartedWorker("Bearer learner-token", 11);
  assert.equal(requestAttempts, 2, "one lost acknowledgement and one idempotent retry are expected");
  assert.equal(acceptedOperations, 1, "the server must accept the logical submission exactly once");
  assert.equal(outbox.size, 0, "the acknowledged durable submission must be removed after reconnect");
  assert.equal(drafts.size, 0, "the matching unchanged draft may clear only after server acknowledgement");
  assert.ok(events.some(event => event.type === "DALLYLETTER_OFFLINE_SUBMISSION_RESULT" && event.requestId === "req-restart-123"));
}
await runOutboxAcrossWorkerRestart();

async function testWebWorkerRestartReconnectExactlyOnce() {
  const durableOutbox = new Map([["submission-1", {
    id: "submission-1", idempotencyKey: "stable-web-key", scope: "user:11",
    url: "https://dallyletter.test/api/assignments/42/submit", method: "POST",
    body: JSON.stringify({ content: "saved before worker restart" }),
    createdAt: 1_800_000_000_000, status: "queued", attempts: 0, nextAttemptAt: 0,
  }]]);
  const serverRecords = new Map();
  let businessExecutions = 0;
  let failFirstAck = true;
  let now = 1_800_000_000_000;
  const makeWorkerProcess = () => {
    const events = [];
    class FixedDate extends Date { static now() { return now; } }
    const context = {
      OFFLINE_MAX_AGE_MS: 90 * 24 * 60 * 60 * 1000,
      OUTBOX_STORE: "outbox", DRAFT_STORE: "drafts",
      offlineScope: async () => "user:11",
      offlineTokenScope: async () => "token:learner",
      offlineStoreAll: async () => [...durableOutbox.values()],
      offlinePut: async (_store, row) => durableOutbox.set(row.id, structuredClone(row)),
      offlineDelete: async (store, id) => {
        if (store === "outbox" && failFirstAck) {
          failFirstAck = false;
          throw new Error("simulated worker termination before local acknowledgement");
        }
        (store === "outbox" ? durableOutbox : new Map()).delete(id);
      },
      offlineGet: async () => null,
      notifyClients: async event => events.push(event),
      fetch: async (_url, init) => {
        const key = init.headers["Idempotency-Key"];
        const requestHash = init.body;
        const existing = serverRecords.get(key);
        let responseBody;
        if (existing) {
          assert.equal(existing.requestHash, requestHash, "retry must contain the exact original request");
          responseBody = existing.responseBody;
        } else {
          businessExecutions += 1;
          responseBody = { submissionId: 42, status: "submitted" };
          serverRecords.set(key, { requestHash, responseBody });
        }
        return { ok: true, status: 201, headers: { get: () => "req-exactly-once" }, clone() { return { json: async () => responseBody }; } };
      },
      Date: FixedDate,
    };
    return { replay: vm.runInNewContext("(" + extractTopLevelFunction("async function replayOfflineOutbox") + ")", context), events };
  };

  // First service-worker process reaches the server and commits the submission,
  // then fails before its IndexedDB acknowledgement can be persisted.
  const processOne = makeWorkerProcess();
  const first = await processOne.replay("Bearer learner-token", 11);
  assert.equal(first.failed, 1);
  assert.equal(durableOutbox.size, 1, "outbox row must survive worker interruption");
  assert.equal(businessExecutions, 1);

  // A newly constructed worker context represents browser/service-worker restart.
  // Once its retry window is due, it replays the same durable item and key.
  now += 5000;
  const processAfterRestart = makeWorkerProcess();
  const second = await processAfterRestart.replay("Bearer learner-token", 11);
  assert.equal(second.synced, 1);
  assert.equal(durableOutbox.size, 0, "successful acknowledgement clears the durable outbox");
  assert.equal(businessExecutions, 1, "server business operation must execute exactly once across worker restart");
  assert.equal(serverRecords.get("stable-web-key").responseBody.submissionId, 42);
}

await testWebWorkerRestartReconnectExactlyOnce();

async function runEmptyOutbox() {
  const events = [];
  const context = {
    OUTBOX_STORE: "outbox",
    offlineScope: async () => "user:11",
    offlineTokenScope: async () => "token:learner",
    offlineStoreAll: async () => [],
    notifyClients: async event => events.push(event),
    Date,
  };
  const replay = vm.runInNewContext("(" + extractTopLevelFunction("async function replayOfflineOutbox") + ")", context);
  const summary = await replay("Bearer learner-token", 11);
  assert.equal(summary.synced, 0);
  assert.equal(summary.failed, 0);
  assert.equal(summary.pending, 0);
  assert.equal(summary.total, 0);
  assert.equal(summary.completed, 0);
  return events;
}
assert.deepEqual(await runEmptyOutbox(), [], "an empty outbox must not emit repetitive sync notifications");

const unauthorizedReplay = await runOutboxWithStatus(401);
assert.equal(unauthorizedReplay.outbox.size, 1, "expired authentication must never delete a queued submission");
assert.equal(unauthorizedReplay.drafts.size, 1, "learner draft must survive authentication failure");
assert.equal(unauthorizedReplay.events.find(event => event.id === "one" && event.type === "DALLYLETTER_OFFLINE_SUBMISSION_RESULT")?.retryable, true, "401 responses must remain retryable after the progress event");
const serverErrorReplay = await runOutboxWithStatus(503);
assert.equal(serverErrorReplay.outbox.size, 1, "server errors must preserve queued submissions for retry");
assert.equal(serverErrorReplay.drafts.size, 1, "server errors must preserve learner drafts");
assert.equal(serverErrorReplay.events.find(event => event.id === "one" && event.type === "DALLYLETTER_OFFLINE_SUBMISSION_RESULT")?.retryable, true, "server errors must be explicitly retryable after the progress event");
const rejectedReplay = await runOutboxWithStatus(422);
assert.equal(rejectedReplay.outbox.size, 1, "terminal validation errors must remain available for learner review");
assert.equal(rejectedReplay.drafts.size, 1, "terminal validation errors must retain the editable learner draft");
assert.equal(rejectedReplay.events.find(event => event.id === "one" && event.type === "DALLYLETTER_OFFLINE_SUBMISSION_NEEDS_ATTENTION")?.type, "DALLYLETTER_OFFLINE_SUBMISSION_NEEDS_ATTENTION", "terminal validation errors must emit a learner-review event after progress");
assert.equal(rejectedReplay.outbox.get("one")?.status, "needs_attention");
assert.equal(rejectedReplay.fetchCalls, 1, "submissions requiring learner review must not be automatically replayed again");
const acceptedReplay = await runOutboxWithStatus(201);
assert.equal(acceptedReplay.outbox.size, 0, "successful server acknowledgement must remove the queued operation");
assert.equal(acceptedReplay.events.find(event => event.id === "one" && event.type === "DALLYLETTER_OFFLINE_SUBMISSION_RESULT")?.requestId, "req-test-123");
assert.deepEqual(acceptedReplay.events.find(event => event.id === "one" && event.type === "DALLYLETTER_OFFLINE_SUBMISSION_RESULT")?.serverResult, { accepted: true, submissionId: 42 });
assert.equal(acceptedReplay.drafts.size, 0, "successful acknowledgement may clear the unchanged matching draft");
const expiredReplay = await runOutboxWithStatus(200, Date.now() - 91 * 24 * 60 * 60 * 1000);
assert.equal(expiredReplay.outbox.size, 1, "expired queued work remains available for manual review");
assert.equal(expiredReplay.outbox.get("one")?.status, "needs_attention");
assert.equal(expiredReplay.fetchCalls, 0, "expired work must not auto-replay beyond server idempotency retention");


async function runOfflineCacheAtAge(ageMs) {
  const now = 1_800_000_000_000;
  const cached = new Response(JSON.stringify({ lessons: [{ id: 7, title: "Saved lesson" }] }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "X-Dallyletter-Offline-Cached-At": String(now - ageMs),
      "X-Dallyletter-Offline-Bytes": "48",
    },
  });
  const cache = {
    match: async key => key === "lesson-cache-key" ? cached.clone() : undefined,
    put: async () => undefined,
    keys: async () => [],
    delete: async () => true,
  };
  class FixedDate extends Date { static now() { return now; } }
  const context = {
    API_CACHE: "api",
    API_CACHE_FRESH_MS: 5 * 60 * 1000,
    API_CACHE_MAX_AGE_MS: 60 * 24 * 60 * 60 * 1000,
    caches: { open: async () => cache },
    apiCacheKey: async () => "lesson-cache-key",
    storeApiResponse: async () => undefined,
    fetch: async () => { throw new Error("offline"); },
    Date: FixedDate,
    Response,
    Headers,
  };
  const handle = vm.runInNewContext("(" + extractTopLevelFunction("async function handleOfflineApiGet") + ")", context);
  return handle({ method: "GET" }, new URL("https://dallyletter.test/api/lessons"));
}

const day = 24 * 60 * 60 * 1000;
const atDay60 = await runOfflineCacheAtAge(60 * day);
assert.equal(atDay60.status, 200, "a saved learning-content response must remain available at the inclusive 60-day boundary");
assert.deepEqual(await atDay60.json(), { lessons: [{ id: 7, title: "Saved lesson" }] });
const beforeExpiry = await runOfflineCacheAtAge(60 * day - 1);
assert.equal(beforeExpiry.status, 200, "saved learning content must remain available immediately before 60-day expiry");
const afterExpiry = await runOfflineCacheAtAge(60 * day + 1);
assert.equal(afterExpiry.status, 503, "saved learning content must not be served after the 60-day retention window");
assert.equal((await afterExpiry.json()).code, "OFFLINE_CACHE_MISS");
const futureDated = await runOfflineCacheAtAge(-1);
assert.equal(futureDated.status, 503, "future-dated cache entries must not bypass the offline retention boundary");

// Exercise the Android queue's real TypeScript core with durable file-backed
// storage, creating a new storage adapter after the simulated process restart.
const androidTestDir = await mkdtemp(path.join(process.cwd(), ".offline-android-restart-"));
try {
  const compiledCore = path.join(androidTestDir, "QueuedSubmissionStoreCore.mjs");
  const compile = spawnSync("pnpm", [
    "--dir", "artifacts/api-server", "exec", "esbuild",
    "../dallyletter-mobile/components/QueuedSubmissionStoreCore.ts",
    "--bundle", "--platform=node", "--format=esm", "--outfile=" + compiledCore,
  ], { cwd: root, encoding: "utf8" });
  assert.equal(compile.status, 0, compile.stderr || compile.stdout || "Could not compile Android queue core.");
  const androidQueue = await import(pathToFileURL(compiledCore).href);
  const storeFile = path.join(androidTestDir, "async-storage.json");
  class DurableAndroidStorage {
    async getItem(key) {
      try { return JSON.parse(await readFile(storeFile, "utf8"))[key] ?? null; }
      catch (error) { if (error?.code === "ENOENT") return null; throw error; }
    }
    async setItem(key, value) {
      let data = {};
      try { data = JSON.parse(await readFile(storeFile, "utf8")); }
      catch (error) { if (error?.code !== "ENOENT") throw error; }
      data[key] = value;
      await writeFile(storeFile, JSON.stringify(data), "utf8");
    }
  }
  const firstProcessStorage = new DurableAndroidStorage();
  await androidQueue.enqueueSubmission(firstProcessStorage, {
    userId: 11, kind: "assignment", targetId: 91,
    path: "/api/assignments/91/submit",
    body: JSON.stringify({ content: "saved before Android restart" }),
  });
  const queuedBeforeReconnect = (await androidQueue.listQueuedSubmissions(firstProcessStorage, 11))[0];
  assert.ok(queuedBeforeReconnect?.idempotencyKey, "Android must persist a stable idempotency key with the queued work");

  // Server commits the first request, but the client loses its acknowledgement.
  const acceptedKeys = new Set();
  let acceptedOperations = 0;
  let requestAttempts = 0;
  async function simulatedServerAccept(item) {
    requestAttempts += 1;
    if (!acceptedKeys.has(item.idempotencyKey)) {
      acceptedKeys.add(item.idempotencyKey);
      acceptedOperations += 1;
    }
    if (requestAttempts === 1) throw new Error("connection lost after server acceptance");
  }
  await assert.rejects(() => simulatedServerAccept(queuedBeforeReconnect), /connection lost/);

  // A fresh adapter instance models process death/relaunch; only durable storage survives.
  const restartedProcessStorage = new DurableAndroidStorage();
  const restored = await androidQueue.listQueuedSubmissions(restartedProcessStorage, 11);
  assert.equal(restored.length, 1, "queued learner work must survive Android process restart");
  assert.equal(restored[0].idempotencyKey, queuedBeforeReconnect.idempotencyKey, "the same idempotency key must survive restart");
  await simulatedServerAccept(restored[0]);
  assert.equal(acceptedOperations, 1, "retry after Android restart must be accepted exactly once by the idempotency contract");
  await androidQueue.removeQueuedSubmission(restartedProcessStorage, 11, restored[0].id);
  assert.equal((await androidQueue.listQueuedSubmissions(new DurableAndroidStorage(), 11)).length, 0, "acknowledged work must leave the durable queue");
} finally {
  await rm(androidTestDir, { recursive: true, force: true });
}

console.log("OFFLINE_SERVICE_WORKER: PASS — syntax, account scoping, bounded outbox, drafts and idempotent replay.");
