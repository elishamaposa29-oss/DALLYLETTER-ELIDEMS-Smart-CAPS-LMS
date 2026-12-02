import { Router } from "express";
import { idempotencyMiddleware } from "../lib/idempotency";
import multer from "multer";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  exercisesTable, exerciseAnswersTable, exerciseOptionsTable, exerciseQuestionsTable,
  exerciseSubmissionsTable, lessonsTable, auditLogsTable, usersTable,
} from "@workspace/db/schema";
import { canManageAcademicContent, canAccessManager, isOwnerRole, requireAuth } from "../lib/auth-middleware";
import { canModerateUser } from "../lib/role-access";
import { managerHasPermission, requireManagerPermissionIfManager } from "../lib/manager-permission-policy";
import { getAIProvider } from "../lib/ai-provider";
import { hasContentPermission } from "../lib/content-permissions";
import { queueAIContentSafety } from "../lib/ai-content-safety";
import { createMediaStorageKey, ensureMediaDirectory, getMediaDirectory, isAllowedMediaType, MAX_MEDIA_SIZE_BYTES, persistUploadedMedia, isCloudQuotaExceeded, removeStoredMedia } from "../lib/media-storage";

const router = Router();
const learnerRole = "student";
const MAX_EXERCISES_PER_LESSON = 20;
const questionTypes = new Set(["input", "poll", "drawbox"]);
const exerciseQuestionMediaUpload = multer({
  storage: multer.diskStorage({
    destination: async (_req, _file, callback) => {
      try { await ensureMediaDirectory(); callback(null, getMediaDirectory()); }
      catch (error) { callback(error as Error, ""); }
    },
    filename: (_req, _file, callback) => callback(null, createMediaStorageKey()),
  }),
  limits: { fileSize: MAX_MEDIA_SIZE_BYTES },
  fileFilter: (_req, file, callback) => callback(null, isAllowedMediaType(file.mimetype)),
});
const exerciseAnswerMediaUpload = multer({
  storage: multer.diskStorage({
    destination: async (_req, _file, callback) => {
      try { await ensureMediaDirectory(); callback(null, getMediaDirectory()); }
      catch (error) { callback(error as Error, ""); }
    },
    filename: (_req, _file, callback) => callback(null, createMediaStorageKey()),
  }),
  limits: { fileSize: MAX_MEDIA_SIZE_BYTES },
  fileFilter: (_req, file, callback) => callback(null, isAllowedMediaType(file.mimetype)),
});

router.post("/answer-media", requireAuth, (req,res):void => {
  if (req.currentUser?.role !== learnerRole) { res.status(403).json({error:"Student access required"}); return; }
  exerciseAnswerMediaUpload.single("file")(req,res,(error) => {
    if (error instanceof multer.MulterError) { res.status(400).json({error:"A supported answer file up to 250 MB is required"}); return; }
    if (error) { res.status(400).json({error:"A supported answer file is required"}); return; }
    if (!req.file) { res.status(400).json({error:"A supported answer file is required"}); return; }
    const file = req.file;
    void persistUploadedMedia(file.filename, file.mimetype, file.path, { userId: Number(req.currentUser!.id), category: "exercise", fileName: file.originalname }).then(() => {
      if (res.headersSent) return;
      res.status(201).json({
        mediaUrl: `/api/lessons/media/${file.filename}?type=${encodeURIComponent(file.mimetype)}`,
        storageKey: file.filename,
        fileName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
      });
    }).catch(async (error) => {
      const { unlink } = await import("node:fs/promises");
      await unlink(file.path).catch(() => undefined);
      if (!res.headersSent && isCloudQuotaExceeded(error)) { res.status(413).json({code:"CLOUD_QUOTA_EXCEEDED",error:"Your 10 GiB cloud storage allowance is full."}); return; }
      if (!res.headersSent) res.status(503).json({error:"Persistent media storage is unavailable. Configure durable object storage and retry."});
    });
  });
});

function parseId(value: unknown): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}
async function canManagerAccessTeacherRecord(user: NonNullable<Express.Request["currentUser"]>, teacherId: number, permissionKey: string): Promise<boolean> {
  if (isOwnerRole(user.role)) return true;
  if (!canAccessManager(user) || !(await managerHasPermission(user, permissionKey))) return false;
  const [target] = await db.select({ role: usersTable.role, isManager: usersTable.isManager, managerLevel: usersTable.managerLevel }).from(usersTable).where(eq(usersTable.id, teacherId));
  return Boolean(target && canModerateUser(user, target));
}
async function canManageExerciseForUser(user: NonNullable<Express.Request["currentUser"]>, createdBy: number, permissionKey: string, exerciseId?: number, contentAction?: "edit"|"delete"): Promise<boolean> {
  if (isOwnerRole(user.role)) return true;
  if (canAccessManager(user)) return canManagerAccessTeacherRecord(user, createdBy, permissionKey);
  if (user.role === "teacher" && Number(createdBy) === Number(user.id)) return true;
  if (exerciseId && contentAction) return hasContentPermission(user.id,"exercise",exerciseId,contentAction);
  return false;
}
router.post("/question-media", requireAuth, requireManagerPermissionIfManager("users.override.teacher"), (req,res,next):void => {
  const user = req.currentUser!;
  if (!canManageAcademicContent(user)) { res.status(403).json({error:"Teacher or owner access required"}); return; }
  exerciseQuestionMediaUpload.single("file")(req,res,(error) => {
    if (error instanceof multer.MulterError) { res.status(400).json({error:"A supported question attachment up to 250 MB is required"}); return; }
    if (error) { next(error); return; }
    const file = req.file;
    if (!file) { res.status(400).json({error:"A supported question attachment is required"}); return; }
    const exerciseId = parseId(req.body?.exerciseId);
    const questionId = parseId(req.body?.questionId);
    const discardTemporaryFile = async () => { const { unlink } = await import("node:fs/promises"); await unlink(file.path).catch(() => undefined); };
    (async () => {
      if (!exerciseId || !questionId) { await discardTemporaryFile(); res.status(400).json({error:"Valid exerciseId and questionId are required"}); return; }
      const [exercise] = await db.select().from(exercisesTable).where(eq(exercisesTable.id, exerciseId));
      if (!exercise) { await discardTemporaryFile(); res.status(404).json({error:"Exercise not found"}); return; }
      if (!(await canManageExerciseForUser(user, exercise.createdBy, "users.override.teacher", exerciseId, "edit"))) { await discardTemporaryFile(); res.status(403).json({error:"You can only attach media to your own exercise"}); return; }
      const [question] = await db.select().from(exerciseQuestionsTable).where(and(eq(exerciseQuestionsTable.id, questionId),eq(exerciseQuestionsTable.exerciseId,exerciseId)));
      if (!question) { await discardTemporaryFile(); res.status(404).json({error:"Question not found in this exercise"}); return; }
      const config = question.config && typeof question.config === "object" && !Array.isArray(question.config) ? question.config as Record<string, unknown> : {};
      const previousAttachment = config.attachment && typeof config.attachment === "object" && !Array.isArray(config.attachment)
        ? config.attachment as Record<string, unknown>
        : {};
      const previousStorageKey = typeof previousAttachment.url === "string"
        ? previousAttachment.url.match(/\/api\/lessons\/media\/([a-f0-9-]{36})/i)?.[1]
        : null;
      const attachmentUrl = `/api/lessons/media/${file.filename}?type=${encodeURIComponent(file.mimetype)}`;
      let mediaPersisted = false;
      try {
        await persistUploadedMedia(file.filename, file.mimetype, file.path, { userId: Number(user.id), category: "exercise", fileName: file.originalname });
        mediaPersisted = true;
        const [updatedQuestion] = await db.update(exerciseQuestionsTable)
          .set({ config: { ...config, attachment: { url: attachmentUrl, fileName: file.originalname, mimeType: file.mimetype, size: file.size } } })
          .where(and(eq(exerciseQuestionsTable.id, question.id), eq(exerciseQuestionsTable.exerciseId, exerciseId)))
          .returning({ id: exerciseQuestionsTable.id });
        if (!updatedQuestion) throw new Error("Question attachment target disappeared before save");
      } catch (error) {
        if (mediaPersisted) await removeStoredMedia(file.filename).catch(() => undefined);
        else await discardTemporaryFile();
        if (isCloudQuotaExceeded(error)) { res.status(413).json({code:"CLOUD_QUOTA_EXCEEDED",error:"Your 10 GiB cloud storage allowance is full."}); return; }
        res.status(503).json({error:"Persistent media storage is unavailable or the attachment could not be saved. Please retry."});
        return;
      }
      if (previousStorageKey && previousStorageKey !== file.filename) {
        await removeStoredMedia(previousStorageKey).catch(() => undefined);
      }
      res.status(201).json({attachmentUrl,fileName:file.originalname,mimeType:file.mimetype,size:file.size});
    })().catch(next);
  });
});

