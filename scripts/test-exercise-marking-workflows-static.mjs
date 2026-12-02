import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [api, marking, builder, student, mobile, mobileStudent, mobileTeacher, integration] = await Promise.all([
  read("../artifacts/api-server/src/routes/exercises.ts"),
  read("../artifacts/dallyletter/src/pages/teacher/ExerciseMarking.tsx"),
  read("../artifacts/dallyletter/src/components/exercises/ExerciseBuilderPanel.tsx"),
  read("../artifacts/dallyletter/src/pages/student/StudentExercise.tsx"),
  read("../artifacts/dallyletter-mobile/components/MobileDrawAnswer.tsx"),
  read("../artifacts/dallyletter-mobile/app/(student)/work.tsx"),
  read("../artifacts/dallyletter-mobile/app/(teacher)/work.tsx"),
  read("../lib/db/scripts/test-profile-hub-integration.mjs"),
]);

assert.ok(api.includes("learnerName:usersTable.name") && api.includes("learnerRole:usersTable.role") && api.includes("learnerAvatarUrl:usersTable.avatarUrl"), "teacher submission list must return learner identity, role and avatar");
assert.ok(api.includes("const pollProposals=questions.filter(question=>question.type===\"poll\")") && api.includes('method:"deterministic-poll"') && api.includes("String(option.value).trim()===normalizedSelected") && api.includes("String(option.id).trim()===normalizedSelected") && api.includes("String(option.label).trim()===normalizedSelected") && api.includes("Poll questions have already been scored deterministically"), "poll auto-marking must compare the learner selection against the teacher key instead of relying on AI");
assert.ok(api.includes("const finalizedMarks=await Promise.all(marks.map(async item=>") && api.includes("objectivePoll:{isCorrect") && api.includes("correctOption?.id") && api.includes("finalizedMarks.reduce"), "server must independently enforce the teacher-selected correct answer when saving poll marks");
assert.ok(api.includes('proposal.method==="deterministic-poll"?{feedbackNotRequired:true}:{}'), "deterministic poll answers must not be blocked by an unnecessary feedback requirement");
assert.ok(api.includes("const aiReady=Boolean(aiQuestions.length&&aiConfig?.enabled&&aiConfig?.approved)") && api.includes("deterministic-poll+teacher-review") && api.includes("Poll questions have already been scored deterministically"), "poll-only exercises must not require AI and mixed exercises must preserve deterministic poll scores when AI is unavailable");
assert.ok(api.includes("canManageAcademicContent(user)?allOptionRows:allOptionRows.map(({isCorrect:_isCorrect,...option})=>option)"), "correct poll answer keys must be visible to teachers but hidden from learners");
assert.ok(marking.includes("selectedOptionFor(q.id,a.selectedValue)?.isCorrect") && marking.includes('selectedOptionFor(q.id,a.selectedValue)?.isCorrect ? "✓ Correct" : "✕ Wrong"') && marking.includes("setMarks((m)=>({...m,[a.id]:q?.marksAllocated??\"0\"}))"), "teacher poll correctness display and auto-mark classification must use normalized option matching and allow manual mark override");
assert.ok(marking.includes("Question attachment · reference material") && marking.includes("q?.config?.attachment") && marking.includes("<AuthenticatedMedia url="), "teacher marking must preserve and display uploaded question attachments alongside the learner answer");
assert.ok(marking.includes("s.learnerAvatarUrl") && marking.includes("s.learnerName") && marking.includes("Attempt {s.attemptNumber}"), "awaiting-marking cards must show clickable learner identity and attempt");
assert.ok(marking.includes("const learnerAttempts = useMemo") && marking.includes("navigateAttempt(-1)") && marking.includes("navigateAttempt(1)"), "selected learner marking view must support previous and next attempts for that same learner");
assert.ok(marking.includes('DrawAnswer data={a.drawData} markingData={markingData[a.id]} teacherDrawing={q?.config?.teacherDrawing}'), "active marking must display the teacher's original drawing alongside each learner drawing");
assert.ok([marking,builder,student].every(source=>source.includes("grid h-11 w-11 place-items-center") && source.includes("aria-label=\"Open magnifier controls\"") && source.includes("aria-hidden=\"true\">⌕</span>")) && marking.includes("border-white/45 bg-white/10") && builder.includes("border-slate-300 bg-white") && student.includes("border-slate-300 bg-white"), "web magnifier controls must be visibly identifiable, accessible and bottle-cap sized");
assert.ok(mobile.includes('width:42,height:42,minWidth:42,minHeight:42') && mobile.includes('backgroundColor:"#eef2f7",borderWidth:1') && mobile.includes('>⌕</Text>'), "Android magnifier control must be visibly identifiable and cap-sized");
assert.ok(marking.includes('proposal?.method==="deterministic-poll"'), "deterministic poll scores must prefill teacher marks while remaining editable");
assert.ok(marking.includes("teacherDrawing={q?.config?.teacherDrawing}"), "marking view must combine teacher question artwork with learner work");
assert.ok(marking.includes("for (const s of teacherStrokes)"), "teacher drawing layer must render after learner erasing so it remains visible");
assert.ok(marking.includes("actionZoomLimit") && marking.includes("magnifierOpen") && marking.includes("h-11 w-11"), "teacher marking magnifier must be action-aware and expand to a round cap-sized control");
assert.ok(builder.includes("fullscreenQuestion===q.id") && builder.includes("Exit fullscreen"), "each question card must have independent fullscreen state");
assert.ok(builder.includes("const configuredTotal=questionTotal") && builder.includes("Exercise total · automatic"), "exercise maximum must always equal the sum of question marks");
assert.ok(builder.includes("min={-100}") && builder.includes("min={-3000}") && builder.includes("left:q.width<0?") && builder.includes("top:q.height<0?"), "negative dimensions must extend left/up and negative positions must remain valid");
assert.ok(builder.includes("height:Math.abs(q.height)") && builder.includes("overflowY:\"auto\""), "question height control must set the actual scrollable card height");
assert.ok(builder.includes("actionZoomLimit") && builder.includes("magnifierOpen"), "teacher drawbox magnifier must be action-aware and compact");
assert.ok(builder.includes("setMagnify(current=>Math.min(current,actionZoomLimit))") && student.includes("setMagnify(current => Math.min(current, actionZoomLimit))") && mobile.includes("setMagnify(current => Math.min(current, actionZoomLimit))"), "magnification must clamp immediately when the selected drawing action changes");
assert.ok(student.includes("getCoalescedEvents") && student.includes("coalesced.length ? coalesced : [native]") && student.includes("const steps = Math.max"), "web drawing must safely fall back to native pointer samples and interpolate coalesced pointer samples");
assert.ok(builder.includes("getCoalescedEvents") && builder.includes("const segmentStart=previous") && builder.includes("Math.ceil(distance/2)"), "teacher drawing must interpolate each segment from a stable origin to prevent gaps and overshooting strokes");
assert.ok(student.includes("actionZoomLimit") && student.includes("magnifierOpen"), "learner drawbox magnifier must be action-aware and compact");
assert.ok(student.includes("touch-pan-x touch-pan-y"), "zoomed learner canvas must support hand panning in selection mode");
assert.ok(mobile.includes("const steps = Math.max(1,Math.min(48"), "Android drawing must interpolate touch samples");
assert.ok(mobile.includes("setLiveSegments(current => [...current, ...additions])"), "Android drawing must append only new live segments to reduce touch-move rendering cost");
assert.ok(mobile.includes('drawing.coordinateSpace === "web-1200x700"') && mobile.includes("scaleSegment"), "Android drawing must scale web-origin teacher and learner artwork into the native canvas");
assert.ok(mobile.includes("panStart.current") && mobile.includes("gestureState.dx"), "Android zoomed canvas must support hand panning");
assert.ok(mobile.trimEnd().endsWith("}") && !mobile.includes("}</TouchableOpacity>)}"), "Android drawing component must retain one balanced JSX tree without duplicate trailing markup");
assert.ok(mobile.includes("actionZoomLimit") && mobile.includes("magnifierOpen"), "Android magnifier must be action-aware and compact");
assert.ok(student.includes("h-11 w-11") && builder.includes("h-11 w-11") && mobile.includes("width:42,height:42"), "magnifier must expand from a tiny trigger to a bottle-cap-sized round control");
assert.ok(builder.includes('teacherDrawing:q.type==="drawbox"?{...q.drawData,coordinateSpace:"web-1200x700"}:undefined'), "teacher diagram must be retained even when preview is disabled so it remains available for marking and returned work");
assert.ok(api.includes("hasSubmittedAttempt") && api.includes("teacherDrawing:_hiddenTeacherDrawing") && api.includes("permissions.preview===true"), "teacher templates must remain hidden from learners before submission unless preview is explicitly enabled");
assert.ok(student.includes("isLocked || (question.config?.drawPermissions as"), "web learners must see teacher drawing after submission while preserving pre-submit preview permissions");
assert.ok(mobileStudent.includes("!exerciseLocked && !q.config?.drawPermissions?.preview") && mobileStudent.includes("teacherDrawing:question?.config?.teacherDrawing"), "Android learners must see teacher drawing after submission and in returned results");
assert.ok(mobileTeacher.includes("teacherDrawing:q?.config?.teacherDrawing") && !mobileTeacher.includes("const missingReview="), "Android marking must show teacher drawing while keeping review acknowledgements optional");
assert.ok(mobileTeacher.includes('proposal?.method==="deterministic-poll"'), "Android marking must prefill deterministic poll scores while preserving manual override");
assert.ok(mobileTeacher.includes("UserProfileLink userId={sub.learnerId}") && mobileTeacher.includes("sub.learnerRole"), "Android awaiting-marking submissions must link learner identity and display role");
assert.ok(mobileTeacher.includes("const learnerAttempts=exerciseSub?submissions.filter") && mobileTeacher.includes("navigateLearnerAttempt(-1)") && mobileTeacher.includes("navigateLearnerAttempt(1)") && mobileTeacher.includes("selectedAttemptIndex+1"), "Android marking view must navigate between attempts belonging to the same learner");
assert.ok(!api.includes("const missingReview=marks.find") && api.includes("feedbackNotRequired!==true"), "API must not require a review acknowledgement, while still enforcing correction feedback or an explicit no-feedback decision");
assert.ok(integration.includes("teacherReviewed: false") && !integration.includes("const unreviewedAttempt"), "end-to-end marking regression must prove results can be returned without review acknowledgements");
assert.ok(!marking.includes("const missingReview=") && marking.includes("Review acknowledgements are optional"), "web marking UI must track review progress without blocking result return");

