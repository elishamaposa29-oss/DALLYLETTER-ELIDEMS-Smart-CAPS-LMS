import { createHash, createHmac } from "node:crypto";
import { createReadStream } from "node:fs";

export interface MediaObjectStorageProvider {
  readonly name: string;
  readonly supportsByteRanges: boolean;
  readonly supportsStreamingUpload: boolean;
  put(storageKey: string, mimeType: string, localPath: string): Promise<void>;
  get(storageKey: string, range?: string): Promise<Response | null>;
  delete(storageKey: string): Promise<void>;
}

export const s3CompatibleMediaProvider = {
  name: "s3-compatible",
  supportsByteRanges: true,
  supportsStreamingUpload: true,
  put: putObject,
  get: getObject,
  delete: deleteObject,
} satisfies MediaObjectStorageProvider;

type StorageConfig = {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
};

type ConfiguredProvider = StorageConfig & { name: "r2" | "s3-compatible" };

function providerConfig(name: ConfiguredProvider["name"], prefix: "MEDIA_R2" | "MEDIA_S3"): ConfiguredProvider | null {
  const endpoint = process.env[prefix + "_ENDPOINT"]?.trim();
  const bucket = process.env[prefix + "_BUCKET"]?.trim();
  const accessKeyId = process.env[prefix + "_ACCESS_KEY_ID"]?.trim();
  const secretAccessKey = process.env[prefix + "_SECRET_ACCESS_KEY"]?.trim();
  // Treat partial credentials as absent; never attempt a request with incomplete configuration.
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) return null;
  let parsed: URL;
  try { parsed = new URL(endpoint); } catch { return null; }
  if ((parsed.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && parsed.protocol === "http:")) ||
      parsed.username || parsed.password || parsed.search || parsed.hash) return null;
  return {
    name, endpoint: endpoint.replace(/\/$/, ""), bucket, accessKeyId, secretAccessKey,
    region: process.env[prefix + "_REGION"]?.trim() || "auto",
  };
}

function configuredProviders(): ConfiguredProvider[] {
  const r2 = providerConfig("r2", "MEDIA_R2");
  const s3 = providerConfig("s3-compatible", "MEDIA_S3");
  const available = [r2, s3].filter((value): value is ConfiguredProvider => value !== null);
  // During a provider migration, operators can pin every backend that may still
  // own legacy objects. Missing pinned credentials fail closed instead of
  // silently making those objects unreachable after a preference switch.
  const required = (process.env.MEDIA_STORAGE_REQUIRED_PROVIDERS || "")
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean)
    .map(value => value === "s3" ? "s3-compatible" : value);
  const invalidRequired = required.filter(value => value !== "r2" && value !== "s3-compatible");
  if (invalidRequired.length) throw new Error("MEDIA_STORAGE_REQUIRED_PROVIDERS contains an unsupported provider");
  const missingRequired = required.filter(value => !available.some(provider => provider.name === value));
  if (missingRequired.length) {
    throw new Error("MEDIA_STORAGE_MIGRATION_BLOCKED: required provider credentials are missing for " +
      missingRequired.join(", ") + ". Keep legacy provider credentials until every existing object has been migrated and verified.");
  }
  const preferred = process.env.MEDIA_STORAGE_PROVIDER?.trim().toLowerCase();
  return preferred === "s3" || preferred === "s3-compatible"
    ? [...available.filter(p => p.name === "s3-compatible"), ...available.filter(p => p.name === "r2")]
    : [...available.filter(p => p.name === "r2"), ...available.filter(p => p.name === "s3-compatible")];
}

function config(): StorageConfig | null { return configuredProviders()[0] ?? null; }

export function getConfiguredObjectStorageProviders(): string[] {
  return configuredProviders().map(provider => provider.name);
}

export function isObjectStorageConfigured(): boolean { return configuredProviders().length > 0; }

/** Signed reads stay opt-in until private delivery and CORS are verified for configured providers. */
export function isPrivateObjectDeliveryEnabled(): boolean {
  return isObjectStorageConfigured() &&
    (process.env.MEDIA_SIGNED_READS_ENABLED === "true" || process.env.MEDIA_S3_SIGNED_READS_ENABLED === "true");
}

function sha256(value: Buffer | string): string {
  return createHash("sha256").update(value).digest("hex");
}

function hmac(key: Buffer | string, value: string): Buffer {
  return createHmac("sha256", key).update(value).digest();
}