async function writeAudit(userId: number, action: string, targetId: number, details: Record<string, unknown>) {
  await db.insert(auditLogsTable).values({ action, category: "exercise", performedBy: userId, targetType: "exercise", targetId, details: JSON.stringify(details) });
}

router.get("/lessons/:lessonId/exercises", requireAuth, requireManagerPermissionIfManager("recordbook.view"), async (req,res):Promise<void> => {
  const lessonId=parseId(req.params.lessonId);
  if(!lessonId){res.status(400).json({error:"Invalid lesson id"});return;}
  const published=await db.select().from(exercisesTable).where(and(eq(exercisesTable.lessonId,lessonId),eq(exercisesTable.status,"published"))).orderBy(desc(exercisesTable.createdAt));
  if(req.currentUser && canManageAcademicContent(req.currentUser)){
    const user=req.currentUser;
    const rows = await db.select().from(exercisesTable).where(eq(exercisesTable.lessonId,lessonId)).orderBy(desc(exercisesTable.createdAt));
    if (isOwnerRole(user.role)) { res.json(rows); return; }
    const visibleRows = await Promise.all(rows.map(async exercise => await canManageExerciseForUser(user, exercise.createdBy, "recordbook.view", exercise.id, "edit") ? exercise : null));
    res.json(visibleRows.filter((exercise): exercise is typeof rows[number] => exercise !== null));return;
  }
  const learnerId=req.currentUser?.role===learnerRole ? req.currentUser.id : null;
  if(!learnerId){res.json(published);return;}
  const withStatus=await Promise.all(published.map(async exercise=>{
    const [submission]=await db.select({attemptNumber:exerciseSubmissionsTable.attemptNumber,status:exerciseSubmissionsTable.status,totalScore:exerciseSubmissionsTable.totalScore,percentage:exerciseSubmissionsTable.percentage,submittedAt:exerciseSubmissionsTable.submittedAt,returnedAt:exerciseSubmissionsTable.returnedAt}).from(exerciseSubmissionsTable).where(and(eq(exerciseSubmissionsTable.exerciseId,exercise.id),eq(exerciseSubmissionsTable.learnerId,learnerId))).orderBy(desc(exerciseSubmissionsTable.attemptNumber)).limit(1);
    return {...exercise, submissionStatus:submission?.status??"not_started", submission:submission??null};
  }));
  res.json(withStatus);
});

router.get("/:id",requireAuth,requireManagerPermissionIfManager("recordbook.view"),async(req,res):Promise<void>=>{
  const exerciseId=parseId(req.params.id);if(!exerciseId){res.status(400).json({error:"Invalid exercise id"});return;}
  const user=req.currentUser!;
  const [exercise]=await db.select().from(exercisesTable).where(eq(exercisesTable.id,exerciseId));
  if(!exercise){res.status(404).json({error:"Exercise not found"});return;}
  if (canAccessManager(user) && !isOwnerRole(user.role) && !(await canManageExerciseForUser(user, exercise.createdBy, "recordbook.view", exercise.id, "edit"))) { res.status(404).json({error:"Exercise not found"}); return; }
  if(exercise.status!=="published"){
    if(!canManageAcademicContent(user)){res.status(404).json({error:"Exercise not found"});return;}
    if(!(await canManageExerciseForUser(user,exercise.createdBy,"recordbook.view",exercise.id,"edit"))){res.status(404).json({error:"Exercise not found"});return;}
  }
  const questions=await db.select().from(exerciseQuestionsTable).where(eq(exerciseQuestionsTable.exerciseId,exercise.id)).orderBy(asc(exerciseQuestionsTable.position));
  const learnerView=!canManageAcademicContent(user);
  let hasSubmittedAttempt=false;
  if(learnerView){const [latestSubmission]=await db.select({status:exerciseSubmissionsTable.status}).from(exerciseSubmissionsTable).where(and(eq(exerciseSubmissionsTable.exerciseId,exercise.id),eq(exerciseSubmissionsTable.learnerId,user.id))).orderBy(desc(exerciseSubmissionsTable.attemptNumber)).limit(1);hasSubmittedAttempt=Boolean(latestSubmission&&["submitted","ai_partial","ai_marked_pending_return","marked"].includes(latestSubmission.status));}
  const visibleQuestions=questions.map(question=>{if(!learnerView)return question;const config=question.config&&typeof question.config==="object"&&!Array.isArray(question.config)?question.config as Record<string,unknown>:{};const permissions=config.drawPermissions&&typeof config.drawPermissions==="object"?config.drawPermissions as Record<string,unknown>:{};if(permissions.preview===true||hasSubmittedAttempt)return question;const {teacherDrawing:_hiddenTeacherDrawing,...safeConfig}=config;return {...question,config:safeConfig};});
  const allOptionRows=questions.length?(await Promise.all(questions.map(q=>db.select().from(exerciseOptionsTable).where(eq(exerciseOptionsTable.questionId,q.id))))).flat():[];
  const canSeeAnswerKey=isOwnerRole(user.role)||(user.role==="teacher"&&Number(exercise.createdBy)===Number(user.id))||(canAccessManager(user)&&await canManageExerciseForUser(user,exercise.createdBy,"recordbook.view",exercise.id,"edit"))||await hasContentPermission(user.id,"exercise",exercise.id,"edit");
  res.json({exercise,questions:visibleQuestions,options:canSeeAnswerKey?allOptionRows:allOptionRows.map(({isCorrect:_isCorrect,...option})=>option)});
});