assert.ok(mobile.includes("backgroundTeacherSegments.map") && mobile.includes("backgroundSegments.map") && mobile.includes("backgroundTeacherPointers.map") && mobile.includes("backgroundLabels.map"), "Android drawing renderer must compose teacher and learner artwork layers together");
assert.ok(mobile.includes("Decrease magnification") && mobile.includes("Increase magnification") && mobile.includes("setMagnify(v=>Math.min(actionZoomLimit") && mobile.includes("setMagnify(v=>Math.max(1"), "Android magnifier must expose working bounded zoom controls, not only an inert trigger");
assert.ok(mobileStudent.includes("answer.drawData") && mobileStudent.includes("answer.markingData") && mobileStudent.includes("teacherDrawing:question?.config?.teacherDrawing"), "Android returned-result view must display learner artwork, teacher artwork and saved teacher annotations together");
assert.ok(student.includes("teacherDrawing={(isLocked ||") && student.includes("readOnly={isLocked}") && student.includes("value={answers[question.id]?.drawData}"), "web learner submission and returned-result views must retain the learner drawing and reveal the teacher drawing when locked");
assert.ok(marking.includes("DrawAnswer data={a.drawData} markingData={markingData[a.id]} teacherDrawing={q?.config?.teacherDrawing}") && marking.includes("<MediaMarkOverlay data={markingData[a.id]}"), "web marking must layer the teacher drawing, learner drawing and editable teacher annotations in one answer surface");
assert.ok(builder.includes("left:q.width<0?") && builder.includes("top:q.height<0?q.y-Math.abs(q.height):q.y") && builder.includes("width:`${Math.abs(q.width)}%`") && builder.includes("height:Math.abs(q.height)"), "negative builder dimensions must reverse origin while retaining positive rendered size");
assert.ok(builder.includes("position:\"fixed\",inset:12,zIndex:80") && builder.includes("fullscreenQuestion===q.id"), "fullscreen must be scoped to the selected question card and cover the viewport");

