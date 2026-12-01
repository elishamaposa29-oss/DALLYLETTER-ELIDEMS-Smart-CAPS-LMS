import { useEffect, useState } from "react";

type SyncMessage = { type?: string; ok?: boolean; total?: number; synced?: number; failed?: number; pending?: number; status?: string; message?: string; reason?: string; progress?: { completed?: number; total?: number } };

export function OfflineSyncBanner() {
  const [message, setMessage] = useState("");
  const [attention, setAttention] = useState(false);

  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    let lastCompletionKey = "";
    let lastCompletionAt = 0;
    const show = (text: string, needsAttention = false, autoHide = false) => {
      setMessage(text);
      setAttention(needsAttention);
      if (hideTimer) clearTimeout(hideTimer);
      if (autoHide) hideTimer = setTimeout(() => setMessage(""), 7000);
    };
    const onOffline = () => show("You're offline. New work is saved on this device and will sync when connection returns.");
    const onOnline = () => show("Connection restored. Checking saved work…");
    const onSync = (event: Event) => {
      const data = (event as CustomEvent<SyncMessage>).detail || {};
      switch (data.type) {
        case "DALLYLETTER_OFFLINE_SYNC_STARTED":
          if (Number(data.total || 0) > 0) show("Synchronising " + data.total + " saved submission(s)…");
          break;
        case "DALLYLETTER_OFFLINE_SUBMISSION_PROGRESS":
          show("Submitting saved work… " + ((data.progress?.completed || 0) + 1) + "/" + (data.progress?.total || 1));
          break;
        case "DALLYLETTER_OFFLINE_SUBMISSION_NEEDS_ATTENTION":
          show("A saved submission needs your review: " + (data.message || data.reason || "Please open your work and check it."), true);
          break;
        case "DALLYLETTER_OFFLINE_SUBMISSION_RESULT":
          if (data.ok === false) show("Sync could not finish yet. Your saved work is retained for retry.", false);
          break;
        case "DALLYLETTER_OFFLINE_SYNC_COMPLETED": {
          const synced = Number(data.synced || 0);
          const failed = Number(data.failed || 0);
          const pending = Number(data.pending || 0);
          // Empty background sync cycles are normal; they are not user-facing events.
          if (synced === 0 && failed === 0 && pending === 0) break;
          const completionKey = String(synced) + ":" + String(failed) + ":" + String(pending);
          const now = Date.now();
          // Avoid repeatedly showing the same result when the browser retries a sync event.
          if (completionKey === lastCompletionKey && now - lastCompletionAt < 30_000) break;
          lastCompletionKey = completionKey;
          lastCompletionAt = now;
          show(synced + " submission(s) confirmed by the server; " + pending + " still saved on this device.", failed > 0, true);
          break;
        }
      }
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    window.addEventListener("dallyletter:offline-sync", onSync);
    if (!navigator.onLine) onOffline();
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("dallyletter:offline-sync", onSync);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, []);

  if (!message) return null;
  return <div role="status" aria-live="polite" className={"fixed bottom-4 left-4 right-4 z-[100] mx-auto max-w-xl rounded-xl border px-4 py-3 text-sm shadow-lg " + (attention ? "border-amber-500 bg-amber-50 text-amber-950" : "border-slate-300 bg-slate-900 text-white")}>
    {message}
  </div>;
}