router.post("/lessons/:lessonId/exercises",requireAuth,requireManagerPermissionIfManager("users.override.teacher"),async(req,res):Promise<void>=>{
  const user=req.currentUser!;if(!canManageAcademicContent(user)){res.status(403).json({error:"Teacher or owner access required"});return;}
  const lessonId=parseId(req.params.lessonId);if(!lessonId){res.status(400).json({error:"Invalid lesson id"});return;}
  const [lesson]=await db.select({id:lessonsTable.id,teacherId:lessonsTable.teacherId}).from(lessonsTable).where(eq(lessonsTable.id,lessonId));if(!lesson){res.status(404).json({error:"Lesson not found"});return;} const managerCanCreate=canAccessManager(user)&&!isOwnerRole(user.role)?await canManagerAccessTeacherRecord(user,lesson.teacherId,"users.override.teacher"):false; const ownerOrTeacher=isOwnerRole(user.role)||lesson.teacherId===user.id; if(!ownerOrTeacher&&!managerCanCreate&&!(await hasContentPermission(user.id,"lesson",lessonId,"create_exercise"))){res.status(403).json({error:"Create-exercise permission has not been granted by the lesson creator"});return;}
  const {title,instructions,grade,stream,layout}=req.body??{};
  if(typeof title!=="string"||!title.trim()||title.length>300){res.status(400).json({error:"title is required"});return;}
  const suppliedLayout = layout && typeof layout === "object" && !Array.isArray(layout) ? layout as Record<string, unknown> : {version:1,page:"book"};
  const normalizedLayout = { ...suppliedLayout, recordForReport: suppliedLayout.recordForReport !== false };
  const created = await db.transaction(async tx => {
    const [lockedLesson] = await tx.select({id:lessonsTable.id}).from(lessonsTable).where(eq(lessonsTable.id,lessonId)).for("update");
    if (!lockedLesson) return {kind:"missing" as const};
    const [countRow] = await tx.select({count:sql<number>`count(*)::int`}).from(exercisesTable).where(and(eq(exercisesTable.lessonId,lessonId),ne(exercisesTable.status,"archived")));
    const count = Number(countRow?.count ?? 0);
    if (count >= MAX_EXERCISES_PER_LESSON) return {kind:"limit" as const,count};
    const [exercise] = await tx.insert(exercisesTable).values({lessonId,createdBy:user.id,title:title.trim(),instructions:typeof instructions==="string"?instructions:null,grade:typeof grade==="string"&&grade.trim()?grade.trim():null,stream:typeof stream==="string"&&stream.trim()?stream.trim():null,layout:normalizedLayout}).returning();
    return {kind:"created" as const,exercise};
  });
  if (created.kind === "missing") { res.status(404).json({error:"Lesson not found"}); return; }
  if (created.kind === "limit") { res.status(409).json({error:"This lesson already has the maximum of 20 exercises.",currentCount:created.count,limit:MAX_EXERCISES_PER_LESSON}); return; }
  queueAIContentSafety("exercise", Number(created.exercise.id), [created.exercise.title, created.exercise.instructions].filter((value): value is string => typeof value === "string").join("\n"));
  res.status(201).json(created.exercise);
});

router.patch("/:id/reporting",requireAuth,requireManagerPermissionIfManager("users.override.teacher"),async(req,res):Promise<void>=>{
  const user=req.currentUser!;if(!canManageAcademicContent(user)){res.status(403).json({error:"Teacher or owner access required"});return;}
  const exerciseId=parseId(req.params.id);if(!exerciseId){res.status(400).json({error:"Invalid exercise id"});return;}
  if(typeof req.body?.recordForReport!=="boolean"){res.status(400).json({error:"recordForReport must be a boolean"});return;}
  const [existing]=await db.select({createdBy:exercisesTable.createdBy,layout:exercisesTable.layout}).from(exercisesTable).where(eq(exercisesTable.id,exerciseId));
  if(!existing){res.status(404).json({error:"Exercise not found"});return;}
  if(!(await canManageExerciseForUser(user,existing.createdBy,"users.override.teacher",exerciseId,"edit"))){res.status(403).json({error:"You cannot change report-mark settings for this exercise"});return;}
  const currentLayout=existing.layout&&typeof existing.layout==="object"&&!Array.isArray(existing.layout)?existing.layout as Record<string,unknown>:{};
  const [updated]=await db.update(exercisesTable).set({layout:{...currentLayout,recordForReport:req.body.recordForReport}}).where(eq(exercisesTable.id,exerciseId)).returning({id:exercisesTable.id,layout:exercisesTable.layout});
  if(!updated){res.status(404).json({error:"Exercise not found"});return;}
  res.json({id:updated.id,recordForReport:req.body.recordForReport});
});

router.post("/:id/archive",requireAuth,requireManagerPermissionIfManager("users.override.teacher"),async(req,res):Promise<void>=>{
  const user=req.currentUser!;if(!canManageAcademicContent(user)){res.status(403).json({error:"Teacher or owner access required"});return;}
  const exerciseId=parseId(req.params.id);if(!exerciseId){res.status(400).json({error:"Invalid exercise id"});return;}
  const outcome=await db.transaction(async tx=>{
    const [exercise]=await tx.select({id:exercisesTable.id,createdBy:exercisesTable.createdBy,status:exercisesTable.status}).from(exercisesTable).where(eq(exercisesTable.id,exerciseId)).for("update");
    if(!exercise)return {kind:"missing" as const};
    if(!(await canManageExerciseForUser(user,exercise.createdBy,"users.override.teacher",exerciseId,"delete")))return {kind:"forbidden" as const};
    if(exercise.status==="archived")return {kind:"archived" as const,alreadyArchived:true};
    const [updated]=await tx.update(exercisesTable).set({status:"archived"}).where(eq(exercisesTable.id,exerciseId)).returning({id:exercisesTable.id,status:exercisesTable.status});
    await tx.insert(auditLogsTable).values({performedBy:user.id,action:"exercise.archived",category:"academic",targetType:"exercise",targetId:exerciseId,details:JSON.stringify({previousStatus:exercise.status,submissionsPreserved:true})});
    return {kind:"archived" as const,alreadyArchived:false,exercise:updated};
  });
  if(outcome.kind==="missing"){res.status(404).json({error:"Exercise not found"});return;}
  if(outcome.kind==="forbidden"){res.status(403).json({error:"You cannot archive this exercise"});return;}
  res.json({id:exerciseId,status:"archived",alreadyArchived:outcome.alreadyArchived});
});

