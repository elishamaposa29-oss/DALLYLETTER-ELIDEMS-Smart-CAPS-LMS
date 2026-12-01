import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  enqueueSubmission as enqueue,
  listQueuedSubmissions as list,
  removeQueuedSubmission as remove,
  updateQueuedSubmission as update,
  markQueuedSubmissionNeedsAttention as markNeedsAttention,
  type QueuedSubmission,
} from "./QueuedSubmissionStoreCore";

export type { QueuedSubmission } from "./QueuedSubmissionStoreCore";

export const listQueuedSubmissions = (userId: number) => list(AsyncStorage, userId);
export const enqueueSubmission = (item: Omit<QueuedSubmission, "id" | "idempotencyKey" | "createdAt" | "attempts"> & { idempotencyKey?: string }) => enqueue(AsyncStorage, item);
export const removeQueuedSubmission = (userId: number, id: string) => remove(AsyncStorage, userId, id);
export const updateQueuedSubmission = (userId: number, id: string, error: string, metadata?: { status?: QueuedSubmission["status"]; lastStatus?: number; lastRequestId?: string | null; nextAttemptAt?: number; serverResult?: unknown }) => update(AsyncStorage, userId, id, error, metadata);
export const markQueuedSubmissionNeedsAttention = (userId: number, id: string, message: string) => markNeedsAttention(AsyncStorage, userId, id, message);