function encodePath(value: string): string {
  return value.split("/").map(segment => encodeURIComponent(segment)).join("/");
}

function objectUrl(cfg: StorageConfig, key: string): URL {
  const url = new URL(cfg.endpoint);
  url.pathname = url.pathname.replace(/\/$/, "") + "/" + encodePath(cfg.bucket) + "/" + encodePath(key);
  return url;
}

function signRequest(
  cfg: StorageConfig,
  method: string,
  key: string,
  extraHeaders: Record<string, string> = {},
  payloadHash = "UNSIGNED-PAYLOAD",
): { url: URL; headers: Record<string, string> } {
  const url = objectUrl(cfg, key);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const shortDate = amzDate.slice(0, 8);
  const host = url.host;

  const headers: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    ...extraHeaders,
  };
  const canonicalHeaders = Object.entries(headers)
    .map(([name, value]) => [name.toLowerCase(), value.trim().replace(/\s+/g, " ")] as const)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => name + ":" + value + "\n")
    .join("");
  const signedHeaders = Object.keys(headers).map(name => name.toLowerCase()).sort().join(";");
  const canonicalRequest = [
    method,
    url.pathname || "/",
    url.search ? url.search.slice(1) : "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const scope = shortDate + "/" + cfg.region + "/s3/aws4_request";
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest)].join("\n");
  const kDate = hmac("AWS4" + cfg.secretAccessKey, shortDate);
  const kRegion = hmac(kDate, cfg.region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return {
    url,
    headers: {
      ...headers,
      Authorization: "AWS4-HMAC-SHA256 " +
        `Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

async function sha256File(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest("hex");
}

export async function putObject(storageKey: string, mimeType: string, localPath: string): Promise<void> {
  const providers = configuredProviders();
  if (!providers.length) return;
  const payloadHash = await sha256File(localPath);
  const failures: string[] = [];
  for (const cfg of providers) {
    try {
      const signed = signRequest(cfg, "PUT", `media/${storageKey}`, { "content-type": mimeType }, payloadHash);
      const response = await fetch(signed.url, {
        method: "PUT", headers: signed.headers, body: createReadStream(localPath), duplex: "half",
      } as RequestInit & { duplex: "half" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return;
    } catch (error) {
      failures.push(cfg.name + ": " + (error instanceof Error ? error.message : "provider failure"));
    }
  }
  throw new Error("MEDIA_STORAGE_PROVIDERS_UNAVAILABLE: " + failures.join("; "));
}

export async function getObject(storageKey: string, range?: string): Promise<Response | null> {
  let lastError: unknown = null;
  for (const cfg of configuredProviders()) {
    try {
      const signed = signRequest(cfg, "GET", `media/${storageKey}`, range ? { range } : {});
      const response = await fetch(signed.url, { method: "GET", headers: signed.headers });
      if (response.status === 404) continue;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response;
    } catch (error) { lastError = error; }
  }
  if (lastError) throw new Error("MEDIA_STORAGE_PROVIDERS_UNAVAILABLE: " + (lastError instanceof Error ? lastError.message : "provider failure"));
  return null;
}

export async function headObject(storageKey: string): Promise<{ size: number; mimeType: string | null } | null> {
  let lastError: unknown = null;
  for (const cfg of configuredProviders()) {
    try {
      const signed = signRequest(cfg, "HEAD", `media/${storageKey}`);
      const response = await fetch(signed.url, { method: "HEAD", headers: signed.headers });
      if (response.status === 404) continue;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const rawSize = response.headers.get("content-length");
      const size = rawSize && /^\d+$/.test(rawSize) ? Number(rawSize) : NaN;
      if (!Number.isSafeInteger(size) || size < 0) throw new Error("Object storage returned invalid content length");
      return { size, mimeType: response.headers.get("content-type") };
    } catch (error) { lastError = error; }
  }
  if (lastError) throw new Error("MEDIA_STORAGE_PROVIDERS_UNAVAILABLE: " + (lastError instanceof Error ? lastError.message : "provider failure"));
  return null;
}

export async function deleteObject(storageKey: string): Promise<void> {
  const failures: string[] = [];
  // Attempt every configured backend; failed cleanup remains retryable and must not release quota.
  for (const cfg of configuredProviders()) {
    try {
      const signed = signRequest(cfg, "DELETE", `media/${storageKey}`, {}, sha256(""));
      const response = await fetch(signed.url, { method: "DELETE", headers: signed.headers });
      if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      failures.push(cfg.name + ": " + (error instanceof Error ? error.message : "provider failure"));
    }
  }
  if (failures.length) throw new Error("MEDIA_STORAGE_DELETE_INCOMPLETE: " + failures.join("; "));
}


export interface PresignedMediaRequest {
  url: string;
  method: "PUT" | "GET";
  headers: Record<string, string>;
  expiresAt: number;
}

function presignObject(
  cfg: StorageConfig,
  method: "PUT" | "GET",
  key: string,
  expiresInSeconds: number,
  contentType?: string,
): PresignedMediaRequest {
  if (!Number.isInteger(expiresInSeconds) || expiresInSeconds < 1 || expiresInSeconds > 900) {
    throw new Error("Presigned media URL expiry must be between 1 and 900 seconds");
  }
  const url = objectUrl(cfg, key);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const shortDate = amzDate.slice(0, 8);
  const scope = shortDate + "/" + cfg.region + "/s3/aws4_request";
  const signedHeaders = contentType && method === "PUT" ? "content-type;host" : "host";
  const query: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": cfg.accessKeyId + "/" + scope,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expiresInSeconds),
    "X-Amz-SignedHeaders": signedHeaders,
  };
  const canonicalQuery = Object.entries(query)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(v))
    .join("&");
  const canonicalHeaders = contentType && method === "PUT"
    ? "content-type:" + contentType.trim().replace(/\s+/g, " ") + "\nhost:" + url.host + "\n"
    : "host:" + url.host + "\n";
  const canonicalRequest = [method, url.pathname || "/", canonicalQuery, canonicalHeaders, signedHeaders, "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest)].join("\n");
  const kDate = hmac("AWS4" + cfg.secretAccessKey, shortDate);
  const kRegion = hmac(kDate, cfg.region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  url.search = canonicalQuery + "&X-Amz-Signature=" + signature;
  return {
    url: url.toString(),
    method,
    headers: contentType && method === "PUT" ? { "Content-Type": contentType } : {},
    expiresAt: Math.floor(now.getTime() / 1000) + expiresInSeconds,
  };
}

export function createPresignedMediaUpload(storageKey: string, mimeType: string, expiresInSeconds = 300): PresignedMediaRequest {
  const cfg = config();
  if (!cfg) throw new Error("S3-compatible media storage is not configured");
  return presignObject(cfg, "PUT", "media/" + storageKey, expiresInSeconds, mimeType);
}

export function createPresignedMediaUploadCandidates(
  storageKey: string,
  mimeType: string,
  expiresInSeconds = 300,
): Array<PresignedMediaRequest & { provider: "r2" | "s3-compatible" }> {
  return configuredProviders().map(provider => ({
    ...presignObject(provider, "PUT", "media/" + storageKey, expiresInSeconds, mimeType),
    provider: provider.name,
  }));
}

export function createPresignedPrivateMediaRead(storageKey: string, expiresInSeconds = 120): PresignedMediaRequest {
  const cfg = config();
  if (!cfg) throw new Error("S3-compatible media storage is not configured");
  if (!/^[a-f0-9-]{36}$/i.test(storageKey)) throw new Error("Invalid private media key");
  const edgeBase = process.env.MEDIA_EDGE_BASE_URL?.trim();
  const edgeSecret = process.env.MEDIA_EDGE_SIGNING_SECRET;
  if (edgeBase && edgeSecret) {
    if (!Number.isInteger(expiresInSeconds) || expiresInSeconds < 1 || expiresInSeconds > 300) {
      throw new Error("Private edge URL expiry must be between 1 and 300 seconds");
    }
    const base = new URL(edgeBase);
    if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) {
      throw new Error("Private media edge URL must be a clean HTTPS origin or base path");
    }
    const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const signature = createHmac("sha256", edgeSecret)
      .update(storageKey + "\n" + String(expiresAt), "utf8")
      .digest("hex");
    const url = new URL("/media/" + storageKey, base);
    url.searchParams.set("expires", String(expiresAt));
    url.searchParams.set("sig", signature);
    return { url: url.toString(), method: "GET", headers: {}, expiresAt };
  }
  return presignObject(cfg, "GET", "media/" + storageKey, Math.min(expiresInSeconds, 900));
}
