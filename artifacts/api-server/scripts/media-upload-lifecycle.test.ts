import test, { after, before } from "node:test";
import express from "express";
import lessonsRouter from "../src/routes/lessons";
import assignmentsRouter from "../src/routes/assignments";
import exercisesRouter from "../src/routes/exercises";
import handRaisesRouter from "../src/routes/handRaises";
import messagesRouter from "../src/routes/messages";
import usersRouter from "../src/routes/users";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile, readFile, readdir, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { pool } from "@workspace/db";
import {
  cleanupExpiredMediaUploads,
  cleanupOrphanedMediaStagingFiles,
  cleanupUnreferencedConsumedMedia,
  completeDirectMediaUpload,
  consumeMediaUploadTicket,
  ensureMediaUploadTicketSchema,
  issueMediaUploadTicket,
  markMediaUploadVerified,
  persistTicketedMediaUpload,
} from "../src/lib/media-upload-tickets";
import { ensureMediaDirectory, getMediaDirectory, persistUploadedMedia, removeStoredMedia, streamStoredMedia } from "../src/lib/media-storage";
import { ensureConnectSchema } from "../src/lib/ensureConnectSchema";
import { ensureCloudStorageSchema } from "../src/lib/ensureCloudStorageSchema";
import { registerExistingCloudMediaObject } from "../src/lib/media-storage";
import { ensureManagerPermissionSchema } from "../src/lib/ensureManagerPermissionSchema";
import { authorizeTicketedMediaDelivery } from "../src/lib/media-delivery-access";
import { createPresignedMediaUploadCandidates, deleteObject, getConfiguredObjectStorageProviders, getObject, headObject, isObjectStorageConfigured, putObject } from "../src/lib/object-storage";

const suffix = randomUUID();
let userA = 0;
let userB = 0;
const storageKeys: string[] = [];

before(async () => {
  // CI provisions the canonical Drizzle schema, while these additive runtime
  // tables are normally ensured during API startup. Mirror that startup here.
  await ensureConnectSchema();
  await ensureCloudStorageSchema();
  await ensureManagerPermissionSchema();
  await ensureMediaUploadTicketSchema();
});

after(async () => {
  for (const key of storageKeys) await removeStoredMedia(key).catch(() => undefined);
  if (userA) await pool.query("DELETE FROM users WHERE id = $1", [userA]);
  if (userB) await pool.query("DELETE FROM users WHERE id = $1", [userB]);
  await pool.end();
});

