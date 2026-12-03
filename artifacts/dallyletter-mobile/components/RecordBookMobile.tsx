import { Feather } from "@expo/vector-icons";
import { getApiUrl } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/hooks/useColors";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import * as FileSystem from "expo-file-system/legacy";

type Row = Record<string, any>;
type AcademicData = { enrollments?: Row[]; attendance?: Row[]; awards?: Row[]; assignmentMarks?: Row[]; exerciseMarks?: Row[]; pollSubmissions?: Row[]; markSummary?: Row };
const date = (value: unknown) => { if (!value) return "Date not recorded"; const parsed = new Date(String(value)); return Number.isNaN(parsed.getTime()) ? "Date not recorded" : parsed.toLocaleDateString(); };

export default function RecordBookMobile() {
  const colors = useColors();
  const { user, token } = useAuth();
  const role = String(user?.role || "").toLowerCase().replace(/[ -]+/g, "_");
  const staff = ["teacher", "manager", "senior_manager", "junior_manager", "owner", "platform_owner"].includes(role);
  const manager = ["manager", "senior_manager", "junior_manager"].includes(role) || Boolean((user as any)?.isManager);
  const [permissions, setPermissions] = useState<Record<string, boolean>>({});
  const [permissionReady, setPermissionReady] = useState(!manager);
  const [learners, setLearners] = useState<Row[]>([]);
  const [learnerId, setLearnerId] = useState("");
  const [record, setRecord] = useState<AcademicData | null>(null);
  const [snapshot, setSnapshot] = useState<Row | null>(null);
  const [snapshotId, setSnapshotId] = useState<number | null>(null);
  const [snapshotStatus, setSnapshotStatus] = useState("draft");
  const [term, setTerm] = useState("Term record");
  const [start, setStart] = useState(new Date(new Date().getFullYear(), 0, 1).toISOString().slice(0, 10));
  const [end, setEnd] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(getApiUrl(path), { ...init, headers: { Authorization: token ? "Bearer " + token : "", "Content-Type": "application/json", ...init.headers } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error || ("Request failed (HTTP " + response.status + ")"));
    return body;
  }, [token]);

  const canView = !manager || permissions["recordbook.view"] === true || role === "owner" || role === "platform_owner";
  const canCreateReports = !manager || (permissions["recordbook.view"] === true && permissions["reports.create"] === true) || role === "owner" || role === "platform_owner";
  const canViewReports = !manager || permissions["reports.view"] === true || role === "owner" || role === "platform_owner";
  const selectedLearner = useMemo(() => learners.find(row => String(row.id) === learnerId), [learners, learnerId]);

  const load = useCallback(async () => {
    if (!token) { setLoading(false); return; }
    setLoading(true); setError("");
    try {
      let accessPermissions: Record<string, boolean> = {};
      if (manager) {
        const access = await request("/api/manager-permissions/me");
        accessPermissions = access?.permissions || {};
        setPermissions(accessPermissions);
      }
      if (staff) {
        const accessAllowed = !manager || role === "owner" || role === "platform_owner" || (accessPermissions["recordbook.view"] === true && accessPermissions["reports.create"] === true);
        if (accessAllowed) {
          const rows = await request("/api/academic-records/report-learners");
          const safe = Array.isArray(rows) ? rows : [];
          setLearners(safe);
          setLearnerId(current => current && safe.some((row: Row) => String(row.id) === current) ? current : safe[0] ? String(safe[0].id) : "");
        }
      } else {
        const own: AcademicData = await request("/api/academic-records/me");
        if ((!Array.isArray(own?.pollSubmissions) || own.pollSubmissions.length === 0) && role === "student") {
          try {
            const polls: Row[] = await request("/api/polls");
            const results = await Promise.all(polls.slice(0, 100).map(async poll => {
              try {
                const result = await request("/api/polls/" + poll.id + "/my-results");
                return result?.submitted ? { submission_id: "poll-" + poll.id, poll_id: poll.id, title: result.poll?.title || poll.title, subject: poll.subject, grade: poll.grade, score: result.score, total_questions: result.totalQuestions, completed_at: result.completedAt, status: "saved result" } : null;
              } catch { return null; }
            }));
            own.pollSubmissions = results.filter(Boolean) as Row[];
          } catch { /* Preserve other saved records if poll history is unavailable. */ }
        }
        setRecord(own || {});
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load saved academic records.");
    } finally {
      setPermissionReady(true); setLoading(false);
    }
  }, [token, manager, staff, request]);

  useEffect(() => { void load(); }, [load]);

  const buildRecord = async () => {
    if (!learnerId || !term.trim() || !start || !end || start > end) { setError("Choose a learner, record label and valid date range."); return; }
    setBusy(true); setError(""); setNotice(""); setSnapshot(null); setSnapshotId(null);
    try {
      const created = await request("/api/academic-records/reports/drafts", { method: "POST", body: JSON.stringify({ learnerId: Number(learnerId), reportType: "term_performance", termLabel: term.trim(), periodStart: start, periodEnd: end }) });
      setSnapshot(created?.draft_content || null); setSnapshotId(Number(created?.id) || null); setSnapshotStatus(String(created?.status || "draft").toLowerCase());
      setNotice("RecordBook draft created from saved academic records. It is not an approved report.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not build RecordBook draft."); }
    finally { setBusy(false); }
  };

  const refreshDraftStatus = async () => {
    if (!snapshotId) return;
    setReviewBusy(true); setError(""); setNotice("");
    try {
      const drafts: Row[] = await request("/api/academic-records/reports/drafts");
      const current = Array.isArray(drafts) ? drafts.find(row => Number(row.id) === snapshotId) : null;
      if (!current) throw new Error("This report is not available in your permitted review list.");
      setSnapshotStatus(String(current.status || "draft").toLowerCase());
      setNotice("Report status refreshed: " + String(current.status || "draft").replace(/_/g, " ") + ".");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not refresh report status."); }
    finally { setReviewBusy(false); }
  };

  const downloadApprovedPdf = async () => {
    if (!snapshotId || snapshotStatus !== "approved" || !token) return;
    setPdfBusy(true); setError(""); setNotice("");
    try {
      const directory = FileSystem.documentDirectory;
      if (!directory) throw new Error("Secure app document storage is unavailable on this device.");
      const target = directory + "RecordBook-" + snapshotId + ".pdf";
      const result = await FileSystem.downloadAsync(getApiUrl("/api/academic-records/reports/drafts/" + snapshotId + "/download/pdf"), target, { headers: { Authorization: "Bearer " + token } });
      if (result.status < 200 || result.status >= 300) {
        try { const body = JSON.parse(await FileSystem.readAsStringAsync(result.uri)); throw new Error(body?.error || ("PDF request failed (" + result.status + ").")); }
        catch (cause) { if (cause instanceof Error && !cause.message.startsWith("Unexpected")) throw cause; throw new Error("PDF request failed (" + result.status + ")."); }
      }
      setNotice("Approved PDF saved securely in Dallyletter app storage: RecordBook-" + snapshotId + ".pdf");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not download the approved PDF."); }
    finally { setPdfBusy(false); }
  };

  const deleteDraft = () => {
    if (!snapshotId) return;
    Alert.alert("Delete report draft?", "This permanently deletes the draft and its review record.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete draft", style: "destructive", onPress: () => { void (async () => {
        setReviewBusy(true); setError(""); setNotice("");
        try { await request("/api/academic-records/reports/drafts/" + snapshotId, { method: "DELETE" }); setSnapshot(null); setSnapshotId(null); setSnapshotStatus("draft"); setNotice("Report draft deleted."); }
        catch (cause) { setError(cause instanceof Error ? cause.message : "Report deletion failed."); }
        finally { setReviewBusy(false); }
      })(); } }
    ]);
  };

  const submitForReview = async () => {
    if (!snapshotId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await request("/api/academic-records/reports/drafts/" + snapshotId + "/submit", { method: "POST", body: JSON.stringify({}) });
      setSnapshotStatus(String(result?.status || "pending_review").toLowerCase());
      setNotice("Submitted for review. PDF download remains approval-gated.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not submit report for review."); }
    finally { setBusy(false); }
  };

  const summary = (snapshot?.factualRecords?.markSummary || record?.markSummary)?.overall;
  const marks = snapshot?.factualRecords || record || {};
  const palette = colors;
  const s = StyleSheet.create({
    root: { flex: 1, backgroundColor: palette.background },
    header: { paddingTop: 18, paddingHorizontal: 18, paddingBottom: 16, backgroundColor: "#0B1E3A", borderBottomWidth: 1, borderBottomColor: "rgba(231,198,108,0.3)" },
    title: { color: "#fff", fontSize: 23, fontWeight: "800" },
    subtitle: { color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 5 },
    body: { padding: 16, paddingBottom: 110, gap: 12 },
    card: { backgroundColor: palette.card, borderColor: palette.border, borderWidth: 1, borderRadius: 14, padding: 14, gap: 9 },
    section: { color: palette.foreground, fontWeight: "800", fontSize: 16 },
    muted: { color: palette.mutedForeground, fontSize: 12, lineHeight: 18 },
    label: { color: palette.foreground, fontSize: 12, fontWeight: "700" },
    input: { color: palette.foreground, backgroundColor: palette.background, borderColor: palette.border, borderWidth: 1, borderRadius: 9, padding: 11, minHeight: 44 },
    button: { backgroundColor: palette.primary, borderRadius: 10, padding: 12, alignItems: "center" as const },
    buttonText: { color: palette.primaryForeground, fontWeight: "800" },
    stat: { flex: 1, minWidth: "42%" as any, backgroundColor: palette.surfaceRaised, borderColor: palette.border, borderWidth: 1, borderRadius: 10, padding: 12 },
    statValue: { color: palette.primary, fontSize: 21, fontWeight: "900" },
    rowTitle: { color: palette.foreground, fontSize: 14, fontWeight: "700" },
    divider: { height: 1, backgroundColor: palette.border, marginVertical: 3 },
  });

  const recordRows = [
    { title: "Assignments", rows: marks.assignmentMarks || [], actual: (r: Row) => r.marks, possible: (r: Row) => r.total_marks },
    { title: "Exercises", rows: marks.exerciseMarks || [], actual: (r: Row) => r.total_score, possible: (r: Row) => r.total_marks },
    { title: "Polls & quizzes", rows: marks.pollSubmissions || [], actual: (r: Row) => r.score, possible: (r: Row) => r.total_questions },
  ];

  return <View style={s.root}>
    <View style={s.header}><Text style={s.title}>RecordBook</Text><Text style={s.subtitle}>{staff ? "Build and review activity-based academic records." : "Your saved academic results and progress."}</Text></View>
    <ScrollView contentContainerStyle={s.body}>
      {loading && <View style={s.card}><ActivityIndicator color={palette.primary}/><Text style={s.muted}>Loading verified academic records…</Text></View>}
      {!!error && <View style={[s.card,{borderColor:palette.destructive}]}><Text style={{color:palette.destructive,fontWeight:"700"}}>{error}</Text></View>}
      {!!notice && <View style={s.card}><Text style={{color:palette.success,fontWeight:"700"}}>{notice}</Text></View>}
      {staff && permissionReady && !canView && <View style={s.card}><Text style={s.section}>Access not granted</Text><Text style={s.muted}>This manager account does not have RecordBook view permission.</Text></View>}
      {staff && canView && canCreateReports && <View style={s.card}>
        <Text style={s.section}>Build a RecordBook report</Text>
        <Text style={s.label}>Learner</Text>
        <View style={{gap:6}}>{learners.map(row=><TouchableOpacity key={row.id} onPress={()=>setLearnerId(String(row.id))} style={{padding:11,borderRadius:9,borderWidth:1,borderColor:String(row.id)===learnerId?palette.primary:palette.border,backgroundColor:String(row.id)===learnerId?palette.glow:palette.background}}><Text style={s.rowTitle}>{row.name} · {row.grade || "Grade not recorded"}</Text></TouchableOpacity>)}</View>
        {!!selectedLearner && <Text style={s.muted}>Selected: {selectedLearner.name}</Text>}
        <Text style={s.label}>Term / record label</Text><TextInput value={term} onChangeText={setTerm} maxLength={80} style={s.input}/>
        <Text style={s.label}>Period starts (YYYY-MM-DD)</Text><TextInput value={start} onChangeText={setStart} style={s.input}/>
        <Text style={s.label}>Period ends (YYYY-MM-DD)</Text><TextInput value={end} onChangeText={setEnd} style={s.input}/>
        <TouchableOpacity disabled={busy || !learnerId} onPress={()=>void buildRecord()} style={[s.button,{opacity:busy||!learnerId?0.55:1}]}><Text style={s.buttonText}>{busy?"Building…":"Build from saved records"}</Text></TouchableOpacity>
      </View>}
      {!staff && record && <View style={s.card}>
        <Text style={s.section}>Academic summary</Text>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
          {[["Marked activities",summary?.markedCount ?? 0],["Earned marks",summary?.earnedMarks ?? "—"],["Possible marks",summary?.possibleMarks ?? "—"],["Overall",summary?.percentage == null ? "Not available" : summary.percentage+"%"]].map(([label,value])=><View key={String(label)} style={s.stat}><Text style={s.muted}>{label}</Text><Text style={s.statValue}>{String(value)}</Text></View>)}
        </View>
      </View>}
      {snapshot && <View style={s.card}>
        <Text style={s.section}>Report draft · #{snapshotId}</Text>
        <Text style={s.muted}>Status: {snapshotStatus.replace(/_/g," ")}. PDF access is only available after approval.</Text>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
          {snapshotStatus==="draft" && canCreateReports && <TouchableOpacity disabled={busy||reviewBusy} onPress={()=>void submitForReview()} style={[s.button,{flexGrow:1,opacity:busy||reviewBusy?0.5:1}]}><Text style={s.buttonText}>{busy?"Submitting…":"Submit for review"}</Text></TouchableOpacity>}
          {canViewReports && <TouchableOpacity disabled={reviewBusy} onPress={()=>void refreshDraftStatus()} style={[s.button,{flexGrow:1,backgroundColor:palette.surfaceRaised,borderWidth:1,borderColor:palette.border}]}><Text style={{color:palette.foreground,fontWeight:"800"}}>{reviewBusy?"Refreshing…":"Refresh status"}</Text></TouchableOpacity>}
          {snapshotStatus==="approved" && canViewReports && <TouchableOpacity disabled={pdfBusy} onPress={()=>void downloadApprovedPdf()} style={[s.button,{flexGrow:1,opacity:pdfBusy?0.5:1}]}><Text style={s.buttonText}>{pdfBusy?"Preparing PDF…":"Download approved PDF"}</Text></TouchableOpacity>}
          {(canViewReports || Number(snapshot?.created_by)===Number(user?.id)) && <TouchableOpacity disabled={reviewBusy} onPress={deleteDraft} style={[s.button,{flexGrow:1,backgroundColor:palette.destructive}]}><Text style={{color:"#fff",fontWeight:"800"}}>Delete draft</Text></TouchableOpacity>}
        </View>
        <Text style={s.muted}>{snapshotStatus==="approved"?"PDF access follows existing report permissions.":snapshotStatus==="pending_review"?"Awaiting Senior Manager / Owner review.":"Submit this draft for Senior Manager / Owner review before PDF download."}</Text>
      </View>}
      {staff && snapshot?.factualRecords?.markSummary?.overall && <View style={s.card}>
        <Text style={s.section}>Saved activity summary</Text>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
          {[[ "Marked activities", snapshot.factualRecords.markSummary.overall.markedCount ?? 0 ],[ "Actual marks", snapshot.factualRecords.markSummary.overall.earnedMarks ?? "—" ],[ "Possible marks", snapshot.factualRecords.markSummary.overall.possibleMarks ?? "—" ],[ "Overall", snapshot.factualRecords.markSummary.overall.percentage == null ? "Not available" : snapshot.factualRecords.markSummary.overall.percentage + "%" ]].map(([label,value])=><View key={String(label)} style={s.stat}><Text style={s.muted}>{String(label)}</Text><Text style={s.statValue}>{String(value)}</Text></View>)}
        </View>
      </View>}
      {staff && canView && <View style={s.card}>
        <Text style={s.section}>Continue in the original activity workspaces</Text>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
          <TouchableOpacity onPress={()=>router.push("/(teacher)/work" as any)} style={[s.button,{flexGrow:1}]}><Text style={s.buttonText}>Assignments & exercises</Text></TouchableOpacity>
          <TouchableOpacity onPress={()=>router.push("/(teacher)/classes" as any)} style={[s.button,{flexGrow:1}]}><Text style={s.buttonText}>Live classes</Text></TouchableOpacity>
          <TouchableOpacity onPress={()=>router.push("/(teacher)/lessons" as any)} style={[s.button,{flexGrow:1}]}><Text style={s.buttonText}>Lessons</Text></TouchableOpacity>
        </View>
      </View>}
      {recordRows.map(group=><View key={group.title} style={s.card}><Text style={s.section}>{group.title} ({group.rows.length})</Text>{group.rows.length===0?<Text style={s.muted}>No saved {group.title.toLowerCase()} in this record.</Text>:group.rows.map((row:Row,index:number)=><View key={String(row.submission_id||row.id||index)}><Text style={s.rowTitle}>{row.title || group.title.slice(0,-1)}</Text><Text style={s.muted}>{date(row.graded_at||row.marked_at||row.returned_at||row.completed_at||row.submitted_at)} · {group.actual(row) == null || group.possible(row) == null ? "Not fully marked" : String(group.actual(row))+" / "+String(group.possible(row))} · {String(row.status || "saved result")}</Text>{index!==group.rows.length-1&&<View style={s.divider}/>}</View>)}</View>)}
      {(record?.attendance || marks.attendance || snapshot?.factualRecords?.attendanceSummary) && <View style={s.card}><Text style={s.section}>Attendance</Text>{(record?.attendance || marks.attendance || []).length ? (record?.attendance || marks.attendance || []).map((row:Row,i:number)=><Text key={row.id||i} style={s.muted}>{date(row.date||row.createdAt)} · {row.status||row.state||"Recorded"}</Text>) : <Text style={s.muted}>No attendance records found.</Text>}</View>}
      {(record?.awards || marks.awards || snapshot?.factualRecords?.awards) && <View style={s.card}>
        <Text style={s.section}>Achievements</Text>
        {(record?.awards || marks.awards || snapshot?.factualRecords?.awards || []).length ? (record?.awards || marks.awards || snapshot?.factualRecords?.awards || []).map((award:Row,index:number)=><Text key={award.id||index} style={s.muted}>{award.name || "Achievement"} · {date(award.earned_at)}</Text>) : <Text style={s.muted}>No saved achievements in this record.</Text>}
      </View>}
      {!!record && <View style={s.card}>
        <Text style={s.section}>Record integrity</Text>
        <Text style={s.muted}>Marks are taken from saved exercise, assignment and poll submissions. Poll results are listed separately and are not silently added to the exercise/assignment summary. Unmarked work is not counted as zero. No official weighting rules are assumed.</Text>
        <TouchableOpacity disabled={loading} onPress={()=>void load()} style={[s.button,{backgroundColor:palette.surfaceRaised,borderWidth:1,borderColor:palette.border}]}><Text style={{color:palette.foreground,fontWeight:"800"}}>Refresh saved results</Text></TouchableOpacity>
      </View>}
      {!loading && !staff && !record && <View style={s.card}><Text style={s.muted}>No academic record is currently available.</Text></View>}
    </ScrollView>
  </View>;
}
