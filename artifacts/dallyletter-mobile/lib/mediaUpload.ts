import { getApiUrl } from "@workspace/api-client-react";
import * as FileSystem from "expo-file-system/legacy";

type UploadTarget = { provider?: string; url: string; method: "PUT"; headers: Record<string, string> };
type DirectTicket = { ticket: string; uploadUrl: string; method: "PUT"; headers: Record<string, string>; uploadTargets?: UploadTarget[] };

async function uploadTicketTargets(ticket: DirectTicket, uri: string): Promise<void> {
  const targets = ticket.uploadTargets?.length ? ticket.uploadTargets : [{ url: ticket.uploadUrl, method: ticket.method, headers: ticket.headers }];
  let lastError: unknown;
  for (const target of targets) {
    try {
      const stored = await FileSystem.uploadAsync(target.url, uri, { httpMethod: "PUT", uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT, headers: target.headers || {} });
      if (stored.status >= 200 && stored.status < 300) return;
      throw new Error("Object storage upload failed (HTTP " + stored.status + ").");
    } catch (error) { lastError = error; }
  }
  throw lastError instanceof Error ? lastError : new Error("All configured object-storage providers rejected the upload.");
}

/** Native file-URI upload helper with route-bound tickets and multipart fallback. */
export async function uploadRouteMedia(
  uri: string,
  fileName: string,
  mimeType: string,
  token: string | null,
  endpoint: string,
  fields: Record<string, string> = {},
): Promise<any> {
  const auth: Record<string, string> = token ? { Authorization: "Bearer " + token } : {};
  const routeUrl = (suffix: string) => {
    const queryAt = endpoint.indexOf("?");
    const base = queryAt < 0 ? endpoint : endpoint.slice(0, queryAt);
    const query = queryAt < 0 ? "" : endpoint.slice(queryAt);
    return (base.endsWith("/") ? base.slice(0, -1) : base) + suffix + query;
  };
  const fallback = async () => {
    const form = new FormData();
    form.append("file", { uri, name: fileName, type: mimeType } as any);
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    const response = await fetch(getApiUrl(endpoint), { method: "POST", headers: auth, body: form });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload?.error || "Media upload failed (" + response.status + ").");
    return payload;
  };

  // Read only file metadata here. Sending the native URI with Expo's binary
  // uploader avoids loading an entire video/document into a JavaScript Blob.
  const info = await FileSystem.getInfoAsync(uri).catch(() => null);
  if (!info?.exists || !("size" in info) || !Number.isSafeInteger(Number(info.size)) || Number(info.size) <= 0) {
    return fallback();
  }
  const size = Number(info.size);

  let ticket: DirectTicket | null = null;
  try {
    const issued = await fetch(getApiUrl(routeUrl("/direct-upload-ticket")), {
      method: "POST", headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, mimeType, size, fileName }),
    });
    if (issued.status === 400 || issued.status === 401 || issued.status === 403) {
      const error = await issued.json().catch(() => ({}));
      throw new Error("AUTHORIZATION: " + (error?.error || "You are not authorized to upload this media."));
    }
    if (!issued.ok) return fallback();
    ticket = await issued.json() as DirectTicket;
    if (!ticket.ticket || !ticket.uploadUrl || ticket.method !== "PUT") return fallback();
    await uploadTicketTargets(ticket, uri);
    const completed = await fetch(getApiUrl(routeUrl("/direct-upload-complete")), {
      method: "POST", headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, ticket: ticket.ticket, mimeType, fileName }),
    });
    if (completed.status === 401 || completed.status === 403) {
      const error = await completed.json().catch(() => ({}));
      throw new Error("AUTHORIZATION: " + (error?.error || "You are not authorized to complete this upload."));
    }
    if (!completed.ok) throw new Error("Direct upload verification failed.");
    return await completed.json();
  } catch (error) {
    if (ticket) await fetch(getApiUrl(routeUrl("/direct-upload-abort")), {
      method: "POST", headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, ticket: ticket.ticket, mimeType, fileName }),
    }).catch(() => undefined);
    if (error instanceof Error && /^AUTHORIZATION:/i.test(error.message)) throw error;
    return fallback();
  }
}