test("route-bound tickets reject cross-account, route, target and MIME replay", async () => {
  const a = await pool.query(
    "INSERT INTO users(email,password_hash,name,role,manager_level) VALUES($1,'test-only-hash','Media Test A','student','junior') RETURNING id",
    [`media-a-${suffix}@example.test`],
  );
  const b = await pool.query(
    "INSERT INTO users(email,password_hash,name,role,manager_level) VALUES($1,'test-only-hash','Media Test B','student','junior') RETURNING id",
    [`media-b-${suffix}@example.test`],
  );
  userA = Number(a.rows[0].id);
  userB = Number(b.rows[0].id);

  const ticket = await issueMediaUploadTicket({
    userId: userA, routeKey: "test.route", targetType: "assignment-submission",
    targetId: "assignment-123", mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(ticket.storageKey);
  const sha256 = "a".repeat(64);
  const common = {
    ticket: ticket.ticket, userId: userA, routeKey: "test.route",
    targetType: "assignment-submission", targetId: "assignment-123",
    mimeType: "application/pdf", size: 100, sha256,
  };

  await assert.rejects(markMediaUploadVerified({ ...common, userId: userB }));
  await assert.rejects(markMediaUploadVerified({ ...common, routeKey: "other.route" }));
  await assert.rejects(markMediaUploadVerified({ ...common, targetId: "assignment-999" }));
  await assert.rejects(markMediaUploadVerified({ ...common, mimeType: "image/png" }));

  const verified = await markMediaUploadVerified(common);
  assert.equal(verified.storageKey, ticket.storageKey);
  await assert.rejects(consumeMediaUploadTicket({
    ticket: ticket.ticket, userId: userB, routeKey: "test.route",
    targetType: "assignment-submission", targetId: "assignment-123", mimeType: "application/pdf",
  }));
  const consumed = await consumeMediaUploadTicket({
    ticket: ticket.ticket, userId: userA, routeKey: "test.route",
    targetType: "assignment-submission", targetId: "assignment-123", mimeType: "application/pdf",
  });
  assert.equal(consumed.ticketId, ticket.ticketId);
  const duplicateConsume = await consumeMediaUploadTicket({
    ticket: ticket.ticket, userId: userA, routeKey: "test.route",
    targetType: "assignment-submission", targetId: "assignment-123", mimeType: "application/pdf",
  });
  assert.deepEqual(duplicateConsume, consumed);
  await assert.rejects(consumeMediaUploadTicket({
    ticket: ticket.ticket, userId: userB, routeKey: "test.route",
    targetType: "assignment-submission", targetId: "assignment-123", mimeType: "application/pdf",
  }));
});

test("PostgreSQL quota reservation rejects overflow without consuming the ticket or leaking usage", async () => {
  await pool.query("INSERT INTO public.user_cloud_storage(user_id,quota_bytes,used_bytes) VALUES($1,10737418240,0) ON CONFLICT(user_id) DO NOTHING", [userA]);
  await pool.query("UPDATE public.user_cloud_storage SET quota_bytes=used_bytes WHERE user_id=$1", [userA]);
  const quotaBefore = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
  const usedBefore = Number(quotaBefore.rows[0]?.used_bytes);
  const ticket = await issueMediaUploadTicket({
    userId: userA, routeKey: "assignments.material", targetType: "assignment-material",
    targetId: "quota-limit", mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(ticket.storageKey);
  await markMediaUploadVerified({
    ticket: ticket.ticket, userId: userA, routeKey: "assignments.material",
    targetType: "assignment-material", targetId: "quota-limit", mimeType: "application/pdf",
    size: 100, sha256: "e".repeat(64),
  });
  await assert.rejects(registerExistingCloudMediaObject(
    ticket.storageKey, "application/pdf", 100, "e".repeat(64),
    { userId: userA, category: "assignment", fileName: ticket.storageKey },
  ), /CLOUD_QUOTA_EXCEEDED/);
  const state = await pool.query("SELECT status FROM media_upload_tickets WHERE id=$1", [ticket.ticketId]);
  const quota = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
  const object = await pool.query("SELECT id FROM public.user_cloud_objects WHERE storage_key=$1", [ticket.storageKey]);
  assert.equal(state.rows[0]?.status, "uploaded");
  assert.equal(Number(quota.rows[0]?.used_bytes), usedBefore, "failed quota reservation must not change used bytes");
  assert.equal(object.rows.length, 0);
  await pool.query("UPDATE public.user_cloud_storage SET quota_bytes=10737418240 WHERE user_id=$1", [userA]);
});

test("an expired verified upload ticket cannot be consumed or charged to quota", async () => {
  const ticket = await issueMediaUploadTicket({
    userId: userA, routeKey: "test.expired", targetType: "draft",
    targetId: "expired-upload", mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(ticket.storageKey);
  await markMediaUploadVerified({
    ticket: ticket.ticket, userId: userA, routeKey: "test.expired",
    targetType: "draft", targetId: "expired-upload", mimeType: "application/pdf",
    size: 100, sha256: "f".repeat(64),
  });
  await pool.query("UPDATE media_upload_tickets SET expires_at=now()-interval '1 minute' WHERE id=$1", [ticket.ticketId]);
  const quotaBefore = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
  const usedBefore = Number(quotaBefore.rows[0]?.used_bytes ?? 0);
  await assert.rejects(consumeMediaUploadTicket({
    ticket: ticket.ticket, userId: userA, routeKey: "test.expired",
    targetType: "draft", targetId: "expired-upload", mimeType: "application/pdf",
  }), /expired/i);
  const state = await pool.query("SELECT status FROM media_upload_tickets WHERE id=$1", [ticket.ticketId]);
  const ledger = await pool.query("SELECT id FROM public.user_cloud_objects WHERE storage_key=$1", ["media/" + ticket.storageKey]);
  const quotaAfter = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
  assert.equal(state.rows[0]?.status, "uploaded");
  assert.equal(ledger.rows.length, 0);
  assert.equal(Number(quotaAfter.rows[0]?.used_bytes ?? 0), usedBefore);
});

test("uploaded PDF is MIME-sniffed, persisted, read back and SHA-256 verified", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "dallyletter-media-lifecycle-"));
  const localPath = path.join(dir, "sample.pdf");
  const bytes = Buffer.from("%PDF-1.7\nDallyletter media lifecycle integration test\n%%EOF\n");
  await writeFile(localPath, bytes);
  const storageKey = randomUUID();
  storageKeys.push(storageKey);
  try {
    const quotaBefore = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    const usedBefore = Number(quotaBefore.rows[0]?.used_bytes ?? 0);
    const result = await persistTicketedMediaUpload({
      localPath, storageKey, mimeType: "application/pdf",
      binding: {
        userId: userA, routeKey: "test.teacher-material", targetType: "teacher-material",
        targetId: "teacher-42", maxBytes: 1024 * 1024,
      },
    });
    assert.equal(result.storageKey, storageKey);
    assert.equal(result.size, bytes.length);
    assert.equal(result.sha256, (await import("node:crypto")).createHash("sha256").update(bytes).digest("hex"));
    assert.equal(result.backend, "database");
    const row = await pool.query("SELECT status, uploaded_size, uploaded_sha256 FROM media_upload_tickets WHERE storage_key=$1", [storageKey]);
    assert.equal(row.rows[0]?.status, "consumed");
    assert.equal(Number(row.rows[0]?.uploaded_size), bytes.length);
    assert.equal(row.rows[0]?.uploaded_sha256, result.sha256);
    const ledger = await pool.query("SELECT user_id,size_bytes,category FROM public.user_cloud_objects WHERE storage_key=$1", [storageKey]);
    assert.equal(Number(ledger.rows[0]?.user_id), userA);
    assert.equal(Number(ledger.rows[0]?.size_bytes), bytes.length);
    assert.equal(ledger.rows[0]?.category, "other");
    const quota = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    assert.equal(Number(quota.rows[0]?.used_bytes), usedBefore + bytes.length,
      "ticketed upload must add exactly its verified bytes without resetting prior account usage");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("ticketed private media is isolated by account while published lesson media follows its resource access", async () => {
  const privateTicket = await issueMediaUploadTicket({
    userId: userA, routeKey: "assignments.submission-material", targetType: "learner-submission-draft",
    targetId: String(userA), mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(privateTicket.storageKey);
  const privateHash = "b".repeat(64);
  await markMediaUploadVerified({
    ticket: privateTicket.ticket, userId: userA, routeKey: "assignments.submission-material",
    targetType: "learner-submission-draft", targetId: String(userA), mimeType: "application/pdf",
    size: 100, sha256: privateHash,
  });
  await consumeMediaUploadTicket({
    ticket: privateTicket.ticket, userId: userA, routeKey: "assignments.submission-material",
    targetType: "learner-submission-draft", targetId: String(userA), mimeType: "application/pdf",
  });
  const [actorA, actorB] = await Promise.all([
    pool.query("SELECT * FROM users WHERE id=$1", [userA]),
    pool.query("SELECT * FROM users WHERE id=$1", [userB]),
  ]);
  assert.equal(await authorizeTicketedMediaDelivery(privateTicket.storageKey, actorA.rows[0]), true);
  assert.equal(await authorizeTicketedMediaDelivery(privateTicket.storageKey, actorB.rows[0]), false);

  assert.equal(await authorizeTicketedMediaDelivery(randomUUID(), actorB.rows[0]), false);
  const rejectedTicket = await issueMediaUploadTicket({
    userId: userA, routeKey: "test.rejected", targetType: "draft",
    targetId: String(userA), mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(rejectedTicket.storageKey);
  await pool.query("UPDATE media_upload_tickets SET status='rejected' WHERE id=$1", [rejectedTicket.ticketId]);
  assert.equal(await authorizeTicketedMediaDelivery(rejectedTicket.storageKey, actorB.rows[0]), false);

  await pool.query("UPDATE users SET role='teacher' WHERE id=$1", [userA]);
  const sharedTicket = await issueMediaUploadTicket({
    userId: userA, routeKey: "lessons.media", targetType: "lesson-media-library",
    targetId: String(userA), mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(sharedTicket.storageKey);
  const sharedHash = "c".repeat(64);
  await markMediaUploadVerified({
    ticket: sharedTicket.ticket, userId: userA, routeKey: "lessons.media",
    targetType: "lesson-media-library", targetId: String(userA), mimeType: "application/pdf",
    size: 100, sha256: sharedHash,
  });
  await consumeMediaUploadTicket({
    ticket: sharedTicket.ticket, userId: userA, routeKey: "lessons.media",
    targetType: "lesson-media-library", targetId: String(userA), mimeType: "application/pdf",
  });
  const lesson = await pool.query(
    "INSERT INTO lessons(title,subject,type,media_url,teacher_id,teacher_name) VALUES('Media access test','Mathematics','document',$1,$2,'Media Test') RETURNING id",
    [`/api/lessons/media/${sharedTicket.storageKey}?type=application/pdf`, userA],
  );
  try {
    assert.equal(await authorizeTicketedMediaDelivery(sharedTicket.storageKey, actorB.rows[0]), true);
  } finally {
    await pool.query("DELETE FROM lessons WHERE id=$1", [lesson.rows[0].id]);
  }
});

test("public media share links cannot be issued for private ticketed upload types", async () => {
  const source = await readFile("src/routes/lessons.ts", "utf8");
  assert.match(source, /SELECT user_id, route_key, target_type FROM media_upload_tickets/);
  assert.match(source, /ticket\.route_key !== "lessons\.media" \|\| ticket\.target_type !== "lesson-media-library"/);
  assert.match(source, /This media type cannot be shared publicly/);
});

test("MIME spoofing is rejected before a ticket is created", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "dallyletter-media-spoof-"));
  const localPath = path.join(dir, "spoof.png");
  await writeFile(localPath, Buffer.from("%PDF-1.7\nnot a PNG"));
  try {
    await assert.rejects(persistTicketedMediaUpload({
      localPath, storageKey: randomUUID(), mimeType: "image/png",
      binding: {
        userId: userA, routeKey: "test.mime", targetType: "test-object",
        targetId: "mime-spoof", maxBytes: 1024,
      },
    }), /signature does not match/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("expired unconsumed tickets are swept and their orphan objects removed", async () => {
  const orphan = await issueMediaUploadTicket({
    userId: userB, routeKey: "test.orphan", targetType: "draft",
    targetId: "orphan-target", mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(orphan.storageKey);
  await pool.query("UPDATE media_upload_tickets SET expires_at=now()-interval '1 minute' WHERE id=$1", [orphan.ticketId]);
  const result = await cleanupExpiredMediaUploads(50);
  assert.ok(result.scanned >= 1);
  const remaining = await pool.query("SELECT id FROM media_upload_tickets WHERE id=$1", [orphan.ticketId]);
  assert.equal(remaining.rows.length, 0);
});

test("aged consumed uploads without a published resource reference are cleaned safely", async () => {
  const orphan = await issueMediaUploadTicket({
    userId: userB, routeKey: "assignments.submission-material", targetType: "learner-submission-draft",
    targetId: String(userB), mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(orphan.storageKey);
  const quotaBefore = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userB]);
  const usedBefore = Number(quotaBefore.rows[0]?.used_bytes ?? 0);
  const sha256 = "d".repeat(64);
  await markMediaUploadVerified({
    ticket: orphan.ticket, userId: userB, routeKey: "assignments.submission-material",
    targetType: "learner-submission-draft", targetId: String(userB), mimeType: "application/pdf",
    size: 100, sha256,
  });
  await consumeMediaUploadTicket({
    ticket: orphan.ticket, userId: userB, routeKey: "assignments.submission-material",
    targetType: "learner-submission-draft", targetId: String(userB), mimeType: "application/pdf",
  });
  // Model the persisted PostgreSQL fallback bytes for this manually verified
  // lifecycle fixture so cleanup can safely release the quota ledger.
  await pool.query(
    "INSERT INTO media_object_chunks(storage_key,mime_type,size_bytes,chunk_index,data) VALUES($1,'application/pdf',100,0,$2)",
    [orphan.storageKey, Buffer.alloc(100, 1)],
  );
  await pool.query("UPDATE media_upload_tickets SET consumed_at=now()-interval '91 days' WHERE id=$1", [orphan.ticketId]);
  const result = await cleanupUnreferencedConsumedMedia(50, 90);
  assert.ok(result.scanned >= 1);
  assert.ok(result.deleted >= 1);
  const status = await pool.query("SELECT status FROM media_upload_tickets WHERE id=$1", [orphan.ticketId]);
  assert.equal(status.rows[0]?.status, "rejected");
  const ledger = await pool.query("SELECT id FROM public.user_cloud_objects WHERE storage_key=$1", [orphan.storageKey]);
  assert.equal(ledger.rows.length, 0);
  const quota = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userB]);
  assert.equal(Number(quota.rows[0]?.used_bytes), usedBefore, "cleanup must release only the orphaned object's quota");
});

test("HTTP media delivery denies another account's unreferenced submission draft and permits its uploader", async () => {
  await pool.query("UPDATE users SET role='student' WHERE id=$1", [userA]);
  const dir = await mkdtemp(path.join(tmpdir(), "dallyletter-media-route-"));
  const localPath = path.join(dir, "private.pdf");
  const bytes = Buffer.from("%PDF-1.7\\nPrivate submission media route test\\n%%EOF\\n");
  await writeFile(localPath, bytes);
  const storageKey = randomUUID();
  storageKeys.push(storageKey);
  try {
    await persistTicketedMediaUpload({
      localPath, storageKey, mimeType: "application/pdf",
      binding: {
        userId: userA, routeKey: "assignments.submission-material",
        targetType: "learner-submission-draft", targetId: String(userA), maxBytes: 1024 * 1024,
      },
    });
    const [actorA, actorB] = await Promise.all([
      pool.query("SELECT * FROM users WHERE id=$1", [userA]),
      pool.query("SELECT * FROM users WHERE id=$1", [userB]),
    ]);
    const serveAs = async (actor: Record<string, unknown>, range?: string) => {
      const app = express();
      app.use((req, _res, next) => { Reflect.set(req, "currentUser", actor); next(); });
      app.use("/api", lessonsRouter);
      const server = app.listen(0);
      await new Promise<void>(resolve => server.once("listening", resolve));
      try {
        const address = server.address();
        assert.ok(address && typeof address !== "string");
        const response = await fetch(`http://127.0.0.1:${address.port}/api/lessons/media/${storageKey}?type=application/pdf`, {
          headers: range ? { Range: range } : {},
        });
        return {
          status: response.status,
          headers: response.headers,
          body: Buffer.from(await response.arrayBuffer()),
        };
      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    };
    const denied = await serveAs(actorB.rows[0] as Record<string, unknown>);
    assert.equal(denied.status, 403);
    const allowed = await serveAs(actorA.rows[0] as Record<string, unknown>, "bytes=0-5");
    assert.equal(allowed.status, 206);
    assert.equal(allowed.headers.get("content-range"), `bytes 0-5/${bytes.length}`);
    assert.deepEqual(allowed.body, bytes.subarray(0, 6));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("sensitive upload routes authorize the actor before Multer accepts file bytes", async () => {
  const [users, messages, handRaises, exercises] = await Promise.all([
    readFile("src/routes/users.ts", "utf8"),
    readFile("src/routes/messages.ts", "utf8"),
    readFile("src/routes/handRaises.ts", "utf8"),
    readFile("src/routes/exercises.ts", "utf8"),
  ]);
  assert.ok(users.indexOf('if (normalizeRole(req.currentUser!.role) !== "teacher")') < users.indexOf('teacherDocumentUpload.single("file")'));
  assert.ok(users.indexOf("authorizeQualificationDocumentUpload, (req,res,next)") < users.indexOf('qualificationUpload.single("file")'));
  assert.ok(messages.indexOf("authorizeMessageMediaUpload(req, res") < messages.indexOf('voiceUpload.single("file")'));
  assert.ok(handRaises.indexOf('req.currentUser?.role !== "student"') < handRaises.indexOf('handRaiseUpload.single("file")'));
  assert.ok(exercises.indexOf('req.currentUser?.role !== learnerRole') < exercises.indexOf('exerciseAnswerMediaUpload.single("file")'));
});

test("the shared lesson-media endpoint invokes resource-aware ticket authorization", async () => {
  const routeSource = await readFile("src/routes/lessons.ts", "utf8");
  const policySource = await readFile("src/lib/media-delivery-access.ts", "utf8");
  assert.ok(routeSource.includes("authorizeTicketedMediaDelivery(storageKey, actor)"));
  for (const routeKey of [
    "lessons.media",
    "assignments.material",
    "assignments.submission-material",
    "exercises.question-media",
    "exercises.answer-media",
    "handRaises.raise-hand.with-media",
    "users.me.avatar",
    "users.me.cover",
  ]) {
    assert.ok(policySource.includes(`case "${routeKey}"`), `Missing delivery policy for ${routeKey}`);
  }
});

test("stale UUID staging files without an active ticket are removed", async () => {
  await ensureMediaDirectory();
  const key = randomUUID();
  const filePath = path.join(getMediaDirectory(), key);
  await writeFile(filePath, Buffer.from("abandoned upload staging bytes"));
  // Make the fixture deterministically older than the cleanup cutoff; relying
  // on wall-clock scheduling can leave a just-created file newer than "now".
  await utimes(filePath, new Date(0), new Date(0));
  const result = await cleanupOrphanedMediaStagingFiles(0, 50);
  assert.ok(result.scanned >= 1);
  assert.ok(result.deleted >= 1);
  await assert.rejects(readFile(filePath));
});

test("every file-backed media route uses ticket persistence behind its existing authorization guard", async () => {
  const routes = [
    { file: "src/routes/lessons.ts", route: "router.post(\"/lessons/media\", requireAuth", guard: "authorizeLessonMediaUpload" },
    { file: "src/routes/assignments.ts", route: 'router.post("/material", requireAuth', guard: "Teacher or platform Owner access required" },
    { file: "src/routes/assignments.ts", route: 'router.post("/submission-material", requireAuth', guard: 'req.currentUser?.role !== "student"' },
    { file: "src/routes/exercises.ts", route: 'router.post("/answer-media", requireAuth', guard: "requireAuth" },
    { file: "src/routes/exercises.ts", route: 'router.post("/question-media", requireAuth', guard: 'requireManagerPermissionIfManager("users.override.teacher")' },
    { file: "src/routes/handRaises.ts", route: 'router.post("/raise-hand/with-media", requireAuth', guard: "public.enrollments" },
    { file: "src/routes/messages.ts", route: 'router.post("/messages/media", requireAuth', guard: "canAccessGroup" },
    { file: "src/routes/users.ts", route: 'router.post("/users/me/avatar", requireAuth', guard: "requireAuth" },
    { file: "src/routes/users.ts", route: 'router.post("/users/me/teacher-documents", requireAuth', guard: 'String(req.currentUser!.role).toLowerCase() !== "teacher"' },
    { file: "src/routes/users.ts", route: 'router.post("/qualifications/:id/document", requireAuth', guard: "teacher-qualification" },
    { file: "src/routes/users.ts", route: 'router.post("/users/me/cover", requireAuth', guard: "requireAuth" },
  ];
  const contents = new Map<string, string>();
  for (const route of routes) {
    if (!contents.has(route.file)) contents.set(route.file, await readFile(route.file, "utf8"));
    const source = contents.get(route.file)!;
    assert.ok(source.includes(route.route), `Missing protected route ${route.route}`);
    assert.ok(source.includes(route.guard), `Missing route authorization contract ${route.guard}`);
    assert.ok(source.includes("persistTicketedMediaUpload"), `Route file ${route.file} bypasses ticketed persistence`);
  }
});


test("real HTTP upload routes reject unauthenticated requests before multipart parsing", async () => {
  await ensureMediaDirectory();
  const app = express();
  app.use("/api", lessonsRouter, assignmentsRouter, exercisesRouter, handRaisesRouter, messagesRouter, usersRouter);
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const paths = [
    "/api/lessons/media",
    "/api/material",
    "/api/submission-material",
    "/api/answer-media",
    "/api/question-media",
    "/api/raise-hand/with-media",
    "/api/messages/media",
    "/api/users/me/avatar",
    "/api/users/me/cover",
    "/api/users/me/teacher-documents",
    "/api/qualifications/1/document",
  ];
  try {
    for (const route of paths) {
      const response = await fetch(`http://127.0.0.1:${address.port}${route}`, { method: "POST" });
      assert.equal(response.status, 401, `Unauthenticated upload route must deny: ${route}`);
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("real HTTP role guards reject upload bytes before Multer writes files", async () => {
  await ensureMediaDirectory();
  const before = new Set(await readdir(getMediaDirectory()).catch(() => [] as string[]));
  const cases = [
    { route: "/api/lessons/media", role: "student", status: 403 },
    { route: "/api/material", role: "student", status: 403 },
    { route: "/api/submission-material", role: "teacher", status: 403 },
    { route: "/api/answer-media", role: "teacher", status: 403 },
    { route: "/api/question-media", role: "student", status: 403 },
    { route: "/api/raise-hand/with-media", role: "teacher", status: 403 },
    { route: "/api/users/me/teacher-documents", role: "student", status: 403 },
  ];
  for (const item of cases) {
    await pool.query("UPDATE users SET role=$2,is_manager=false WHERE id=$1", [userA,item.role]);
    const app = express();
    app.use((req, _res, next) => { Reflect.set(req, "currentUser", { id: userA, role: item.role, isManager: false }); next(); });
    app.use("/api", lessonsRouter, messagesRouter, handRaisesRouter, usersRouter);
    app.use("/api", assignmentsRouter);
    app.use("/api", exercisesRouter);
    const server = app.listen(0);
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    try {
      const form = new FormData();
      form.append("file", new Blob([Buffer.from("%PDF-1.7\\nroute guard test\\n%%EOF")], { type: "application/pdf" }), "guard-test.pdf");
      const response = await fetch(`http://127.0.0.1:${address.port}${item.route}`, { method: "POST", body: form });
      assert.equal(response.status, item.status, `Role guard must reject before file processing: ${item.route}`);
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }
  const afterFiles = new Set(await readdir(getMediaDirectory()).catch(() => [] as string[]));
  assert.deepEqual([...afterFiles].filter(file => !before.has(file)), [], "Rejected requests must not persist multipart files");
});


test("authorized private media redirects to an object-scoped short-lived URL after resource authorization", async () => {
  const ticket = await issueMediaUploadTicket({
    userId: userA, routeKey: "assignments.submission-material", targetType: "learner-submission-draft",
    targetId: String(userA), mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(ticket.storageKey);
  const sha256 = "e".repeat(64);
  await markMediaUploadVerified({
    ticket: ticket.ticket, userId: userA, routeKey: "assignments.submission-material",
    targetType: "learner-submission-draft", targetId: String(userA), mimeType: "application/pdf",
    size: 100, sha256,
  });
  await consumeMediaUploadTicket({
    ticket: ticket.ticket, userId: userA, routeKey: "assignments.submission-material",
    targetType: "learner-submission-draft", targetId: String(userA), mimeType: "application/pdf",
  });
  const actor = (await pool.query("SELECT * FROM users WHERE id=$1", [userA])).rows[0];
  const app = express();
  app.use((req, _res, next) => { Reflect.set(req, "currentUser", actor); next(); });
  app.use("/api", lessonsRouter);
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const env = ["MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_S3_REGION","MEDIA_S3_SIGNED_READS_ENABLED"] as const;
  const prior = env.map(key => process.env[key]);
  const originalFetch = globalThis.fetch;
  process.env.MEDIA_S3_ENDPOINT = "https://objects.example.test";
  process.env.MEDIA_S3_BUCKET = "private-media";
  process.env.MEDIA_S3_ACCESS_KEY_ID = "test-access";
  process.env.MEDIA_S3_SECRET_ACCESS_KEY = "test-secret";
  process.env.MEDIA_S3_REGION = "auto";
  process.env.MEDIA_S3_SIGNED_READS_ENABLED = "true";
  let headRequests = 0;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(init?.method, "HEAD");
    headRequests += 1;
    return new Response(null, { status: 200, headers: { "content-length": "100", "content-type": "application/pdf" } });
  }) as typeof fetch;
  try {
    const response = await originalFetch(`http://127.0.0.1:${address.port}/api/lessons/media/${ticket.storageKey}?type=application/pdf`, {
      headers: { Range: "bytes=0-9" },
      redirect: "manual",
    });
    assert.equal(response.status, 307);
    assert.equal(headRequests, 1);
    const location = response.headers.get("location");
    assert.ok(location);
    const signed = new URL(location!);
    assert.equal(signed.searchParams.get("X-Amz-Expires"), "120");
    assert.ok(signed.searchParams.has("X-Amz-Signature"));
    assert.equal(response.headers.get("cache-control"), "private, no-store, max-age=0");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  } finally {
    globalThis.fetch = originalFetch;
    env.forEach((key, index) => {
      if (prior[index] === undefined) delete process.env[key];
      else process.env[key] = prior[index];
    });
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});


test("direct object upload completion verifies HEAD metadata, actual bytes, checksum and MIME signature", async () => {
  const bytes = Buffer.from("%PDF-1.7\\nDallyletter direct upload integration test\\n%%EOF\\n");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const ticket = await issueMediaUploadTicket({
    userId: userA, routeKey: "lessons.media", targetType: "lesson-media-library",
    targetId: String(userA), mimeType: "application/pdf", maxBytes: bytes.length, expectedSha256: sha256,
  });
  storageKeys.push(ticket.storageKey);
  const env = ["MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_S3_REGION"] as const;
  const prior = env.map(key => process.env[key]);
  const originalFetch = globalThis.fetch;
  process.env.MEDIA_S3_ENDPOINT = "https://objects.example.test";
  process.env.MEDIA_S3_BUCKET = "private-media";
  process.env.MEDIA_S3_ACCESS_KEY_ID = "test-access";
  process.env.MEDIA_S3_SECRET_ACCESS_KEY = "test-secret";
  process.env.MEDIA_S3_REGION = "auto";
  const methods: string[] = [];
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const method = String(init?.method);
    methods.push(method);
    if (method === "HEAD") {
      return { status: 200, ok: true, headers: new Headers({
        "content-length": String(bytes.length), "content-type": "application/pdf",
      }) } as Response;
    }
    if (method === "GET") {
      return new Response(bytes, { status: 200, headers: { "content-type": "application/pdf" } });
    }
    throw new Error("Unexpected object storage method: " + method);
  }) as typeof fetch;
  try {
    await pool.query("INSERT INTO public.user_cloud_storage(user_id,quota_bytes,used_bytes) VALUES($1,10737418240,0) ON CONFLICT(user_id) DO NOTHING", [userA]);
    const quotaBefore = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    const usedBefore = Number(quotaBefore.rows[0]?.used_bytes);
    await pool.query("UPDATE public.user_cloud_storage SET quota_bytes=used_bytes WHERE user_id=$1", [userA]);
    await assert.rejects(completeDirectMediaUpload({
      ticket: ticket.ticket, userId: userA, routeKey: "lessons.media",
      targetType: "lesson-media-library", targetId: String(userA), mimeType: "application/pdf",
    }), /CLOUD_QUOTA_EXCEEDED/);
    const pending = await pool.query("SELECT status FROM media_upload_tickets WHERE id=$1", [ticket.ticketId]);
    const noLedger = await pool.query("SELECT id FROM public.user_cloud_objects WHERE storage_key=$1", [ticket.storageKey]);
    const unchangedQuota = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    assert.equal(pending.rows[0]?.status, "uploaded");
    assert.equal(noLedger.rows.length, 0);
    assert.equal(Number(unchangedQuota.rows[0]?.used_bytes), usedBefore);
    await pool.query("UPDATE public.user_cloud_storage SET quota_bytes=10737418240 WHERE user_id=$1", [userA]);
    const completed = await completeDirectMediaUpload({
      ticket: ticket.ticket, userId: userA, routeKey: "lessons.media",
      targetType: "lesson-media-library", targetId: String(userA), mimeType: "application/pdf",
    });
    assert.deepEqual(completed, { storageKey: ticket.storageKey, size: bytes.length, sha256 });
    assert.deepEqual(methods, ["HEAD", "GET", "HEAD", "GET"]);
    const saved = await pool.query("SELECT status,uploaded_size,uploaded_sha256 FROM media_upload_tickets WHERE id=$1", [ticket.ticketId]);
    assert.equal(saved.rows[0]?.status, "consumed");
    assert.equal(Number(saved.rows[0]?.uploaded_size), bytes.length);
    assert.equal(String(saved.rows[0]?.uploaded_sha256).trim(), sha256);
    const quotaBeforeRetry = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    const retried = await completeDirectMediaUpload({
      ticket: ticket.ticket, userId: userA, routeKey: "lessons.media",
      targetType: "lesson-media-library", targetId: String(userA), mimeType: "application/pdf",
    });
    assert.deepEqual(retried, completed);
    const quotaAfterRetry = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    assert.equal(Number(quotaAfterRetry.rows[0]?.used_bytes), Number(quotaBeforeRetry.rows[0]?.used_bytes));
  } finally {
    globalThis.fetch = originalFetch;
    env.forEach((key, index) => {
      if (prior[index] === undefined) delete process.env[key];
      else process.env[key] = prior[index];
    });
  }
});


test("all learning and profile media routes use ticketed direct-upload adapters", async () => {
  const routes = [
    ["src/routes/lessons.ts", ["lessons.media"]],
    ["src/routes/assignments.ts", ["assignments.material", "assignments.submission-material"]],
    ["src/routes/exercises.ts", ["exercises.answer-media", "exercises.question-media"]],
    ["src/routes/handRaises.ts", ["handRaises.raise-hand.with-media"]],
    ["src/routes/messages.ts", ["messages.media"]],
    ["src/routes/users.ts", ["users.me.avatar", "users.me.cover", "users.me.teacher-documents", "qualifications.document"]],
  ] as const;
  for (const [file, routeKeys] of routes) {
    const source = await readFile(file, "utf8");
    // The lesson-media route predates the shared adapter and deliberately
    // keeps its equivalent explicit handlers so its group-cover authorization
    // and existing multipart contract remain unchanged.
    if (file === "src/routes/lessons.ts") {
      assert.match(source, /\/lessons\/media\/direct-upload-ticket/);
      assert.match(source, /\/lessons\/media\/direct-upload-complete/);
      assert.match(source, /\/lessons\/media\/direct-upload-abort/);
      assert.match(source, /issueMediaUploadTicket\(/);
      assert.match(source, /completeDirectMediaUpload\(/);
    } else {
      assert.match(source, /registerDirectMediaUploadRoutes\(/, file + " must expose direct upload adapters");
    }
    assert.match(source, /persistTicketedMediaUpload\(/, file + " must preserve verified ticket persistence");
    for (const key of routeKeys) assert.ok(source.includes('routeKey: "' + key + '"'), file + " is missing " + key);
  }
});

test("direct upload ticket and completion endpoints run through real authenticated HTTP routes", async () => {
  await pool.query("UPDATE users SET role='teacher',is_manager=false WHERE id=$1", [userA]);
  const bytes = Buffer.from("%PDF-1.7\\nDallyletter HTTP direct upload route test\\n%%EOF\\n");
  let storedBytes = bytes;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const isOtherAccount = req.header("x-test-account") === "other";
    Reflect.set(req, "currentUser", isOtherAccount
      ? { id: userB, role: "student", isManager: false, name: "Other Test Account" }
      : { id: userA, role: "teacher", isManager: false, name: "Media Test Teacher" });
    next();
  });
  app.use("/api", lessonsRouter);
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const env = ["MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_S3_REGION"] as const;
  const prior = env.map(key => process.env[key]);
  const originalFetch = globalThis.fetch;
  process.env.MEDIA_S3_ENDPOINT = "https://objects.example.test";
  process.env.MEDIA_S3_BUCKET = "private-media";
  process.env.MEDIA_S3_ACCESS_KEY_ID = "test-access";
  process.env.MEDIA_S3_SECRET_ACCESS_KEY = "test-secret";
  process.env.MEDIA_S3_REGION = "auto";
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (String(init?.method) === "HEAD") {
      return { status: 200, ok: true, headers: new Headers({
        "content-length": String(bytes.length), "content-type": "application/pdf",
      }) } as Response;
    }
    if (String(init?.method) === "GET") return new Response(storedBytes, { status: 200, headers: { "content-type": "application/pdf" } });
    if (String(init?.method) === "DELETE") return new Response(null, { status: 204 });
    throw new Error("Unexpected storage request");
  }) as typeof fetch;
  try {
    const issuedResponse = await originalFetch(`http://127.0.0.1:${address.port}/api/lessons/media/direct-upload-ticket`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mimeType: "application/pdf", size: bytes.length, sha256 }),
    });
    assert.equal(issuedResponse.status, 201);
    const issued = await issuedResponse.json() as { ticket: string; storageKey: string; uploadUrl: string; method: string; headers: Record<string,string>; uploadTargets?: Array<{ provider: string; url: string; method: string; headers: Record<string,string> }> };
    assert.ok(issued.ticket);
    assert.ok(issued.storageKey);
    assert.equal(issued.method, "PUT");
    assert.ok(issued.uploadUrl.includes("X-Amz-Signature"));
    assert.ok(issued.uploadTargets?.length, "ticket response must include every configured provider target");
    assert.equal(issued.uploadTargets?.[0]?.url, issued.uploadUrl, "legacy single-target fields remain backward compatible");
    storageKeys.push(issued.storageKey);
    const crossAccount = await originalFetch(`http://127.0.0.1:${address.port}/api/lessons/media/direct-upload-complete`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-test-account": "other" },
      body: JSON.stringify({ ticket: issued.ticket, mimeType: "application/pdf" }),
    });
    assert.equal(crossAccount.status, 403, "another account must be rejected before ticket consumption");
    const completedResponse = await originalFetch(`http://127.0.0.1:${address.port}/api/lessons/media/direct-upload-complete`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: issued.ticket, mimeType: "application/pdf" }),
    });
    assert.equal(completedResponse.status, 201);
    const completed = await completedResponse.json() as { mediaUrl: string; size: number; sha256: string };
    assert.equal(completed.size, bytes.length);
    assert.equal(completed.sha256, sha256);
    assert.ok(completed.mediaUrl.includes(issued.storageKey));
    const directLedger = await pool.query("SELECT user_id,size_bytes,category FROM public.user_cloud_objects WHERE storage_key=$1", [issued.storageKey]);
    assert.equal(Number(directLedger.rows[0]?.user_id), userA);
    assert.equal(Number(directLedger.rows[0]?.size_bytes), bytes.length);
    assert.equal(directLedger.rows[0]?.category, "lesson");
    const usageAfterFirstCompletion = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    assert.ok(Number(usageAfterFirstCompletion.rows[0]?.used_bytes) >= bytes.length);
    const replay = await originalFetch(`http://127.0.0.1:${address.port}/api/lessons/media/direct-upload-complete`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: issued.ticket, mimeType: "application/pdf" }),
    });
    assert.equal(replay.status, 201, "an exact same-account completion retry returns the already-consumed result");
    assert.deepEqual(await replay.json(), completed, "a duplicate completion must return the original media result");
    const usageAfterReplay = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    assert.equal(Number(usageAfterReplay.rows[0]?.used_bytes), Number(usageAfterFirstCompletion.rows[0]?.used_bytes), "duplicate completion must not double-charge quota");
    // A still-valid presigned URL must not be able to overwrite a consumed object
    // and have a duplicate completion silently report the old checksum.
    storedBytes = Buffer.from(bytes);
    storedBytes[12] = storedBytes[12] ^ 1;
    const tamperedReplay = await originalFetch(`http://127.0.0.1:${address.port}/api/lessons/media/direct-upload-complete`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: issued.ticket, mimeType: "application/pdf" }),
    });
    assert.equal(tamperedReplay.status, 400, "a consumed ticket must reverify bytes before accepting a retry");
    const removedLedger = await pool.query("SELECT id FROM public.user_cloud_objects WHERE storage_key=$1", [issued.storageKey]);
    assert.equal(removedLedger.rows.length, 0, "tampered object must be removed from the owner ledger");

    const abandonedResponse = await originalFetch(`http://127.0.0.1:${address.port}/api/lessons/media/direct-upload-ticket`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mimeType: "application/pdf", size: bytes.length }),
    });
    assert.equal(abandonedResponse.status, 201);
    const abandoned = await abandonedResponse.json() as { ticket: string; storageKey: string };
    storageKeys.push(abandoned.storageKey);
    const aborted = await originalFetch(`http://127.0.0.1:${address.port}/api/lessons/media/direct-upload-abort`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: abandoned.ticket, mimeType: "application/pdf" }),
    });
    assert.equal(aborted.status, 200);
    assert.deepEqual(await aborted.json(), { aborted: true });
    const abandonedTicket = await pool.query("SELECT status FROM media_upload_tickets WHERE storage_key=$1", [abandoned.storageKey]);
    assert.equal(abandonedTicket.rows.length, 0, "successfully aborted ticket rows should be removed after object cleanup");
  } finally {
    globalThis.fetch = originalFetch;
    env.forEach((key, index) => {
      if (prior[index] === undefined) delete process.env[key];
      else process.env[key] = prior[index];
    });
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});


test("ticketed direct upload falls back to authenticated multipart persistence when object storage is absent", async () => {
  await pool.query("UPDATE users SET role='teacher',is_manager=false WHERE id=$1", [userA]);
  const bytes = Buffer.from("%PDF-1.7\\nDallyletter no-provider fallback\\n%%EOF\\n");
  const env = ["MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_S3_REGION"] as const;
  const prior = env.map(key => process.env[key]);
  env.forEach(key => delete process.env[key]);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Reflect.set(req, "currentUser", { id: userA, role: "teacher", isManager: false, name: "Media Test Teacher" });
    next();
  });
  app.use("/api", lessonsRouter);
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    const ticketResponse = await fetch(`http://127.0.0.1:${address.port}/api/lessons/media/direct-upload-ticket`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mimeType: "application/pdf", size: bytes.length }),
    });
    assert.equal(ticketResponse.status, 503, "presigned uploads must not be issued without a configured object provider");

    // Both web and native upload helpers retry the established multipart route
    // after a ticket request returns 503. This proves that route remains a
    // working durable path with no R2/S3 credentials.
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: "application/pdf" }), "fallback-notes.pdf");
    const fallbackResponse = await fetch(`http://127.0.0.1:${address.port}/api/lessons/media`, { method: "POST", body: form });
    assert.equal(fallbackResponse.status, 201);
    const uploaded = await fallbackResponse.json() as { mediaUrl: string; storageKey: string; size: number };
    storageKeys.push(uploaded.storageKey);
    assert.equal(uploaded.size, bytes.length);
    const chunks = await pool.query("SELECT COUNT(*)::int AS count FROM media_object_chunks WHERE storage_key=$1", [uploaded.storageKey]);
    assert.ok(Number(chunks.rows[0]?.count) > 0, "fallback bytes must be persisted in PostgreSQL, not ephemeral local disk");
    const ledger = await pool.query("SELECT user_id,size_bytes FROM user_cloud_objects WHERE storage_key=$1", [uploaded.storageKey]);
    assert.equal(Number(ledger.rows[0]?.user_id), userA);
    assert.equal(Number(ledger.rows[0]?.size_bytes), bytes.length);
    const delivered = await fetch(`http://127.0.0.1:${address.port}${uploaded.mediaUrl}`);
    assert.equal(delivered.status, 200);
    assert.deepEqual(Buffer.from(await delivered.arrayBuffer()), bytes);
  } finally {
    env.forEach((key, index) => {
      if (prior[index] === undefined) delete process.env[key];
      else process.env[key] = prior[index];
    });
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("real lesson upload HTTP lifecycle publishes only after verification and serves bounded Range reads", async () => {
  await pool.query("UPDATE users SET role='teacher',is_manager=false WHERE id=$1", [userA]);
  const bytes = Buffer.from("%PDF-1.7\\nDallyletter real route lifecycle\\n%%EOF\\n");
  const app = express();
  app.use((req, _res, next) => {
    Reflect.set(req, "currentUser", { id: userA, role: "teacher", isManager: false, name: "Media Test Teacher" });
    next();
  });
  app.use("/api", lessonsRouter);
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: "application/pdf" }), "lesson-notes.pdf");
    const uploadedResponse = await fetch(`http://127.0.0.1:${address.port}/api/lessons/media`, { method: "POST", body: form });
    assert.equal(uploadedResponse.status, 201);
    const uploaded = await uploadedResponse.json() as { mediaUrl: string; storageKey: string; size: number };
    storageKeys.push(uploaded.storageKey);
    assert.equal(uploaded.size, bytes.length);
    const ticket = await pool.query("SELECT status,uploaded_size,uploaded_sha256 FROM media_upload_tickets WHERE storage_key=$1", [uploaded.storageKey]);
    assert.equal(ticket.rows[0]?.status, "consumed");
    assert.equal(Number(ticket.rows[0]?.uploaded_size), bytes.length);
    const full = await fetch(`http://127.0.0.1:${address.port}${uploaded.mediaUrl}`);
    assert.equal(full.status, 200);
    assert.deepEqual(Buffer.from(await full.arrayBuffer()), bytes);
    const range = await fetch(`http://127.0.0.1:${address.port}${uploaded.mediaUrl}`, { headers: { Range: "bytes=0-9" } });
    assert.equal(range.status, 206);
    assert.equal(range.headers.get("content-range"), `bytes 0-9/${bytes.length}`);
    assert.equal((await range.arrayBuffer()).byteLength, 10);

    // Execute the existing benchmark against this real PostgreSQL-backed HTTP
    // route: repeated full reads, repeated byte ranges, encoded/decoded bytes,
    // cache headers, TTFB and end-to-end latency are emitted as JSON in CI.
    const benchmarkKeys = ["MEDIA_BENCH_URL","MEDIA_BENCH_RUNS","MEDIA_BENCH_INCLUDE_RANGE"] as const;
    const benchmarkPrior = benchmarkKeys.map(key => process.env[key]);
    try {
      process.env.MEDIA_BENCH_URL = `http://127.0.0.1:${address.port}${uploaded.mediaUrl}`;
      process.env.MEDIA_BENCH_RUNS = "4";
      process.env.MEDIA_BENCH_INCLUDE_RANGE = "true";
      const benchmarkPath = pathToFileURL(path.resolve(process.cwd(), "../../scripts/media-delivery-benchmark.mjs")).href;
      await import(benchmarkPath);
    } finally {
      benchmarkKeys.forEach((key,index) => {
        if (benchmarkPrior[index] === undefined) delete process.env[key];
        else process.env[key] = benchmarkPrior[index];
      });
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});