router.post("/:id/questions",requireAuth,requireManagerPermissionIfManager("users.override.teacher"),async(req,res):Promise<void>=>{
  const user=req.currentUser!;if(!canManageAcademicContent(user)){res.status(403).json({error:"Teacher or owner access required"});return;}
  const exerciseId=parseId(req.params.id);if(!exerciseId){res.status(400).json({error:"Invalid exercise id"});return;}
  const [exercise]=await db.select().from(exercisesTable).where(eq(exercisesTable.id,exerciseId));if(!exercise){res.status(404).json({error:"Exercise not found"});return;}
  if(!(await canManageExerciseForUser(user,exercise.createdBy,"users.override.teacher",exerciseId,"edit"))){res.status(403).json({error:"You can only edit your own exercise"});return;}
  const {prompt,type,marksAllocated,position,config,options}=req.body??{};
  const marks=Number(marksAllocated??1);
  if(typeof prompt!=="string"||!prompt.trim()||!questionTypes.has(type)||!Number.isFinite(marks)||marks<0||marks>10000||Math.abs(marks*100-Math.round(marks*100))>0.000001 ){res.status(400).json({error:"Enter a valid non-negative mark allocation with at most two decimal places (up to 10000)."});return;}
  let rows:{label:string;value:string;position:number;isCorrect:boolean}[]=[];
  if(type==="poll"){
    if(!Array.isArray(options)||options.length<2){res.status(400).json({error:"Poll questions require at least two options"});return;}
    rows=options.map((item,index)=>({label:typeof item?.label==="string"?item.label.trim():"",value:typeof item?.value==="string"?item.value.trim():"",position:index,isCorrect:Boolean(item?.isCorrect)}));
    if(rows.some(r=>!r.label||!r.value)||!rows.some(r=>r.isCorrect)){res.status(400).json({error:"Poll requires at least two non-empty options and one correct option"});return;}
  }
  const [question]=await db.insert(exerciseQuestionsTable).values({exerciseId,prompt:prompt.trim(),type,marksAllocated:marks.toString(),position:Number.isInteger(position)&&position>=0?position:0,config:config&&typeof config==="object"?config:{}}).returning();
  if(type==="poll") await db.insert(exerciseOptionsTable).values(rows.map(r=>({...r,questionId:question.id})));
  queueAIContentSafety("exercise", Number(exerciseId), [prompt, ...rows.flatMap(row => [row.label, row.value])].join("\n"));
  res.status(201).json(question);
});

router.post("/:id/publish",requireAuth,requireManagerPermissionIfManager("users.override.teacher"),async(req,res):Promise<void>=>{
  const user=req.currentUser!;if(!canManageAcademicContent(user)){res.status(403).json({error:"Teacher or owner access required"});return;}
  const exerciseId=parseId(req.params.id);if(!exerciseId){res.status(400).json({error:"Invalid exercise id"});return;}
  const [exercise]=await db.select().from(exercisesTable).where(eq(exercisesTable.id,exerciseId));if(!exercise){res.status(404).json({error:"Exercise not found"});return;}
  if(!(await canManageExerciseForUser(user,exercise.createdBy,"users.override.teacher",exerciseId,"edit"))){res.status(403).json({error:"You can only publish an exercise you own or have explicit edit permission for"});return;}
  const questions=await db.select().from(exerciseQuestionsTable).where(eq(exerciseQuestionsTable.exerciseId,exercise.id));
  if(!questions.length){res.status(409).json({error:"Add at least one question before publishing"});return;}
  for(const q of questions){if(q.type==="poll"){const opts=await db.select().from(exerciseOptionsTable).where(eq(exerciseOptionsTable.questionId,q.id));if(opts.length<2||!opts.some(o=>o.isCorrect)){res.status(409).json({error:`Poll question ${q.position+1} needs at least two options and one correct option`});return;}}}
  const totalMarks=questions.reduce((sum,q)=>sum+Number(q.marksAllocated),0);
  const requestedAI=req.body?.aiMarking&&typeof req.body.aiMarking==="object"?req.body.aiMarking as {enabled?:boolean;approved?:boolean}:{};
  if(requestedAI.enabled){
    if(!requestedAI.approved){res.status(409).json({error:"AI marking must be explicitly approved after the readiness check before publishing"});return;}
    const currentLayout=exercise.layout&&typeof exercise.layout==="object"?exercise.layout as Record<string,unknown>:{};
    const aiLayout={...currentLayout,aiMarking:{enabled:true,approved:true,approvedAt:new Date().toISOString()}};
    const [updated]=await db.update(exercisesTable).set({status:"published",totalMarks:totalMarks.toString(),publishedAt:new Date(),layout:aiLayout}).where(eq(exercisesTable.id,exercise.id)).returning();
    await writeAudit(user.id,"exercise_published",exercise.id,{totalMarks,aiMarking:true,teacherClarification:typeof req.body?.teacherClarification==="string"?req.body.teacherClarification.slice(0,1000):null});res.json(updated);return;
  }
  const [updated]=await db.update(exercisesTable).set({status:"published",totalMarks:totalMarks.toString(),publishedAt:new Date()}).where(eq(exercisesTable.id,exercise.id)).returning();
  await writeAudit(user.id,"exercise_published",exercise.id,{totalMarks});res.json(updated);
});

router.post("/:id/ai-marking/check",requireAuth,requireManagerPermissionIfManager("recordbook.edit"),async(req,res):Promise<void>=>{
  const user=req.currentUser!;
  if(!canManageAcademicContent(user)){res.status(403).json({error:"Teacher or owner access required"});return;}
  const exerciseId=parseId(req.params.id);if(!exerciseId){res.status(400).json({error:"Invalid exercise id"});return;}
  const [exercise]=await db.select().from(exercisesTable).where(eq(exercisesTable.id,exerciseId));
  if(!exercise||!(await canManageExerciseForUser(user,exercise.createdBy,"recordbook.edit",exerciseId,"edit"))){res.status(404).json({error:"Exercise not found"});return;}
  const questions=await db.select().from(exerciseQuestionsTable).where(eq(exerciseQuestionsTable.exerciseId,exerciseId)).orderBy(asc(exerciseQuestionsTable.position));
  if(!questions.length){res.status(409).json({error:"Add at least one question before checking AI marking"});return;}
  const teacherClarification=typeof req.body?.teacherClarification==="string"?req.body.teacherClarification.trim():"";
  const ai=await getAIProvider();
  if(ai.name==="mock"){res.json({provider:"mock",configured:false,canMark:false,clarifications:["No live AI provider is configured yet. Add a Gemini, OpenAI, or Anthropic API key before enabling AI marking."]});return;}
  const payload=[];
  for(const q of questions){
    const options=q.type==="poll"?await db.select().from(exerciseOptionsTable).where(eq(exerciseOptionsTable.questionId,q.id)):[];
    payload.push({id:q.id,type:q.type,prompt:q.prompt,marksAllocated:q.marksAllocated,options:options.map(o=>({label:o.label,value:o.value,isCorrect:o.isCorrect}))});
  }
  try{
    const raw=await ai.chat([{role:"user",content:`Assess whether you can reliably mark this educational exercise. Do not mark learner work yet. Identify any question types, wording, diagrams, rubrics, or missing information that would require teacher clarification. If the teacher has supplied a clarification, use it to reassess the concern. Return ONLY JSON: {"canMark":true|false,"clarifications":["specific questions for the teacher"],"reason":"brief reason"}\\nExercise:\\n${JSON.stringify(payload)}\\nTeacher clarification:\\n${teacherClarification || "(none)"}`}]);
    const match=raw.match(/\{[\s\S]*\}/);if(!match)throw new Error("AI readiness response was not valid JSON");
    const result=JSON.parse(match[0]) as {canMark?:boolean;clarifications?:string[];reason?:string};
    res.json({provider:ai.name,configured:true,canMark:Boolean(result.canMark),clarifications:Array.isArray(result.clarifications)?result.clarifications.filter(x=>typeof x==="string"):[],reason:result.reason??null});
  }catch(err){res.status(502).json({error:err instanceof Error?err.message:"AI readiness check failed",provider:ai.name});}
});

