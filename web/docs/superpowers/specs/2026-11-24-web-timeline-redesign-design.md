# HDDhistory web: timeline redesign + full app parity

Date: 2026-11-24 · Repo: `hddhistory-web` (Next.js 16, App Router, `src/app/(app)/...`)

## Why

The owner opened the web on a desktop and found it "phèn": it is the phone app
stretched onto a monitor — one ~730px column in the middle, four text tabs on
top, wide empty margins (see `../../../../screenshots-2026-11-24/web/04-trang-chu.png`).
It also lacks many things the Flutter app has. The web should look and work like
a real website about Vietnamese history, and let a user do on the web everything
they can do in the app (except buying).

## Decisions made by the owner

1. **Layout direction C — "magazine / timeline".** Out of three mockups
   (A: left sidebar + 3 columns, B: top nav + big banner + wide grid,
   C: magazine organised around a timeline of eras), the owner picked C.
   Mockup: `HDDhistory/.superpowers/brainstorm/42671-1795529369/content/layout.html`, option C.
   - Full-width top bar (logo, main sections, account menu).
   - The home page is organised around a horizontal **timeline of the 12 eras**
     (Dựng nước/Hồng Bàng → Bắc thuộc → Ngô–Đinh–Tiền Lê → Lý → Trần →
     Hồ–thuộc Minh–Lam Sơn → Lê sơ → Trịnh–Nguyễn → Tây Sơn → Nguyễn →
     Pháp thuộc → Hiện đại).
   - Picking an era opens that era: its courses, notable people/entities and
     events, using the knowledge graph.
   - Learning widgets (continue learning, streak, review due, warm-up) are still
     on the home page but secondary (side column), not the centre.
2. **Full feature parity with the app.** Every user-facing feature of the app
   exists on the web (list below).
3. **Coach is a floating button in the bottom corner** on every signed-in page;
   clicking opens the Coach chat in a panel. The standalone `/tro-ly` page is
   replaced by it (keep the route working, e.g. redirect or open the panel).
4. **No selling on the web.** No paywall, no checkout, no subscription
   management on the web.
5. **Google sign-in on the web.** The API's `POST /api/v1/users/login/provider`
   is guarded by `FirebaseAuthGuard` (expects a Firebase ID token, project
   `meup-bf64f`), same as the app. The web uses the Firebase JS SDK Google
   provider (popup) with the existing Firebase **web** app config already used
   by admin (`hddhistory-admin/src/config/firebase.js`), then exchanges the ID
   token at `login/provider` and stores the session the same way email login
   does (httpOnly cookies). `localhost` works out of the box; the production web
   domain must be added to Firebase Auth "authorized domains" at deploy time.
   Apple sign-in and guest mode: not requested.
7. **Visitors: do what the app does.** The app lets a newcomer in without an
   account: after onboarding it logs in anonymously in the background
   (`POST /api/v1/users/anonymous`; see `lib/src/onboard_v2/.../onboard_v2_cubit.dart`
   `loginAnonymousSilently`, `lib/src/data_collect/.../data_collect_cubit.dart`).
   The web does the same: a visitor with no session goes through the web
   onboarding, gets a silent anonymous session (httpOnly cookies like any
   session), and can use the whole site; signing in / registering / Google keeps
   their account. Login and register pages stay. Public SEO pages are not a goal.
6. **Vietnamese only.** The web stays Vietnamese (`lang: 'vi'`, Vietnam
   timezone); "full parity" does not include the app's other locales.

## Builder's calls (made by the designer, owner may override)

- Output practice / roleplay need the API WebSocket from the browser: the web
  server hands the browser a short-lived access token only for opening that
  socket; the session itself stays in httpOnly cookies.
- Roleplay speaking turns and record questions: the web records from the
  microphone (MediaRecorder), like the app.

## Feature parity: app routes → web

Already on the web (restyle into the new layout, keep behaviour): login,
register, forgot password, home, explore (`kham-pha`, collections), category
(`chu-de`), course (`khoa-hoc`), lesson + section + completion (`bai-hoc`,
`phan`, `.../hoan-thanh`), library (saved, history, saved cards), progress +
week recap (`tien-do`, `tien-do/tuan`), spaced review (`on-tap`), daily warm-up
(`khoi-dong`), knowledge-graph lookup + entity (`tra-cuu`, `thuc-the`), Coach,
import lesson from PDF/YouTube + my lessons (`nhap-bai`, `bai-cua-toi`),
community (feed, post, topic, notifications, weekly, compose, chat room),
profile + profile info.

Missing on the web — to build (app route names in brackets; the Flutter code
under `hddhistory-flutter/lib/src/<feature>/` is the reference for flow, rules
and copy):
- Course roadmap (`/course-roadmap`, `change-course`).
- Lesson reader (`lesson-reader/:lessonId`) and video lessons
  (`video-lesson/:courseId/:nodeId/:lessonId`), if the web lesson page does not
  already cover them.
- Output practice for real (`output-practice/:sectionId`; the web only has
  `luyen-tap/xem-thu`). Uses the API WebSocket like the app.
- Roleplay (`roleplay-intro`, `roleplay`, `roleplay-feedback`, `roleplay-complete`).
- Achievements / badges (`badge-progress`, `lib/src/achievenment`).
- Learning streak screen (`learning-streak`) if `tien-do` does not cover it.
- Study journal (`lib/src/study_journal`).
- Week recap poster (`week-recap-poster`, shareable image).
- Spaced-review time setting (`review-time`) and review completion screen.
- Warm-up intro/question/completion if the web flow is shorter than the app's.
- First-run onboarding (`onboard-v2`, `data-collect*`) — the questions the app
  asks a new user.