test("expiration boundary is inclusive and failed expired-object deletion is retried", async () => {
  const ticket = await issueMediaUploadTicket({
    userId: userB, routeKey: "test.expiry-boundary", targetType: "draft",
    targetId: "expiry-boundary", mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(ticket.storageKey);
  await pool.query("UPDATE media_upload_tickets SET expires_at=now()+interval '1 day' WHERE id=$1", [ticket.ticketId]);
  await cleanupExpiredMediaUploads(50);
  const stillIssued = await pool.query("SELECT status FROM media_upload_tickets WHERE id=$1", [ticket.ticketId]);
  assert.equal(stillIssued.rows[0]?.status, "issued", "future expiry must not be swept");

  await pool.query("UPDATE media_upload_tickets SET expires_at=now() WHERE id=$1", [ticket.ticketId]);
  const env = ["MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_S3_REGION"] as const;
  const prior = env.map(key => process.env[key]);
  const originalFetch = globalThis.fetch;
  process.env.MEDIA_S3_ENDPOINT = "https://objects.example.test";
  process.env.MEDIA_S3_BUCKET = "private-media";
  process.env.MEDIA_S3_ACCESS_KEY_ID = "test-access";
  process.env.MEDIA_S3_SECRET_ACCESS_KEY = "test-secret";
  process.env.MEDIA_S3_REGION = "auto";
  let deleteAttempts = 0;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(init?.method, "DELETE");
    if (!String(_input).includes(ticket.storageKey)) return new Response(null, { status: 204 });
    deleteAttempts += 1;
    return deleteAttempts === 1
      ? new Response("temporary storage outage", { status: 503 })
      : new Response(null, { status: 204 });
  }) as typeof fetch;
  try {
    const firstSweep = await cleanupExpiredMediaUploads(50);
    assert.ok(firstSweep.failed >= 1, "failed object deletion must be observable");
    const retained = await pool.query("SELECT status FROM media_upload_tickets WHERE id=$1", [ticket.ticketId]);
    assert.equal(retained.rows[0]?.status, "expired", "failed deletion must retain retry state");

    const secondSweep = await cleanupExpiredMediaUploads(50);
    assert.ok(secondSweep.deleted >= 1, "subsequent cleanup must retry deletion");
    const removed = await pool.query("SELECT id FROM media_upload_tickets WHERE id=$1", [ticket.ticketId]);
    assert.equal(removed.rows.length, 0);
    assert.equal(deleteAttempts, 2);
  } finally {
    globalThis.fetch = originalFetch;
    env.forEach((key, index) => {
      if (prior[index] === undefined) delete process.env[key];
      else process.env[key] = prior[index];
    });
  }
});

