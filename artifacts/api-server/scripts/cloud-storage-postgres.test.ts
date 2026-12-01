import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pool } from "@workspace/db";
import { ensureCloudStorageSchema } from "../src/lib/ensureCloudStorageSchema";
import { persistUploadedMedia, removeStoredMedia, streamStoredMedia } from "../src/lib/media-storage";
import { isObjectStorageConfigured } from "../src/lib/object-storage";

const suffix = randomUUID();
let userA = 0;
let userB = 0;
const keys: string[] = [];
const directories: string[] = [];
const providerEnv = ["MEDIA_S3_ENDPOINT","MEDIA_S3_BUCKET","MEDIA_S3_ACCESS_KEY_ID","MEDIA_S3_SECRET_ACCESS_KEY","MEDIA_S3_REGION"] as const;
const previousProviderEnv = providerEnv.map((key) => process.env[key]);

async function fixture(bytes: Buffer): Promise<{ path: string; directory: string }> {
  const directory = await mkdtemp(path.join(tmpdir(), "dallyletter-cloud-quota-"));
  directories.push(directory);
  const filePath = path.join(directory, randomUUID() + ".bin");
  await writeFile(filePath, bytes);
  return { path: filePath, directory };
}

async function upload(userId: number, bytes: Buffer, category: "video" | "lesson" | "assignment" | "exercise" | "study_group" | "message" | "document" | "other" = "document") {
  const file = await fixture(bytes);
  const storageKey = randomUUID();
  keys.push(storageKey);
  return { storageKey, backend: await persistUploadedMedia(storageKey, "application/pdf", file.path, {
    userId, category, fileName: "quota-test.pdf",
  }) };
}

before(async () => {
  // Force the real PostgreSQL fallback so this suite never writes to a live R2 bucket.
  providerEnv.forEach((key) => { delete process.env[key]; });
  await ensureCloudStorageSchema();
  const a = await pool.query(
    "INSERT INTO users(email,password_hash,name,role,manager_level) VALUES($1,'test-only-hash','Quota Test A','student','junior') RETURNING id",
    [`cloud-quota-a-${suffix}@example.test`],
  );
  const b = await pool.query(
    "INSERT INTO users(email,password_hash,name,role,manager_level) VALUES($1,'test-only-hash','Quota Test B','student','junior') RETURNING id",
    [`cloud-quota-b-${suffix}@example.test`],
  );
  userA = Number(a.rows[0].id);
  userB = Number(b.rows[0].id);
});

after(async () => {
  for (const key of keys) await removeStoredMedia(key).catch(() => undefined);
  for (const directory of directories) await rm(directory, { recursive: true, force: true });
  if (userA) await pool.query("DELETE FROM users WHERE id=$1", [userA]);
  if (userB) await pool.query("DELETE FROM users WHERE id=$1", [userB]);
  providerEnv.forEach((key, index) => {
    if (previousProviderEnv[index] === undefined) delete process.env[key];
    else process.env[key] = previousProviderEnv[index];
  });
  await pool.end();
});