router.post("/:id/ai-marking/:submissionId/run",requireAuth,requireManagerPermissionIfManager("recordbook.edit"),async(req,res):Promise<void>=>{
  const user=req.currentUser!;
  if(!canManageAcademicContent(user)){res.status(403).json({error:"Teacher or owner access required"});return;}
  const exerciseId=parseId(req.params.id),submissionId=parseId(req.params.submissionId);
  if(!exerciseId||!submissionId){res.status(400).json({error:"Invalid exercise or submission id"});return;}
  const [exercise]=await db.select().from(exercisesTable).where(eq(exercisesTable.id,exerciseId));
  if(!exercise||!(await canManageExerciseForUser(user,exercise.createdBy,"recordbook.edit",exerciseId,"edit"))){res.status(404).json({error:"Exercise not found"});return;}
  const [submission]=await db.select().from(exerciseSubmissionsTable).where(and(eq(exerciseSubmissionsTable.id,submissionId),eq(exerciseSubmissionsTable.exerciseId,exerciseId)));
  if(!submission){res.status(404).json({error:"Submission not found"});return;}
  if(submission.status==="marked"){res.status(409).json({error:"This submission has already been returned to the learner"});return;}
  if(!["submitted","ai_partial"].includes(submission.status)){res.status(409).json({error:"This submission is not in an AI-reviewable state"});return;}

  const questions=await db.select().from(exerciseQuestionsTable).where(eq(exerciseQuestionsTable.exerciseId,exerciseId)).orderBy(asc(exerciseQuestionsTable.position));
  const answers=await db.select().from(exerciseAnswersTable).where(eq(exerciseAnswersTable.submissionId,submissionId));
  if(answers.length!==questions.length){res.status(409).json({error:"Submission answers are incomplete. Reload the submission before running automatic marking."});return;}
  const answerByQuestion=new Map(answers.map(answer=>[answer.questionId,answer]));
  const optionsByQuestion=new Map<number,Array<{id:number;label:string;value:string;isCorrect:boolean}>>();
  for(const question of questions){
    const options=question.type==="poll"?await db.select().from(exerciseOptionsTable).where(eq(exerciseOptionsTable.questionId,question.id)):[];
    optionsByQuestion.set(question.id,options.map(option=>({id:option.id,label:option.label,value:option.value,isCorrect:Boolean(option.isCorrect)})));
  }

  // Polls are objective: compare the submitted option with the teacher's stored key.
  // Do not ask an LLM to decide whether a selected option is correct.
  const pollProposals=questions.filter(question=>question.type==="poll").map(question=>{
    const answer=answerByQuestion.get(question.id)!;
    const selected=typeof answer.selectedValue==="string"?answer.selectedValue:null;
    const normalizePollChoice=(value:unknown)=>String(value??"").normalize("NFKC").trim().toLocaleLowerCase();const normalizedSelected=normalizePollChoice(selected);const correct=Boolean(normalizedSelected)&&(optionsByQuestion.get(question.id)??[]).some(option=>Boolean(option.isCorrect)&&[option.value,option.id,option.label].some(candidate=>normalizePollChoice(candidate)===normalizedSelected));
    return {
      answerId:answer.id,
      method:"deterministic-poll",
      awardedMarks:correct?Number(question.marksAllocated):0,
      needsReview:false,
      confidence:1,
      correctionNotes:selected===null?"No option was selected.":correct?"Correct option selected.":"Incorrect option selected.",
    };
  });

  const aiQuestions=questions.filter(question=>question.type!=="poll");
  const aiConfig=(exercise.layout&&typeof exercise.layout==="object"?(exercise.layout as Record<string,unknown>).aiMarking:null) as {enabled?:boolean;approved?:boolean}|null;
  const aiReady=Boolean(aiQuestions.length&&aiConfig?.enabled&&aiConfig?.approved);
  const ai=aiReady?await getAIProvider():null;
  const aiAvailable=Boolean(ai&&ai.name!=="mock");
  const aiFallbackReason=!aiReady?"AI marking is not enabled and approved":ai?.name==="mock"?"No live AI provider is configured":"AI marking is unavailable";
  const packet=aiQuestions.map(question=>({
    question:{id:question.id,type:question.type,prompt:question.prompt,marksAllocated:question.marksAllocated,options:[]},
    answer:answerByQuestion.get(question.id)||null,
  }));

  try{
    let aiProposals:Array<{answerId?:number;method?:string;awardedMarks?:number;needsReview?:boolean;confidence?:number;correctionNotes?:string}>=[];
    let overallNotes=pollProposals.length?"Poll answers were scored deterministically using the teacher-selected correct options.":"";
    if(aiAvailable&&ai){
      try{
        const raw=await ai.chat([{role:"user",content:`Mark this learner exercise conservatively. Never invent evidence. Use only the question, allocation, rubric/configuration, and learner answer supplied. Poll questions have already been scored deterministically and are excluded. For drawings, if the image/strokes are ambiguous or you cannot reliably interpret them, set needsReview=true and awardedMarks=0 rather than guessing. Return ONLY JSON: {"marks":[{"answerId":1,"awardedMarks":0,"needsReview":false,"confidence":0.99,"correctionNotes":"..."}],"overallNotes":"..."}\\nExercise submission:\\n${JSON.stringify(packet)}`}]);
        const match=raw.match(/\{[\s\S]*\}/);
        if(!match)throw new Error("AI marking response was not valid JSON");
        const result=JSON.parse(match[0]) as {marks?:Array<{answerId?:number;awardedMarks?:number;needsReview?:boolean;confidence?:number;correctionNotes?:string}>;overallNotes?:string};
        const received=Array.isArray(result.marks)?result.marks:[];
        if(received.length!==aiQuestions.length)throw new Error("AI did not return one proposal for each written or drawing answer");
        const expectedIds=new Set(aiQuestions.map(question=>answerByQuestion.get(question.id)!.id));
        if(received.some(proposal=>!proposal.answerId||!expectedIds.has(proposal.answerId))||new Set(received.map(proposal=>proposal.answerId)).size!==expectedIds.size)throw new Error("AI returned mismatched answer IDs");
        aiProposals=received;
        overallNotes=[overallNotes,result.overallNotes??""].filter(Boolean).join(" ");
      }catch(error){
        aiProposals=aiQuestions.map(question=>({answerId:answerByQuestion.get(question.id)!.id,awardedMarks:0,needsReview:true,confidence:0.5,correctionNotes:"Teacher review required; "+(error instanceof Error?error.message:"AI marking failed")}));
        overallNotes=[overallNotes,"Written and drawing answers were left for teacher review because automatic AI marking could not complete."].filter(Boolean).join(" ");
      }
    }else{
      aiProposals=aiQuestions.map(question=>({answerId:answerByQuestion.get(question.id)!.id,awardedMarks:0,needsReview:true,confidence:0.5,correctionNotes:"Teacher review required; "+aiFallbackReason+"."}));
      if(aiQuestions.length)overallNotes=[overallNotes,"Written and drawing answers were left for teacher review because "+aiFallbackReason+"."].filter(Boolean).join(" ");
    }
    const proposals=[...pollProposals,...aiProposals];
    const answerById=new Map(answers.map(answer=>[answer.id,answer]));
    const questionById=new Map(questions.map(question=>[question.id,question]));
    if(proposals.length!==answers.length){res.status(502).json({error:`Automatic marking returned ${proposals.length} proposals for ${answers.length} answer records. No proposals were saved; teacher marking is unchanged.`});return;}
    const seenProposalIds=new Set<number>();
    const validated=proposals.map((proposal,index)=>{
      const answerId=parseId(proposal?.answerId);
      const answer=answerId?answerById.get(answerId):undefined;
      const question=answer?questionById.get(answer.questionId):undefined;
      const awarded=Number(proposal?.awardedMarks);
      const confidence=Number(proposal?.confidence??0);
      if(!answer||!question||seenProposalIds.has(answerId!)||!Number.isFinite(awarded)||awarded<0||awarded>Number(question.marksAllocated)||Math.abs(awarded*100-Math.round(awarded*100))>0.000001||!Number.isFinite(confidence)||confidence<0||confidence>1){
        throw new Error(`Automatic marking proposal ${index+1} has an invalid or mismatched answer ID, question allocation, awarded mark, or confidence. No proposals were saved.`);
      }
      seenProposalIds.add(answerId!);
      return {answer,question,awarded,confidence,needsReview:Boolean(proposal.needsReview)||confidence<0.75,method:question.type==="poll"?"deterministic-poll":"ai",correctionNotes:typeof proposal.correctionNotes==="string"?proposal.correctionNotes:""};
    });
    if(seenProposalIds.size!==answers.length){res.status(502).json({error:"Automatic marking proposals did not cover every submitted answer exactly once. No proposals were saved."});return;}
    const needsReview=validated.some(proposal=>proposal.needsReview);
    const status=needsReview?"ai_partial":"ai_marked_pending_return";
    const generatedAt=new Date().toISOString();
    await db.transaction(async tx=>{
      for(const proposal of validated){
        const current=proposal.answer.markingData&&typeof proposal.answer.markingData==="object"?proposal.answer.markingData as Record<string,unknown>:{};
        await tx.update(exerciseAnswersTable).set({markingData:{...current,...(proposal.method==="deterministic-poll"?{feedbackNotRequired:true}:{}),aiProposal:{awardedMarks:proposal.awarded,confidence:proposal.confidence,needsReview:proposal.needsReview,method:proposal.method,correctionNotes:proposal.correctionNotes,generatedAt}}}).where(eq(exerciseAnswersTable.id,proposal.answer.id));
      }
      await tx.update(exerciseSubmissionsTable).set({status}).where(eq(exerciseSubmissionsTable.id,submissionId));
      await tx.insert(auditLogsTable).values({action:"exercise_ai_marking",category:"exercise",performedBy:user.id,targetType:"exercise",targetId:exercise.id,details:JSON.stringify({submissionId,status,provider:aiAvailable?ai!.name:"deterministic-poll+teacher-review",overallNotes:overallNotes||null})});
    });
    res.json({submissionId,status,needsReview,overallNotes:overallNotes||null,provider:aiAvailable?ai!.name:"deterministic-poll+teacher-review",proposals});
  }catch(err){res.status(502).json({error:err instanceof Error?err.message:"AI marking failed",provider:aiAvailable?ai!.name:"deterministic-poll+teacher-review"});}
});