test("consumed-object retention boundary preserves recent media and retries orphan deletion", async () => {
  const ticket = await issueMediaUploadTicket({
    userId: userB, routeKey: "assignments.submission-material", targetType: "learner-submission-draft",
    targetId: String(userB), mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(ticket.storageKey);
  const sha256 = "f".repeat(64);
  await markMediaUploadVerified({
    ticket: ticket.ticket, userId: userB, routeKey: "assignments.submission-material",
    targetType: "learner-submission-draft", targetId: String(userB), mimeType: "application/pdf",
    size: 100, sha256,
  });
  await consumeMediaUploadTicket({
    ticket: ticket.ticket, userId: userB, routeKey: "assignments.submission-material",
    targetType: "learner-submission-draft", targetId: String(userB), mimeType: "application/pdf",
  });
  await pool.query("UPDATE media_upload_tickets SET consumed_at=now()-interval '89 days' WHERE id=$1", [ticket.ticketId]);
  const beforeRetention = await cleanupUnreferencedConsumedMedia(50, 90);
  const recent = await pool.query("SELECT status FROM media_upload_tickets WHERE id=$1", [ticket.ticketId]);
  assert.equal(recent.rows[0]?.status, "consumed", "media inside retention window must be preserved");
  assert.equal(beforeRetention.deleted, 0);

  await pool.query("UPDATE media_upload_tickets SET consumed_at=now()-interval '91 days' WHERE id=$1", [ticket.ticketId]);
  const env = ["MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_S3_REGION"] as const;
  const prior = env.map(key => process.env[key]);
  const originalFetch = globalThis.fetch;
  process.env.MEDIA_S3_ENDPOINT = "https://objects.example.test";
  process.env.MEDIA_S3_BUCKET = "private-media";
  process.env.MEDIA_S3_ACCESS_KEY_ID = "test-access";
  process.env.MEDIA_S3_SECRET_ACCESS_KEY = "test-secret";
  process.env.MEDIA_S3_REGION = "auto";
  let deleteAttempts = 0;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(init?.method, "DELETE");
    deleteAttempts += 1;
    return deleteAttempts === 1
      ? new Response("temporary storage outage", { status: 503 })
      : new Response(null, { status: 204 });
  }) as typeof fetch;
  try {
    const firstAttempt = await cleanupUnreferencedConsumedMedia(50, 90);
    assert.equal(firstAttempt.failed, 1);
    const retained = await pool.query("SELECT status FROM media_upload_tickets WHERE id=$1", [ticket.ticketId]);
    assert.equal(retained.rows[0]?.status, "consumed", "failed deletion must remain eligible for retry");

    const secondAttempt = await cleanupUnreferencedConsumedMedia(50, 90);
    assert.equal(secondAttempt.deleted, 1);
    const cleaned = await pool.query("SELECT status FROM media_upload_tickets WHERE id=$1", [ticket.ticketId]);
    assert.equal(cleaned.rows[0]?.status, "rejected");
    assert.equal(deleteAttempts, 2);
  } finally {
    globalThis.fetch = originalFetch;
    env.forEach((key, index) => {
      if (prior[index] === undefined) delete process.env[key];
      else process.env[key] = prior[index];
    });
  }
});