test("real PostgreSQL uploads register bytes and ownership independently for two accounts", async () => {
  const bytesA = Buffer.from("account-a");
  const bytesB = Buffer.from("account-b");
  const [a, b] = await Promise.all([upload(userA, bytesA), upload(userB, bytesB)]);
  assert.equal(a.backend, "database");
  assert.equal(b.backend, "database");
  const [ledgerA, ledgerB, quotaA, quotaB] = await Promise.all([
    pool.query("SELECT user_id,size_bytes,category,file_name FROM user_cloud_objects WHERE storage_key=$1", ["media/" + a.storageKey]),
    pool.query("SELECT user_id,size_bytes,category,file_name FROM user_cloud_objects WHERE storage_key=$1", ["media/" + b.storageKey]),
    pool.query("SELECT used_bytes,quota_bytes FROM user_cloud_storage WHERE user_id=$1", [userA]),
    pool.query("SELECT used_bytes,quota_bytes FROM user_cloud_storage WHERE user_id=$1", [userB]),
  ]);
  assert.equal(Number(ledgerA.rows[0]?.user_id), userA);
  assert.equal(Number(ledgerB.rows[0]?.user_id), userB);
  assert.equal(Number(ledgerA.rows[0]?.size_bytes), bytesA.length);
  assert.equal(Number(ledgerB.rows[0]?.size_bytes), bytesB.length);
  assert.equal(ledgerA.rows[0]?.category, "document");
  assert.equal(Number(quotaA.rows[0]?.used_bytes), bytesA.length);
  assert.equal(Number(quotaB.rows[0]?.used_bytes), bytesB.length);
  assert.equal(Number(quotaA.rows[0]?.quota_bytes), 10 * 1024 * 1024 * 1024);
  const duplicateFile = await fixture(bytesA);
  const duplicate = await persistUploadedMedia(a.storageKey, "application/pdf", duplicateFile.path, {
    userId: userA, category: "document", fileName: "quota-test.pdf",
  });
  assert.equal(duplicate, "database");
  const afterDuplicate = await pool.query("SELECT used_bytes FROM user_cloud_storage WHERE user_id=$1", [userA]);
  assert.equal(Number(afterDuplicate.rows[0]?.used_bytes), bytesA.length);
  const replayFile = await fixture(bytesA);
  await assert.rejects(persistUploadedMedia(a.storageKey, "application/pdf", replayFile.path, {
    userId: userB, category: "document", fileName: "quota-test.pdf",
  }), /MEDIA_STORAGE_KEY_CONFLICT/);
  const stillOwned = await pool.query("SELECT user_id FROM user_cloud_objects WHERE storage_key=$1", ["media/" + a.storageKey]);
  assert.equal(Number(stillOwned.rows[0]?.user_id), userA);
});

test("quota overflow is rejected without leaving a reservation or object record", async () => {
  const before = await pool.query("SELECT used_bytes FROM user_cloud_storage WHERE user_id=$1", [userA]);
  const used = Number(before.rows[0]?.used_bytes);
  await pool.query("UPDATE user_cloud_storage SET quota_bytes=used_bytes WHERE user_id=$1", [userA]);
  const file = await fixture(Buffer.from("too-large-for-quota"));
  const storageKey = randomUUID();
  keys.push(storageKey);
  await assert.rejects(persistUploadedMedia(storageKey, "application/pdf", file.path, {
    userId: userA, category: "document", fileName: "over-quota.pdf",
  }), /CLOUD_QUOTA_EXCEEDED/);
  const [quota, object] = await Promise.all([
    pool.query("SELECT used_bytes FROM user_cloud_storage WHERE user_id=$1", [userA]),
    pool.query("SELECT id FROM user_cloud_objects WHERE storage_key=$1", ["media/" + storageKey]),
  ]);
  assert.equal(Number(quota.rows[0]?.used_bytes), used);
  assert.equal(object.rows.length, 0);
  await pool.query("UPDATE user_cloud_storage SET quota_bytes=10737418240 WHERE user_id=$1", [userA]);
});

