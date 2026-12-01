import { getApiUrl } from "@workspace/api-client-react";
import { useState, useEffect, useRef } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { deleteOfflineDraft, listOfflineDrafts, saveOfflineDraft } from "@/lib/offline-drafts";
import { AuthenticatedMedia } from "@/components/AuthenticatedMedia";
import UserProfileLink from "@/components/UserProfileLink";
import { Loader2, ClipboardList, Play, CheckCircle, XCircle, Trophy, Clock, ChevronRight, ChevronLeft, BarChart3, Shield, Zap } from "lucide-react";

interface Poll { id: number; title: string; grade: string | null; subject: string | null; mode: string; status: string; timerSeconds: number | null; type: string; }
interface PollOption { id: number; text: string; isCorrect?: boolean; }
interface PollQuestion { id: number; question: string; difficulty: string; explanation: string | null; imageUrl?: string | null; options: PollOption[]; }
interface PollDetail extends Poll { questions: PollQuestion[]; }
interface SubmitResult { score: number; totalQuestions: number; percentage: number; feedback: { questionId: number; question: string; explanation: string | null; correctText: string | null; submittedOptionId: number | null; isCorrect: boolean; correctionNote?: string | null; }[]; }
interface LeaderEntry { studentName: string; studentId?: number | null; avatarUrl?: string | null; score: number; totalQuestions: number; }

type Screen = "list" | "quiz" | "results" | "leaderboard";