test("real HTTP upload route families reject unauthorized actors before multipart file handling", async () => {
  // The permission middleware refreshes the actor from PostgreSQL; use two real
  // test accounts with authoritative roles rather than trusting synthetic headers.
  await pool.query("UPDATE users SET role='student', is_manager=false, manager_level='junior' WHERE id=$1", [userA]);
  await pool.query("UPDATE users SET role='teacher', is_manager=false, manager_level='junior' WHERE id=$1", [userB]);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const role = String(req.header("x-test-role") || "student");
    const id = Number(req.header("x-test-user-id") || userA);
    Reflect.set(req, "currentUser", {
      id, role, name: "Media Route Test", isManager: false, managerLevel: null,
    });
    next();
  });
  app.use("/api/assignments", assignmentsRouter);
  app.use("/api/exercises", exercisesRouter);
  app.use("/api", handRaisesRouter);
  app.use("/api", messagesRouter);
  app.use("/api", usersRouter);
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const cases = [
    { path: "/api/assignments/material", role: "student", expected: 403, label: "teacher-only assignment material" },
    { path: "/api/assignments/submission-material", role: "teacher", expected: 403, label: "student-only submission material" },
    { path: "/api/exercises/answer-media", role: "teacher", expected: 403, label: "student-only exercise answers" },
    { path: "/api/exercises/question-media", role: "student", expected: 403, label: "teacher-only exercise questions" },
    { path: "/api/raise-hand/with-media", role: "teacher", expected: 403, label: "student-only hand raises" },
    { path: "/api/messages/media?groupId=2147483647", role: "student", expected: 403, label: "non-member group conversation media" },
    { path: "/api/users/me/teacher-documents", role: "student", expected: 403, label: "teacher-only qualification documents" },
  ];
  try {
    for (const item of cases) {
      const form = new FormData();
      form.append("file", new Blob(["unauthorized upload probe"], { type: "application/pdf" }), "probe.pdf");
      const response = await fetch(`http://127.0.0.1:${address.port}${item.path}`, {
        method: "POST",
        headers: { "x-test-role": item.role, "x-test-user-id": String(item.role === "teacher" ? userB : userA) },
        body: form,
      });
      assert.equal(response.status, item.expected, item.label + " must be rejected before accepting multipart bytes");
    }

    const directCases = [
      { path: "/api/assignments/material/direct-upload-ticket", role: "student", expected: 403, label: "teacher-only assignment material direct ticket" },
      { path: "/api/assignments/submission-material/direct-upload-ticket", role: "teacher", expected: 403, label: "student-only submission direct ticket" },
      { path: "/api/exercises/answer-media/direct-upload-ticket", role: "teacher", expected: 403, label: "student-only exercise answer direct ticket" },
      { path: "/api/exercises/question-media/direct-upload-ticket", role: "student", expected: 403, label: "teacher-only exercise question direct ticket" },
      { path: "/api/raise-hand/with-media/direct-upload-ticket", role: "teacher", expected: 403, label: "student-only hand-raise direct ticket" },
      { path: "/api/messages/media/direct-upload-ticket?groupId=2147483647", role: "student", expected: 403, label: "non-member group direct media ticket" },
      { path: "/api/users/me/teacher-documents/direct-upload-ticket", role: "student", expected: 403, label: "teacher-only document direct ticket" },
    ];
    for (const item of directCases) {
      const response = await fetch(`http://127.0.0.1:${address.port}${item.path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-test-role": item.role, "x-test-user-id": String(item.role === "teacher" ? userB : userA) },
        body: JSON.stringify({ mimeType: "application/pdf", size: 100 }),
      });
      assert.equal(response.status, item.expected, item.label + " must reject unauthorized users before issuing a ticket");
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});


test("real assignment direct-upload completion rejects another account's ticket", async () => {
  await pool.query("UPDATE users SET role='student', is_manager=false, manager_level='junior' WHERE id=$1", [userA]);
  const foreign = await issueMediaUploadTicket({
    userId: userB, routeKey: "assignments.submission-material", targetType: "learner-submission-draft",
    targetId: String(userB), mimeType: "application/pdf", maxBytes: 1024,
  });
  storageKeys.push(foreign.storageKey);
  const env = ["MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_S3_REGION"] as const;
  const prior = env.map(key => process.env[key]);
  process.env.MEDIA_S3_ENDPOINT = "https://objects.example.test";
  process.env.MEDIA_S3_BUCKET = "private-media";
  process.env.MEDIA_S3_ACCESS_KEY_ID = "test-access";
  process.env.MEDIA_S3_SECRET_ACCESS_KEY = "test-secret";
  process.env.MEDIA_S3_REGION = "auto";
  const app = express();
  app.use((req, _res, next) => {
    Reflect.set(req, "currentUser", { id: userA, role: "student", isManager: false, name: "Media Test A" });
    next();
  });
  app.use("/api/assignments", assignmentsRouter);
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/assignments/submission-material/direct-upload-complete`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: foreign.ticket, mimeType: "application/pdf" }),
    });
    assert.equal(response.status, 400, "the route must reject a valid ticket owned by a different account");
    const stillUnconsumed = await pool.query("SELECT status FROM media_upload_tickets WHERE id=$1", [foreign.ticketId]);
    assert.equal(stillUnconsumed.rows[0]?.status, "issued", "cross-account completion must not consume the owner's ticket");
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    env.forEach((key,index) => {
      if (prior[index] === undefined) delete process.env[key];
      else process.env[key] = prior[index];
    });
  }
});

