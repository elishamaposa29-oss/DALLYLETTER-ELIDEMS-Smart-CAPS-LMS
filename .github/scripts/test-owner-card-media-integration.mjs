import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(new URL("../../lib/db/package.json", import.meta.url));
const { Pool } = require("pg");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const base = (process.env.API_BASE_URL || "http://127.0.0.1:4000").replace(/\/$/, "");
const suffix = crypto.randomUUID();
const cardKey = "owner-card-media-ci-" + suffix;
const pngA = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l0sAAAAASUVORK5CYII=", "base64");
const pngB = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC", "base64");
const userIds = [];
const sessionHashes = [];
const mediaKeys = [];
let initialImageUrl = null;
let finalImageUrl = null;

function storageKeyFromUrl(url) {
  const match = /^\/api\/landing-card-media\/([a-f0-9-]{36})$/i.exec(url || "");
  return match ? match[1] : null;
}

async function createSessionToken(userId) {
  const encoded = Buffer.from(JSON.stringify({ userId, ts: Date.now() })).toString("base64url");
  const signature = crypto.createHmac("sha256", process.env.JWT_SECRET).update(encoded).digest("hex");
  const token = encoded + "." + signature;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await pool.query(
    "INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",
    [tokenHash, userId],
  );
  sessionHashes.push(tokenHash);
  return token;
}

