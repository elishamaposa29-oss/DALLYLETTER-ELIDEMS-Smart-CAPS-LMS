export type QueuedSubmission = {
  id: string;
  /** Stable across every retry of this logical submission. */
  idempotencyKey: string;
  userId: number;
  kind: "assignment" | "exercise" | "poll" | "message";
  targetId: number;
  path: string;
  body: string;
  createdAt: string;
  attempts: number;
  lastError?: string;
  needsAttention?: boolean;
  status?: "queued" | "syncing" | "retry_wait" | "needs_attention";
  lastStatus?: number;
  lastRequestId?: string | null;
  nextAttemptAt?: number;
  acknowledgedAt?: number;
  serverResult?: unknown;
};

export interface QueueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const queueKey = (userId: number) => `dallyletter_pending_submissions_v1_user_${userId}`;
export const MAX_QUEUED_SUBMISSION_AGE_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_PENDING_SUBMISSIONS = 100;
const MAX_PENDING_BYTES = 5 * 1024 * 1024;

export function isQueuedSubmissionExpired(item: Pick<QueuedSubmission, "createdAt">, now = Date.now()): boolean {
  const createdAt = Date.parse(item.createdAt);
  return !Number.isFinite(createdAt) || now - createdAt > MAX_QUEUED_SUBMISSION_AGE_MS;
}

export async function markQueuedSubmissionNeedsAttention(storage: QueueStorage, userId: number, id: string, message: string): Promise<QueuedSubmission[]> {
  const rows = (await listQueuedSubmissions(storage, userId)).map(item =>
    item.id === id ? { ...item, needsAttention: true, status: "needs_attention" as const, lastError: message.slice(0, 300) } : item
  );
  await storage.setItem(queueKey(userId), JSON.stringify(rows));
  return rows;
}

export function createSubmissionIdempotencyKey(): string {
  // Works in React Native runtimes without requiring a crypto polyfill.
  return `dl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export async function listQueuedSubmissions(storage: QueueStorage, userId: number): Promise<QueuedSubmission[]> {
  try {
    const raw = await storage.getItem(queueKey(userId));
    const rows = raw ? JSON.parse(raw) : [];
    return Array.isArray(rows) ? rows.filter((x: any) => x && x.userId === userId && typeof x.id === "string").map((x: any) => ({ ...x, idempotencyKey: typeof x.idempotencyKey === "string" && x.idempotencyKey ? x.idempotencyKey : x.id })) : [];
  } catch {
    return [];
  }
}

export async function enqueueSubmission(storage: QueueStorage, item: Omit<QueuedSubmission, "id" | "idempotencyKey" | "createdAt" | "attempts"> & { idempotencyKey?: string }): Promise<QueuedSubmission[]> {
  const current = await listQueuedSubmissions(storage, item.userId);
  // Identical payloads are retries of the same operation. A changed payload is
  // a new learner attempt and must never overwrite work already waiting to sync.
  const duplicate = current.find((x) => x.kind === item.kind && x.targetId === item.targetId && x.path === item.path && x.body === item.body);
  if (duplicate) return current;
  const idempotencyKey = item.idempotencyKey || createSubmissionIdempotencyKey();
  const id = idempotencyKey;
  const next: QueuedSubmission = { ...item, id, idempotencyKey, createdAt: new Date().toISOString(), attempts: 0, status: "queued" };
  const rows = [...current, next].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const serialized = JSON.stringify(rows);
  if (rows.length > MAX_PENDING_SUBMISSIONS || new TextEncoder().encode(serialized).byteLength > MAX_PENDING_BYTES) throw new Error("Offline submission storage is full. Reconnect and sync pending work before adding more.");
  await storage.setItem(queueKey(item.userId), serialized);
  return rows;
}

export async function removeQueuedSubmission(storage: QueueStorage, userId: number, id: string): Promise<QueuedSubmission[]> {
  const rows = (await listQueuedSubmissions(storage, userId)).filter((x) => x.id !== id);
  await storage.setItem(queueKey(userId), JSON.stringify(rows));
  return rows;
}

export async function updateQueuedSubmission(storage: QueueStorage, userId: number, id: string, error: string, metadata: { status?: QueuedSubmission["status"]; lastStatus?: number; lastRequestId?: string | null; nextAttemptAt?: number; serverResult?: unknown } = {}): Promise<QueuedSubmission[]> {
  const rows = (await listQueuedSubmissions(storage, userId)).map((x) =>
    x.id === id ? { ...x, attempts: x.attempts + 1, lastError: error.slice(0, 300), status: metadata.status || "retry_wait", lastStatus: metadata.lastStatus, lastRequestId: metadata.lastRequestId, nextAttemptAt: metadata.nextAttemptAt, serverResult: metadata.serverResult } : x
  );
  await storage.setItem(queueKey(userId), JSON.stringify(rows));
  return rows;
}