test("benchmark suppresses throughput for tiny fixtures instead of reporting misleading MiB/s", async () => {
  const source = await readFile("../../scripts/media-delivery-benchmark.mjs", "utf8").catch(async () => readFile("../../../scripts/media-delivery-benchmark.mjs", "utf8"));
  assert.match(source, /minimumThroughputBytes/);
  assert.match(source, /encodedBodyBytes >= minimumThroughputBytes/);
  assert.match(source, /decodedBodyBytes >= minimumThroughputBytes/);
  assert.match(source, /throughputEligible/);
});


test("configured but unavailable object storage falls back to PostgreSQL for owner-scoped media and reads", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "dallyletter-provider-fallback-"));
  const localPath = path.join(dir, "fallback.pdf");
  const bytes = Buffer.from("%PDF-1.7\\nDallyletter fallback test\\n%%EOF\\n");
  const storageKey = randomUUID();
  storageKeys.push(storageKey);
  const envNames = ["MEDIA_S3_ENDPOINT", "MEDIA_S3_BUCKET", "MEDIA_S3_ACCESS_KEY_ID", "MEDIA_S3_SECRET_ACCESS_KEY", "MEDIA_S3_REGION"] as const;
  const previousEnv = Object.fromEntries(envNames.map(name => [name, process.env[name]]));
  const originalFetch = globalThis.fetch;
  try {
    await writeFile(localPath, bytes);
    process.env.MEDIA_S3_ENDPOINT = "https://objects.example.test";
    process.env.MEDIA_S3_BUCKET = "private-media";
    process.env.MEDIA_S3_ACCESS_KEY_ID = "test-access";
    process.env.MEDIA_S3_SECRET_ACCESS_KEY = "test-secret";
    process.env.MEDIA_S3_REGION = "auto";
    globalThis.fetch = (async () => { throw new Error("simulated object-storage outage"); }) as typeof fetch;

    const stored = await persistUploadedMedia(storageKey, "application/pdf", localPath, {
      userId: userA, category: "document", fileName: "fallback.pdf",
    });
    assert.equal(stored, "database");
    const response = await streamStoredMedia(storageKey);
    assert.ok(response, "database fallback must remain readable while the provider is down");
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    const ledger = await pool.query("SELECT user_id,size_bytes FROM public.user_cloud_objects WHERE storage_key=$1", [storageKey]);
    assert.equal(Number(ledger.rows[0]?.user_id), userA);
    assert.equal(Number(ledger.rows[0]?.size_bytes), bytes.length);
  } finally {
    globalThis.fetch = originalFetch;
    for (const name of envNames) {
      const value = previousEnv[name];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(dir, { recursive: true, force: true });
  }
});

