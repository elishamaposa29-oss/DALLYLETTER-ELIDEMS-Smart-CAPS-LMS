import { randomUUID } from "node:crypto";
import { open, unlink } from "node:fs/promises";
import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import { pool } from "@workspace/db";
import { requireAuth, requireOwner } from "../lib/auth-middleware";
import { ensureMediaDirectory, getMediaDirectory, persistUploadedMedia, removeStoredMedia, streamStoredMedia } from "../lib/media-storage";

const router: IRouter = Router();
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const CARD_KEY_PATTERN = /^[a-z0-9][a-z0-9:_-]{0,159}$/;

let schemaReady: Promise<void> | null = null;
function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = pool.query(`
      CREATE TABLE IF NOT EXISTS landing_card_media (
        card_key TEXT PRIMARY KEY,
        image_url TEXT,
        link_url TEXT,
        updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `).then(() => pool.query("CREATE INDEX IF NOT EXISTS landing_card_media_updated_at_idx ON landing_card_media(updated_at DESC)")).then(() => undefined).catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

const imageUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => {
      void ensureMediaDirectory().then(() => callback(null, getMediaDirectory())).catch((error: Error) => callback(error, ""));
    },
    filename: (_req, _file, callback) => callback(null, `landing-${randomUUID()}`),
  }),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    const mime = file.mimetype.split(";", 1)[0].trim().toLowerCase();
    if (IMAGE_TYPES.has(mime)) callback(null, true);
    else callback(new Error("Only JPG, PNG or WebP images are accepted."));
  },
});

function parseImageUpload(req: Request, res: Response, next: NextFunction): void {
  imageUpload.single("image")(req, res, (error) => {
    if (error) {
      res.status(400).json({ error: error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE" ? "Choose an image smaller than 10 MB." : "Only JPG, PNG or WebP images are accepted." });
      return;
    }
    if (req.file?.path) res.on("close", () => { void unlink(req.file!.path).catch(() => undefined); });
    next();
  });
}

function validCardKey(value: string): boolean {
  return CARD_KEY_PATTERN.test(value);
}

async function hasValidImageSignature(filePath: string, mimeType: string): Promise<boolean> {
  const handle = await open(filePath, "r");
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    if (mimeType === "image/jpeg") return bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    if (mimeType === "image/png") return bytesRead >= 8 && header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (mimeType === "image/webp") return bytesRead >= 12 && header.toString("ascii", 0, 4) === "RIFF" && header.toString("ascii", 8, 12) === "WEBP";
    return false;
  } finally {
    await handle.close();
  }
}

function normalizeLink(value: unknown): string | null | undefined | false {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) return false;
    return parsed.toString();
  } catch {
    return false;
  }
}

router.get("/landing-card-media", async (_req, res): Promise<void> => {
  await ensureSchema();
  const result = await pool.query(
    "SELECT card_key, image_url, link_url, updated_at FROM landing_card_media ORDER BY card_key",
  );
  res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
  res.json({ items: result.rows });
});

// This endpoint is intentionally separate from the public read endpoint.
// The UI uses it only to decide whether to show owner editing controls.
router.get("/landing-card-media/manage", requireAuth, requireOwner, (_req, res): void => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ allowed: true });
});

router.get("/landing-card-media/:storageKey", async (req, res): Promise<void> => {
  const storageKey = String(req.params.storageKey || "");
  if (!/^[a-f0-9-]{36}$/i.test(storageKey)) {
    res.status(400).json({ error: "Invalid image key." });
    return;
  }
  await ensureSchema();
  const published = await pool.query("SELECT 1 FROM landing_card_media WHERE image_url = $1 LIMIT 1", [`/api/landing-card-media/${storageKey}`]);
  if (!published.rows.length) {
    res.status(404).json({ error: "Image not found." });
    return;
  }
  const stored = await streamStoredMedia(storageKey, typeof req.headers.range === "string" ? req.headers.range : undefined);
  if (!stored) {
    res.status(404).json({ error: "Image not found." });
    return;
  }
  stored.headers.forEach((value, key) => {
    if (key.toLowerCase() !== "cache-control") res.setHeader(key, value);
  });
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition", "inline");
  res.status(stored.status).send(Buffer.from(await stored.arrayBuffer()));
});

