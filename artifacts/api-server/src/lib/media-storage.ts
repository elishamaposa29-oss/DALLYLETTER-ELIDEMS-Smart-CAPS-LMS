import { createReadStream } from "node:fs";
import { pool } from "@workspace/db";
import { mkdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { deleteObject, getObject, isObjectStorageConfigured, putObject } from "./object-storage";
import { CLOUD_STORAGE_QUOTA_BYTES, isCloudStorageCategory, safeCloudFileName, type CloudStorageCategory } from "./cloud-storage-core";
import { emitMediaMetric, mediaDurationSince } from "./media-telemetry";
import { parseMediaByteRange } from "./media-range";

// Free-plan durable fallback: store small uploads in PostgreSQL in bounded chunks.
// Larger video uploads require configured S3-compatible object storage.
const DB_MEDIA_MAX_BYTES = 20 * 1024 * 1024;
const DB_MEDIA_CHUNK_BYTES = 1024 * 1024;

const mediaDirectory = path.resolve(process.env.MEDIA_STORAGE_DIR ?? "./var/media");

const allowedMimeTypes = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/ogg",
  "audio/mpeg",
  "audio/mp4",
  "audio/ogg",
  "audio/webm",
  "audio/wav",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export const MAX_MEDIA_SIZE_BYTES = 250 * 1024 * 1024;

export function isAllowedMediaType(mimeType: string): boolean {
  return allowedMimeTypes.has(mimeType.split(";", 1)[0].trim().toLowerCase());
}

export function getMediaDirectory(): string {
  return mediaDirectory;
}

export async function ensureMediaDirectory(): Promise<void> {
  await mkdir(mediaDirectory, { recursive: true });
}

export function createMediaStorageKey(): string {
  return randomUUID();
}

export function getMediaPath(storageKey: string): string {
  if (!/^[a-f0-9-]{36}$/i.test(storageKey)) {
    throw new Error("Invalid media storage key");
  }

  return path.join(mediaDirectory, storageKey);
}

export async function getMediaStats(storageKey: string) {
  return stat(getMediaPath(storageKey));
}

export function openMediaStream(storageKey: string, start?: number, end?: number) {
  return createReadStream(getMediaPath(storageKey), { start, end });
}

export async function deleteStoredMedia(storageKey: string): Promise<void> {
  await unlink(getMediaPath(storageKey)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}

export type CloudMediaOwner = { userId: number; category: CloudStorageCategory; fileName: string };

export async function registerExistingCloudMediaObject(
  storageKey: string,
  mimeType: string,
  sizeBytes: number,
  checksumSha256: string,
  owner: CloudMediaOwner,
): Promise<void> {
  if (!Number.isSafeInteger(owner.userId) || owner.userId <= 0 || !isCloudStorageCategory(owner.category) ||
      !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0 || !/^[a-f0-9]{64}$/i.test(checksumSha256)) {
    throw new Error("Invalid verified cloud object metadata");
  }
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(hashtext('dallyletter-cloud-media'),hashtext($1))", [storageKey]);
    await client.query("BEGIN");
    const existing = await client.query(
      "SELECT user_id,mime_type,size_bytes,category,file_name,checksum_sha256 FROM user_cloud_objects WHERE storage_key=$1 FOR UPDATE",
      [storageKey],
    );
    const name = safeCloudFileName(owner.fileName);
    if (existing.rows[0]) {
      const row = existing.rows[0];
      if (Number(row.user_id) !== owner.userId || String(row.mime_type) !== mimeType ||
          Number(row.size_bytes) !== sizeBytes || String(row.category) !== owner.category ||
          String(row.file_name) !== name || String(row.checksum_sha256 || "").toLowerCase() !== checksumSha256.toLowerCase()) {
        throw new Error("MEDIA_STORAGE_KEY_CONFLICT: Storage key is already registered to different content or another account.");
      }
      await client.query("COMMIT");
      return;
    }
    await client.query("INSERT INTO user_cloud_storage(user_id,quota_bytes,used_bytes) VALUES($1,$2,0) ON CONFLICT(user_id) DO NOTHING", [owner.userId, CLOUD_STORAGE_QUOTA_BYTES]);
    const reservation = await client.query(
      "UPDATE user_cloud_storage SET used_bytes=used_bytes+$2,updated_at=now() WHERE user_id=$1 AND used_bytes+$2<=quota_bytes RETURNING user_id",
      [owner.userId, sizeBytes],
    );
    if (!reservation.rows[0]) throw new Error("CLOUD_QUOTA_EXCEEDED: Your 10 GiB cloud storage allowance is full.");
    await client.query(
      "INSERT INTO user_cloud_objects(id,user_id,storage_key,file_name,mime_type,size_bytes,category,checksum_sha256) VALUES(gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7)",
      [owner.userId, storageKey, name, mimeType, sizeBytes, owner.category, checksumSha256.toLowerCase()],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await client.query("SELECT pg_advisory_unlock(hashtext('dallyletter-cloud-media'),hashtext($1))", [storageKey]).catch(() => undefined);
    client.release();
  }
}

export async function persistUploadedMedia(storageKey: string, mimeType: string, localPath: string, owner?: CloudMediaOwner): Promise<"object-storage" | "database"> {
  const startedAt = performance.now();
  const fileStats = await stat(localPath);
  let backend: "s3-compatible" | "postgres-chunks" = isObjectStorageConfigured() ? "s3-compatible" : "postgres-chunks";
  let uploadedBytes = fileStats.size;
  let reserved = false;
  let stored: "object-storage" | "database" | null = null;
  // Owner-scoped persistence is serialized by storage key so concurrent
  // completion retries cannot replace an already-accounted object's bytes.
  let lockClient: { query: (text: string, values?: unknown[]) => Promise<any>; release: () => void } | null = null;
  try {
    if (owner) {
      if (!Number.isSafeInteger(owner.userId) || owner.userId <= 0 || !isCloudStorageCategory(owner.category)) throw new Error("Invalid cloud media owner or category");
      lockClient = await pool.connect();
      await lockClient.query("SELECT pg_advisory_lock(hashtext('dallyletter-cloud-media'),hashtext($1))", [storageKey]);
      const hash = createHash("sha256");
      for await (const part of createReadStream(localPath)) hash.update(part);
      const checksum = hash.digest("hex");
      const existing = await pool.query("SELECT user_id,mime_type,size_bytes,category,file_name,checksum_sha256 FROM user_cloud_objects WHERE storage_key=$1 LIMIT 1", [storageKey]);
      if (existing.rows[0]) {
        const row = existing.rows[0];
        if (Number(row.user_id) !== owner.userId || String(row.mime_type) !== mimeType || Number(row.size_bytes) !== fileStats.size ||
            String(row.category) !== owner.category || String(row.file_name) !== safeCloudFileName(owner.fileName) ||
            String(row.checksum_sha256 || "") !== checksum) throw new Error("MEDIA_STORAGE_KEY_CONFLICT: Storage key is already registered to different content or another account.");
        const chunks = await pool.query("SELECT 1 FROM media_object_chunks WHERE storage_key=$1 LIMIT 1", [storageKey]);
        if (!chunks.rows.length && !isObjectStorageConfigured()) throw new Error("MEDIA_STORAGE_PROVIDER_UNAVAILABLE: Registered cloud object cannot currently be reached.");
        await unlink(localPath).catch(() => undefined);
        emitMediaMetric({ operation: "upload", backend: chunks.rows.length ? "postgres-chunks" : "s3-compatible", outcome: "success", durationMs: mediaDurationSince(startedAt), bytes: uploadedBytes, statusCode: 200 });
        return chunks.rows.length ? "database" : "object-storage";
      }
      await pool.query("INSERT INTO user_cloud_storage(user_id,quota_bytes,used_bytes) VALUES($1,$2,0) ON CONFLICT(user_id) DO NOTHING", [owner.userId, CLOUD_STORAGE_QUOTA_BYTES]);
      const reservation = await pool.query("UPDATE user_cloud_storage SET used_bytes=used_bytes+$2,updated_at=now() WHERE user_id=$1 AND used_bytes+$2<=quota_bytes RETURNING user_id", [owner.userId, fileStats.size]);
      if (!reservation.rows[0]) throw new Error("CLOUD_QUOTA_EXCEEDED: Your 10 GiB cloud storage allowance is full.");
      reserved = true;
    }

    if (isObjectStorageConfigured()) {
      try {
        await putObject(storageKey, mimeType, localPath);
        stored = "object-storage";
      } catch (error) {
        if (fileStats.size > DB_MEDIA_MAX_BYTES) throw error;
        // Keep PostgreSQL fallback available during a temporary object-store outage.
      }
    }

    if (!stored) {
      backend = "postgres-chunks";
      if (fileStats.size > DB_MEDIA_MAX_BYTES) throw new Error("MEDIA_STORAGE_NOT_CONFIGURED: files larger than 20 MiB require configured S3-compatible object storage; use a smaller file or an external video URL");
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("DELETE FROM media_object_chunks WHERE storage_key = $1", [storageKey]);
        let index = 0;
        let pending = Buffer.alloc(0);
        for await (const part of createReadStream(localPath)) {
          pending = pending.length ? Buffer.concat([pending, Buffer.from(part)]) : Buffer.from(part);
          while (pending.length >= DB_MEDIA_CHUNK_BYTES) {
            const chunk = pending.subarray(0, DB_MEDIA_CHUNK_BYTES);
            await client.query("INSERT INTO media_object_chunks(storage_key,mime_type,size_bytes,chunk_index,data) VALUES($1,$2,$3,$4,$5)", [storageKey, mimeType, fileStats.size, index++, chunk]);
            pending = pending.subarray(DB_MEDIA_CHUNK_BYTES);
          }
        }
        if (pending.length || index === 0) await client.query("INSERT INTO media_object_chunks(storage_key,mime_type,size_bytes,chunk_index,data) VALUES($1,$2,$3,$4,$5)", [storageKey, mimeType, fileStats.size, index, pending]);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally { client.release(); }
      stored = "database";
    }

    if (owner) {
      const hash = createHash("sha256");
      for await (const part of createReadStream(localPath)) hash.update(part);
      await pool.query("INSERT INTO user_cloud_objects(id,user_id,storage_key,file_name,mime_type,size_bytes,category,checksum_sha256) VALUES(gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7)", [owner.userId, storageKey, safeCloudFileName(owner.fileName), mimeType, fileStats.size, owner.category, hash.digest("hex")]);
      reserved = false;
    }
    await unlink(localPath).catch(() => undefined);
    emitMediaMetric({ operation: "upload", backend: stored === "database" ? "postgres-chunks" : "s3-compatible", outcome: "success", durationMs: mediaDurationSince(startedAt), bytes: uploadedBytes, statusCode: 201 });
    return stored;
  } catch (error) {
    emitMediaMetric({ operation: "upload", backend, outcome: "failure", durationMs: mediaDurationSince(startedAt), bytes: uploadedBytes, statusCode: 503 });
    if (stored === "object-storage") await deleteObject(storageKey).catch(() => undefined);
    if (stored === "database") await pool.query("DELETE FROM media_object_chunks WHERE storage_key=$1", [storageKey]).catch(() => undefined);
    if (owner && reserved) await pool.query("UPDATE user_cloud_storage SET used_bytes=GREATEST(0,used_bytes-$2),updated_at=now() WHERE user_id=$1", [owner.userId, fileStats.size]).catch(() => undefined);
    await unlink(localPath).catch(() => undefined);
    throw error;
  } finally {
    if (lockClient) {
      await lockClient.query("SELECT pg_advisory_unlock(hashtext('dallyletter-cloud-media'),hashtext($1))", [storageKey]).catch(() => undefined);
      lockClient.release();
    }
  }
}

export async function streamStoredMedia(storageKey: string, range?: string): Promise<Response | null> {
  const startedAt = performance.now();
  let providerReadError: unknown = null;
  if (isObjectStorageConfigured()) {
    try {
      const remote = await getObject(storageKey, range);
      if (remote) {
        emitMediaMetric({ operation: "download", backend: "s3-compatible", outcome: "success", durationMs: mediaDurationSince(startedAt), bytes: Number(remote.headers.get("content-length")) || undefined, range: Boolean(range), statusCode: remote.status });
        return remote;
      }
    } catch (error) {
      // A transient provider outage must not hide a durable PostgreSQL fallback copy.
      providerReadError = error;
    }
  }

  // Read metadata first. Seeking should fetch only the PostgreSQL chunks needed
  // for the requested byte range, rather than loading the complete media object.
  const metadata = await pool.query(
    "SELECT mime_type, size_bytes FROM media_object_chunks WHERE storage_key = $1 ORDER BY chunk_index LIMIT 1",
    [storageKey],
  );
  if (!metadata.rows.length) {
    if (providerReadError) {
      // Distinguish an unavailable provider from a genuinely missing object.
      throw new Error("MEDIA_STORAGE_PROVIDER_UNAVAILABLE: The remote object store is unavailable and no durable fallback copy exists.");
    }
    emitMediaMetric({ operation: "download", backend: "postgres-chunks", outcome: "not-found", durationMs: mediaDurationSince(startedAt), range: Boolean(range), statusCode: 404 });
    return null;
  }

  const size = Number(metadata.rows[0].size_bytes);
  const mimeType = String(metadata.rows[0].mime_type || "application/octet-stream");
  if (!Number.isSafeInteger(size) || size < 0) throw new Error("Stored media size is invalid");
  if (size === 0) {
    if (range) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */0", "Accept-Ranges": "bytes" } });
    return new Response(new Uint8Array(), {
      status: 200,
      headers: { "Content-Type": mimeType, "Accept-Ranges": "bytes", "Cache-Control": "private, no-store", "Content-Length": "0" },
    });
  }

  const parsedRange = range ? parseMediaByteRange(range, size) : null;
  if (range && !parsedRange) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}`, "Accept-Ranges": "bytes" } });
  }
  const start = parsedRange?.start ?? 0;
  const end = parsedRange?.end ?? size - 1;

  const firstChunk = Math.floor(start / DB_MEDIA_CHUNK_BYTES);
  const lastChunk = Math.floor(end / DB_MEDIA_CHUNK_BYTES);
  const chunks = await pool.query(
    range
      ? "SELECT chunk_index, data FROM media_object_chunks WHERE storage_key = $1 AND chunk_index BETWEEN $2 AND $3 ORDER BY chunk_index"
      : "SELECT chunk_index, data FROM media_object_chunks WHERE storage_key = $1 ORDER BY chunk_index",
    range ? [storageKey, firstChunk, lastChunk] : [storageKey],
  );

  const expectedChunkCount = lastChunk - firstChunk + 1;
  if (chunks.rows.length !== expectedChunkCount) throw new Error("Stored media is incomplete");
  const bytes = Buffer.concat(chunks.rows.map((row: { data: Buffer }) => Buffer.from(row.data)));
  const offset = range ? start - firstChunk * DB_MEDIA_CHUNK_BYTES : 0;
  const body = bytes.subarray(offset, offset + (end - start + 1));

  const headers = new Headers({
    "Content-Type": mimeType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "Content-Length": String(body.length),
  });
  if (range) {
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    emitMediaMetric({ operation: "download", backend: "postgres-chunks", outcome: "success", durationMs: mediaDurationSince(startedAt), bytes: body.length, range: true, statusCode: 206 });
    return new Response(body, { status: 206, headers });
  }
  if (body.length !== size) throw new Error("Stored media integrity check failed");
  emitMediaMetric({ operation: "download", backend: "postgres-chunks", outcome: "success", durationMs: mediaDurationSince(startedAt), bytes: body.length, range: false, statusCode: 200 });
  return new Response(body, { status: 200, headers });
}

export async function removeStoredMedia(storageKey: string): Promise<void> {
  const startedAt = performance.now();
  const backend = isObjectStorageConfigured() ? "s3-compatible" : "postgres-chunks";
  const registered = await pool.query(
    "SELECT id,user_id,size_bytes FROM public.user_cloud_objects WHERE storage_key=$1 LIMIT 1",
    [storageKey],
  );
  if (registered.rows[0]) {
    const chunks = await pool.query("SELECT 1 FROM media_object_chunks WHERE storage_key=$1 LIMIT 1", [storageKey]);
    if (chunks.rows.length) {
      await pool.query("DELETE FROM media_object_chunks WHERE storage_key=$1", [storageKey]);
    } else if (isObjectStorageConfigured()) {
      await deleteObject(storageKey);
    } else {
      throw new Error("Cloud provider is unavailable; the registered object and quota were preserved for retry.");
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const removed = await client.query(
        "DELETE FROM public.user_cloud_objects WHERE id=$1 AND user_id=$2 RETURNING size_bytes",
        [registered.rows[0].id, registered.rows[0].user_id],
      );
      if (removed.rows[0]) {
        await client.query(
          "UPDATE public.user_cloud_storage SET used_bytes=GREATEST(0,used_bytes-$2),updated_at=now() WHERE user_id=$1",
          [registered.rows[0].user_id, removed.rows[0].size_bytes],
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally { client.release(); }
    await deleteStoredMedia(storageKey);
    emitMediaMetric({ operation: "delete", backend, outcome: "success", durationMs: mediaDurationSince(startedAt), statusCode: 204 });
    return;
  }
  if (isObjectStorageConfigured()) await deleteObject(storageKey);
  await pool.query("DELETE FROM media_object_chunks WHERE storage_key = $1", [storageKey]);
  await deleteStoredMedia(storageKey);
  emitMediaMetric({ operation: "delete", backend, outcome: "success", durationMs: mediaDurationSince(startedAt), statusCode: 204 });
}