test("R2 and S3 credentials are independent; incomplete provider configuration never makes network requests", async () => {
  const keys = ["MEDIA_R2_ENDPOINT","MEDIA_R2_BUCKET","MEDIA_R2_ACCESS_KEY_ID","MEDIA_R2_SECRET_ACCESS_KEY","MEDIA_R2_REGION",
    "MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_S3_REGION","MEDIA_STORAGE_PROVIDER"];
  const previous = keys.map(key => process.env[key]);
  const previousFetch = globalThis.fetch;
  let calls = 0;
  try {
    for (const key of keys) delete process.env[key];
    process.env.MEDIA_R2_ENDPOINT = "https://acct.r2.cloudflarestorage.com";
    process.env.MEDIA_R2_BUCKET = "private-media";
    process.env.MEDIA_R2_ACCESS_KEY_ID = "r2-access";
    // Missing R2 secret and no S3 config: no provider is considered usable.
    globalThis.fetch = (async () => { calls++; throw new Error("must not contact a partial provider"); }) as typeof fetch;
    assert.deepEqual(getConfiguredObjectStorageProviders(), []);
    assert.equal(isObjectStorageConfigured(), false);
    await putObject(randomUUID(), "application/pdf", path.join(tmpdir(), "not-used"));
    assert.equal(calls, 0);

    // R2 alone and S3 alone are each independently valid.
    process.env.MEDIA_R2_SECRET_ACCESS_KEY = "r2-secret";
    assert.deepEqual(getConfiguredObjectStorageProviders(), ["r2"]);
    delete process.env.MEDIA_R2_ENDPOINT; delete process.env.MEDIA_R2_BUCKET;
    delete process.env.MEDIA_R2_ACCESS_KEY_ID; delete process.env.MEDIA_R2_SECRET_ACCESS_KEY;
    process.env.MEDIA_S3_ENDPOINT = "https://s3.example.test";
    process.env.MEDIA_S3_BUCKET = "private-media";
    process.env.MEDIA_S3_ACCESS_KEY_ID = "s3-access";
    process.env.MEDIA_S3_SECRET_ACCESS_KEY = "s3-secret";
    assert.deepEqual(getConfiguredObjectStorageProviders(), ["s3-compatible"]);
  } finally {
    globalThis.fetch = previousFetch;
    keys.forEach((key,index) => previous[index] === undefined ? delete process.env[key] : process.env[key] = previous[index]!);
  }
});

test("R2 to S3 provider failover supports upload, read, HEAD, delete and recovery without duplicate quota writes", async () => {
  const keys = ["MEDIA_R2_ENDPOINT","MEDIA_R2_BUCKET","MEDIA_R2_ACCESS_KEY_ID","MEDIA_R2_SECRET_ACCESS_KEY","MEDIA_R2_REGION",
    "MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_S3_REGION","MEDIA_STORAGE_PROVIDER"];
  const previous = keys.map(key => process.env[key]);
  const previousFetch = globalThis.fetch;
  const directory = await mkdtemp(path.join(tmpdir(), "media-provider-failover-"));
  const localPath = path.join(directory, "sample.pdf");
  await writeFile(localPath, Buffer.from("%PDF-1.7\\nprovider failover\\n%%EOF"));
  const calls: string[] = [];
  let r2Unavailable = true;
  let mediaExistsOnlyOnR2 = false;
  try {
    process.env.MEDIA_R2_ENDPOINT = "https://acct.r2.cloudflarestorage.com";
    process.env.MEDIA_R2_BUCKET = "private-media";
    process.env.MEDIA_R2_ACCESS_KEY_ID = "r2-access";
    process.env.MEDIA_R2_SECRET_ACCESS_KEY = "r2-secret";
    process.env.MEDIA_S3_ENDPOINT = "https://s3.example.test";
    process.env.MEDIA_S3_BUCKET = "private-media";
    process.env.MEDIA_S3_ACCESS_KEY_ID = "s3-access";
    process.env.MEDIA_S3_SECRET_ACCESS_KEY = "s3-secret";
    delete process.env.MEDIA_STORAGE_PROVIDER;
    const signedTargets = createPresignedMediaUploadCandidates(randomUUID(), "application/pdf");
    assert.deepEqual(signedTargets.map(target => target.provider), ["r2", "s3-compatible"]);
    assert.ok(signedTargets.every(target => target.method === "PUT" && target.url.includes("X-Amz-Signature")));
    assert.notEqual(new URL(signedTargets[0].url).host, new URL(signedTargets[1].url).host);
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const provider = url.includes("r2.cloudflarestorage.com") ? "r2" : "s3";
      calls.push(provider + ":" + String(init?.method || "GET"));
      if (provider === "r2" && r2Unavailable) return new Response("unavailable", { status: 503 });
      if (init?.method === "GET" && mediaExistsOnlyOnR2) {
        return provider === "r2"
          ? new Response("%PDF-1.7\\nexisting R2 media\\n%%EOF", { status: 200, headers: { "content-type": "application/pdf" } })
          : new Response(null, { status: 404 });
      }
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-length": "30", "content-type": "application/pdf" } });
      if (init?.method === "GET") return new Response("%PDF-1.7\\nprovider failover\\n%%EOF", { status: 200, headers: { "content-type": "application/pdf" } });
      return new Response(null, { status: 200 });
    }) as typeof fetch;

    const key = randomUUID();
    await putObject(key, "application/pdf", localPath);
    assert.deepEqual(calls.slice(0,2), ["r2:PUT","s3:PUT"], "failed R2 upload must retry on independently configured S3");
    const read = await getObject(key);
    assert.equal(read?.status, 200);
    const head = await headObject(key);
    assert.equal(head?.mimeType, "application/pdf");
    assert.equal(head?.size, 30);
    await assert.rejects(deleteObject(key), /MEDIA_STORAGE_DELETE_INCOMPLETE/, "partial provider deletion must remain visible and retryable");
    assert.ok(calls.includes("r2:DELETE") && calls.includes("s3:DELETE"), "delete must attempt both providers");

    r2Unavailable = false;
    await deleteObject(key);
    const beforeRecovery = calls.length;
    await putObject(key, "application/pdf", localPath);
    assert.equal(calls[beforeRecovery], "r2:PUT", "provider recovery must restore preferred R2 without configuration changes");

    // Switching the preferred provider must not strand existing media on the
    // other configured provider: the reader checks both locations.
    mediaExistsOnlyOnR2 = true;
    process.env.MEDIA_STORAGE_PROVIDER = "s3";
    const beforeSwitchRead = calls.length;
    const legacyMedia = await getObject(key);
    assert.equal(legacyMedia?.status, 200);
    assert.deepEqual(calls.slice(beforeSwitchRead), ["s3:GET", "r2:GET"]);
    assert.deepEqual(getConfiguredObjectStorageProviders(), ["s3-compatible", "r2"]);
  } finally {
    globalThis.fetch = previousFetch;
    keys.forEach((key,index) => previous[index] === undefined ? delete process.env[key] : process.env[key] = previous[index]!);
    await rm(directory, { recursive: true, force: true });
  }
});


