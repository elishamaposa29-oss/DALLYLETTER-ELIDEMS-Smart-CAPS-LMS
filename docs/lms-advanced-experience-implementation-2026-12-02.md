# Dallyletter Elidems — Advanced Experience Improvement Ledger
Date: 2026-12-02
Branch: `feat/lms-intelligent-futuristic-ux`
Pull request: #151

## Intent
This is an advanced UX/IX improvement of the existing learning product, not a redesign. Preserve all established functionality, routes, user roles, permission checks, APIs, stored data, and integrations. Improve how the existing system looks, feels, communicates state, and guides people through learning and teaching work.

## Visual and interaction language
- Primary surfaces: midnight navy / blue-black.
- Accent: metallic gold for actions, active navigation, focus and important progress.
- Supporting text and detail: silver / cool neutral.
- Use compact spacing and purposeful information density without reducing touch targets or legibility.
- Use controlled gradients, precision borders, restrained glow, subtle entrance / interaction motion and clear status labels.
- Motion is decorative or feedback-only, never required to understand a state. Respect OS/browser reduced-motion preferences.
- Preserve white paper-like drawing/answer canvases where they are needed for contrast and annotation accuracy.

## Shared implementation delivered in the initial pass
- Web default and dark-mode design tokens synchronised to the navy / gold / silver palette.
- Shared web experience stylesheet loaded by the authenticated web application.
- Shared compact spacing, surface depth, keyboard focus, hover/press feedback, entrance motion and reduced-motion behavior.
- Reduced legacy white/light utility surfaces in authenticated web workspaces.
- Native mobile light/dark palette tokens aligned to the same design direction.
- Matching gradient tab bars and light status-bar icons for native role navigation.
- Role screen headers aligned to midnight navy for learner, teacher, owner/admin, profile, classes, lessons, payments, notifications and tools surfaces.
- Reusable native `ExperienceSurface` component with a restrained animated highlight that observes the OS reduced-motion setting.
- Native learner, teacher and owner dashboards now use the shared surface treatment.
- Teacher web Marking Centre uses compact dark workspace surfaces and a precision toolbar treatment. Learner answer canvases remain white paper.
- Native learner and teacher work/marking screens use shared animated surfaces for their assessment cards.

## Psychological UX principles
1. Make the next useful action visible without manufacturing urgency.
2. Show progress and status in plain language; never rely on colour alone.
3. Separate AI suggestions from teacher-approved marks and returned learner results.
4. Keep feedback constructive, specific and understandable.
5. Make incomplete, unmarked, reviewed, submitted and returned states distinguishable.
6. Avoid visual noise, excessive whitespace, hidden controls and decorative animation that competes with learning.
7. Keep keyboard, screen-reader, touch and reduced-motion users first-class.

## Feature-by-feature execution order
1. Global shell, role navigation, spacing, surfaces, dialogs, forms, toasts, loading, empty and error states.
2. Teacher lesson / exercise creation and assessment workflows, especially Marking Centre and drawing annotation.
3. Learner lessons, exercise answering, assignment submission, returned results and progress.
4. Classes, study groups, polls/quizzes, chat, voice, media and notifications.
5. RecordBook, attendance, reports, achievements, qualifications and payments.
6. Owner / manager operations, permissions, audit history, settings and safety.
7. Native mobile parity, responsive refinements, accessibility, performance and end-to-end regression coverage.

## Verification gates
- Workspace TypeScript checks and web build.
- CI navigation, role, authorization, offline and workflow contracts.
- Release Safety, API integration tests and database-backed checks.
- Public prerender / SEO / Lighthouse checks.
- Android typecheck, native build and emulator/device smoke tests.
- Focused marking regressions: editable marks, half-mark validation, drawing annotations, undo/redo, zoom/fullscreen, AI proposal review, learner preview, save/return, retries and resubmission.
- Test desktop and narrow mobile widths, keyboard focus, touch interaction and reduced motion.

## Current limitations / honesty
The initial styling and first feature-specific surfaces are implemented; this ledger does not claim the entire LMS redesign scope is complete. Each remaining system must be inspected and improved incrementally, with its existing behavior preserved and verified before marking that system complete. A successful web build or Android typecheck alone does not prove full end-to-end or device parity.


## Product-wide visual component pass — 2026-12-02 continuation
- Extended the authenticated web shell styling to semantic menus, listboxes, context menus, tabs, tooltips, date/time and text inputs, rich-text surfaces, file upload controls, drag/drop zones, chart surfaces, expandable details, media players, alerts, progress indicators and empty/live states.
- Kept these selectors scoped to `.dl-shell` to avoid unintentionally changing the pre-authentication public landing and sign-in experiences.
- Added a dedicated Marking Centre treatment for teacher controls and feedback states. Learner answer/drawing paper remains white for accurate annotation and contrast.
- Expanded native `ExperienceSurface` with standard, highlight and quiet variants, layered gradients, a restrained gold/silver highlight and OS reduced-motion handling.
- Applied the shared native surfaces to learner quick-access actions and learner, teacher and owner dashboard statistics. Changed the owner pending-payment surface from a bright cream panel to a dark navy/gold surface.
- Preserved all existing routes, API calls, role checks, dashboard data and action handlers in these UI-only changes.

## Honest coverage status
The shared visual foundations now cover a broad set of the 130 requested component families, but a shared style rule is not proof that every feature-specific component has been individually integrated or regression-tested. Remaining work includes feature-by-feature native adoption and verification for complex canvases, rich-text editors, file/media workflows, chat/voice, live classes, reports, payments, manager/owner tools and all role-specific screens. Track each surface against the inventory and mark it complete only after functional and accessibility checks pass.

- Continued native feature adoption across teacher lessons, teacher classes, learner live classes and owner/admin payments using the reusable animated surface component. Learner and teacher assignment/exercise lists now use the same surface treatment; existing handlers, role checks, API requests, and list data remain unchanged.
- The Android marking screen continues to use the existing MobileDrawAnswer interaction and marking APIs. This styling pass does not claim complete parity for all drawing-toolbar manipulation, zoom/pan, or end-to-end retry scenarios; those remain explicit verification items.
