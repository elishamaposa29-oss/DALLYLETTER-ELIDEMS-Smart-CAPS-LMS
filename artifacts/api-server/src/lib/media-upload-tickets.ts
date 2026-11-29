import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createReadStream, type Dirent } from "node:fs";
import { open, readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { pool } from "@workspace/db";
import { getMediaDirectory, persistUploadedMedia, registerExistingCloudMediaObject, removeStoredMedia, streamStoredMedia } from "./media-storage";
import { headObject, isObjectStorageConfigured } from "./object-storage";

const SHA256_RE = /^[a-f0-9]{64}$/i;
const MAX_TTL_SECONDS = 900;
const MAX_UPLOAD_BYTES = 250 * 1024 * 1024;

export type MediaUploadBinding = {
  userId: number; routeKey: string; targetType: string; targetId: string;
  mimeType: string; maxBytes: number; expectedSha256?: string;
  storageKey?: string; ttlSeconds?: number;
};

export type IssuedMediaUploadTicket = { ticket: string; ticketId: string; storageKey: string; expiresAt: string };

const digestTicket = (ticket: string) => createHash("sha256").update(ticket, "utf8").digest("hex");

function validBinding(binding: MediaUploadBinding): void {
  if (!Number.isSafeInteger(binding.userId) || binding.userId <= 0) throw new Error("Invalid upload owner");
  for (const value of [binding.routeKey, binding.targetType, binding.targetId, binding.mimeType]) {
    if (!value.trim() || value.length > 160) throw new Error("Invalid upload binding");
  }
  if (!Number.isSafeInteger(binding.maxBytes) || binding.maxBytes <= 0 || binding.maxBytes > MAX_UPLOAD_BYTES) throw new Error("Invalid upload size limit");
  if (binding.expectedSha256 && !SHA256_RE.test(binding.expectedSha256)) throw new Error("Invalid expected SHA-256");
  if (binding.storageKey && !/^[a-f0-9-]{36}$/i.test(binding.storageKey)) throw new Error("Invalid storage key");
}

export async function ensureMediaUploadTicketSchema(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public.media_upload_tickets (
      id uuid PRIMARY KEY, token_hash char(64) NOT NULL UNIQUE,
      user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
      route_key text NOT NULL, target_type text NOT NULL, target_id text NOT NULL,
      storage_key uuid NOT NULL UNIQUE, mime_type text NOT NULL,
      max_bytes bigint NOT NULL CHECK (max_bytes > 0 AND max_bytes <= 262144000),
      expected_sha256 char(64), status text NOT NULL DEFAULT 'issued'
        CHECK (status IN ('issued','uploaded','consumed','expired','rejected')),
      expires_at timestamptz NOT NULL, uploaded_size bigint, uploaded_sha256 char(64),
      uploaded_at timestamptz, consumed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
      CHECK (expected_sha256 IS NULL OR expected_sha256 ~ '^[a-f0-9]{64}$'),
      CHECK (uploaded_sha256 IS NULL OR uploaded_sha256 ~ '^[a-f0-9]{64}$'),
      CHECK (uploaded_size IS NULL OR uploaded_size >= 0)
    )`);
  await pool.query("CREATE INDEX IF NOT EXISTS media_upload_tickets_expiry_idx ON public.media_upload_tickets (expires_at) WHERE status IN ('issued','uploaded','expired')");
  await pool.query(`CREATE TABLE IF NOT EXISTS public.user_cloud_storage (
    user_id integer PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    quota_bytes bigint NOT NULL DEFAULT 10737418240 CHECK(quota_bytes>=0),
    used_bytes bigint NOT NULL DEFAULT 0 CHECK(used_bytes>=0 AND used_bytes<=quota_bytes),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS public.user_cloud_objects (
    id uuid PRIMARY KEY,
    user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    storage_key text NOT NULL UNIQUE,
    file_name text NOT NULL,
    mime_type text NOT NULL,
    size_bytes bigint NOT NULL CHECK(size_bytes>0),
    category text NOT NULL CHECK(category IN ('video','lesson','assignment','exercise','study_group','message','document','other')),
    checksum_sha256 text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  await pool.query("CREATE INDEX IF NOT EXISTS user_cloud_objects_user_created_idx ON public.user_cloud_objects(user_id,created_at DESC)");
  await pool.query("CREATE INDEX IF NOT EXISTS user_cloud_objects_user_category_idx ON public.user_cloud_objects(user_id,category,created_at DESC)");
}

export async function issueMediaUploadTicket(binding: MediaUploadBinding): Promise<IssuedMediaUploadTicket> {
  validBinding(binding);
  const ttl = Math.min(Math.max(Math.floor(binding.ttlSeconds ?? 300), 30), MAX_TTL_SECONDS);
  const ticket = randomBytes(32).toString("base64url");
  const ticketId = randomUUID();
  const storageKey = binding.storageKey ?? randomUUID();
  const expiresAt = new Date(Date.now() + ttl * 1000);
  await pool.query(`INSERT INTO media_upload_tickets
    (id,token_hash,user_id,route_key,target_type,target_id,storage_key,mime_type,max_bytes,expected_sha256,expires_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [ticketId,digestTicket(ticket),binding.userId,binding.routeKey,binding.targetType,binding.targetId,
      storageKey,binding.mimeType,binding.maxBytes,binding.expectedSha256?.toLowerCase() ?? null,expiresAt]);
  return { ticket,ticketId,storageKey,expiresAt:expiresAt.toISOString() };
}

export async function markMediaUploadVerified(input: {
  ticket:string; userId:number; routeKey:string; targetType:string; targetId:string;
  mimeType:string; size:number; sha256:string;
}): Promise<{ticketId:string;storageKey:string}> {
  if (!SHA256_RE.test(input.sha256) || !Number.isSafeInteger(input.size) || input.size <= 0) throw new Error("Invalid upload integrity metadata");
  const r=await pool.query(`UPDATE media_upload_tickets SET status='uploaded',uploaded_size=$7,uploaded_sha256=$8,uploaded_at=now()
    WHERE token_hash=$1 AND user_id=$2 AND route_key=$3 AND target_type=$4 AND target_id=$5 AND mime_type=$6
      AND status='issued' AND expires_at>now() AND $7<=max_bytes
      AND (expected_sha256 IS NULL OR expected_sha256=$8) RETURNING id,storage_key`,
    [digestTicket(input.ticket),input.userId,input.routeKey,input.targetType,input.targetId,input.mimeType,input.size,input.sha256.toLowerCase()]);
  if(!r.rows[0]) throw new Error("Upload ticket binding, expiry, size or checksum verification failed");
  return {ticketId:String(r.rows[0].id),storageKey:String(r.rows[0].storage_key)};
}

export async function consumeMediaUploadTicket(input: {
  ticket:string; userId:number; routeKey:string; targetType:string; targetId:string; mimeType:string;
}): Promise<{ticketId:string;storageKey:string;size:number;sha256:string}> {
  const values=[digestTicket(input.ticket),input.userId,input.routeKey,input.targetType,input.targetId,input.mimeType];
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const found=await client.query(`SELECT id,storage_key,status,uploaded_size,uploaded_sha256
      FROM media_upload_tickets WHERE token_hash=$1 AND user_id=$2 AND route_key=$3
        AND target_type=$4 AND target_id=$5 AND mime_type=$6 FOR UPDATE`,values);
    const row=found.rows[0];
    if(!row)throw new Error("Ticket invalid or bound to another account/target");
    if(row.status==="consumed") {
      const registered=await client.query(
        "SELECT 1 FROM public.user_cloud_objects WHERE user_id=$1 AND storage_key=$2 LIMIT 1",
        [input.userId,"media/"+String(row.storage_key)],
      );
      if(!registered.rows[0])throw new Error("The consumed upload is no longer registered or available");
      await client.query("COMMIT");
      return {ticketId:String(row.id),storageKey:String(row.storage_key),size:Number(row.uploaded_size),sha256:String(row.uploaded_sha256)};
    }
    if(row.status!=="uploaded")throw new Error("Ticket invalid, expired or not yet verified");
    const size=Number(row.uploaded_size),sha256=String(row.uploaded_sha256||"");
    if(!Number.isSafeInteger(size)||size<=0||!SHA256_RE.test(sha256))throw new Error("Verified ticket metadata is invalid");
    const quotaBytes=10*1024*1024*1024;
    await client.query("INSERT INTO public.user_cloud_storage(user_id,quota_bytes,used_bytes) VALUES($1,$2,0) ON CONFLICT(user_id) DO NOTHING",[input.userId,quotaBytes]);
    const reservation=await client.query(`UPDATE public.user_cloud_storage
      SET used_bytes=used_bytes+$2,updated_at=now()
      WHERE user_id=$1 AND used_bytes+$2<=quota_bytes RETURNING user_id`,[input.userId,size]);
    if(!reservation.rows[0])throw new Error("CLOUD_QUOTA_EXCEEDED: Your 10 GiB cloud storage allowance is full.");
    const category=input.mimeType.startsWith("video/")?"video":
      input.routeKey.startsWith("lessons.")?"lesson":
      input.routeKey.startsWith("assignments.")?"assignment":
      input.routeKey.startsWith("exercises.")?"exercise":
      input.routeKey.startsWith("messages.")||input.routeKey.startsWith("handRaises.")?"message":
      input.routeKey.startsWith("users.me.")?"document":"other";
    const fileName=(input.routeKey+"-"+input.targetId).replace(/[\\/\\0-\\x1f\\x7f]/g,"_").slice(0,180)||"learning-file";
    const storageKey=String(row.storage_key);
    await client.query(`INSERT INTO public.user_cloud_objects
      (id,user_id,storage_key,file_name,mime_type,size_bytes,category,checksum_sha256)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
      [randomUUID(),input.userId,"media/"+storageKey,fileName,input.mimeType,size,category,sha256]);
    const consumed=await client.query(`UPDATE media_upload_tickets SET status='consumed',consumed_at=now()
      WHERE id=$1 AND status='uploaded' RETURNING id`,[row.id]);
    if(!consumed.rows[0])throw new Error("Ticket state changed before consumption");
    await client.query("COMMIT");
    return {ticketId:String(row.id),storageKey,size,sha256};
  } catch(error) {
    await client.query("ROLLBACK").catch(()=>undefined);
    throw error;
  } finally {client.release();}
}

async function verifyMimeSignature(path:string,mimeType:string):Promise<void>{
  const h=await open(path,"r");
  try{
    const header=Buffer.alloc(16);const {bytesRead}=await h.read(header,0,16,0);const b=header.subarray(0,bytesRead);
    const starts=(...v:number[])=>v.every((x,i)=>b[i]===x);
    const ok=(mimeType==="image/jpeg"&&starts(255,216,255))||
      (mimeType==="image/png"&&starts(137,80,78,71,13,10,26,10))||
      (mimeType==="image/webp"&&b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WEBP")||
      (mimeType==="application/pdf"&&b.subarray(0,5).toString()==="%PDF-")||
      (["video/mp4","video/quicktime","audio/mp4"].includes(mimeType)&&b.subarray(4,8).toString()==="ftyp")||
      (["video/webm","audio/webm"].includes(mimeType)&&starts(26,69,223,163))||
      (["audio/ogg","video/ogg"].includes(mimeType)&&b.subarray(0,4).toString()==="OggS")||
      (mimeType==="audio/wav"&&b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WAVE")||
      (mimeType==="audio/mpeg"&&(b.subarray(0,3).toString()==="ID3"||(b[0]===255&&(b[1]&224)===224)) )||
      (mimeType==="application/msword"&&starts(208,207,17,224,161,177,26,225))||
      (mimeType==="application/vnd.openxmlformats-officedocument.wordprocessingml.document"&&starts(80,75,3,4));
    if(!ok) throw new Error("File signature does not match declared MIME type");
  }finally{await h.close();}
}

async function hashFile(path:string):Promise<string>{
  const h=createHash("sha256");for await(const chunk of createReadStream(path))h.update(chunk);return h.digest("hex");
}
async function hashResponse(response:Response):Promise<{size:number;sha256:string;prefix:Buffer}>{
  if(!response.body)throw new Error("Stored object has no body");
  const h=createHash("sha256");const reader=response.body.getReader();let size=0;const prefix=Buffer.alloc(16);let prefixLength=0;
  try{while(true){const p=await reader.read();if(p.done)break;size+=p.value.byteLength;h.update(p.value);if(prefixLength<16){const count=Math.min(16-prefixLength,p.value.byteLength);Buffer.from(p.value.subarray(0,count)).copy(prefix,prefixLength);prefixLength+=count;}}}
  finally{reader.releaseLock();}
  return {size,sha256:h.digest("hex"),prefix:prefix.subarray(0,prefixLength)};
}

function verifyMimeSignatureBytes(b:Buffer,mimeType:string):void{
  const starts=(...v:number[])=>v.every((x,i)=>b[i]===x);
  const ok=(mimeType==="image/jpeg"&&starts(255,216,255))||
    (mimeType==="image/png"&&starts(137,80,78,71,13,10,26,10))||
    (mimeType==="image/webp"&&b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WEBP")||
    (mimeType==="application/pdf"&&b.subarray(0,5).toString()==="%PDF-")||
    (["video/mp4","video/quicktime","audio/mp4"].includes(mimeType)&&b.subarray(4,8).toString()==="ftyp")||
    (["video/webm","audio/webm"].includes(mimeType)&&starts(26,69,223,163))||
    (["audio/ogg","video/ogg"].includes(mimeType)&&b.subarray(0,4).toString()==="OggS")||
    (mimeType==="audio/wav"&&b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WAVE")||
    (mimeType==="audio/mpeg"&&(b.subarray(0,3).toString()==="ID3"||(b[0]===255&&(b[1]&224)===224)))||
    (mimeType==="application/msword"&&starts(208,207,17,224,161,177,26,225))||
    (mimeType==="application/vnd.openxmlformats-officedocument.wordprocessingml.document"&&starts(80,75,3,4));
  if(!ok)throw new Error("Uploaded object signature does not match declared MIME type");
}

/**
 * Completes a browser/device-to-object-store upload. The API does not trust
 * client-reported metadata: it checks the exact ticket binding, HEAD metadata,
 * then streams the object back once to independently verify its byte count,
 * SHA-256 and file signature before consuming the one-time ticket.
 */
/** Mark an abandoned direct upload expired and delete its object immediately.
 * If deletion fails, the scheduled expiry sweeper retries it safely. */
export async function abortDirectMediaUpload(input:{
  ticket:string; userId:number; routeKey:string; targetType:string; targetId:string; mimeType:string;
}):Promise<boolean>{
  const result=await pool.query(`UPDATE media_upload_tickets SET status='expired',expires_at=now()
    WHERE token_hash=$1 AND user_id=$2 AND route_key=$3 AND target_type=$4 AND target_id=$5 AND mime_type=$6
      AND status IN ('issued','uploaded') RETURNING storage_key`,
    [digestTicket(input.ticket),input.userId,input.routeKey,input.targetType,input.targetId,input.mimeType]);
  const row=result.rows[0] as {storage_key:string}|undefined;
  if(!row)return false;
  await removeStoredMedia(String(row.storage_key));
  await pool.query("DELETE FROM media_upload_tickets WHERE token_hash=$1 AND status='expired'",[digestTicket(input.ticket)]);
  return true;
}

function cloudCategoryForRoute(routeKey: string, targetType?: string): "video" | "lesson" | "assignment" | "exercise" | "study_group" | "message" | "document" | "other" {
  if (targetType === "study-group-cover") return "study_group";
  if (routeKey.startsWith("lessons.")) return "lesson";
  if (routeKey.startsWith("assignments.")) return "assignment";
  if (routeKey.startsWith("exercises.")) return "exercise";
  if (routeKey.startsWith("messages.")) return "message";
  if (routeKey.includes("teacher-documents") || routeKey === "qualifications.document") return "document";
  return "other";
}

export async function completeDirectMediaUpload(input:{
  ticket:string; userId:number; routeKey:string; targetType:string; targetId:string; mimeType:string;
}):Promise<{storageKey:string;size:number;sha256:string}>{
  if(!isObjectStorageConfigured())throw new Error("Object storage is not configured");
  const found=await pool.query(
    `SELECT storage_key,mime_type,max_bytes,expected_sha256,status,uploaded_size,uploaded_sha256 FROM media_upload_tickets
     WHERE token_hash=$1 AND user_id=$2 AND route_key=$3 AND target_type=$4 AND target_id=$5
       AND mime_type=$6 AND (status='consumed' OR (status IN ('issued','uploaded') AND expires_at>now())) LIMIT 1`,
    [digestTicket(input.ticket),input.userId,input.routeKey,input.targetType,input.targetId,input.mimeType],
  );
  const ticket=found.rows[0] as {storage_key:string;mime_type:string;max_bytes:number|string;expected_sha256:string|null;status:string;uploaded_size:number|string|null;uploaded_sha256:string|null}|undefined;
  if(!ticket)throw new Error("Upload ticket is invalid, expired or bound to another account/target");
  if(ticket.status==="consumed") {
    if(!ticket.uploaded_size||!ticket.uploaded_sha256)throw new Error("Consumed ticket is missing verified upload metadata");
    return {storageKey:String(ticket.storage_key),size:Number(ticket.uploaded_size),sha256:String(ticket.uploaded_sha256)};
  }
  const storageKey=String(ticket.storage_key);
  const maxBytes=Number(ticket.max_bytes);
  const metadata=await headObject(storageKey);
  if(!metadata)throw new Error("Uploaded object is not present in private object storage");
  const storedMime=String(metadata.mimeType||"").split(";")[0].trim().toLowerCase();
  if(metadata.size<=0||metadata.size!==maxBytes||metadata.size>MAX_UPLOAD_BYTES||storedMime!==input.mimeType.toLowerCase()){
    await removeStoredMedia(storageKey).catch(()=>undefined);
    await pool.query("UPDATE media_upload_tickets SET status='rejected' WHERE token_hash=$1 AND status='issued'",[digestTicket(input.ticket)]).catch(()=>undefined);
    throw new Error("Uploaded object size or MIME metadata does not match the authorized ticket");
  }
  const stored=await streamStoredMedia(storageKey);
  if(!stored||stored.status!==200)throw new Error("Uploaded object could not be read back for verification");
  const actual=await hashResponse(stored);
  if(actual.size!==metadata.size||(ticket.expected_sha256&&actual.sha256!==String(ticket.expected_sha256).trim().toLowerCase())){
    await removeStoredMedia(storageKey).catch(()=>undefined);
    await pool.query("UPDATE media_upload_tickets SET status='rejected' WHERE token_hash=$1 AND status='issued'",[digestTicket(input.ticket)]).catch(()=>undefined);
    throw new Error("Uploaded object byte count or SHA-256 checksum does not match the authorized ticket");
  }
  try{
    verifyMimeSignatureBytes(actual.prefix,input.mimeType);
  }catch(error){
    await removeStoredMedia(storageKey).catch(()=>undefined);
    await pool.query("UPDATE media_upload_tickets SET status='rejected' WHERE token_hash=$1 AND status='issued'",[digestTicket(input.ticket)]).catch(()=>undefined);
    throw error;
  }
  if(ticket.status==="uploaded") {
    // A still-valid presigned URL may have overwritten the object after the
    // first verification. Re-read it on every retry before quota consumption.
    if(actual.size!==Number(ticket.uploaded_size) || actual.sha256!==String(ticket.uploaded_sha256||"").trim().toLowerCase()) {
      await removeStoredMedia(storageKey).catch(()=>undefined);
      await pool.query("UPDATE media_upload_tickets SET status='rejected' WHERE token_hash=$1 AND status='uploaded'",[digestTicket(input.ticket)]).catch(()=>undefined);
      throw new Error("Uploaded object changed after its original verification");
    }
  } else {
    try {
      await markMediaUploadVerified({ticket:input.ticket,userId:input.userId,routeKey:input.routeKey,targetType:input.targetType,targetId:input.targetId,mimeType:input.mimeType,size:actual.size,sha256:actual.sha256});
    } catch(error) {
      // Another concurrent completion may have verified this exact ticket first.
      const retry=await pool.query(`SELECT status,uploaded_size,uploaded_sha256 FROM media_upload_tickets
        WHERE token_hash=$1 AND user_id=$2 AND route_key=$3 AND target_type=$4 AND target_id=$5 AND mime_type=$6 LIMIT 1`,
        [digestTicket(input.ticket),input.userId,input.routeKey,input.targetType,input.targetId,input.mimeType]);
      const row=retry.rows[0];
      if(!row || !["uploaded","consumed"].includes(String(row.status)) || Number(row.uploaded_size)!==actual.size || String(row.uploaded_sha256||"").trim().toLowerCase()!==actual.sha256) throw error;
    }
  }
  await registerExistingCloudMediaObject(storageKey,input.mimeType,actual.size,actual.sha256,{
    userId:Number(input.userId),
    category:cloudCategoryForRoute(input.routeKey,input.targetType),
    fileName:storageKey,
  });
  const consumed=await consumeMediaUploadTicket(input);
  return {storageKey:consumed.storageKey,size:consumed.size,sha256:consumed.sha256};
}

export async function persistTicketedMediaUpload(input:{
  localPath:string;storageKey:string;mimeType:string;
  binding:Omit<MediaUploadBinding,"storageKey"|"expectedSha256"|"mimeType">;
}):Promise<{storageKey:string;size:number;sha256:string;backend:"object-storage"|"database"}>{
  const file=await stat(input.localPath);
  if(!file.isFile()||file.size<=0||file.size>input.binding.maxBytes)throw new Error("Upload size outside authorized limit");
  await verifyMimeSignature(input.localPath,input.mimeType);
  const sha256=await hashFile(input.localPath);
  const ticket=await issueMediaUploadTicket({...input.binding,mimeType:input.mimeType,storageKey:input.storageKey,expectedSha256:sha256});
  try{
    const verified=await markMediaUploadVerified({ticket:ticket.ticket,userId:input.binding.userId,routeKey:input.binding.routeKey,
      targetType:input.binding.targetType,targetId:input.binding.targetId,mimeType:input.mimeType,size:file.size,sha256});
    const routeCategory = cloudCategoryForRoute(input.binding.routeKey,input.binding.targetType);
    const backend=await persistUploadedMedia(verified.storageKey,input.mimeType,input.localPath,{
      userId:Number(input.binding.userId),
      category:routeCategory,
      fileName:input.storageKey,
    });
    const stored=await streamStoredMedia(verified.storageKey);
    if(!stored||stored.status!==200)throw new Error("Stored object read-back failed");
    const actual=await hashResponse(stored);
    if(actual.size!==file.size||actual.sha256!==sha256)throw new Error("Stored object size/checksum mismatch");
    await consumeMediaUploadTicket({ticket:ticket.ticket,userId:input.binding.userId,routeKey:input.binding.routeKey,
      targetType:input.binding.targetType,targetId:input.binding.targetId,mimeType:input.mimeType});
    return {storageKey:verified.storageKey,size:actual.size,sha256:actual.sha256,backend};
  }catch(error){
    let removed=false;try{await removeStoredMedia(input.storageKey);removed=true;}catch{/* retry cleanup */}
    if(removed)await pool.query("DELETE FROM media_upload_tickets WHERE id=$1 AND status<>'consumed'",[ticket.ticketId]).catch(()=>undefined);
    else await pool.query("UPDATE media_upload_tickets SET status='expired',expires_at=now() WHERE id=$1 AND status<>'consumed'",[ticket.ticketId]).catch(()=>undefined);
    throw error;
  }
}

/**
 * Removes abandoned API-local staging files left behind if a process exits
 * before a ticket can be issued or after a durable copy has completed.
 * Only UUID-named regular files older than the grace window are considered;
 * active, unexpired tickets are never touched.
 */
export async function cleanupOrphanedMediaStagingFiles(
  graceMs = 24 * 60 * 60 * 1000,
  limit = 200,
): Promise<{ scanned: number; deleted: number; failed: number }> {
  const safeGrace = Math.max(0, Math.min(graceMs, 30 * 24 * 60 * 60 * 1000));
  const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 1000);
  let entries: Dirent[];
  try {
    entries = await readdir(getMediaDirectory(), { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { scanned: 0, deleted: 0, failed: 0 };
    throw error;
  }
  const cutoff = Date.now() - safeGrace;
  let scanned = 0;
  let deleted = 0;
  let failed = 0;
  for (const entry of entries) {
    if (scanned >= safeLimit) break;
    if (!entry.isFile() || !/^[a-f0-9-]{36}$/i.test(entry.name)) continue;
    const filePath = path.join(getMediaDirectory(), entry.name);
    let fileStats;
    try { fileStats = await stat(filePath); } catch { continue; }
    if (!fileStats.isFile() || fileStats.mtimeMs > cutoff) continue;
    scanned += 1;
    const active = await pool.query(
      "SELECT 1 FROM media_upload_tickets WHERE storage_key=$1 AND status IN ('issued','uploaded') AND expires_at>now() LIMIT 1",
      [entry.name],
    );
    if (active.rows.length) continue;
    try {
      await unlink(filePath);
      deleted += 1;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") failed += 1;
    }
  }
  return { scanned, deleted, failed };
}

type ConsumedMediaTicket = { id: string; storage_key: string; route_key: string; target_type: string; target_id: string };

async function isTicketedMediaReferenced(ticket: ConsumedMediaTicket): Promise<boolean> {
  const key = `%${ticket.storage_key}%`;
  switch (ticket.route_key) {
    case "lessons.media":
      if (ticket.target_type === "study-group-cover") {
        const result = await pool.query("SELECT 1 FROM public.study_groups WHERE id=$1 AND cover_image_url LIKE $2 LIMIT 1", [Number(ticket.target_id), key]);
        return result.rows.length > 0;
      }
      return (await pool.query("SELECT 1 FROM public.lessons WHERE media_url LIKE $1 OR content LIKE $1 LIMIT 1", [key])).rows.length > 0;
    case "assignments.material":
      return (await pool.query("SELECT 1 FROM public.assignments WHERE attachment_url LIKE $1 LIMIT 1", [key])).rows.length > 0;
    case "assignments.submission-material":
      return (await pool.query("SELECT 1 FROM public.assignment_submissions WHERE file_url LIKE $1 OR content LIKE $1 LIMIT 1", [key])).rows.length > 0;
    case "exercises.question-media":
      return (await pool.query("SELECT 1 FROM public.exercise_questions WHERE config::text LIKE $1 LIMIT 1", [key])).rows.length > 0;
    case "exercises.answer-media":
      return (await pool.query("SELECT 1 FROM public.exercise_answers WHERE media_reference LIKE $1 OR draw_data::text LIKE $1 LIMIT 1", [key])).rows.length > 0;
    case "handRaises.raise-hand.with-media":
      return (await pool.query("SELECT 1 FROM public.hand_raises WHERE media_url LIKE $1 LIMIT 1", [key])).rows.length > 0;
    case "messages.media":
      return (await pool.query("SELECT 1 FROM public.messages WHERE media_url LIKE $1 LIMIT 1", [key])).rows.length > 0;
    case "users.me.avatar":
      return (await pool.query("SELECT 1 FROM public.users WHERE avatar_url LIKE $1 LIMIT 1", [key])).rows.length > 0;
    case "users.me.cover": {
      const exists = await pool.query("SELECT to_regclass('public.user_profile_covers') AS table_name");
      if (!exists.rows[0]?.table_name) return false;
      return (await pool.query("SELECT 1 FROM public.user_profile_covers WHERE media_url LIKE $1 LIMIT 1", [key])).rows.length > 0;
    }
    case "users.me.teacher-documents":
    case "qualifications.document":
      return (await pool.query("SELECT 1 FROM public.teacher_documents WHERE storage_key=$1 LIMIT 1", [ticket.storage_key])).rows.length > 0;
    default:
      // Unknown route bindings are retained rather than risking deletion of a
      // resource this cleanup worker does not understand.
      return true;
  }
}

/**
 * Consumed uploads may be intentionally staged by offline drafts. Retain them
 * for 90 days; after that, delete only objects that have no live database
 * reference. Ticket rows remain as rejected audit records after cleanup.
 */
export async function cleanupUnreferencedConsumedMedia(
  limit = 200,
  retentionDays = 90,
): Promise<{ scanned: number; deleted: number; failed: number }> {
  const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 1000);
  const safeRetention = Math.min(Math.max(Math.floor(retentionDays), 30), 365);
  const candidates = await pool.query(
    "SELECT id, storage_key, route_key, target_type, target_id FROM public.media_upload_tickets WHERE status='consumed' AND consumed_at < now() - ($2::text || ' days')::interval ORDER BY consumed_at ASC LIMIT $1",
    [safeLimit, String(safeRetention)],
  );
  let deleted = 0;
  let failed = 0;
  for (const ticket of candidates.rows as ConsumedMediaTicket[]) {
    try {
      if (await isTicketedMediaReferenced(ticket)) continue;
      await removeStoredMedia(ticket.storage_key);
      await pool.query("UPDATE public.media_upload_tickets SET status='rejected' WHERE id=$1 AND status='consumed'", [ticket.id]);
      deleted += 1;
    } catch {
      failed += 1;
    }
  }
  return { scanned: candidates.rows.length, deleted, failed };
}

export async function cleanupExpiredMediaUploads(limit=200):Promise<{scanned:number;deleted:number;failed:number}>{
  const n=Math.min(Math.max(Math.floor(limit),1),1000);
  await pool.query("UPDATE media_upload_tickets SET status='expired' WHERE status IN ('issued','uploaded') AND expires_at<=now()");
  const r=await pool.query("SELECT id,storage_key FROM media_upload_tickets WHERE status='expired' ORDER BY expires_at LIMIT $1",[n]);
  let deleted=0,failed=0;
  for(const row of r.rows as Array<{id:string;storage_key:string}>){
    try{await removeStoredMedia(String(row.storage_key));await pool.query("DELETE FROM media_upload_tickets WHERE id=$1 AND status='expired'",[row.id]);deleted++;}
    catch{failed++;}
  }
  const [staging, unreferenced] = await Promise.all([
    cleanupOrphanedMediaStagingFiles(24 * 60 * 60 * 1000, n),
    cleanupUnreferencedConsumedMedia(n, 90),
  ]);
  return {
    scanned: r.rows.length + staging.scanned + unreferenced.scanned,
    deleted: deleted + staging.deleted + unreferenced.deleted,
    failed: failed + staging.failed + unreferenced.failed,
  };
}