test("real PostgreSQL provider-outage fallback is quota-idempotent and account-isolated", async () => {
  const envKeys = ["MEDIA_R2_ENDPOINT","MEDIA_R2_BUCKET","MEDIA_R2_ACCESS_KEY_ID","MEDIA_R2_SECRET_ACCESS_KEY",
    "MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_STORAGE_PROVIDER"];
  const previous = envKeys.map(key => process.env[key]);
  const previousFetch = globalThis.fetch;
  const directory = await mkdtemp(path.join(tmpdir(), "media-postgres-provider-fallback-"));
  const localPath = path.join(directory, "fallback.pdf");
  const bytes = Buffer.from("%PDF-1.7\\nPostgreSQL provider failover integration\\n%%EOF\\n");
  const storageKey = randomUUID();
  storageKeys.push(storageKey);
  try {
    process.env.MEDIA_R2_ENDPOINT = "https://acct.r2.cloudflarestorage.com";
    process.env.MEDIA_R2_BUCKET = "private-media";
    process.env.MEDIA_R2_ACCESS_KEY_ID = "r2-access";
    process.env.MEDIA_R2_SECRET_ACCESS_KEY = "r2-secret";
    process.env.MEDIA_S3_ENDPOINT = "https://s3.example.test";
    process.env.MEDIA_S3_BUCKET = "private-media";
    process.env.MEDIA_S3_ACCESS_KEY_ID = "s3-access";
    process.env.MEDIA_S3_SECRET_ACCESS_KEY = "s3-secret";
    delete process.env.MEDIA_STORAGE_PROVIDER;
    const providerCalls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      providerCalls.push(new URL(String(input)).host + ":" + String(init?.method || "GET"));
      return new Response("provider unavailable", { status: 503 });
    }) as typeof fetch;
    await writeFile(localPath, bytes);
    const quotaBefore = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    const usedBefore = Number(quotaBefore.rows[0]?.used_bytes ?? 0);
    const owner = { userId: userA, category: "assignment" as const, fileName: "provider-fallback.pdf" };

    assert.equal(await persistUploadedMedia(storageKey, "application/pdf", localPath, owner), "database");
    assert.deepEqual(providerCalls, [
      "acct.r2.cloudflarestorage.com:PUT",
      "s3.example.test:PUT",
    ], "both configured providers must be attempted before durable PostgreSQL fallback");
    const registered = await pool.query(
      "SELECT user_id,size_bytes,checksum_sha256 FROM public.user_cloud_objects WHERE storage_key=$1",
      [storageKey],
    );
    assert.equal(Number(registered.rows[0]?.user_id), userA);
    assert.equal(Number(registered.rows[0]?.size_bytes), bytes.length);
    assert.equal(registered.rows[0]?.checksum_sha256, createHash("sha256").update(bytes).digest("hex"));
    const chunks = await pool.query("SELECT count(*)::int AS count FROM media_object_chunks WHERE storage_key=$1", [storageKey]);
    assert.ok(Number(chunks.rows[0]?.count) > 0, "fallback bytes must be stored in PostgreSQL chunks");

    const firstQuota = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    assert.equal(Number(firstQuota.rows[0]?.used_bytes), usedBefore + bytes.length);

    await writeFile(localPath, bytes);
    assert.equal(await persistUploadedMedia(storageKey, "application/pdf", localPath, owner), "database",
      "same-account duplicate completion must resolve to the already registered durable object");
    const retryQuota = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    assert.equal(Number(retryQuota.rows[0]?.used_bytes), usedBefore + bytes.length,
      "duplicate completion must not reserve quota twice");

    await writeFile(localPath, bytes);
    await assert.rejects(
      persistUploadedMedia(storageKey, "application/pdf", localPath, { ...owner, userId: userB }),
      /MEDIA_STORAGE_KEY_CONFLICT/,
      "another account must not claim an existing storage key",
    );
    const otherQuota = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userB]);
    assert.equal(Number(otherQuota.rows[0]?.used_bytes ?? 0), 0,
      "cross-account replay must not charge the other account");

    const delivered = await streamStoredMedia(storageKey);
    assert.equal(delivered?.status, 200, "provider outage must fall back to the PostgreSQL copy");
    assert.deepEqual(Buffer.from(await delivered!.arrayBuffer()), bytes);
    const ranged = await streamStoredMedia(storageKey, "bytes=0-7");
    assert.equal(ranged?.status, 206);
    assert.deepEqual(Buffer.from(await ranged!.arrayBuffer()), bytes.subarray(0, 8));
  } finally {
    globalThis.fetch = previousFetch;
    envKeys.forEach((key,index) => previous[index] === undefined ? delete process.env[key] : process.env[key] = previous[index]!);
    await rm(directory, { recursive: true, force: true });
  }
});


test("provider migration pins legacy credentials until the old provider is verified and retired", () => {
  const keys = ["MEDIA_R2_ENDPOINT","MEDIA_R2_BUCKET","MEDIA_R2_ACCESS_KEY_ID","MEDIA_R2_SECRET_ACCESS_KEY",
    "MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY",
    "MEDIA_STORAGE_PROVIDER","MEDIA_STORAGE_REQUIRED_PROVIDERS"];
  const previous = keys.map(key => process.env[key]);
  try {
    delete process.env.MEDIA_R2_ENDPOINT; delete process.env.MEDIA_R2_BUCKET;
    delete process.env.MEDIA_R2_ACCESS_KEY_ID; delete process.env.MEDIA_R2_SECRET_ACCESS_KEY;
    process.env.MEDIA_S3_ENDPOINT = "https://s3.example.test";
    process.env.MEDIA_S3_BUCKET = "private-media";
    process.env.MEDIA_S3_ACCESS_KEY_ID = "s3-access";
    process.env.MEDIA_S3_SECRET_ACCESS_KEY = "s3-secret";
    process.env.MEDIA_STORAGE_PROVIDER = "r2";
    process.env.MEDIA_STORAGE_REQUIRED_PROVIDERS = "s3";
    assert.deepEqual(getConfiguredObjectStorageProviders(), ["s3-compatible"],
      "preferred provider may change while the legacy backend remains required");
    process.env.MEDIA_STORAGE_REQUIRED_PROVIDERS = "r2,s3";
    assert.throws(() => getConfiguredObjectStorageProviders(), /MEDIA_STORAGE_MIGRATION_BLOCKED/,
      "removing a still-required provider credential must fail closed");
    process.env.MEDIA_R2_ENDPOINT = "https://acct.r2.cloudflarestorage.com";
    process.env.MEDIA_R2_BUCKET = "private-media";
    process.env.MEDIA_R2_ACCESS_KEY_ID = "r2-access";
    process.env.MEDIA_R2_SECRET_ACCESS_KEY = "r2-secret";
    assert.deepEqual(getConfiguredObjectStorageProviders(), ["r2", "s3-compatible"]);
  } finally {
    keys.forEach((key,index) => previous[index] === undefined ? delete process.env[key] : process.env[key] = previous[index]!);
  }
});


test("real PostgreSQL direct-upload completion retries reserve quota once and reject another account", async () => {
  const keys = ["MEDIA_R2_ENDPOINT","MEDIA_R2_BUCKET","MEDIA_R2_ACCESS_KEY_ID","MEDIA_R2_SECRET_ACCESS_KEY",
    "MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_STORAGE_PROVIDER"];
  const previous = keys.map(key => process.env[key]);
  const previousFetch = globalThis.fetch;
  const bytes = Buffer.from("%PDF-1.7\\nTicket completion idempotency\\n%%EOF\\n");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  try {
    process.env.MEDIA_R2_ENDPOINT = "https://acct.r2.cloudflarestorage.com";
    process.env.MEDIA_R2_BUCKET = "private-media";
    process.env.MEDIA_R2_ACCESS_KEY_ID = "r2-access";
    process.env.MEDIA_R2_SECRET_ACCESS_KEY = "r2-secret";
    delete process.env.MEDIA_S3_ENDPOINT; delete process.env.MEDIA_S3_BUCKET;
    delete process.env.MEDIA_S3_ACCESS_KEY_ID; delete process.env.MEDIA_S3_SECRET_ACCESS_KEY;
    delete process.env.MEDIA_STORAGE_PROVIDER;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "HEAD") return new Response(null, {
        status: 200, headers: { "content-length": String(bytes.length), "content-type": "application/pdf" },
      });
      if (init?.method === "GET") return new Response(bytes, {
        status: 200, headers: { "content-length": String(bytes.length), "content-type": "application/pdf" },
      });
      return new Response(null, { status: 200 });
    }) as typeof fetch;

    const ticket = await issueMediaUploadTicket({
      userId: userA, routeKey: "test.direct-idempotency", targetType: "assignment-material",
      targetId: "direct-idempotency", mimeType: "application/pdf", maxBytes: bytes.length, expectedSha256: sha256,
    });
    storageKeys.push(ticket.storageKey);
    const quotaBefore = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    const usedBefore = Number(quotaBefore.rows[0]?.used_bytes ?? 0);
    const completion = {
      ticket: ticket.ticket, userId: userA, routeKey: "test.direct-idempotency",
      targetType: "assignment-material", targetId: "direct-idempotency", mimeType: "application/pdf",
    };
    const first = await completeDirectMediaUpload(completion);
    const second = await completeDirectMediaUpload(completion);
    assert.deepEqual(second, first, "replayed completion must return the already committed result");
    const quotaAfter = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userA]);
    assert.equal(Number(quotaAfter.rows[0]?.used_bytes), usedBefore + bytes.length,
      "the PostgreSQL quota ledger must be charged exactly once across completion retries");
    const objects = await pool.query("SELECT user_id,size_bytes,checksum_sha256 FROM public.user_cloud_objects WHERE storage_key=$1", [ticket.storageKey]);
    assert.equal(objects.rows.length, 1);
    assert.equal(Number(objects.rows[0]?.user_id), userA);
    assert.equal(Number(objects.rows[0]?.size_bytes), bytes.length);
    assert.equal(objects.rows[0]?.checksum_sha256, sha256);
    await assert.rejects(completeDirectMediaUpload({ ...completion, userId: userB }),
      /invalid|account|target/i, "cross-account completion replay must be denied");
    const otherQuota = await pool.query("SELECT used_bytes FROM public.user_cloud_storage WHERE user_id=$1", [userB]);
    assert.equal(Number(otherQuota.rows[0]?.used_bytes ?? 0), 0);
    await removeStoredMedia(ticket.storageKey);
  } finally {
    globalThis.fetch = previousFetch;
    keys.forEach((key,index) => previous[index] === undefined ? delete process.env[key] : process.env[key] = previous[index]!);
  }
});