router.post("/:id/submit",requireAuth,idempotencyMiddleware,async(req,res):Promise<void>=>{
  const user=req.currentUser!;if(user.role!==learnerRole){res.status(403).json({error:"Student access required"});return;}
  const exerciseId=parseId(req.params.id);if(!exerciseId){res.status(400).json({error:"Invalid exercise id"});return;}
  const [exercise]=await db.select().from(exercisesTable).where(eq(exercisesTable.id,exerciseId));if(!exercise||exercise.status!=="published"){res.status(404).json({error:"Exercise not found"});return;}
  const answers: Array<{questionId:number;textAnswer?:unknown;selectedValue?:unknown;drawData?:unknown;mediaReference?:unknown}> = Array.isArray(req.body?.answers)?req.body.answers:[];
  const questions=await db.select().from(exerciseQuestionsTable).where(eq(exerciseQuestionsTable.exerciseId,exercise.id)).orderBy(asc(exerciseQuestionsTable.position));
  if(!questions.length){res.status(409).json({error:"This exercise has no questions and cannot accept a submission."});return;}
  const validQuestionIds=new Set(questions.map(question=>question.id));
  const suppliedIds=answers.map(answer=>parseId(answer?.questionId)).filter((value):value is number=>Boolean(value));
  if(suppliedIds.some(questionId=>!validQuestionIds.has(questionId))||new Set(suppliedIds).size!==suppliedIds.length){res.status(400).json({error:"The submission contains an unknown or duplicate question. Your attempt was not changed."});return;}
  const startNewAttempt=Boolean(req.body?.newAttempt);
  const [existing]=await db.select().from(exerciseSubmissionsTable).where(and(eq(exerciseSubmissionsTable.exerciseId,exercise.id),eq(exerciseSubmissionsTable.learnerId,user.id))).orderBy(desc(exerciseSubmissionsTable.attemptNumber)).limit(1);
  if(existing && ["submitted","ai_partial","ai_marked_pending_return"].includes(existing.status)){res.status(409).json({error:"This attempt is already submitted and is awaiting marking. A retry is available after the teacher returns the result."});return;}
  if(existing?.status==="marked" && !startNewAttempt){res.status(409).json({error:"Your previous attempt has been returned. Set newAttempt=true to start a separate retry so your marked result is preserved."});return;}
  if(startNewAttempt && existing && existing.status!=="marked"){res.status(409).json({error:"A new attempt is only available after the previous result has been returned."});return;}
  const nextAttempt=(existing?.attemptNumber??0)+1;
  const createNew=Boolean(startNewAttempt||!existing);
  const [submission]=createNew?await db.insert(exerciseSubmissionsTable).values({exerciseId:exercise.id,learnerId:user.id,attemptNumber:nextAttempt,status:"submitted"}).returning():await db.update(exerciseSubmissionsTable).set({status:"submitted",submittedAt:new Date(),markedAt:null,returnedAt:null,totalScore:"0",percentage:null}).where(eq(exerciseSubmissionsTable.id,existing!.id)).returning();
  const answersByQuestion=new Map(answers.map(answer=>[parseId(answer?.questionId)!,answer]));
  for(const question of questions){const answer=answersByQuestion.get(question.id);const values: Partial<typeof exerciseAnswersTable.$inferInsert>={textAnswer:typeof answer?.textAnswer==="string"?answer.textAnswer:null,selectedValue:typeof answer?.selectedValue==="string"?answer.selectedValue:null,drawData:answer?.drawData&&typeof answer.drawData==="object"&&!Array.isArray(answer.drawData)?answer.drawData as Record<string,unknown>:null,mediaReference:typeof answer?.mediaReference==="string"?answer.mediaReference:null};const [existingAnswer]=await db.select().from(exerciseAnswersTable).where(and(eq(exerciseAnswersTable.submissionId,submission.id),eq(exerciseAnswersTable.questionId,question.id)));if(existingAnswer)await db.update(exerciseAnswersTable).set(values).where(eq(exerciseAnswersTable.id,existingAnswer.id));else await db.insert(exerciseAnswersTable).values({submissionId:submission.id,questionId:question.id,...values});}
  await writeAudit(user.id,"exercise_submitted",exercise.id,{submissionId:submission.id,attemptNumber:submission.attemptNumber,answerCount:answers.length});res.status(createNew?201:200).json({submissionId:submission.id,status:submission.status});
});