async function apiRequest(path, options = {}) {
  const headers = { ...(options.token ? { Authorization: "Bearer " + options.token } : {}) };
  let body;
  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  }
  const response = await fetch(base + path, {
    method: options.method || "GET",
    headers,
    body,
    signal: AbortSignal.timeout(15000),
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  return { status: response.status, data, response };
}

async function uploadCardMedia(token, options = {}) {
  const form = new FormData();
  if (options.imageBytes) {
    form.append("image", new Blob([options.imageBytes], { type: "image/png" }), "card-image.png");
  }
  if (options.linkUrl !== undefined) form.append("linkUrl", options.linkUrl);
  if (options.imageUrl !== undefined) form.append("imageUrl", options.imageUrl);
  const response = await fetch(base + "/api/landing-card-media/" + encodeURIComponent(cardKey), {
    method: "PUT",
    headers: token ? { Authorization: "Bearer " + token } : {},
    body: form,
    signal: AbortSignal.timeout(20000),
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  return { status: response.status, data };
}

async function assertPublishedImage(url, expectedBytes) {
  const response = await fetch(base + url, { signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, "published image must be publicly readable");
  assert.match(response.headers.get("content-type") || "", /^image\/png\b/i, "published image must retain its safe image content type");
  const actual = Buffer.from(await response.arrayBuffer());
  assert.deepEqual(actual, expectedBytes, "public image bytes must match the uploaded image");
}

let failed = false;
try {
  assert(process.env.JWT_SECRET, "JWT_SECRET must be set for the isolated API integration test");
  const owner = await pool.query(
    "INSERT INTO users(email,password_hash,name,role) VALUES($1,$2,$3,'owner') RETURNING id",
    ["owner-card-media-" + suffix + "@example.test", "test-only-not-a-login-hash", "Card Media CI Owner"],
  );
  const teacher = await pool.query(
    "INSERT INTO users(email,password_hash,name,role) VALUES($1,$2,$3,'teacher') RETURNING id",
    ["teacher-card-media-" + suffix + "@example.test", "test-only-not-a-login-hash", "Card Media CI Teacher"],
  );
  const ownerId = Number(owner.rows[0].id);
  const teacherId = Number(teacher.rows[0].id);
  userIds.push(ownerId, teacherId);
  const ownerToken = await createSessionToken(ownerId);
  const teacherToken = await createSessionToken(teacherId);

  assert.equal((await apiRequest("/api/landing-card-media/manage")).status, 401, "anonymous visitors must not receive owner editing permission");
  assert.equal((await apiRequest("/api/landing-card-media/manage", { token: teacherToken })).status, 403, "teachers must not receive owner editing permission");
  assert.equal((await apiRequest("/api/landing-card-media/manage", { token: ownerToken })).status, 200, "the platform owner must receive editing permission");
  assert.equal((await apiRequest("/api/landing-card-media")).status, 200, "public card media metadata must be readable without authentication");
  assert.equal((await uploadCardMedia(null, { imageBytes: pngA })).status, 401, "anonymous visitors must not upload card images");
  assert.equal((await uploadCardMedia(teacherToken, { imageBytes: pngA })).status, 403, "teachers must not upload or replace card images");
  assert.equal((await uploadCardMedia(ownerToken, { linkUrl: "javascript:alert(1)" })).status, 400, "non-HTTPS card links must be rejected");
  assert.equal((await uploadCardMedia(ownerToken, { imageBytes: Buffer.from("not-a-png") })).status, 400, "image uploads with an invalid PNG signature must be rejected");

  const privateStorageKey = crypto.randomUUID();
  mediaKeys.push(privateStorageKey);
  await pool.query(
    "INSERT INTO media_object_chunks(storage_key,mime_type,size_bytes,chunk_index,data) VALUES($1,$2,$3,$4,$5)",
    [privateStorageKey, "image/png", pngA.length, 0, pngA],
  );
  const privateRead = await fetch(base + "/api/landing-card-media/" + privateStorageKey, { signal: AbortSignal.timeout(15000) });
  assert.equal(privateRead.status, 404, "the public image route must not expose private media objects that are not published on a landing card");

  const first = await uploadCardMedia(ownerToken, { imageBytes: pngA, linkUrl: "https://youtu.be/dQw4w9WgXcQ" });
  assert.equal(first.status, 200, "owner must be able to publish a gallery image and YouTube link together");
  assert.equal(first.data.card_key, cardKey);
  assert.equal(first.data.link_url, "https://youtu.be/dQw4w9WgXcQ");
  initialImageUrl = first.data.image_url;
  const initialKey = storageKeyFromUrl(initialImageUrl);
  assert(initialKey, "owner upload must return a stable public image route");
  mediaKeys.push(initialKey);
  await assertPublishedImage(initialImageUrl, pngA);

  assert.equal((await uploadCardMedia(ownerToken, { imageUrl: "javascript:alert(1)" })).status, 400, "non-HTTPS image URLs must be rejected");
  const externalImageUrl = "https://cdn.example.test/dallyletter-card.webp";
  const externalImageUpdate = await uploadCardMedia(ownerToken, { imageUrl: externalImageUrl });
  assert.equal(externalImageUpdate.status, 200, "owner must be able to publish an HTTPS-hosted image URL without uploading a file");
  assert.equal(externalImageUpdate.data.image_url, externalImageUrl, "the externally hosted image URL must persist");
  const restoredUpload = await uploadCardMedia(ownerToken, { imageBytes: pngA });
  assert.equal(restoredUpload.status, 200, "owner must be able to switch back from a remote image URL to a gallery upload");
  initialImageUrl = restoredUpload.data.image_url;
  const restoredKey = storageKeyFromUrl(initialImageUrl);
  assert(restoredKey, "restored gallery image must use the private media storage path");
  mediaKeys.push(restoredKey);
  await assertPublishedImage(initialImageUrl, pngA);

  const nextLink = "https://www.youtube.com/watch?v=abc123xyz89";
  const [imageOnlyUpdate, linkOnlyUpdate] = await Promise.all([
    uploadCardMedia(ownerToken, { imageBytes: pngB }),
    uploadCardMedia(ownerToken, { linkUrl: nextLink }),
  ]);
  assert.equal(imageOnlyUpdate.status, 200, "concurrent image-only update must succeed");
  assert.equal(linkOnlyUpdate.status, 200, "concurrent link-only update must succeed");

  const listing = await apiRequest("/api/landing-card-media");
  assert.equal(listing.status, 200);
  const finalCard = listing.data.items.find((item) => item.card_key === cardKey);
  assert(finalCard, "published card media must remain discoverable");
  assert.equal(finalCard.link_url, nextLink, "concurrent image-only save must not restore an older link");
  finalImageUrl = finalCard.image_url;
  assert.notEqual(finalImageUrl, initialImageUrl, "concurrent image replacement must publish the new image");
  const finalKey = storageKeyFromUrl(finalImageUrl);
  assert(finalKey, "replacement image must have a valid public route");
  mediaKeys.push(finalKey);
  await assertPublishedImage(finalImageUrl, pngB);

  const oldImageResponse = await fetch(base + initialImageUrl, { signal: AbortSignal.timeout(15000) });
  assert.equal(oldImageResponse.status, 404, "replaced image must no longer be publicly addressable");
  const oldChunks = await pool.query("SELECT 1 FROM media_object_chunks WHERE storage_key=$1 LIMIT 1", [initialKey]);
  assert.equal(oldChunks.rows.length, 0, "replaced image bytes must be cleaned from PostgreSQL fallback storage");

  const [imageRaceA, imageRaceB] = await Promise.all([
    uploadCardMedia(ownerToken, { imageBytes: pngA }),
    uploadCardMedia(ownerToken, { imageBytes: pngB }),
  ]);
  assert.equal(imageRaceA.status, 200, "first concurrent image replacement must succeed");
  assert.equal(imageRaceB.status, 200, "second concurrent image replacement must succeed");
  const raceUrls = [imageRaceA.data.image_url, imageRaceB.data.image_url];
  const raceKeys = raceUrls.map(storageKeyFromUrl);
  assert(raceKeys.every(Boolean), "both concurrent image uploads must return valid storage keys");
  mediaKeys.push(...raceKeys);
  const afterImageRace = await apiRequest("/api/landing-card-media");
  const afterRaceCard = afterImageRace.data.items.find((item) => item.card_key === cardKey);
  assert(afterRaceCard, "card must remain published after concurrent image replacements");
  assert.equal(afterRaceCard.link_url, nextLink, "concurrent image replacements must preserve the current link");
  const winnerIndex = raceUrls.indexOf(afterRaceCard.image_url);
  assert.notEqual(winnerIndex, -1, "the final card image must be one of the completed uploads");
  const winnerBytes = winnerIndex === 0 ? pngA : pngB;
  const losingUrl = raceUrls[winnerIndex === 0 ? 1 : 0];
  const losingKey = raceKeys[winnerIndex === 0 ? 1 : 0];
  await assertPublishedImage(afterRaceCard.image_url, winnerBytes);
  const losingImageResponse = await fetch(base + losingUrl, { signal: AbortSignal.timeout(15000) });
  assert.equal(losingImageResponse.status, 404, "the losing concurrent image upload must not remain publicly addressable");
  const losingChunks = await pool.query("SELECT 1 FROM media_object_chunks WHERE storage_key=$1 LIMIT 1", [losingKey]);
  assert.equal(losingChunks.rows.length, 0, "the losing concurrent image upload must be removed from PostgreSQL fallback storage");

  console.log("OWNER_CARD_MEDIA_INTEGRATION: PASS (owner-only writes, public reads, HTTPS links, upload validation, private-media isolation, concurrent field updates, old-image cleanup)");
} catch (error) {
  failed = true;
  console.error("OWNER_CARD_MEDIA_INTEGRATION: FAIL", error);
} finally {
  await pool.query("DELETE FROM landing_card_media WHERE card_key=$1", [cardKey]).catch(() => undefined);
  const keys = Array.from(new Set(mediaKeys.filter(Boolean)));
  if (keys.length) {
    await pool.query("DELETE FROM media_object_chunks WHERE storage_key = ANY($1::text[])", [keys]).catch(() => undefined);
  }
  for (const hash of sessionHashes) {
    await pool.query("DELETE FROM auth_sessions WHERE token_hash=$1", [hash]).catch(() => undefined);
  }
  for (const id of userIds) {
    await pool.query("DELETE FROM users WHERE id=$1", [id]).catch(() => undefined);
  }
  await pool.end().catch(() => undefined);
}
if (failed) process.exitCode = 1;
