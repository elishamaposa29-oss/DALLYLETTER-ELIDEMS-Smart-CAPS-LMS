import { useEffect, useState } from "react";

type SyncMessage = {
  type?: string;
  id?: string;
  total?: number;
  synced?: number;
  failed?: number;
  pending?: number;
  message?: string;
  reason?: string;
};

export function OfflineSyncBanner() {
  const [message, setMessage] = useState("");
  const [attention, setAttention] = useState(false);

  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    let noticeShown = false;

    // One notice per mounted app session. Queue/progress/completion events from
    // the same replay cycle must not repeatedly interrupt the learner.
    const showOnce = (text: string, needsAttention = false) => {
      if (noticeShown) {
        // A review-required result is important; upgrade the existing notice
        // without creating another toast or restarting its timer.
        if (needsAttention) {
          setMessage(text);
          setAttention(true);
        }
        return;
      }
      noticeShown = true;
      setMessage(text);
      setAttention(needsAttention);
      hideTimer = setTimeout(() => setMessage(""), 7000);
    };

    const onSync = (event: Event) => {
      const data = (event as CustomEvent<SyncMessage>).detail || {};
      switch (data.type) {
        case "DALLYLETTER_OFFLINE_SUBMISSION_QUEUED":
          showOnce("Submission saved on this device. It will be sent when connection returns.");
          break;
        case "DALLYLETTER_OFFLINE_SYNC_STARTED":
          if (Number(data.total || 0) > 0) {
            showOnce("Submitting " + data.total + " saved submission(s)…");
          }
          break;
        case "DALLYLETTER_OFFLINE_SUBMISSION_PROGRESS":
          showOnce("Submitting saved work…");
          break;
        case "DALLYLETTER_OFFLINE_SUBMISSION_NEEDS_ATTENTION":
          showOnce(
            "A saved submission needs your review: " +
              (data.message || data.reason || "Please open your work and check it."),
            true,
          );
          break;
        // Empty syncs, generic connectivity changes, per-item results and
        // completion summaries are deliberately silent to avoid repeat noise.
      }
    };

    window.addEventListener("dallyletter:offline-sync", onSync);
    return () => {
      window.removeEventListener("dallyletter:offline-sync", onSync);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, []);

  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        "fixed bottom-4 left-4 right-4 z-[100] mx-auto max-w-xl rounded-xl border px-4 py-3 text-sm shadow-lg " +
        (attention
          ? "border-amber-500 bg-amber-50 text-amber-950"
          : "border-slate-300 bg-slate-900 text-white")
      }
    >
      {message}
    </div>
  );
}
