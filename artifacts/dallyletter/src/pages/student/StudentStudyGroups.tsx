import { ACADEMIC_GRADE_OPTIONS } from "@workspace/api-client-react/academic-grades";
import { DashboardLayout } from "@/components/DashboardLayout";
import UserProfileLink from "@/components/UserProfileLink";
import { apiJson } from "@/lib/api";
import {
  useListStudyGroups,
  useJoinStudyGroup,
  useLeaveStudyGroup,
  useCreateStudyGroup,
  getListStudyGroupsQueryKey,
  useListMessages,
  getApiUrl,
} from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Users, LogOut, Plus, Settings2, UserMinus, ShieldCheck, Mic, BarChart3, RefreshCw, Trash2, UserRound, X, MessageCircle, MessageSquare, ImagePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useRef, useState, type FormEvent } from "react";

function AuthenticatedMemberAvatar({ url, name }: { url: string; name: string }) {
  const [source, setSource] = useState<string | null>(/^https:\/\//i.test(url) ? url : null);
  useEffect(() => {
    if (/^https:\/\//i.test(url)) { setSource(url); return; }
    let active=true; let objectUrl:string|undefined;
    const token=localStorage.getItem("dallyletter_token") ?? "";
    void fetch(getApiUrl(url),{headers:{Authorization:"Bearer "+token}}).then(response=>{if(!response.ok) throw new Error("Avatar unavailable"); return response.blob();}).then(blob=>{objectUrl=URL.createObjectURL(blob);if(active)setSource(objectUrl);}).catch(()=>{if(active)setSource(null);});
    return ()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[url]);
  return source ? <img src={source} alt={name} className="h-full w-full object-cover" loading="lazy" /> : <span>{name.charAt(0).toUpperCase()}</span>;
}

type GroupSettings = {
  groupId: number;
  rules: string | null;
  announcementsOnly: boolean;
  allowPolls: boolean;
  allowMedia: boolean;
  maxMembers: number;
};

type MemberControl = {
  blocked: boolean;
  mediaBlocked: boolean;
  suspended: boolean;
  muted: boolean;
  canManageSettings: boolean;
};

type GroupMember = {
  id: number;
  name: string;
  avatarUrl?: string | null;
  control?: MemberControl | null;
  role?: string;
  isPrefect?: boolean;
  isManager?: boolean;
};

type GroupView = {
  id: number;
  name: string;
  subject: string;
  grade?: string | null;
  topic?: string | null;
  coverImageUrl?: string | null;
  description: string | null;
  creatorId: number;
  creatorName: string;
  canManage?: boolean;
  canManageSettings?: boolean;
  canChat?: boolean;
  canCreatePolls?: boolean;
  memberCount: number;
  isMember?: boolean;
  members?: GroupMember[];
  settings?: GroupSettings;
};

function AuthenticatedGroupCover({ url, name }: { url: string; name: string }) {
  const [source, setSource] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const token = localStorage.getItem("dallyletter_token");
    fetch(getApiUrl(url), { headers: token ? { Authorization: `Bearer ${token}` } : undefined })
      .then(response => { if (!response.ok) throw new Error("Cover unavailable"); return response.blob(); })
      .then(blob => { if (!active) return; objectUrl = URL.createObjectURL(blob); setSource(objectUrl); })
      .catch(() => { if (active) setSource(null); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [url]);
  return <div aria-hidden="true" className="dl-study-group-cover pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-xl">{source ? <img src={source} alt="" className="h-full w-full object-cover" loading="lazy" /> : <div className="h-full w-full bg-gradient-to-br from-[#668eae]/55 via-[#315b7e]/38 to-[#183653]/48" />}<div className="absolute inset-0 bg-gradient-to-t from-[#102b49]/32 via-[#102b49]/09 to-transparent" /></div>;
}

const defaultSettings = (groupId: number): GroupSettings => ({
  groupId,
  rules: null,
  announcementsOnly: false,
  allowPolls: true,
  allowMedia: true,
  maxMembers: 1024,
});

export default function StudentStudyGroups() {
  const { data, isLoading, isError, refetch } = useListStudyGroups();
  const groups = (data ?? []) as unknown as GroupView[];
  const joinGroupMutation = useJoinStudyGroup();
  const leaveGroupMutation = useLeaveStudyGroup();
  const createGroupMutation = useCreateStudyGroup();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [grade, setGrade] = useState("");
  const [topic, setTopic] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [busyGroup, setBusyGroup] = useState<number | null>(null);
  const [moderationTargetByGroup, setModerationTargetByGroup] = useState<Record<number, number>>({});
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [settings, setSettings] = useState<GroupSettings | null>(null);
  const [profileGrade, setProfileGrade] = useState("");
  const [profileTopic, setProfileTopic] = useState("");
  const [profileCoverFile, setProfileCoverFile] = useState<File | null>(null);
  const groupCoverInputRef = useRef<HTMLInputElement>(null);
  const [uploadingCoverGroupId, setUploadingCoverGroupId] = useState<number | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [profileGroupId, setProfileGroupId] = useState<number | null>(() => { const params = new URLSearchParams(window.location.search); const value = params.get("groupProfile") ?? params.get("groupId"); return value && /^\d+$/.test(value) ? Number(value) : null; });
  const { data: profileMessages } = useListMessages({ groupId: profileGroupId, recipientId: null }, { query: { enabled: profileGroupId !== null, refetchInterval: 5000 } as any });

  const refresh = () => void queryClient.invalidateQueries({ queryKey: getListStudyGroupsQueryKey() });
  const canCreateGroup = user?.role === "owner" || user?.role === "teacher" || user?.isManager === true || user?.isPrefect === true;
  const groupSlides = Array.from(groups.reduce((slides, group) => {
    const key = [group.grade || "All grades", group.subject || "Other subject", group.topic || "General"].join(" · ");
    const existing = slides.get(key) ?? [];
    existing.push(group);
    slides.set(key, existing);
    return slides;
  }, new Map<string, GroupView[]>()).entries());

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !subject.trim()) return;
    createGroupMutation.mutate(
      { data: { name: name.trim(), subject: subject.trim(), description: description.trim() || null } },
      {
        onSuccess: async (created) => {
          try {
            const createdId = Number((created as unknown as { id: number }).id);
            if (!Number.isInteger(createdId) || createdId <= 0) throw new Error("The group was created but its ID was not returned.");
            let coverImageUrl: string | undefined;
            if (coverFile) {
              const formData = new FormData();
              formData.append("file", coverFile);
              const token = localStorage.getItem("dallyletter_token");
              const upload = await fetch(getApiUrl(`/api/lessons/media?groupId=${createdId}`), { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: formData });
              const uploaded = await upload.json().catch(() => null) as { mediaUrl?: string; error?: string } | null;
              if (!upload.ok || !uploaded?.mediaUrl) throw new Error(uploaded?.error ?? "Group cover upload failed.");
              coverImageUrl = uploaded.mediaUrl;
            }
            const profile = await apiJson(`/api/study-groups/${createdId}/profile`, { method: "PATCH", body: JSON.stringify({ grade, topic, ...(coverImageUrl ? { coverImageUrl } : {}) }) });
            void profile;
            toast({ title: "Study group created", description: "Your group profile is ready for learners to join." });
            setName(""); setSubject(""); setDescription(""); setGrade(""); setTopic(""); setCoverFile(null); setShowCreate(false); refresh();
          } catch (error) {
            toast({ variant: "destructive", title: "Group created but profile needs attention", description: error instanceof Error ? error.message : "Update the group profile and retry." });
            refresh();
          }
        },
        onError: (error) => toast({ variant: "destructive", title: "Could not create group", description: error.message }),
      },
    );
  };

  const handleJoinGroup = (groupId: number) => {
    joinGroupMutation.mutate({ id: groupId }, {
      onSuccess: () => { toast({ title: "Joined study group" }); refresh(); },
      onError: (error) => toast({ variant: "destructive", title: "Could not join group", description: error.message }),
    });
  };

  const handleLeaveGroup = (groupId: number) => {
    if (!window.confirm("Leave this study group?")) return;
    leaveGroupMutation.mutate({ id: groupId }, {
      onSuccess: () => { toast({ title: "You left the study group." }); refresh(); },
      onError: (error) => toast({ variant: "destructive", title: "Could not leave group", description: error.message }),
    });
  };

  const openSettings = async (groupId: number) => {
    const group = groups.find(item => item.id === groupId);
    setProfileGrade(group?.grade ?? "");
    setProfileTopic(group?.topic ?? "");
    setProfileCoverFile(null);
    setEditingGroupId(groupId);
    setSettingsLoading(true);    try {
      setSettings(await apiJson<GroupSettings>(`/api/study-groups/${groupId}/settings`));
    } catch (error) {
      setEditingGroupId(null);
      toast({ variant: "destructive", title: "Could not load group settings", description: error instanceof Error ? error.message : "Try again." });
    } finally {
      setSettingsLoading(false);
    }
  };

  const saveSettings = async (event: FormEvent) => {
    event.preventDefault();
    if (!settings) return;
    setBusyGroup(settings.groupId);
    try {
      await apiJson<GroupSettings>(`/api/study-groups/${settings.groupId}/settings`, {
        method: "PATCH",
        body: JSON.stringify(settings),
      });
      const group = groups.find(item => item.id === settings.groupId);
      const canEditProfile = user?.role === "owner" || user?.isManager === true || group?.creatorId === user?.id;
      if (canEditProfile) {
        let coverImageUrl: string | undefined;
        if (profileCoverFile) {
          const formData = new FormData(); formData.append("file", profileCoverFile);
          const token = localStorage.getItem("dallyletter_token");
          const upload = await fetch(getApiUrl(`/api/lessons/media?groupId=${settings.groupId}`), { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: formData });
          const uploaded = await upload.json().catch(() => null) as { mediaUrl?: string; error?: string } | null;
          if (!upload.ok || !uploaded?.mediaUrl) throw new Error(uploaded?.error ?? "Group cover upload failed.");
          coverImageUrl = uploaded.mediaUrl;
        }
        await apiJson(`/api/study-groups/${settings.groupId}/profile`, { method: "PATCH", body: JSON.stringify({ grade: profileGrade, topic: profileTopic, ...(coverImageUrl ? { coverImageUrl } : {}) }) });
      }
      toast({ title: "Group settings saved" });
      setEditingGroupId(null);
      setSettings(null);
      refresh();
    } catch (error) {
      toast({ variant: "destructive", title: "Could not save settings", description: error instanceof Error ? error.message : "Try again." });
    } finally {
      setBusyGroup(null);
    }
  };

  const uploadGroupCover = async (groupId: number, file?: File) => {
    if (!file) return;
    const targetGroup = groups.find(item => item.id === groupId);
    const canEditCover = targetGroup?.canManageSettings === true || targetGroup?.canManage === true || targetGroup?.members?.find(member => member.id === user?.id)?.control?.canManageSettings === true;
    if (!canEditCover) {
      toast({ variant: "destructive", title: "Upload not permitted", description: "The group creator or an authorized manager can change this cover." });
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast({ variant: "destructive", title: "Unsupported image", description: "Choose a JPG, PNG, or WebP image." });
      if (groupCoverInputRef.current) groupCoverInputRef.current.value = "";
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast({ variant: "destructive", title: "Image is too large", description: "Choose an image smaller than 8 MB." });
      if (groupCoverInputRef.current) groupCoverInputRef.current.value = "";
      return;
    }
    setUploadingCoverGroupId(groupId);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const token = localStorage.getItem("dallyletter_token");
      const response = await fetch(getApiUrl(`/api/lessons/media?groupId=${groupId}`), {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const uploaded = await response.json().catch(() => null) as { mediaUrl?: string; error?: string } | null;
      if (!response.ok || !uploaded?.mediaUrl) throw new Error(uploaded?.error ?? `Image upload failed (${response.status}).`);
      await apiJson(`/api/study-groups/${groupId}/profile`, {
        method: "PATCH",
        body: JSON.stringify({ coverImageUrl: uploaded.mediaUrl }),
      });
      toast({ title: "Group cover updated", description: "The new image has been saved." });
      refresh();
    } catch (error) {
      toast({ variant: "destructive", title: "Group cover upload failed", description: error instanceof Error ? error.message : "Check your connection and retry." });
    } finally {
      setUploadingCoverGroupId(null);
      if (groupCoverInputRef.current) groupCoverInputRef.current.value = "";
    }
  };

  const toggleMemberControl = async (groupId: number, member: GroupMember, field: keyof MemberControl) => {
    const nextValue = !member.control?.[field];
    setBusyGroup(groupId);
    try {
      await apiJson(`/api/study-groups/${groupId}/members/${member.id}/control`, {
        method: "POST",
        body: JSON.stringify({ [field]: nextValue }),
      });
      toast({ title: `${field === "mediaBlocked" ? "Media access" : field} ${nextValue ? "restricted" : "restored"}` });
      refresh();
    } catch (error) {
      toast({ variant: "destructive", title: "Could not update member", description: error instanceof Error ? error.message : "Try again." });
    } finally {
      setBusyGroup(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="dl-study-groups-page space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{(user?.role === "owner" || user?.isManager === true) ? "Study Groups Management" : "Study Groups"}</h1>
            <p className="text-muted-foreground">Create, join and manage focused learning communities.</p>
          </div>
          {canCreateGroup && <Button onClick={() => setShowCreate(value => !value)} className="gap-2 shrink-0">
            <Plus className="h-4 w-4" /> Create Group
          </Button>}
        </div>

        {showCreate && (
          <Card className="border-primary/20 bg-primary/[0.03]">
            <CardHeader>
              <CardTitle>Create a study group</CardTitle>
              <CardDescription>Start a subject-focused space for classmates and peers. You become the owner automatically.</CardDescription>
            </CardHeader>
            <form onSubmit={handleCreate}>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <Input placeholder="Group name" value={name} onChange={event => setName(event.target.value)} required maxLength={120} />
                <Input placeholder="Subject (e.g. Mathematics)" value={subject} onChange={event => setSubject(event.target.value)} required maxLength={120} />
                <Select value={grade || "all"} onValueChange={value => setGrade(value === "all" ? "" : value)}><SelectTrigger aria-label="Study group grade or form"><SelectValue placeholder="All grades / forms" /></SelectTrigger><SelectContent><SelectItem value="all">All grades / forms</SelectItem>{ACADEMIC_GRADE_OPTIONS.map(option=><SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select>
                <Input placeholder="Topic (e.g. Algebra)" value={topic} onChange={event => setTopic(event.target.value)} maxLength={120} />
                {<div className="sm:col-span-2 space-y-2"><label className="text-sm font-medium" htmlFor="group-cover-image">Group cover image</label><Input id="group-cover-image" type="file" accept="image/*" onChange={event => setCoverFile(event.target.files?.[0] ?? null)} /><p className="text-xs text-muted-foreground">Use an image up to the platform's media upload limit. The image is stored through the existing persistent media service.</p>{coverFile && <p className="text-xs text-muted-foreground">Selected: {coverFile.name}</p>}</div>}
                <Textarea className="sm:col-span-2" placeholder="What will this group focus on?" value={description} onChange={event => setDescription(event.target.value)} rows={3} maxLength={1000} />
              </CardContent>
              <CardFooter className="relative z-10 gap-2">
                <Button type="submit" disabled={createGroupMutation.isPending || !name.trim() || !subject.trim()}>
                  {createGroupMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create Group
                </Button>
                <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Button>
              </CardFooter>
            </form>
          </Card>
        )}

        {profileGroupId !== null && (() => { const group = groups.find(item => item.id === profileGroupId); if (!group) return null; const isOwner = Number(group.creatorId) === Number(user?.id); const canManage = isOwner || group.canManage === true || group.members?.find(member => Number(member.id) === Number(user?.id))?.control?.canManageSettings === true; const groupSettings = group.settings ?? defaultSettings(group.id); return <div className="fixed inset-0 z-[60] overflow-y-auto bg-background/95 p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={group.name + " group profile"}><div className="relative mx-auto min-h-dvh w-full max-w-4xl overflow-hidden bg-card shadow-2xl sm:min-h-[calc(100dvh-2rem)] sm:rounded-2xl"><div className="relative min-h-64 bg-slate-900">{group.coverImageUrl ? <div className="absolute inset-0 [&_img]:!mb-0 [&_img]:!h-full [&_img]:!rounded-none [&_img]:!object-cover"><AuthenticatedGroupCover url={group.coverImageUrl} name={group.name} /></div> : <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-blue-950 to-amber-700" />}<div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-slate-950/10" /><Button type="button" variant="secondary" size="icon" className="absolute right-4 top-4 z-10" aria-label="Close group profile" onClick={() => setProfileGroupId(null)}><X className="h-5 w-5" /></Button><div className="absolute inset-x-5 bottom-5 text-white sm:inset-x-8"><p className="text-xs font-semibold uppercase tracking-[.2em] text-amber-200">{group.subject} · {group.grade || "All grades"}</p><h2 className="mt-2 text-3xl font-bold">{group.name}</h2><p className="mt-1 max-w-2xl text-sm text-white/85">{group.description || "A learning community on Dallyletter."}</p><p className="mt-3 text-xs text-white/80">Created by <UserProfileLink userId={group.creatorId} name={group.creatorName} showAvatar={false} className="inline-flex text-xs text-white/90" /> · {group.memberCount} members · {groupSettings.maxMembers} max</p></div></div><div className="grid gap-5 p-4 sm:p-8 md:grid-cols-[1.15fr_.85fr]"><section className="space-y-4"><div className="rounded-xl border p-4"><h3 className="font-semibold">About this group</h3><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{group.description || "The group owner has not added a description yet."}</p><p className="mt-3 text-xs text-muted-foreground">{group.topic ? "Topic: "+group.topic : "Topic not specified"} · {group.memberCount}/{groupSettings.maxMembers} members</p></div><div className="rounded-xl border p-4"><h3 className="font-semibold">Members and roles</h3><p className="mt-1 text-xs text-muted-foreground">Select a person to preview their group identity and visibility.</p><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{[{label:"Teachers",count:(group.members??[]).filter(m=>m.role==="teacher").length},{label:"Learners",count:(group.members??[]).filter(m=>m.role==="student"||m.role==="learner").length},{label:"Prefects",count:(group.members??[]).filter(m=>m.isPrefect).length},{label:"Managers",count:(group.members??[]).filter(m=>m.isManager||m.role==="manager").length}].map(item=><div key={item.label} className="rounded-lg bg-muted/50 p-3"><p className="text-xl font-bold">{item.count}</p><p className="text-xs text-muted-foreground">{item.label}</p></div>)}</div><div className="mt-3 space-y-2">{(group.members ?? []).map(member => <details key={member.id} className="rounded-lg bg-muted/50 p-3"><summary className="flex cursor-pointer list-none items-center gap-3"><span className="min-w-0 flex-1"><UserProfileLink userId={member.id} name={member.name} avatarUrl={member.avatarUrl} className="text-sm font-medium" /><span className="block text-xs text-muted-foreground">{member.id===group.creatorId?"Group owner":member.isManager||member.role==="manager"?"Manager":member.isPrefect?"Prefect":member.role==="teacher"?"Teacher":member.role==="student"||member.role==="learner"?"Learner":member.role||"Member"}</span></span><span className="text-xs text-muted-foreground">Preview</span></summary><div className="mt-3 border-t pt-3 text-sm"><p><strong>Role:</strong> {member.id===group.creatorId?"Owner":member.isManager||member.role==="manager"?"Manager":member.isPrefect?"Prefect":member.role==="teacher"?"Teacher":member.role==="student"||member.role==="learner"?"Learner":member.role||"Member"}</p><p><strong>Visibility:</strong> Visible in this group member list</p>{member.control && <p className="mt-1 text-xs text-muted-foreground">Controls: {[member.control.muted&&"muted",member.control.suspended&&"suspended",member.control.blocked&&"blocked",member.control.mediaBlocked&&"media blocked"].filter(Boolean).join(", ") || "No restrictions shown"}</p>}</div></details>)}</div>{(!group.members || group.members.length===0) && <p className="mt-2 text-sm text-muted-foreground">Member details are only available when the group API returns them.</p>}</div><div className="rounded-xl border p-4"><h3 className="font-semibold">Group rules</h3><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{groupSettings.rules || "No group rules have been published yet."}</p></div></section><aside className="space-y-4"><div className="rounded-xl border p-4"><h3 className="flex items-center gap-2 font-semibold"><MessageCircle className="h-4 w-4" />Group activity</h3><p className="mt-2 text-sm text-muted-foreground">Polls {groupSettings.allowPolls?"enabled":"disabled"} · Voice/media {groupSettings.allowMedia?"enabled":"disabled"} · {groupSettings.announcementsOnly?"Announcements only":"Open discussion"}</p><div className="mt-3 space-y-2">{(Array.isArray(profileMessages)?profileMessages:[]).slice(-4).reverse().map((message:any)=><div key={message.id} className="rounded-lg bg-muted/50 p-2"><UserProfileLink userId={message.senderId ?? message.sender?.id} name={message.senderName || message.sender?.name || "Group member"} showAvatar={false} className="text-xs font-medium" /><p className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">{message.content || (message.mediaUrl ? "Shared media" : "Activity")}</p></div>)}{(!Array.isArray(profileMessages)||profileMessages.length===0)&&<p className="text-sm text-muted-foreground">No recent activity yet.</p>}</div></div><div className="rounded-xl border p-4"><h3 className="font-semibold">Group cover image</h3><p className="mt-1 text-sm text-muted-foreground">Upload a group image that members will see at the top of this profile.</p>{(group.canManageSettings === true || group.canManage === true || group.members?.find(member => member.id === user?.id)?.control?.canManageSettings === true) ? <><input ref={groupCoverInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Choose group cover image" onChange={event => void uploadGroupCover(group.id, event.target.files?.[0])} /><Button type="button" className="mt-3 w-full" variant="outline" disabled={uploadingCoverGroupId===group.id} onClick={() => groupCoverInputRef.current?.click()}>{uploadingCoverGroupId===group.id ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Uploading cover…</> : <><ImagePlus className="mr-2 h-4 w-4" />{group.coverImageUrl ? "Replace group cover" : "Upload group cover"}</>}</Button></> : <p className="mt-2 text-xs text-muted-foreground">Group creator or authorized manager access is required to change the cover.</p>}</div><div className="rounded-xl border p-4"><h3 className="font-semibold">Group settings</h3><div className="mt-3 space-y-2 text-sm"><p className="flex justify-between gap-3"><span className="text-muted-foreground">Maximum size</span><strong>{groupSettings.maxMembers}</strong></p><p className="flex justify-between gap-3"><span className="text-muted-foreground">Polls</span><strong>{groupSettings.allowPolls?"On":"Off"}</strong></p><p className="flex justify-between gap-3"><span className="text-muted-foreground">Voice/media</span><strong>{groupSettings.allowMedia?"On":"Off"}</strong></p><p className="flex justify-between gap-3"><span className="text-muted-foreground">Posting</span><strong>{groupSettings.announcementsOnly?"Moderators":"Members"}</strong></p></div>{canManage && <Button type="button" className="mt-4 w-full" onClick={() => {setProfileGroupId(null);void openSettings(group.id);}}><Settings2 className="mr-2 h-4 w-4" />Edit group settings</Button>}</div><div className="grid gap-2"><Button type="button" className="w-full" onClick={() => {setProfileGroupId(null); if(group.isMember || group.members?.some(member=>member.id===user?.id)) window.location.assign("/student/chat?groupId="+group.id); else handleJoinGroup(group.id);}}><MessageCircle className="mr-2 h-4 w-4" />{group.isMember || group.members?.some(member=>member.id===user?.id)?"Open group chat":"Join group to chat"}</Button>{(isOwner || user?.role === "owner" || String(user?.role) === "platform_owner") && <Button type="button" variant="outline" className="w-full" onClick={() => {setProfileGroupId(null);void openSettings(group.id);}}><ImagePlus className="mr-2 h-4 w-4" />Profile and owner settings</Button>}</div></aside></div></div></div>; })()}

        {editingGroupId && settings && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-background/95 p-3 sm:p-6"><Card className="mx-auto min-h-[calc(100dvh-1.5rem)] w-full max-w-5xl border-primary/30 shadow-2xl">
            <CardHeader className="border-b"><div className="flex items-center justify-between gap-3"><div><CardTitle className="text-xl sm:text-2xl">Group settings</CardTitle><CardDescription>Full-screen settings for easier reading and safer editing. These controls are enforced by the chat API for every member.</CardDescription></div><Button type="button" variant="outline" size="icon" aria-label="Open group profile" title="Group profile" onClick={()=>setProfileGroupId(editingGroupId)}><UserRound className="h-4 w-4"/></Button></div></CardHeader>
            {settingsLoading ? (
              <CardContent className="flex justify-center p-8"><Loader2 className="h-6 w-6 animate-spin" /></CardContent>
            ) : (
              <form onSubmit={saveSettings}>
                <CardContent className="space-y-4">
                  {(user?.role === "owner" || user?.isManager === true || Number(groups.find(item => item.id === settings.groupId)?.creatorId) === Number(user?.id)) && <div className="grid gap-3 sm:grid-cols-2">
                    <div><label className="text-sm font-medium" htmlFor="group-grade">Grade / Form</label><Select value={profileGrade || "all"} onValueChange={value => setProfileGrade(value === "all" ? "" : value)}><SelectTrigger id="group-grade" className="mt-1" aria-label="Group grade or form"><SelectValue placeholder="All grades / forms" /></SelectTrigger><SelectContent><SelectItem value="all">All grades / forms</SelectItem>{ACADEMIC_GRADE_OPTIONS.map(option=><SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select></div>
                    <div><label className="text-sm font-medium" htmlFor="group-topic">Topic</label><Input id="group-topic" className="mt-1" value={profileTopic} onChange={event => setProfileTopic(event.target.value)} maxLength={120} /></div>
                    {(groups.find(item => item.id === settings.groupId)?.canManage === true || groups.find(item => item.id === settings.groupId)?.members?.find(member => member.id === user?.id)?.control?.canManageSettings === true) && <div className="sm:col-span-2"><label className="text-sm font-medium" htmlFor="group-cover-replace">Replace cover image</label><Input id="group-cover-replace" className="mt-1" type="file" accept="image/*" onChange={event => setProfileCoverFile(event.target.files?.[0] ?? null)} /><p className="mt-1 text-xs text-muted-foreground">{profileCoverFile ? profileCoverFile.name : "The group creator or authorized manager can replace this cover image."}</p></div>}
                  </div>}
                  <div>
                    <label className="text-sm font-medium" htmlFor="group-rules">Group rules</label>
                    <Textarea id="group-rules" className="mt-1" value={settings.rules ?? ""} onChange={event => setSettings({ ...settings, rules: event.target.value })} rows={4} maxLength={4000} placeholder="Share the rules members should follow." />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {([
                      ["announcementsOnly", "Announcements only", "Only moderators can post messages."],
                      ["allowPolls", "Allow polls", "Members can create and vote in group polls."],
                      ["allowMedia", "Allow voice messages", "Members can send audio messages."],
                    ] as const).map(([key, label, help]) => (
                      <label key={key} className="flex items-start gap-3 rounded-lg border p-3">
                        <input type="checkbox" className="mt-1 h-4 w-4" checked={settings[key]} onChange={event => setSettings({ ...settings, [key]: event.target.checked })} />
                        <span><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-muted-foreground">{help}</span></span>
                      </label>
                    ))}
                  </div>
                  <div className="max-w-xs">
                    <label className="text-sm font-medium" htmlFor="max-members">Maximum members</label>
                    <Input id="max-members" className="mt-1" type="number" min={2} max={1024} value={settings.maxMembers} onChange={event => setSettings({ ...settings, maxMembers: Math.max(2, Math.min(1024, Number(event.target.value) || 2)) })} />
                  </div>
                </CardContent>
                <CardFooter className="relative z-10 gap-2">
                  <Button type="submit" disabled={busyGroup === settings.groupId}>Save settings</Button>
                  <Button type="button" variant="ghost" onClick={() => { setEditingGroupId(null); setSettings(null); }}>Cancel</Button>
                </CardFooter>
              </form>
            )}
          </Card></div>
        )}

        {isLoading ? (
          <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : isError ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
              <p className="font-medium">Study groups could not be loaded.</p>
              <p className="text-sm text-muted-foreground">Check your connection and try again.</p>
              <Button variant="outline" onClick={() => void refetch()}><RefreshCw className="mr-2 h-4 w-4" />Retry</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">            {groups.length === 0 ? (
              <div className="col-span-full rounded-xl border bg-card p-10 text-center">
                <Users className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
                <p className="font-medium">No study groups yet</p>
                <p className="mt-1 text-sm text-muted-foreground">Create the first group for your class or subject.</p>
              </div>
            ) : groupSlides.map(([slideKey, slideGroups]) => (
              <section key={slideKey} className="col-span-full min-w-0 space-y-3">
                <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">{slideKey}</h2><span className="text-xs text-muted-foreground">{slideGroups.length} group{slideGroups.length === 1 ? "" : "s"}</span></div>
                <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3">
                  {slideGroups.map(group => {
              const isMember = group.isMember ?? group.members?.some(member => member.id === user?.id) ?? false;
              const isOwner = Number(group.creatorId) === Number(user?.id);
              const selectedControl = group.members?.find(member => member.id === user?.id)?.control;
              const canManage = isOwner || (group.canManageSettings ?? group.canManage ?? false) || (selectedControl?.canManageSettings === true && !(selectedControl as any)?.blocked && !(selectedControl as any)?.suspended && !(selectedControl as any)?.muted);
               const canChat = group.canChat === true || isMember || group.canManage === true;
              const groupSettings = group.settings ?? defaultSettings(group.id);
              return (
                <Card key={group.id} className="dl-study-group-card relative flex h-full w-[min(88vw,360px)] shrink-0 snap-start flex-col overflow-hidden transition-shadow hover:shadow-md">
                  <CardHeader className="dl-study-group-card-header relative z-10 text-white">
                    <button type="button" onClick={() => setProfileGroupId(group.id)} aria-label={`Open ${group.name} group hub`} className="block w-full text-left"><AuthenticatedGroupCover url={group.coverImageUrl || ""} name={group.name} /></button>
                    {(group.canManageSettings === true || group.canManage === true || group.members?.find(member => member.id === user?.id)?.control?.canManageSettings === true) && <div className="flex justify-end"><label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background/90 px-3 py-1.5 text-xs font-medium text-foreground shadow-sm hover:bg-background"><ImagePlus className="h-3.5 w-3.5" />{group.coverImageUrl ? "Change cover" : "Upload cover"}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={`Upload cover for ${group.name}`} onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void uploadGroupCover(group.id, file); }} /></label></div>}
                    <div className="flex items-start justify-between gap-2">
                      <Badge variant="secondary">{group.subject}</Badge>
                      <div className={`dl-study-group-capacity ${group.memberCount > groupSettings.maxMembers ? "dl-study-group-capacity-over" : ""} flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold`}><Users className="h-3.5 w-3.5" /><span>{group.memberCount} / {groupSettings.maxMembers} members</span></div>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2"><CardTitle className="text-xl"><button type="button" className="text-left hover:underline focus-visible:underline" onClick={() => { const role=String(user?.role||"").toLowerCase(); const base=role==="teacher"?"/teacher/chat":role==="owner"||role==="admin"||role==="platform_owner"?"/admin/chat":["manager","senior_manager","junior_manager"].includes(role)?"/manager/chat":"/student/chat"; window.location.href = `${base}?groupId=${group.id}`; }} disabled={!canChat}>{group.name}</button></CardTitle><Button type="button" size="icon" variant="outline" aria-label={`Open ${group.name} group profile`} title="Group profile" onClick={() => setProfileGroupId(group.id)}><UserRound className="h-4 w-4" /></Button></div>
                    <CardDescription className="dl-study-group-card-meta">Created by {group.creatorName}{group.grade ? ` · ${group.grade}` : ""}{group.topic ? ` · ${group.topic}` : ""}</CardDescription>
                    {isMember && <Badge className="mt-2 w-fit" variant="outline">Joined</Badge>}
                  </CardHeader>
                  <CardContent className="dl-study-group-card-content relative z-10 flex-1 space-y-4">
                    <p className="text-sm text-muted-foreground">{group.description || "No description provided."}</p>
                    {isMember && groupSettings.rules && (
                      <div className="rounded-lg bg-muted/60 p-3">
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wide">Group rules</p>
                        <p className="whitespace-pre-wrap text-sm text-muted-foreground">{groupSettings.rules}</p>
                      </div>
                    )}
                    <div className="dl-study-group-feature-row flex flex-wrap gap-2 text-xs text-muted-foreground">
                      <span className="dl-study-group-feature-chip inline-flex items-center gap-1"><BarChart3 className="h-3.5 w-3.5" />{groupSettings.allowPolls ? "Polls on" : "Polls off"}</span>
                      <span className="dl-study-group-feature-chip inline-flex items-center gap-1"><Mic className="h-3.5 w-3.5" />{groupSettings.allowMedia ? "Voice on" : "Voice off"}</span>
                      {groupSettings.announcementsOnly && <span className="dl-study-group-feature-chip inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" />Announcements only</span>}
                    </div>
                    {group.members && group.members.length > 0 && (() => {
                      const creator = group.members.find(member => member.id === group.creatorId) ?? group.members[0];
                      const activeMember = group.members.find(member => member.id !== creator.id) ?? creator;
                      const previewMembers = [creator, activeMember].filter((member, index, all) => member && all.findIndex(item => item.id === member.id) === index);
                      return <div className="border-t pt-4">
                        <div className="mb-3 flex items-center gap-2" aria-label="Group members preview">
                          {previewMembers.map((member, index) => <UserProfileLink key={member.id} userId={member.id} name={member.name} avatarUrl={member.avatarUrl} className="text-[0px]" />)}
                        </div>
                        <details>
                          <summary className="cursor-pointer list-none text-xs font-semibold text-foreground/70 hover:text-primary">MEMBERS ({group.memberCount})</summary>
                          <div className="mt-3 space-y-2">
                            <div className="space-y-2">
                          {group.members.map(member => (
                            <div key={member.id} className="flex items-center gap-2">
                              <UserProfileLink userId={member.id} name={member.name + (member.id === group.creatorId ? " · owner" : "")} avatarUrl={member.avatarUrl} className="min-w-0 flex-1 text-xs" />
                              {member.control && <span className="text-[10px] text-muted-foreground">{[member.control.muted && "muted",member.control.suspended && "suspended",member.control.blocked && "blocked",member.control.mediaBlocked && "voice blocked"].filter(Boolean).join(" · ")}</span>}
                            </div>
                          ))}
                            </div>
                          </div>
                        {canManage && group.members.some(member => member.id !== group.creatorId) && (() => {
                          const targets = group.members.filter(member => member.id !== group.creatorId);
                          const targetId = moderationTargetByGroup[group.id] ?? targets[0]?.id;
                          const target = targets.find(member => member.id === targetId) ?? targets[0];
                          if (!target) return null;
                          return <div className="mt-3 space-y-3 rounded-xl border bg-muted/20 p-3">
                            <label className="block text-xs font-semibold" htmlFor={`moderation-target-${group.id}`}>Manage a member</label>
                            <select id={`moderation-target-${group.id}`} aria-label="Select group member to manage" className="h-11 w-full rounded-lg border-2 border-[#0f2a5a]/70 bg-white px-3 text-sm font-semibold text-[#0f2a5a] shadow-sm ring-1 ring-[#0f2a5a]/10 transition-colors hover:border-[#0f2a5a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f2a5a] dark:border-[#8fb4ec]/75 dark:bg-slate-950 dark:text-[#dbeafe] dark:hover:border-[#8fb4ec]" value={target.id} onChange={event => setModerationTargetByGroup(current => ({...current,[group.id]:Number(event.target.value)}))}>
                              {targets.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
                            </select>
                            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                              <Button type="button" variant={target.control?.muted ? "destructive" : "outline"} size="sm" className={target.control?.muted ? "min-h-10 whitespace-normal border-red-600 bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 dark:border-red-500 dark:bg-red-700 dark:text-white" : "min-h-10 whitespace-normal border-2 border-[#0f2a5a]/60 bg-white px-3 text-xs font-semibold text-[#0f2a5a] shadow-sm ring-1 ring-[#0f2a5a]/10 transition-colors hover:border-[#0f2a5a] hover:bg-[#0f2a5a]/[0.06] focus-visible:ring-2 focus-visible:ring-[#0f2a5a] dark:border-[#8fb4ec]/75 dark:bg-slate-950 dark:text-[#dbeafe] dark:hover:border-[#8fb4ec] dark:hover:bg-[#0f2a5a]/30"} onClick={() => void toggleMemberControl(group.id,target,"muted")} disabled={busyGroup===group.id}>{target.control?.muted ? "Unmute" : "Mute"}</Button>
                              <Button type="button" variant={target.control?.mediaBlocked ? "destructive" : "outline"} size="sm" className={target.control?.mediaBlocked ? "min-h-10 whitespace-normal border-red-600 bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 dark:border-red-500 dark:bg-red-700 dark:text-white" : "min-h-10 whitespace-normal border-2 border-[#0f2a5a]/60 bg-white px-3 text-xs font-semibold text-[#0f2a5a] shadow-sm ring-1 ring-[#0f2a5a]/10 transition-colors hover:border-[#0f2a5a] hover:bg-[#0f2a5a]/[0.06] focus-visible:ring-2 focus-visible:ring-[#0f2a5a] dark:border-[#8fb4ec]/75 dark:bg-slate-950 dark:text-[#dbeafe] dark:hover:border-[#8fb4ec] dark:hover:bg-[#0f2a5a]/30"} onClick={() => void toggleMemberControl(group.id,target,"mediaBlocked")} disabled={busyGroup===group.id}>{target.control?.mediaBlocked ? "Allow voice" : "Block voice"}</Button>
                              <Button type="button" variant={target.control?.blocked ? "destructive" : "outline"} size="sm" className={target.control?.blocked ? "min-h-10 whitespace-normal border-red-600 bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 dark:border-red-500 dark:bg-red-700 dark:text-white" : "min-h-10 whitespace-normal border-2 border-[#0f2a5a]/60 bg-white px-3 text-xs font-semibold text-[#0f2a5a] shadow-sm ring-1 ring-[#0f2a5a]/10 transition-colors hover:border-[#0f2a5a] hover:bg-[#0f2a5a]/[0.06] focus-visible:ring-2 focus-visible:ring-[#0f2a5a] dark:border-[#8fb4ec]/75 dark:bg-slate-950 dark:text-[#dbeafe] dark:hover:border-[#8fb4ec] dark:hover:bg-[#0f2a5a]/30"} onClick={() => void toggleMemberControl(group.id,target,"blocked")} disabled={busyGroup===group.id}>{target.control?.blocked ? "Unblock" : "Block"}</Button>
                              <Button type="button" variant={target.control?.suspended ? "destructive" : "outline"} size="sm" className={target.control?.suspended ? "min-h-10 whitespace-normal border-red-600 bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 dark:border-red-500 dark:bg-red-700 dark:text-white" : "min-h-10 whitespace-normal border-2 border-[#0f2a5a]/60 bg-white px-3 text-xs font-semibold text-[#0f2a5a] shadow-sm ring-1 ring-[#0f2a5a]/10 transition-colors hover:border-[#0f2a5a] hover:bg-[#0f2a5a]/[0.06] focus-visible:ring-2 focus-visible:ring-[#0f2a5a] dark:border-[#8fb4ec]/75 dark:bg-slate-950 dark:text-[#dbeafe] dark:hover:border-[#8fb4ec] dark:hover:bg-[#0f2a5a]/30"} onClick={() => void toggleMemberControl(group.id,target,"suspended")} disabled={busyGroup===group.id}>{target.control?.suspended ? "Unsuspend" : "Suspend"}</Button>
                              <Button type="button" variant={target.control?.canManageSettings ? "secondary" : "outline"} size="sm" className={target.control?.canManageSettings ? "min-h-10 whitespace-normal border-sky-700 bg-sky-100 px-3 text-xs font-semibold text-sky-950 hover:bg-sky-200 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-100" : "min-h-10 whitespace-normal border-2 border-[#0f2a5a]/60 bg-white px-3 text-xs font-semibold text-[#0f2a5a] shadow-sm ring-1 ring-[#0f2a5a]/10 transition-colors hover:border-[#0f2a5a] hover:bg-[#0f2a5a]/[0.06] focus-visible:ring-2 focus-visible:ring-[#0f2a5a] dark:border-[#8fb4ec]/75 dark:bg-slate-950 dark:text-[#dbeafe] dark:hover:border-[#8fb4ec] dark:hover:bg-[#0f2a5a]/30"} onClick={() => void toggleMemberControl(group.id,target,"canManageSettings")} disabled={busyGroup===group.id}>{target.control?.canManageSettings ? "Remove settings access" : "Grant settings access"}</Button>
                              {isOwner && <Button type="button" variant="ghost" size="sm" className="min-h-10 whitespace-normal border border-red-300 bg-red-50 px-3 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950 dark:text-red-200 dark:hover:bg-red-900" onClick={() => { if(!window.confirm(`Remove ${target.name} from this group?`)) return; void apiJson(`/api/study-groups/${group.id}/members/${target.id}`,{method:"DELETE"}).then(()=>{toast({title:"Member removed"});refresh();}).catch(error=>toast({variant:"destructive",title:"Could not remove member",description:error instanceof Error?error.message:"Try again."})); }} disabled={busyGroup===group.id}><UserMinus className="mr-1 h-3.5 w-3.5"/>Remove member</Button>}
                            </div>
                          </div>;
                        })()}
                         </details>
                      </div>;
                    })()}
                  </CardContent>
                  <CardFooter className="dl-study-group-card-footer relative z-10 flex flex-wrap gap-2 border-t pt-4">
                    {(isOwner || group.canManage === true) && <Button type="button" variant="ghost" size="icon" aria-label={`Delete study group ${group.name}`} title="Delete group" className="h-8 w-8 shrink-0 border border-red-300 text-red-700 hover:border-red-500 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-600 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950" disabled={busyGroup === group.id} onClick={() => {
                      if (!window.confirm(`Permanently delete "${group.name}" and its members, messages, polls, settings and moderation records from Dallyletter? This cannot be undone.`)) return;
                      setBusyGroup(group.id);
                      void apiJson<{ok:boolean;deleted:boolean;deletedGroupName:string;mediaCleanupPending?:boolean;mediaCleanupFailedCount?:number;mediaCleanupErrors?:string[]}>(`/api/study-groups/${group.id}`,{method:"DELETE"}).then(result=>{if(!result || !result.deleted)throw new Error("The server did not confirm group deletion.");toast({title:"Study group permanently deleted",description:result.deletedGroupName+(result.mediaCleanupPending?` · ${result.mediaCleanupFailedCount||0} attachment(s) still need storage cleanup${result.mediaCleanupErrors?.[0]?": "+result.mediaCleanupErrors[0]:""}`:"")});if(editingGroupId===group.id){setEditingGroupId(null);setSettings(null);}refresh();}).catch(error=>toast({variant:"destructive",title:"Group deletion failed",description:error instanceof Error?error.message:"Try again."})).finally(()=>setBusyGroup(null));
                    }}><Trash2 className="h-4 w-4" /></Button>}
                    {canManage && <Button variant="outline" className="gap-2" onClick={() => void openSettings(group.id)} disabled={busyGroup === group.id}><Settings2 className="h-4 w-4" />Settings</Button>}
                    {(isOwner || group.canManage === true) && <Button variant="ghost" size="sm" onClick={() => {
                      if (!window.confirm("Clear all messages AND all study-group polls (including their votes and options)? This cannot be undone.")) return;
                      setBusyGroup(group.id);
                      void (async () => {
                        let messageCount = 0;
                        let mediaNote = "";
                        try {
                          const messages = await apiJson<{deleted?:boolean;deletedMessageCount?:number;mediaCleanupPending?:boolean;mediaCleanupFailedCount?:number;mediaCleanupErrors?:string[]}>(`/api/study-groups/${group.id}/messages`, { method: "DELETE" });
                          if (!messages?.deleted) throw new Error("The server did not confirm message deletion.");
                          messageCount = messages.deletedMessageCount || 0;
                          mediaNote = messages.mediaCleanupPending ? `; ${messages.mediaCleanupFailedCount||0} attachment(s) still need storage cleanup${messages.mediaCleanupErrors?.[0]?": "+messages.mediaCleanupErrors[0]:""}` : "";
                          const polls = await apiJson<{deleted?:boolean;deletedPollCount?:number}>(`/api/chat/groups/${group.id}/polls`, { method: "DELETE" });
                          if (!polls?.deleted) throw new Error("Messages were cleared, but the server did not confirm poll deletion.");
                          toast({ title: "Group chat and polls cleared", description: `${messageCount} message(s) and ${polls.deletedPollCount||0} poll(s), including all votes, deleted${mediaNote}` });
                        } catch (error) {
                          toast({ variant: "destructive", title: "Group cleanup incomplete", description: error instanceof Error ? error.message : "Some messages or polls may remain. Refresh and retry." });
                        } finally { setBusyGroup(null); }
                      })();
                    }} disabled={busyGroup === group.id}>Clear chat & polls</Button>}
                    {canChat && <Button type="button" variant="secondary" className="min-w-[130px] flex-1 gap-2" onClick={() => { const role=String(user?.role||"").toLowerCase(); const base=role==="teacher"?"/teacher/chat":role==="owner"||role==="admin"||role==="platform_owner"?"/admin/chat":["manager","senior_manager","junior_manager"].includes(role)?"/manager/chat":"/student/chat"; window.location.href = `${base}?groupId=${group.id}`; }}><MessageSquare className="h-4 w-4" />Open group chat</Button>}
                    {isMember ? (
                      <Button variant="secondary" className="min-w-[130px] flex-1 gap-2" onClick={() => handleLeaveGroup(group.id)} disabled={isOwner || leaveGroupMutation.isPending}>
                        {isOwner ? <Users className="h-4 w-4" /> : <LogOut className="h-4 w-4" />}{isOwner ? "Group Owner" : "Leave Group"}
                      </Button>
                    ) : canChat ? (
                      <Badge variant="outline" className="min-w-[130px] flex-1 justify-center py-2">Authorized access</Badge>
                    ) : (
                      <Button className="min-w-[130px] flex-1 gap-2" onClick={() => handleJoinGroup(group.id)} disabled={joinGroupMutation.isPending || group.memberCount >= groupSettings.maxMembers}><Users className="h-4 w-4" />{group.memberCount >= groupSettings.maxMembers ? "Group Full" : "Join Group"}</Button>
                    )}
                  </CardFooter>
                </Card>
              );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}