export default function StudentPolls() {
  const { toast } = useToast();
  const { user } = useAuth();
  const previewOnly = user?.role !== "student";
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [screen, setScreen] = useState<Screen>("list");
  const [activePoll, setActivePoll] = useState<PollDetail | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [draftLoadedPollId, setDraftLoadedPollId] = useState<number | null>(null);
  const [currentQ, setCurrentQ] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<SubmitResult | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderEntry[]>([]);
  const [selectedPollId, setSelectedPollId] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [myPerformance, setMyPerformance] = useState<{ submitted: boolean; score: number; totalQuestions: number; percentage: number } | null>(null);
  const [resultPrivacy, setResultPrivacy] = useState<"public" | "private" | "selected_friends">("private");
  const [instantMarking, setInstantMarking] = useState(false);
  const [instantMarkingPanelOpen, setInstantMarkingPanelOpen] = useState(false);
  const [privacyPanelOpen, setPrivacyPanelOpen] = useState(false);
  const [feedbackEffects, setFeedbackEffects] = useState(true);
  const [instantFeedback, setInstantFeedback] = useState<Record<number, { isCorrect: boolean; explanation: string | null; correctText?: string; correctionNote?: string | null }>>({});
  const [visibleInstantNotes, setVisibleInstantNotes] = useState<Record<number, boolean>>({});
  const [visibleResultNotes, setVisibleResultNotes] = useState<Record<number, boolean>>({});
  const [checkingAnswer, setCheckingAnswer] = useState(false);
  const [selectedFriendIds, setSelectedFriendIds] = useState<number[]>([]);
  const [friends, setFriends] = useState<{ id: number; name: string }[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const token = () => localStorage.getItem("dallyletter_token");

  useEffect(() => {
    fetch(getApiUrl("/api/users"), { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.ok ? r.json() : []).then((rows: { id:number; name:string; role:string }[]) => setFriends(rows.filter(r => r.role === "student").map(r => ({ id:r.id, name:r.name })))).catch(() => undefined);
    fetch(getApiUrl("/api/polls"), { headers: { Authorization: `Bearer ${token()}` } })
      .then(r => r.json()).then(d => { setPolls(d); setLoading(false); }).catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    const requestedPollId = Number(new URLSearchParams(window.location.search).get("poll"));
    if (user?.role !== "student" || !Number.isInteger(requestedPollId) || requestedPollId <= 0) return;
    let active = true;
    const headers = { Authorization: `Bearer ${token()}` };
    void Promise.all([
      fetch(getApiUrl(`/api/polls/${requestedPollId}/my-results`), { headers }).then(r => r.ok ? r.json() : null),
      fetch(getApiUrl(`/api/polls/${requestedPollId}/results`), { headers }).then(r => r.ok ? r.json() : null),
    ]).then(([mine, results]) => {
      if (!active) return;
      if (mine) setMyPerformance(mine);
      setLeaderboard(results?.submissions ?? []);
      setSelectedPollId(requestedPollId);
      setScreen("leaderboard");
    }).catch(() => undefined);
    return () => { active = false; };
  }, [user?.role]);

  useEffect(() => {
    if (screen === "quiz" && activePoll?.timerSeconds && timeLeft === null) {
      setTimeLeft(activePoll.timerSeconds);
      return;
    }
    if (screen === "quiz" && timeLeft !== null && timeLeft > 0) {
      timerRef.current = setInterval(() => setTimeLeft(t => (t ?? 1) - 1), 1000);
      return () => { if (timerRef.current) clearInterval(timerRef.current); };
    }
    if (timeLeft === 0) { handleSubmit(); }
    return;
  }, [screen, timeLeft]);

  async function startPoll(pollId: number) {
    if (previewOnly) { toast({ title: "Preview mode", description: "Staff can inspect polls without submitting answers." }); return; }
    const r = await fetch(getApiUrl(`/api/polls/${pollId}`), { headers: { Authorization: `Bearer ${token()}` } });
    if (!r.ok) { toast({ variant: "destructive", title: "Could not load poll" }); return; }
    const poll = await r.json() as PollDetail;
    setActivePoll(poll);
    setDraftLoadedPollId(null);
    let restoredAnswers: Record<number, number> = {};
    if (user?.id) {
      try {
        const drafts = await listOfflineDrafts<any>(token() || "", user.id);
        const draft = drafts.find(item => item.key === "poll:" + poll.id)?.value;
        if (draft?.answers && typeof draft.answers === "object") restoredAnswers = draft.answers;
      } catch { /* Poll remains usable without optional local draft storage. */ }
    }
    setAnswers(restoredAnswers);
    setDraftLoadedPollId(poll.id);
    setInstantFeedback({});
    setInstantMarking(false);
    setCurrentQ(0);
    setTimeLeft(null);
    setScreen("quiz");
  }

  useEffect(() => {
    if (!activePoll || !user?.id || screen !== "quiz" || draftLoadedPollId !== activePoll.id) return;
    const timer = window.setTimeout(() => {
      void saveOfflineDraft("poll:" + activePoll.id, { answers, resultPrivacy }, token() || "", user.id).catch(() => undefined);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [activePoll?.id, user?.id, screen, draftLoadedPollId, answers, resultPrivacy]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "DALLYLETTER_OFFLINE_SUBMISSION_RESULT") return;
      if (event.data.ok) { toast({ title: "Poll answers synced successfully" }); setScreen("list"); }
      else toast({ variant: "destructive", title: "Queued poll needs attention", description: "The server rejected the saved answers. Reopen the poll and review them." });
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [user?.id]);

  async function handleSubmit() {
    if (timerRef.current) clearInterval(timerRef.current);
    if (!activePoll) return;
    setSubmitting(true);
    const answerArray = activePoll.questions.map(q => ({ questionId: q.id, optionId: answers[q.id] ?? -1 }));
    try {
      const idempotencyKey = crypto.randomUUID();
      const r = await fetch(getApiUrl(`/api/polls/${activePoll.id}/submit`), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}`, "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ answers: answerArray, resultPrivacy, selectedFriendIds }),
      });
      const data = await r.json().catch(() => ({})) as SubmitResult & { queued?: boolean; error?: string };
      if (r.status === 400 && data.error === "Already submitted") {
        toast({ title: "You've already submitted this poll" });
        setScreen("list");
        return;
      }
      if (r.status === 202 && data.queued) { toast({ title: "Saved offline", description: "Your poll answers are queued on this device. They are not submitted until the server confirms sync." }); return; }
      if (!r.ok) throw new Error((data as any)?.error || "Poll submission failed");
      if (user?.id) deleteOfflineDraft("poll:" + activePoll.id, token() || "", user.id);
      setResults(data);
      setScreen("results");
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Submission failed" });
    } finally {
      setSubmitting(false);
    }
  }

  async function loadLeaderboard(pollId: number) {
    setSelectedPollId(pollId);
    const mine = await fetch(getApiUrl(`/api/polls/${pollId}/my-results`), { headers: { Authorization: `Bearer ${token()}` } });
    if (mine.ok) setMyPerformance(await mine.json());
    const r = await fetch(getApiUrl(`/api/polls/${pollId}/results`), { headers: { Authorization: `Bearer ${token()}` } });
    if (r.ok) { const d = await r.json(); setLeaderboard(d.submissions ?? []); } else setLeaderboard([]);
    setScreen("leaderboard");
  }

  function formatTime(s: number) { return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`; }

  const currentQuestion = activePoll?.questions[currentQ];
  const progress = activePoll ? ((currentQ + 1) / activePoll.questions.length) * 100 : 0;
  const answered = Object.keys(answers).length;

  if (screen === "quiz" && activePoll && currentQuestion) {
    return (
      <DashboardLayout>
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-lg">{activePoll.title}</h2>
              <p className="text-sm text-muted-foreground">Question {currentQ + 1} of {activePoll.questions.length}</p>
            </div>
            {timeLeft !== null && (
              <div className={`flex items-center gap-1.5 font-mono text-lg font-bold ${timeLeft < 60 ? "text-destructive" : "text-primary"}`}>
                <Clock className="h-5 w-5" />{formatTime(timeLeft)}
              </div>
            )}
          </div>
          <Progress value={progress} className="h-2" />
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="capitalize text-xs">{currentQuestion.difficulty}</Badge>
                <span className="text-xs text-muted-foreground">{activePoll.grade} {activePoll.subject}</span>
              </div>
              {currentQuestion.imageUrl && (currentQuestion.imageUrl.startsWith("/api/") ? <AuthenticatedMedia url={currentQuestion.imageUrl} type="image" title={currentQuestion.question} /> : <img src={currentQuestion.imageUrl} alt={currentQuestion.question} className="max-h-64 w-full rounded-lg object-contain bg-muted/20" />)}
              <p className="text-lg font-semibold leading-relaxed">{currentQuestion.question}</p>
              <div className="space-y-2.5">
                {currentQuestion.options.map(opt => (
                  <button key={opt.id} disabled={checkingAnswer} onClick={async () => {
                    setAnswers(a => ({ ...a, [currentQuestion.id]: opt.id }));
                    if (!instantMarking || activePoll.mode !== "practice") return;
                    setCheckingAnswer(true);
                    try {
                      const response = await fetch(getApiUrl(`/api/polls/${activePoll.id}/check-answer`), {
                        method: "POST",
                        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
                        body: JSON.stringify({ questionId: currentQuestion.id, optionId: opt.id }),
                      });
                      const result = await response.json();
                      if (!response.ok) throw new Error(result.error || "Instant feedback unavailable");
                      setInstantFeedback(previous => ({ ...previous, [currentQuestion.id]: result }));
                      if (feedbackEffects) {
                        try { if (typeof navigator.vibrate === "function") navigator.vibrate(result.isCorrect ? 35 : [35, 45, 35]); } catch { /* optional device vibration */ }
                        try { const AudioContextClass = window.AudioContext; if (AudioContextClass) { const context = new AudioContextClass(); const oscillator = context.createOscillator(); const gain = context.createGain(); oscillator.frequency.value = result.isCorrect ? 880 : 220; gain.gain.value = 0.04; oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.12); oscillator.onended = () => void context.close(); } } catch { /* optional sound */ }
                      }
                    } catch (error) {
                      toast({ variant: "destructive", title: "Instant feedback unavailable", description: error instanceof Error ? error.message : "Try again." });
                    } finally { setCheckingAnswer(false); }
                  }} aria-pressed={answers[currentQuestion.id] === opt.id}
                    className={`w-full text-left px-4 py-3 rounded-xl border-2 transition-all text-sm font-medium ${answers[currentQuestion.id] === opt.id ? (instantFeedback[currentQuestion.id] ? (instantFeedback[currentQuestion.id].isCorrect ? "border-emerald-500 bg-emerald-50 text-emerald-800" : "border-rose-500 bg-rose-50 text-rose-800") : "border-primary bg-primary/5 text-primary") : "border-border hover:border-muted-foreground/40 hover:bg-muted/50"}`}>
                    {opt.text}
                  </button>
                ))}
              </div>
              {instantMarking && instantFeedback[currentQuestion.id] && (() => { const feedback = instantFeedback[currentQuestion.id]; return <div role="status" aria-live="polite" className={`rounded-xl border p-3 ${feedback.isCorrect ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-rose-300 bg-rose-50 text-rose-900"}`}><p className="font-semibold">{feedback.isCorrect ? "✓ Correct answer!" : "Not quite — review the correction."}</p>{!feedback.isCorrect && feedback.correctText && <p className="mt-1 text-sm">Correct answer: {feedback.correctText}</p>}{feedback.explanation && <p className="mt-1 text-sm">{feedback.explanation}</p>}{feedback.correctionNote && <div className="mt-2"><button type="button" aria-label="Show correction note" aria-expanded={Boolean(visibleInstantNotes[currentQuestion.id])} onClick={() => setVisibleInstantNotes(previous => ({...previous,[currentQuestion.id]:!previous[currentQuestion.id]}))} className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100">ⓘ Correction note</button>{visibleInstantNotes[currentQuestion.id] && <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">{feedback.correctionNote}</p>}</div>}</div>; })()}
              <div className="flex flex-wrap items-center gap-2">
                {activePoll.mode === "practice" && <Button type="button" size="sm" variant={instantMarkingPanelOpen ? "secondary" : "outline"} aria-label="Instant marking settings" aria-expanded={instantMarkingPanelOpen} onClick={() => setInstantMarkingPanelOpen(open => !open)} className="gap-2">
                  <Zap className="h-4 w-4" />Instant marking
                </Button>}
                <Button type="button" size="sm" variant={privacyPanelOpen ? "secondary" : "outline"} aria-label="Results privacy settings" aria-expanded={privacyPanelOpen} onClick={() => setPrivacyPanelOpen(open => !open)} className="gap-2">
                  <Shield className="h-4 w-4" />Privacy
                </Button>
              </div>
              {instantMarkingPanelOpen && activePoll.mode === "practice" && <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
                <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={instantMarking} onChange={e => setInstantMarking(e.target.checked)} />Allow instant marking (practice only)</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={feedbackEffects} onChange={e => setFeedbackEffects(e.target.checked)} />Sound and vibration</label>
                <p className="text-xs text-muted-foreground">When enabled, practice answers are checked immediately and feedback appears after each answer.</p>
              </div>}
              {privacyPanelOpen && <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
                <p className="text-xs font-semibold">Results privacy</p>
                <select value={resultPrivacy} onChange={e => setResultPrivacy(e.target.value as typeof resultPrivacy)} className="w-full h-9 rounded-md border bg-background px-2 text-sm">
                  <option value="private">Private — only me and authorized staff</option>
                  <option value="public">Public — classmates can see my result</option>
                  <option value="selected_friends">Selected friends only</option>
                </select>
                {resultPrivacy === "selected_friends" && <div className="max-h-28 overflow-y-auto space-y-1">{friends.map(friend => <label key={friend.id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={selectedFriendIds.includes(friend.id)} onChange={() => setSelectedFriendIds(ids => ids.includes(friend.id) ? ids.filter(id => id !== friend.id) : [...ids, friend.id])} />{friend.name}</label>)}</div>}
              </div>}
            </CardContent>
          </Card>
          <div className="flex items-center justify-between">
            <Button variant="outline" onClick={() => setCurrentQ(q => Math.max(0, q - 1))} disabled={currentQ === 0} className="gap-1.5"><ChevronLeft className="h-4 w-4" />Back</Button>
          <span className="text-sm text-muted-foreground">{answered}/{activePoll.questions.length} answered</span>
            {currentQ < activePoll.questions.length - 1 ? (
              <Button onClick={() => setCurrentQ(q => q + 1)} className="gap-1.5">Next<ChevronRight className="h-4 w-4" /></Button>
            ) : (
              <Button onClick={handleSubmit} disabled={submitting} className="bg-emerald-600 hover:bg-emerald-700 gap-2">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}Submit Quiz
              </Button>
            )}
          </div>
          <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => { if (timerRef.current) clearInterval(timerRef.current); setScreen("list"); }}>Exit without submitting</Button>
        </div>
      </DashboardLayout>
    );
  }

  if (screen === "results" && results) {
    const pct = results.percentage;
    return (
      <DashboardLayout>
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="text-center space-y-3">
            <div className={`w-24 h-24 rounded-full flex items-center justify-center mx-auto text-3xl font-bold ${pct >= 70 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30" : pct >= 50 ? "bg-amber-100 text-amber-700 dark:bg-amber-950/30" : "bg-destructive/10 text-destructive"}`}>
              {pct}%
            </div>
            <h2 className="text-2xl font-bold">{pct >= 70 ? "Excellent work! 🎉" : pct >= 50 ? "Good effort! 👍" : "Keep practising! 💪"}</h2>
            <p className="text-muted-foreground">You scored {results.score} out of {results.totalQuestions} questions correctly.</p>
          </div>
          <div className="space-y-3">
            <h3 className="font-semibold">Question Review</h3>
            {results.feedback.map((f, i) => (
              <Card key={f.questionId} className={f.isCorrect ? "border-emerald-200 dark:border-emerald-800" : "border-destructive/30"}>
                <CardContent className="p-4">
                  <div className="flex gap-3">
                    {f.isCorrect ? <CheckCircle className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" /> : <XCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />}
                    <div>
                      <p className="font-medium text-sm">{f.question}</p>
                      {!f.isCorrect && f.correctText && <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">✓ Correct answer: {f.correctText}</p>}
                      {f.explanation && <p className="text-xs text-muted-foreground mt-1 italic">{f.explanation}</p>}{f.correctionNote && <div className="mt-2"><button type="button" aria-label={`Show correction note for question ${i + 1}`} aria-expanded={Boolean(visibleResultNotes[f.questionId])} onClick={() => setVisibleResultNotes(previous => ({...previous,[f.questionId]:!previous[f.questionId]}))} className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100">ⓘ Correction note</button>{visibleResultNotes[f.questionId] && <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">{f.correctionNote}</p>}</div>}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setScreen("list")} className="flex-1">Back to Polls</Button>{activePoll && <Button onClick={() => void startPoll(activePoll.id)} className="flex-1">Try Again</Button>}
            {activePoll && <Button onClick={() => loadLeaderboard(activePoll.id)} className="flex-1 gap-2"><Trophy className="h-4 w-4" />Leaderboard</Button>}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (screen === "leaderboard") {
    return (
      <DashboardLayout>
        <div className="max-w-lg mx-auto space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold flex items-center gap-2"><Trophy className="h-5 w-5 text-amber-500" />Performance & Results</h2>
            <Button variant="outline" size="sm" onClick={() => setScreen(results ? "results" : "list")}>Back</Button>\n          {myPerformance && <Card className="w-full"><CardContent className="p-4"><p className="font-semibold">Your performance</p><p className="text-2xl font-bold mt-1">{myPerformance.percentage}%</p><p className="text-sm text-muted-foreground">{myPerformance.submitted ? `You scored ${myPerformance.score}/${myPerformance.totalQuestions}.` : "You have not submitted this poll yet."}</p></CardContent></Card>}
          </div>
          {leaderboard.length === 0 ? <Card><CardContent className="p-8 text-center text-muted-foreground">No submissions yet.</CardContent></Card> : (
            <div className="space-y-2">
              {leaderboard.map((entry, i) => (
                <div key={i} className={`flex items-center justify-between border rounded-lg p-3 ${i === 0 ? "border-amber-300 bg-amber-50 dark:bg-amber-950/20" : i === 1 ? "border-slate-300 bg-slate-50 dark:bg-slate-900/20" : i === 2 ? "border-orange-200 bg-orange-50 dark:bg-orange-950/20" : ""}`}>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-lg w-7 text-center">{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i+1}`}</span>
                    <UserProfileLink userId={entry.studentId} name={entry.studentName} avatarUrl={entry.avatarUrl} className="min-w-0 text-sm font-medium" />
                  </div>
                  <Badge variant="outline" className={entry.totalQuestions > 0 && (entry.score / entry.totalQuestions) >= 0.7 ? "text-emerald-700 border-emerald-300" : ""}>
                    {entry.totalQuestions > 0 ? Math.round((entry.score / entry.totalQuestions) * 100) : 0}% ({entry.score}/{entry.totalQuestions})
                  </Badge>
                </div>
              ))}
            </div>
          )}
          <Button className="w-full" onClick={() => setScreen("list")}>Back to Polls</Button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2"><ClipboardList className="h-7 w-7 text-primary" />Polls & Quizzes</h1>
          <p className="text-muted-foreground">Test your knowledge with teacher-created and AI-generated quizzes.</p>
        </div>
        {loading ? <div className="flex justify-center p-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div> : polls.length === 0 ? (
          <Card><CardContent className="p-12 text-center">
            <ClipboardList className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
            <p className="font-semibold">No quizzes available</p>
            <p className="text-sm text-muted-foreground">Check back later when your teacher activates a quiz.</p>
          </CardContent></Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {polls.map(poll => (
              <Card key={poll.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex gap-1.5 mb-1.5 flex-wrap">
                        <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-300 text-xs">ACTIVE</Badge>
                        {poll.type === "ai" && <Badge className="bg-purple-100 text-purple-800 text-xs">AI</Badge>}
                        {poll.grade && <Badge variant="outline" className="text-xs">{poll.grade}</Badge>}
                        {poll.subject && <Badge variant="outline" className="text-xs">{poll.subject}</Badge>}
                      </div>
                      <h3 className="font-bold">{poll.title}</h3>
                    </div>
                    {poll.timerSeconds && (
                      <div className="flex items-center gap-1 text-sm text-muted-foreground shrink-0">
                        <Clock className="h-3.5 w-3.5" />{Math.floor(poll.timerSeconds / 60)}m
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={() => startPoll(poll.id)} className="flex-1 gap-2 bg-primary hover:bg-primary/90">
                      <Play className="h-4 w-4" />Start Quiz
                    </Button>
                    <Button variant="outline" size="icon" onClick={() => loadLeaderboard(poll.id)} title="View leaderboard">
                      <BarChart3 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