assert.ok(marking.includes('aria-label={toolbarOpen?"Collapse drawing tools":"Expand drawing tools"}') && marking.includes('const [toolbarOpen,setToolbarOpen]=useState(true)') && marking.includes('toolbarOpen && <div className="pointer-events-auto absolute z-[9999]') && marking.includes('className="pointer-events-auto absolute z-[9999] grid'), "drawbox marking tools must be visible by default and anchored inside the drawing surface rather than clipped fixed controls");
assert.ok(marking.includes('const surface=e.currentTarget.closest("[data-marking-surface]")') && marking.includes('const surface=canvasRef.current?.closest("[data-marking-surface]")') && marking.includes('requestFullscreen()'), "each drawing fullscreen and zoom action must target its own answer surface");
assert.ok(marking.includes('style={{left:toolbarPosition.x,top:toolbarPosition.y}}') && marking.includes('w-[min(96%,64rem)]'), "expanded marking controls must remain bounded by the drawing surface");
assert.ok(marking.includes('normalize("NFKC").trim().toLocaleLowerCase()') && marking.includes('objectivePoll:{isCorrect:correct') && marking.includes('correct?question.marksAllocated:"0"'), "exercise poll marks must resolve teacher answer keys robustly and prefill correct marks without AI");
const teacherLessons = await read("../artifacts/dallyletter/src/pages/teacher/TeacherLessons.tsx");
const learnerLessons = await read("../artifacts/dallyletter/src/pages/student/StudentLessons.tsx");
const mobileLearnerLessons = await read("../artifacts/dallyletter-mobile/app/(student)/lessons.tsx");
const authenticatedMedia = await read("../artifacts/dallyletter/src/components/AuthenticatedMedia.tsx");
assert.ok(teacherLessons.includes('title="First page of uploaded PDF"') && teacherLessons.includes('Open uploaded PDF') && teacherLessons.includes('backdrop-blur-xl') && teacherLessons.includes('href={uploadedFile.previewUrl}') && teacherLessons.includes('#page=1&toolbar=0&navpanes=0&scrollbar=0') && teacherLessons.includes('bg-transparent'), "teacher upload PDF preview must be glassy and its open action must launch the uploaded file");
assert.ok(authenticatedMedia.includes("PdfFirstPagePreview") && authenticatedMedia.includes("pdf.min.mjs") && authenticatedMedia.includes("page.render") && authenticatedMedia.includes("PDF preview · rendered first page"), "authenticated PDF preview must render page one with PDF.js instead of relying on a native iframe viewer");
assert.ok(learnerLessons.includes('expandedLessonIds.includes(lesson.id)') && learnerLessons.includes('"Read more"') && learnerLessons.includes('"Show less"') && learnerLessons.includes('line-clamp-4'), "learner web lesson cards must clamp long notes and descriptions with an expansion control");
assert.ok(mobileLearnerLessons.includes('numberOfLines={expandedLessonIds[String(lesson.id)] ? undefined : 5}') && mobileLearnerLessons.includes('"Read more"') && mobileLearnerLessons.includes('"Show less"'), "learner mobile lesson cards must clamp and expand long notes and descriptions");
assert.ok(authenticatedMedia.includes('Open uploaded material') && authenticatedMedia.includes('href={safeObjectUrl}') && authenticatedMedia.includes('target="_blank" rel="noopener noreferrer"') && !authenticatedMedia.includes('viewerOpen') && authenticatedMedia.includes('backdrop-blur-xl'), "authenticated uploaded media must preserve its file-open action with glass styling");
console.log("Exercise marking, drawing, identity, layout and Android parity static regression checks passed.");