router.put("/landing-card-media/:cardKey", requireAuth, requireOwner, parseImageUpload, async (req, res): Promise<void> => {
  const cardKey = String(req.params.cardKey || "");
  if (!validCardKey(cardKey)) {
    res.status(400).json({ error: "Invalid landing card identifier." });
    return;
  }

  const linkUrl = normalizeLink(req.body?.linkUrl);
  const imageUrl = normalizeLink(req.body?.imageUrl);
  if (linkUrl === false || imageUrl === false) {
    res.status(400).json({ error: "Use a valid HTTPS link (YouTube links are supported)." });
    return;
  }

  await ensureSchema();
  let nextImageUrl: string | null = null;
  let newStorageKey: string | null = null;
  if (req.file && imageUrl !== undefined && imageUrl !== null) {
    res.status(400).json({ error: "Choose an uploaded image or an HTTPS image URL, not both." });
    return;
  }
  if (req.file) {
    const mime = req.file.mimetype.split(";", 1)[0].trim().toLowerCase();
    if (!IMAGE_TYPES.has(mime) || !(await hasValidImageSignature(req.file.path, mime))) {
      res.status(400).json({ error: "The uploaded file is not a valid JPG, PNG or WebP image." });
      return;
    }
    newStorageKey = randomUUID();
    try {
      await persistUploadedMedia(newStorageKey, mime, req.file.path);
      nextImageUrl = `/api/landing-card-media/${newStorageKey}`;
    } catch (error) {
      res.status(503).json({ error: error instanceof Error ? error.message : "Image storage is temporarily unavailable." });
      return;
    }
  } else if (imageUrl !== undefined) {
    nextImageUrl = imageUrl;
  } else if (String(req.body?.removeImage || "").toLowerCase() === "true") {
    nextImageUrl = null;
  }

  const hasImageUpdate = Boolean(req.file) || imageUrl !== undefined || String(req.body?.removeImage || "").toLowerCase() === "true";
  const hasLinkUpdate = linkUrl !== undefined;
  const nextLinkUrl = linkUrl === undefined ? null : linkUrl;
  let previousImageUrl: string | null = null;
  let savedRow: Record<string, unknown> | undefined;
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)", [cardKey]);
      const current = await client.query(
        "SELECT image_url FROM landing_card_media WHERE card_key = $1 FOR UPDATE",
        [cardKey],
      );
      previousImageUrl = current.rows[0]?.image_url ?? null;
      const saved = await client.query(
        `INSERT INTO landing_card_media(card_key, image_url, link_url, updated_by, updated_at)
         VALUES($1, CASE WHEN $2 THEN $3 ELSE NULL END, CASE WHEN $4 THEN $5 ELSE NULL END, $6, NOW())
         ON CONFLICT(card_key) DO UPDATE SET
           image_url = CASE WHEN $2 THEN EXCLUDED.image_url ELSE landing_card_media.image_url END,
           link_url = CASE WHEN $4 THEN EXCLUDED.link_url ELSE landing_card_media.link_url END,
           updated_by = EXCLUDED.updated_by, updated_at = NOW()
         RETURNING card_key, image_url, link_url, updated_at`,
        [cardKey, hasImageUpdate, nextImageUrl, hasLinkUpdate, nextLinkUrl, req.currentUser!.id],
      );
      savedRow = saved.rows[0];
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    if (newStorageKey) await removeStoredMedia(newStorageKey).catch(() => undefined);
    throw error;
  }

  const savedImageUrl = typeof savedRow?.image_url === "string" ? savedRow.image_url : null;
  const oldKey = hasImageUpdate ? previousImageUrl?.match(/^\/api\/landing-card-media\/([a-f0-9-]{36})$/i)?.[1] : undefined;
  if (oldKey && oldKey !== newStorageKey && previousImageUrl !== savedImageUrl) {
    try {
      const stillReferenced = await pool.query(
        "SELECT 1 FROM landing_card_media WHERE image_url = $1 LIMIT 1",
        [previousImageUrl],
      );
      if (!stillReferenced.rows.length) await removeStoredMedia(oldKey).catch(() => undefined);
    } catch {
      // Preserve the newly published object if old-object cleanup cannot be verified.
    }
  }
  res.setHeader("Cache-Control", "no-store");
  res.json(savedRow);
});

export default router;