- Account settings: change password, set password, OTP (`change-password`,
  `setup-password`, `otp`), settings (`lib/src/setting`).
- Study themes (`lib/src/study_theme`) — user-selectable look; on the web, at
  least the theme choice and its image background where it fits the new layout.
- Feedback form and in-app survey (`lib/src/feedback`, `lib/src/in_app_survey`).
- Notifications list (`notifications`) if different from community notifications.
- Home banners / home popups served by the API (`home-banner`, `home-popup`).

### Parity audit against the Flutter code (2026-11-24, builder)

Checked every item above against `hddhistory-flutter/lib/config/routes/data/*.dart`
(a route class with no caller is unreachable in the app) and the Retrofit data sources.

Already covered by the web, so no new page — restyle only: course roadmap
(`phan/[id]` stops), lesson reader (`bai-cua-toi/[id]`), learning streak
(`tien-do` + layout check-in), study journal (calendar on `tien-do`), week recap
archive + poster (`tien-do/tuan`; only *sharing* is missing), spaced review +
completion (`on-tap`), course and daily warm-up (`khoi-dong`), home banner/popup,
notifications (the app's `/profile/notification` is an empty placeholder; the only
real list is community notifications, already on the web), badge progress and
achievements (`tien-do`, `getBadgeProgress`).

Dropped, with reason:
- `change-course`, `data-collect*`, `change-password`, `setup-password`,
  forgot-password flow and `achievenment_page.dart`: unreachable in the app (no
  caller), so not user-facing.
- `review-time`: not a setting — an in-lesson "redo your wrong answers" screen with
  no endpoint; the web lesson runner covers retries itself.
- OTP: only shown by the app when the API answers "OTP not verified"; the web shows
  that API message instead of a separate screen.
- Notification toggle and haptics settings: push and vibration are app-only.

Found and added to the build list:
- Video lesson player with notes (`video-lesson`, notes CRUD on
  `/courses-user-video-lesson-activity`, progress PUT).
- Output practice (`/courses-output-practice-*` REST + socket.io `joinRoom` and
  `output-practice:event`). The API socket authenticates only from the
  `Authorization` handshake header, which a browser can send through socket.io's
  polling transport (`extraHeaders`) — so no API change.
- Roleplay intro/play/feedback/complete and speaking exercises: REST to the
  separate AI service (`AI_SERVICE_BASE_URL`: `/feedback-roleplay`, `/score-record`,
  `/feedback-stream`), audio uploaded with `POST /cloudflares/upload`. The web
  calls the AI service from its server, never from the browser.
- Keypoint-complete celebration, no-correct-answer explanation document, issue
  report (`POST /courses-reports`), lesson audio narration.
- Onboarding v2 (intro → name → age → branch → problem → desire → how → result →
  theme; `/onboarding-config`, `/onboarding-taxonomy`, `/onboarding-answers`,
  `PUT /users/{id}`) with silent `POST /users/anonymous`; the reminder step is
  dropped on the web (no push).
- Settings: study theme, terms, delete account (`POST /users/delete-my-account`),
  sign in/out. Study themes (`/study-themes`) as background imagery.
- Course feedback popups (`/courses-feedback`) and in-app survey
  (`/courses-in-app-survey/*`).
- Week recap poster sharing (download image / Web Share).

Not on the web (app-only by nature): paywall, manage subscription, IAP; push
permission request; home-screen widget; splash; no-internet screen; "coming
soon" placeholder.

The builder must first confirm this list against the Flutter code (the list was
made from route and folder names) and record any feature found or dropped, with
the reason, in this file.

## Goals

- On a 1280–1920px screen the web uses the width: multi-column layouts, real
  imagery, no phone-sized column floating in the middle.
- Still good on phone width (390px): the timeline scrolls horizontally, columns
  stack.
- A user can do every learning, community and account action from the app.
- Same rules as the app (quotas such as free keypoints per day, streak rules,
  review scheduling) because they come from the same API.

## Non-goals / anti-goals

- No buying of any kind on the web.
- No new backend features beyond what the web needs to show existing data.
  API changes, if any, are additive only (new optional fields/endpoints; never
  rename/remove what the app reads), since installed app builds use the same API.
- Don't copy the app's phone layout onto the desktop — that is the thing being
  fixed.
- Don't change admin or the Flutter app.

## Constraints

- Read `HDDhistory/CLAUDE.md` and `hddhistory-web/AGENTS.md` (this Next.js
  version differs from training data; read `node_modules/next/dist/docs/`).
- Keep the current brand: dark brown / gold / cream palette, HDDhistory logo.
- Data for eras: knowledge graph periods (`/api/v1/knowledge-graph/overview`,
  12 periods `p01_hongbang`…`p12_hiendai`). Curriculum categories map 1:1 to
  those periods (`hddhistory-api/scripts/data/vn-history-curriculum.json`,
  `periodId` per category) but `periodId` is not stored on the category in the
  DB today; the builder decides how to link them (e.g. category order/name, or an
  additive field + backfill).
- Verification on this machine: `npx tsc --noEmit` and lint; no full test
  suites (RAM). Local stack: API :4000, web `next dev -p 3001`, DBs on Kiri.
- Commit to `main` (the web repo's only branch; it has no remote) per topic,
  Vietnamese conventional commit subjects. API changes, if any, go to
  `hddhistory-api` `develop`.

## Left to the builder

- Exact visual design within direction C (typography, imagery, spacing), era
  page structure, how the Coach panel looks.
- Order of work. Suggested: new shell + home + era page first, so the owner can
  see the new look early; then the missing features.
- Where a web flow already exists, whether to restyle or rebuild it.