router.get("/:id/submissions",requireAuth,requireManagerPermissionIfManager("recordbook.view"),async(req,res):Promise<void>=>{
  const user=req.currentUser!;if(!canManageAcademicContent(user)){res.status(403).json({error:"Teacher or owner access required"});return;}const exerciseId=parseId(req.params.id);if(!exerciseId){res.status(400).json({error:"Invalid exercise id"});return;}const [exercise]=await db.select().from(exercisesTable).where(eq(exercisesTable.id,exerciseId));if(!exercise){res.status(404).json({error:"Exercise not found"});return;}if(!(await canManageExerciseForUser(user,exercise.createdBy,"recordbook.view",exerciseId,"edit"))){res.status(403).json({error:"You can only view submissions for exercises you own or have permission to edit"});return;}const rows=await db.select({id:exerciseSubmissionsTable.id,exerciseId:exerciseSubmissionsTable.exerciseId,learnerId:exerciseSubmissionsTable.learnerId,attemptNumber:exerciseSubmissionsTable.attemptNumber,totalScore:exerciseSubmissionsTable.totalScore,percentage:exerciseSubmissionsTable.percentage,status:exerciseSubmissionsTable.status,submittedAt:exerciseSubmissionsTable.submittedAt,markedAt:exerciseSubmissionsTable.markedAt,returnedAt:exerciseSubmissionsTable.returnedAt,learnerName:usersTable.name,learnerRole:usersTable.role,learnerAvatarUrl:usersTable.avatarUrl}).from(exerciseSubmissionsTable).leftJoin(usersTable,eq(exerciseSubmissionsTable.learnerId,usersTable.id)).where(eq(exerciseSubmissionsTable.exerciseId,exercise.id)).orderBy(desc(exerciseSubmissionsTable.submittedAt));res.json(rows);
});
router.get("/:id/submissions/:submissionId",requireAuth,requireManagerPermissionIfManager("recordbook.view"),async(req,res):Promise<void>=>{
  const user=req.currentUser!;if(!canManageAcademicContent(user)){res.status(403).json({error:"Teacher or owner access required"});return;}const exerciseId=parseId(req.params.id),submissionId=parseId(req.params.submissionId);if(!exerciseId||!submissionId){res.status(400).json({error:"Invalid exercise or submission id"});return;}const [exercise]=await db.select().from(exercisesTable).where(eq(exercisesTable.id,exerciseId));if(!exercise||!(await canManageExerciseForUser(user,exercise.createdBy,"recordbook.view",exerciseId,"edit"))){res.status(404).json({error:"Exercise not found"});return;}const [submission]=await db.select().from(exerciseSubmissionsTable).where(and(eq(exerciseSubmissionsTable.id,submissionId),eq(exerciseSubmissionsTable.exerciseId,exerciseId)));if(!submission){res.status(404).json({error:"Submission not found"});return;}const questions=await db.select().from(exerciseQuestionsTable).where(eq(exerciseQuestionsTable.exerciseId,exerciseId));const existingAnswers=await db.select().from(exerciseAnswersTable).where(eq(exerciseAnswersTable.submissionId,submissionId));const existingQuestionIds=new Set(existingAnswers.map(answer=>answer.questionId));for(const question of questions){if(!existingQuestionIds.has(question.id)){await db.insert(exerciseAnswersTable).values({submissionId,questionId:question.id,textAnswer:null,selectedValue:null,drawData:null,mediaReference:null});}}const completeAnswers=await db.select().from(exerciseAnswersTable).where(eq(exerciseAnswersTable.submissionId,submissionId));const position=new Map(questions.map(question=>[question.id,question.position]));completeAnswers.sort((a,b)=>(position.get(a.questionId)??0)-(position.get(b.questionId)??0));const answersWithPollResults=await Promise.all(completeAnswers.map(async answer=>{const question=questions.find(item=>item.id===answer.questionId);if(question?.type!=="poll")return answer;const options=await db.select().from(exerciseOptionsTable).where(eq(exerciseOptionsTable.questionId,question.id));const normalize=(value:unknown)=>String(value??"").normalize("NFKC").trim().toLocaleLowerCase();const selectedValue=normalize(answer.selectedValue);const selectedOption=selectedValue?options.find(option=>[option.value,option.id,option.label].some(candidate=>normalize(candidate)===selectedValue)):undefined;const correctOption=options.find(option=>option.isCorrect===true);const objectivePoll={isCorrect:Boolean(selectedOption&&selectedOption.isCorrect===true&&selectedOption.id===correctOption?.id),selectedOption:selectedOption?.label??null,correctOption:correctOption?.label??null,hasCorrectOption:Boolean(correctOption)};const current=answer.markingData&&typeof answer.markingData==="object"?answer.markingData as Record<string,unknown>:{};return {...answer,markingData:{...current,objectivePoll}};}));res.json({submission,answers:answersWithPollResults});
});
router.post("/:id/submissions/:submissionId/mark",requireAuth,requireManagerPermissionIfManager("recordbook.edit"),async(req,res):Promise<void>=>{
  const user=req.currentUser!;if(!canManageAcademicContent(user)){res.status(403).json({error:"Teacher or owner access required"});return;}const exerciseId=parseId(req.params.id),submissionId=parseId(req.params.submissionId);if(!exerciseId||!submissionId){res.status(400).json({error:"Invalid exercise or submission id"});return;}const [exercise]=await db.select().from(exercisesTable).where(eq(exercisesTable.id,exerciseId));if(!exercise||!(await canManageExerciseForUser(user,exercise.createdBy,"recordbook.edit",exerciseId,"edit"))){res.status(404).json({error:"Exercise not found"});return;}const [submission]=await db.select().from(exerciseSubmissionsTable).where(and(eq(exerciseSubmissionsTable.id,submissionId),eq(exerciseSubmissionsTable.exerciseId,exerciseId)));if(!submission){res.status(404).json({error:"Submission not found"});return;}if(submission.status==="marked"){res.status(409).json({error:"This submission has already been returned. Start a new attempt if a correction is needed."});return;}const marks: Array<{answerId:number;awardedMarks:number;correctionNotes?:unknown;markingData?:Record<string,unknown>}> = Array.isArray(req.body?.marks)?req.body.marks:[];const questions=await db.select().from(exerciseQuestionsTable).where(eq(exerciseQuestionsTable.exerciseId,exerciseId));const allocation=new Map(questions.map(q=>[q.id,Number(q.marksAllocated)]));const allocationTotal=[...allocation.values()].reduce((sum,value)=>sum+value,0);const configuredMaximum=Number(exercise.totalMarks);if(!Number.isFinite(configuredMaximum)||Math.abs(configuredMaximum-allocationTotal)>0.000001){res.status(409).json({error:`Exercise maximum (${exercise.totalMarks}) does not match the sum of question allocations (${allocationTotal}). Correct the exercise allocations before returning results.`});return;}const submissionAnswers=await db.select().from(exerciseAnswersTable).where(eq(exerciseAnswersTable.submissionId,submissionId));if(submissionAnswers.length!==questions.length||marks.length!==submissionAnswers.length){res.status(409).json({error:`Marking coverage is incomplete: ${submissionAnswers.length} of ${questions.length} question records are available and ${marks.length} marks were supplied. Reload the submission before returning the result.`});return;}const answerById=new Map(submissionAnswers.map(answer=>[answer.id,answer]));const seen=new Set<number>();for(const item of marks){const answerId=parseId(item?.answerId),rawAwarded=item?.awardedMarks,awarded=rawAwarded===undefined||rawAwarded===null||String(rawAwarded).trim()===""?NaN:Number(rawAwarded);const answer=answerId?answerById.get(answerId):undefined;const max=answer?allocation.get(answer.questionId):undefined;const question=answer?questions.find(q=>q.id===answer.questionId):undefined;const questionNumber=question?(question.position??questions.findIndex(q=>q.id===question.id))+1:0;if(answer&&(rawAwarded===undefined||rawAwarded===null||String(rawAwarded).trim()==="")){res.status(400).json({error:"Question "+questionNumber+": enter the awarded marks."});return;}if(answer&&max!==undefined&&awarded>max){res.status(400).json({error:"Question "+questionNumber+": maximum is "+max+" marks."});return;}if(!answer||seen.has(answerId!)||!Number.isFinite(awarded)||awarded<0||Math.abs(awarded*100-Math.round(awarded*100))>0.000001||max===undefined||!Number.isFinite(max)){res.status(400).json({error:"Marks must include each submitted answer exactly once and be a valid value with at most two decimal places, between zero and its question allocation"});return;}seen.add(answerId!);}const finalizedMarks=await Promise.all(marks.map(async item=>{
  const answer=answerById.get(parseId(item?.answerId)??-1);
  const question=answer?questions.find(q=>q.id===answer.questionId):undefined;
  if(question?.type!=="poll")return item;
  const options=await db.select().from(exerciseOptionsTable).where(eq(exerciseOptionsTable.questionId,question.id));
  const selectedValue=String(answer?.selectedValue??"").normalize("NFKC").trim().toLocaleLowerCase();
  const selectedOption=selectedValue?options.find(option=>[option.value,option.id,option.label].some(candidate=>String(candidate??"").normalize("NFKC").trim().toLocaleLowerCase()===selectedValue)):undefined;
  const correctOption=options.find(option=>option.isCorrect);
  const isCorrect=Boolean(selectedOption&&selectedOption.isCorrect&&selectedOption.id===correctOption?.id);
  return {...item,awardedMarks:isCorrect?Number(question.marksAllocated):0,correctionNotes:typeof item.correctionNotes==="string"&&item.correctionNotes.trim()?item.correctionNotes:(selectedOption?isCorrect?"Correct option selected.":`Incorrect option selected. Correct answer: ${correctOption?.label??"not available"}.`:"No option was selected."),markingData:{...(item.markingData??{}),feedbackNotRequired:true,objectivePoll:{isCorrect,correctOption:correctOption?.label??null}}};
}));
const missingFeedback=finalizedMarks.find(item=>!String(item?.correctionNotes??"").trim()&&item?.markingData?.feedbackNotRequired!==true);if(missingFeedback){const answer=answerById.get(parseId(missingFeedback?.answerId)??-1);const questionNumber=answer?questions.findIndex(q=>q.id===answer?.questionId)+1:0;res.status(400).json({error:`Question ${questionNumber||"answer"}: add correction feedback or explicitly mark feedback as not required.`});return;}const projectedCents=finalizedMarks.reduce((sum,item)=>sum+Math.round(Number(item.awardedMarks)*100),0);const maximumCents=Math.round(allocationTotal*100);if(!Number.isSafeInteger(projectedCents)||projectedCents>maximumCents){res.status(409).json({error:"Awarded marks ("+(projectedCents/100).toFixed(2)+") exceed the verified exercise maximum ("+(maximumCents/100).toFixed(2)+"). No result was changed."});return;}const returnedAt=new Date();const result=await db.transaction(async tx=>{for(const item of finalizedMarks){const answerId=parseId(item?.answerId)!;const awarded=Number(item.awardedMarks);await tx.update(exerciseAnswersTable).set({awardedMarks:awarded.toFixed(2),correctionNotes:typeof item.correctionNotes==="string"?item.correctionNotes:null,...(item.markingData&&typeof item.markingData==="object"?{markingData:item.markingData}:{}),markedBy:user.id,markedAt:returnedAt}).where(eq(exerciseAnswersTable.id,answerId));}const updatedAnswers=await tx.select().from(exerciseAnswersTable).where(eq(exerciseAnswersTable.submissionId,submissionId));const savedCents=updatedAnswers.reduce((sum,a)=>sum+Math.round(Number(a.awardedMarks||0)*100),0);if(savedCents!==projectedCents)throw new Error("Saved answer marks ("+(savedCents/100).toFixed(2)+") do not reconcile with the proposed result ("+(projectedCents/100).toFixed(2)+").");const totalScore=(savedCents/100).toFixed(2);const percentage=maximumCents>0?Math.max(0,Math.min(100,savedCents/maximumCents*100)):0;const [updatedSubmission]=await tx.update(exerciseSubmissionsTable).set({totalScore,percentage:percentage.toFixed(2),status:"marked",markedAt:returnedAt,returnedAt,overallComment:typeof req.body?.overallComment==="string"?req.body.overallComment.slice(0,5000):submission.overallComment}).where(eq(exerciseSubmissionsTable.id,submissionId)).returning();await tx.insert(auditLogsTable).values([{action:"exercise_marked",category:"exercise",performedBy:user.id,targetType:"exercise",targetId:exercise.id,details:JSON.stringify({submissionId,totalScore:Number(totalScore),percentage})},{action:"exercise_returned",category:"exercise",performedBy:user.id,targetType:"exercise",targetId:exercise.id,details:JSON.stringify({submissionId,totalScore:Number(totalScore),percentage})}]);return {updatedSubmission,updatedAnswers,totalScore:Number(totalScore),percentage};});const {updatedSubmission,updatedAnswers,totalScore,percentage}=result;res.json({submission:updatedSubmission,answers:updatedAnswers});
});
router.get("/:id/result",requireAuth,async(req,res):Promise<void>=>{
  const user=req.currentUser!;if(user.role!==learnerRole){res.status(403).json({error:"Student access required"});return;}const exerciseId=parseId(req.params.id);if(!exerciseId){res.status(400).json({error:"Invalid exercise id"});return;}const [submission]=await db.select().from(exerciseSubmissionsTable).where(and(eq(exerciseSubmissionsTable.exerciseId,exerciseId),eq(exerciseSubmissionsTable.learnerId,user.id))).orderBy(desc(exerciseSubmissionsTable.attemptNumber)).limit(1);if(!submission){res.status(404).json({error:"No submission yet"});return;}res.json({submission,answers:await db.select().from(exerciseAnswersTable).where(eq(exerciseAnswersTable.submissionId,submission.id))});
});
export default router;