test("concurrent PostgreSQL reservations cannot oversubscribe one account quota", async () => {
  const before = await pool.query("SELECT used_bytes FROM user_cloud_storage WHERE user_id=$1", [userA]);
  const used = Number(before.rows[0]?.used_bytes);
  const bytes = Buffer.from("race");
  await pool.query("UPDATE user_cloud_storage SET quota_bytes=$2 WHERE user_id=$1", [userA, used + bytes.length]);
  const outcomes = await Promise.allSettled([upload(userA, bytes), upload(userA, bytes)]);
  assert.equal(outcomes.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(outcomes.filter((item) => item.status === "rejected").length, 1);
  const afterUpload = await pool.query("SELECT used_bytes FROM user_cloud_storage WHERE user_id=$1", [userA]);
  assert.equal(Number(afterUpload.rows[0]?.used_bytes), used + bytes.length);
  await pool.query("UPDATE user_cloud_storage SET quota_bytes=10737418240 WHERE user_id=$1", [userA]);
});

test("deleting a registered media object releases only its owning account quota", async () => {
  const beforeA = await pool.query("SELECT used_bytes FROM user_cloud_storage WHERE user_id=$1", [userA]);
  const initialAUsage = Number(beforeA.rows[0]?.used_bytes);
  const owned = await upload(userA, Buffer.from("delete-me"));
  const other = await upload(userB, Buffer.from("keep-me"));
  const beforeB = await pool.query("SELECT used_bytes FROM user_cloud_storage WHERE user_id=$1", [userB]);
  const otherUsage = Number(beforeB.rows[0]?.used_bytes);
  await removeStoredMedia(owned.storageKey);
  const [removed, quotaA, quotaB, kept] = await Promise.all([
    pool.query("SELECT id FROM user_cloud_objects WHERE storage_key=$1", ["media/" + owned.storageKey]),
    pool.query("SELECT used_bytes FROM user_cloud_storage WHERE user_id=$1", [userA]),
    pool.query("SELECT used_bytes FROM user_cloud_storage WHERE user_id=$1", [userB]),
    pool.query("SELECT user_id FROM user_cloud_objects WHERE storage_key=$1", ["media/" + other.storageKey]),
  ]);
  assert.equal(removed.rows.length, 0);
  assert.equal(Number(quotaA.rows[0]?.used_bytes), initialAUsage);
  assert.equal(Number(quotaB.rows[0]?.used_bytes), otherUsage);
  assert.equal(Number(kept.rows[0]?.user_id), userB);
});


test("partially configured object storage is treated as unavailable and preserves the PostgreSQL upload path", async () => {
  const previous = providerEnv.map((key) => process.env[key]);
  const previousFetch = globalThis.fetch;
  let providerRequests = 0;
  const file = await fixture(Buffer.from("%PDF-1.7\\npartial configuration fallback\\n%%EOF\\n"));
  const storageKey = randomUUID();
  keys.push(storageKey);
  try {
    process.env.MEDIA_S3_ENDPOINT = "https://objects.example.test";
    process.env.MEDIA_S3_BUCKET = "private-media";
    process.env.MEDIA_S3_ACCESS_KEY_ID = "test-access";
    delete process.env.MEDIA_S3_SECRET_ACCESS_KEY;
    process.env.MEDIA_S3_REGION = "auto";
    globalThis.fetch = (async () => {
      providerRequests += 1;
      throw new Error("provider must not be contacted with incomplete credentials");
    }) as typeof fetch;

    assert.equal(isObjectStorageConfigured(), false, "incomplete credentials must not activate the remote provider");
    const stored = await persistUploadedMedia(storageKey, "application/pdf", file.path, {
      userId: userA, category: "document", fileName: "partial-config-fallback.pdf",
    });
    assert.equal(stored, "database");
    const response = await streamStoredMedia(storageKey);
    assert.ok(response, "the existing PostgreSQL copy must remain readable without complete provider configuration");
    assert.equal(response.status, 200);
    assert.equal(providerRequests, 0, "the remote provider must not be contacted with partial credentials");
    const ledger = await pool.query("SELECT user_id FROM user_cloud_objects WHERE storage_key=$1", ["media/" + storageKey]);
    assert.equal(Number(ledger.rows[0]?.user_id), userA);
  } finally {
    globalThis.fetch = previousFetch;
    providerEnv.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
  }
});

test("configured but unavailable object storage falls back to PostgreSQL for owner-scoped uploads and reads", async () => {
  const file = await fixture(Buffer.from("%PDF-1.7\\nprovider outage fallback\\n%%EOF\\n"));
  const storageKey = randomUUID();
  keys.push(storageKey);
  const previousFetch = globalThis.fetch;
  try {
    process.env.MEDIA_S3_ENDPOINT = "https://objects.example.test";
    process.env.MEDIA_S3_BUCKET = "private-media";
    process.env.MEDIA_S3_ACCESS_KEY_ID = "test-access";
    process.env.MEDIA_S3_SECRET_ACCESS_KEY = "test-secret";
    process.env.MEDIA_S3_REGION = "auto";
    globalThis.fetch = (async () => { throw new Error("simulated object-storage outage"); }) as typeof fetch;

    const stored = await persistUploadedMedia(storageKey, "application/pdf", file.path, {
      userId: userA, category: "document", fileName: "provider-fallback.pdf",
    });
    assert.equal(stored, "database");
    const response = await streamStoredMedia(storageKey);
    assert.ok(response, "durable PostgreSQL copy should remain readable during provider outage");
    assert.equal(response.status, 200);
    assert.equal((await response.arrayBuffer()).byteLength, Buffer.byteLength("%PDF-1.7\\nprovider outage fallback\\n%%EOF\\n"));
    const ledger = await pool.query("SELECT user_id,size_bytes FROM user_cloud_objects WHERE storage_key=$1", ["media/" + storageKey]);
    assert.equal(Number(ledger.rows[0]?.user_id), userA);
  } finally {
    globalThis.fetch = previousFetch;
    providerEnv.forEach((key) => { delete process.env[key]; });
  }
});