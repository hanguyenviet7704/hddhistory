# HDDhistory web timeline redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement your assigned tasks. Steps use checkbox (`- [ ]`) syntax for tracking. You are a worker pane; the coordinator (hc terminal `t13d`) assigned you specific tasks — do only those, then report back with `hc send t13d '...'` (single quotes, no backticks inside).

**Goal:** Turn hddhistory-web from a phone column stretched onto a monitor into a magazine/timeline website about Vietnamese history, with every user-facing app feature (except buying).

**Architecture:** Next.js 16 App Router, server components calling hddhistory-api through `src/lib/api.ts` (`request<T>()`, server-only, token from httpOnly cookie). New full-width shell (top bar + floating Coach) in `src/app/(app)/layout.tsx`; eras = KG periods linked to curriculum categories by a pure helper; one route per feature under `src/app/(app)/`, client components only where interaction needs them, mutations as server actions returning `ActionResult` (`src/lib/action-result.ts`).

**Tech Stack:** Next.js 16.3 (read `node_modules/next/dist/docs/` before using any Next API — it differs from training data), React 19.2, Tailwind 4 (`@theme` tokens in `src/app/globals.css`), TypeScript. No new runtime deps except `firebase` (Phase 4) and `socket.io-client` (Phase 3) if the API socket needs it.

**Spec:** `docs/superpowers/specs/2026-11-24-web-timeline-redesign-design.md` — read it together with this plan.

## Global Constraints

- Vietnamese only (`lang: 'vi'`, timezone offset 420 — already in `request()`); all copy in Vietnamese, matching the app's wording (the Flutter YAML `hddhistory-flutter/assets/i18n/vi/*.yaml` is the copy source).
- No selling: no paywall, checkout, price, subscription or "Premium" upsell anywhere on the web. If the API returns a "needs premium" error, show a neutral message (e.g. "Bạn đã dùng hết lượt hôm nay, quay lại vào ngày mai") without a buy button.
- Keep brand: dark brown / gold / cream tokens already in `globals.css` (`brand-*`, `ink-*`, `surface*`, `hairline`), logo `/logo-trong-dong.svg`, Poppins. You may add tokens (e.g. a serif display face is NOT allowed — no new font downloads; use Poppins weights).
- Desktop 1280–1920px: use the width (content container `max-w-7xl`, multi-column). Phone 390px: columns stack, timeline scrolls horizontally, no horizontal page scroll.
- API changes only if unavoidable, additive only, on `hddhistory-api` `develop`; rebuild `npm run build` and restart terminal `hdd-api` (`NEO4J_PASSWORD=kg-research-pw node -r source-map-support/register dist/main`). Ask the coordinator before touching the API.
- Don't change admin or Flutter. Don't push. Don't run full test suites, `next build`, or iOS/Android builds (RAM).
- Verification per change: `npx tsc --noEmit` and `npx eslint <changed files>` from `hddhistory-web/`, plus pure-helper tests with `node --test src/lib/<name>.test.mjs` (Node 24 strips TS types; the helper under test must use only relative imports and `import type`). Then open the page on http://localhost:3001 (dev server already running in terminal `hdd-web`; do not start another) — in Chrome if you have `--chrome`, else `curl -s -b <cookie>` the HTML — signed in as `admin@hddhistory.local` / `123456`.
- Commits: on `hddhistory-web` `main`, one per topic, Vietnamese conventional subject (`feat: ...`), body optional, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Two workers share the tree: stage nothing broadly; commit with `git commit -m '...' -- <exact paths you changed>`; then check `git show --stat HEAD` lists only your files. Never `git stash`, `git restore`, `git checkout -- <path>`, `git add <dir>`, `git add -A`.
- `next dev` may re-add the `nextjs-agent-rules` block to `AGENTS.md`; leave AGENTS.md alone.

## Review Focus

- Visitor with no cookies opening any `(app)` page — today redirects to `/dang-nhap`; after Phase 4 must go to onboarding then silently get an anonymous session. Before Phase 4, nothing in Phases 1–3 may break the redirect.
- An era with no linked category / no courses / no KG entities (e.g. API down, KG empty) — era page must still render the header and say "Chưa có khoá học cho thời kỳ này" rather than 500. Pinned in Task 1.2 test (`linkEras` with missing category) and Task 1.4 (each block catches its own error).
- Long Vietnamese names and 12 era cards at 390px — timeline must scroll horizontally inside itself, page must not scroll sideways. Checked in Task 1.3 browser step at 390px width.
- Coach panel open while navigating between pages — the panel lives in the layout, so it must keep its conversation across navigations and close with Esc; `/tro-ly` still works (opens the panel). Checked in Task 1.5.
- Token expiry while a socket page (output practice, roleplay) is open — the socket token is minted per page load; reconnect must fetch a fresh one rather than reuse an expired one. Pinned in Task 3.1.

---

## File map (Phase 1)

| File | Responsibility |
|---|---|
| `src/components/shell/top-bar.tsx` (new, client) | Full-width top bar: logo, main sections, account menu, mobile menu |
| `src/components/shell/account-menu.tsx` (new, client) | Name button → dropdown: Hồ sơ, Tiến độ, Thư viện, Cài đặt (Phase 4), Đăng xuất |
| `src/components/app-nav.tsx` | Deleted (replaced by top bar) |
| `src/app/(app)/layout.tsx` | Uses TopBar, full-width `main`, mounts `CoachLauncher` |
| `src/components/coach/coach-launcher.tsx` (new, client) | Floating button bottom-right + slide-over panel hosting `CoachChat` |
| `src/app/(app)/tro-ly/page.tsx` | Redirects to `/?coach=1` |
| `src/lib/eras-link.ts` (new, pure) | `Era` type, `eraSlug`, `linkEras` |
| `src/lib/eras-link.test.mjs` (new) | node:test for `linkEras`/`eraSlug` |
| `src/lib/eras.ts` (new, server-only) | `getEras()`, `getEra(slug)` |
| `src/components/eras/era-timeline.tsx` (new) | Horizontal 12-era timeline strip |
| `src/components/eras/era-hero.tsx` (new) | Big era card (image, years, counts) |
| `src/app/(app)/page.tsx` | New home: timeline + featured era + side column |
| `src/app/(app)/thoi-ky/[slug]/page.tsx` (new) | Era page |

## Phase 1 — new shell, timeline home, era page, Coach button

Worker split: **Worker A** = Tasks 1.1 + 1.5 (shell + Coach). **Worker B** = Tasks 1.2 + 1.3 + 1.4 (eras + home + era page). A owns `layout.tsx`, `app-nav.tsx`, `components/shell/*`, `components/coach/*`, `tro-ly/`. B owns `lib/eras*`, `components/eras/*`, `(app)/page.tsx`, `thoi-ky/`. Neither edits the other's files.

### Task 1.1: Full-width shell and top bar (Worker A)

**Files:** Create `src/components/shell/top-bar.tsx`, `src/components/shell/account-menu.tsx`; Modify `src/app/(app)/layout.tsx`; Delete `src/components/app-nav.tsx` (grep for other importers first).

**Interfaces:**
- Produces: `<TopBar name: string />` (client). Layout `main` becomes `className="w-full flex-1 pb-16"` with NO max-width — each page owns its container. Produces the shared container class `PAGE = 'mx-auto w-full max-w-7xl px-4 md:px-8'` exported from `src/components/ui-classes.ts` (append; that file already exists).

- [ ] Step 1: Top bar: `bg-brand-900`, full width, inner `PAGE` container, height ~64px, sticky top. Left: logo + "HDD**history**" (as today). Center nav links (active = `aria-current="page"`, gold underline): `Thời kỳ` → `/` (active on `/` and `/thoi-ky/*`), `Khám phá` → `/kham-pha`, `Tra cứu` → `/tra-cuu` (+`/thuc-the/*`), `Thư viện` → `/thu-vien`, `Ôn tập` → `/on-tap`, `Cộng đồng` → `/cong-dong`. Right: `AccountMenu` (initial-letter avatar + name; menu items Hồ sơ `/ho-so`, Tiến độ `/tien-do`, Bài của tôi `/bai-cua-toi`, Đăng xuất `/dang-xuat`; closes on Esc/outside click; keyboard reachable).
- [ ] Step 2: Below `md`: nav collapses to a menu button opening a full-width sheet with the same links; no bottom tab bar.
- [ ] Step 3: Layout: replace header + `<AppNav/>` with `<TopBar name={name} />`; keep the auth/`/users/me` logic and `StreakCheckIn` exactly as is; `main` = `w-full flex-1 pb-16` (no max-width). Export `LEGACY = 'mx-auto w-full max-w-5xl px-4 md:px-8'` from `ui-classes.ts` and add it to the root element of every existing page under `src/app/(app)/` except `page.tsx` (mechanical: outer `className="pt-5"` → ``className={`${LEGACY} pt-5`}``), so old pages stay readable until Phase 2 restyles them. Also add `PAGE` to the login/register/forgot pages only if they break.
- [ ] Step 4: Verify: tsc + eslint; open `/kham-pha`, `/cong-dong`, `/ho-so` at 1440px and 390px — top bar full width, nav works, menu opens/closes with Esc, no horizontal scroll.
- [ ] Step 5: Commit `feat: khung web mới — thanh trên toàn chiều ngang thay cho tab kiểu app`.

### Task 1.2: Era model — link KG periods to categories (Worker B)

**Files:** Create `src/lib/eras-link.ts`, `src/lib/eras-link.test.mjs`, `src/lib/eras.ts`.

**Interfaces:**
- Consumes: `getOverview()` from `src/lib/knowledge-graph.ts` (periods `{id,name,start,end,entityCount}` in order p01…p12); `getCategories()` from `src/lib/content.ts` (items have `_id`, `index` (add `index?: number` to `Category`), `title.vi`, `description.vi`, `image` e.g. `http://localhost:4000/static/history/p09_tayson.png?v=2`).
- Produces (`eras-link.ts`, pure, `import type` only):
  ```ts
  export interface Era { id: string; slug: string; order: number; name: string; start: string; end: string; entityCount: number; categoryId: string | null; image: string | null; }
  export function eraSlug(periodId: string): string            // 'p09_tayson' -> 'tayson', 'p03_ngo_dinh_tienle' -> 'ngo-dinh-tienle'
  export function linkEras(periods: PeriodLike[], categories: CategoryLike[]): Era[]
  ```
  Link rule: a category matches a period if its `image` path contains `/${period.id}.`; otherwise the category whose `index` equals the period's position; otherwise `categoryId: null, image: null`. `name/start/end` come from the KG period.
- Produces (`eras.ts`, server-only): `getEras(): Promise<Era[]>` (if the KG call fails, build eras from categories alone using title/description "start – end"; if both fail, throw `ApiError`), `getEra(slug: string): Promise<{ era: Era; prev: Era | null; next: Era | null } | null>`.

- [ ] Step 1: Write `eras-link.test.mjs` (`node:test`, `node:assert/strict`): `eraSlug` cases above; `linkEras` links by image when indexes are shuffled; falls back to index when image lacks the id; returns `categoryId: null` for a period with no category; preserves period order.
- [ ] Step 2: `node --test src/lib/eras-link.test.mjs` → FAIL (module missing).
- [ ] Step 3: Implement `eras-link.ts` and `eras.ts` (revalidate 300).
- [ ] Step 4: Test passes; tsc + eslint clean.
- [ ] Step 5: Commit `feat: thời kỳ lịch sử — nối 12 thời kỳ của đồ thị tri thức với chủ đề`.

### Task 1.3: Timeline home page (Worker B)

**Files:** Create `src/components/eras/era-timeline.tsx`, `src/components/eras/era-hero.tsx`; Rewrite `src/app/(app)/page.tsx`.

**Interfaces:** Consumes `getEras()`, plus everything the current home already loads (`getMyCourses`, `getSuggestedCourses`, `getRandomQuote`, `getStreak`, `getHomeBanner`, `getHomePopup`, `getSpacedReviewDueCount`, `getDailyWarmUpCount`) — keep their error isolation. Produces `<EraTimeline eras: Era[] activeSlug?: string />` (reused by the era page) and `<EraHero era: Era courseCount?: number href: string />`.

- [ ] Step 1: `EraTimeline`: horizontal axis line with 12 stops (image thumbnail, name, `start – end`), active stop highlighted gold; desktop fits 1280px+ in one row (allow snap scroll if it overflows), mobile scrolls horizontally inside itself (`overflow-x-auto snap-x`), each stop is a `Link` to `/thoi-ky/{slug}`.
- [ ] Step 2: Home layout inside `PAGE`: (a) greeting + quote line; (b) `EraTimeline` full width; (c) two columns `lg:grid-cols-[2fr_1fr]`: main = `EraHero` of the **featured era** = era of the first course in `getMyCourses()` (match `course.categoryId` to `era.categoryId`), else the first era; under it "Tiếp tục học" (my courses, max 4, grid 2–4 cols) and "Gợi ý cho bạn" grid; side = continue-learning card (first my course, "Học tiếp →" to `/khoa-hoc/{id}`), streak (`StreakStrip`), Ôn tập (due count, link `/on-tap`), Khởi động (`/khoi-dong`), Tạo bài học (`/nhap-bai`), banner carousel; `HomePopupDialog` as today. No "Trợ lý AI" card (Coach is the floating button).
- [ ] Step 3: Verify at 1440px and 390px (timeline scrolls inside itself, no page h-scroll; an era stop opens the era page).
- [ ] Step 4: Commit `feat: trang chủ theo dòng thời gian 12 thời kỳ`.

### Task 1.4: Era page `/thoi-ky/[slug]` (Worker B)

**Files:** Create `src/app/(app)/thoi-ky/[slug]/page.tsx` (+ `not-found` via `notFound()`).

**Interfaces:** Consumes `getEra(slug)`, `EraTimeline`, courses by category: `request<PageBreak<Course>>('/api/v1/courses?categoryIds=<id>&page=1&take=30&orderBy=createdAt&order=desc')` (note: `categoryIds` plural — singular is silently ignored; add `getCoursesByCategory(categoryId)` to `src/lib/content.ts` and switch `chu-de/[id]/page.tsx` to it), `searchEntities('', { periodId: era.id, type })` for `figure`, `event`, `place`, `organization`, `CourseGrid`, `EntityTile` (`src/components/entity-tile.tsx`).

- [ ] Step 1: Page: compact `EraTimeline` with `activeSlug`; hero (era image as wide banner with dark gradient, name, years, "N khoá · M nhân vật/sự kiện"); two columns: main = "Khoá học" grid (empty: "Chưa có khoá học cho thời kỳ này") then "Sự kiện" (events sorted by order returned, date shown); side = "Nhân vật nổi bật" (figures, first 8, link `/thuc-the/{id}`, "Xem tất cả" → `/tra-cuu?periodId=<id>&type=figure` if tra-cuu supports it, else `/tra-cuu`), "Địa danh" and "Tổ chức" chips. Prev/next era links at the bottom. Each block catches its own failure.
- [ ] Step 2: Unknown slug → `notFound()`.
- [ ] Step 3: Verify `/thoi-ky/tayson`, `/thoi-ky/hiendai`, `/thoi-ky/khong-co` (404) at 1440 and 390.
- [ ] Step 4: Commit `feat: trang thời kỳ — khoá học, nhân vật, sự kiện của từng thời kỳ`.

### Task 1.5: Coach floating button + panel (Worker A)

**Files:** Create `src/components/coach/coach-launcher.tsx`; Modify `src/app/(app)/layout.tsx`, `src/app/(app)/tro-ly/page.tsx`.

**Interfaces:** Consumes `CoachChat` (no props, `src/components/coach/coach-chat.tsx`), `getCoachBubble()` (server; pass `{ teaser, dot }` as props from the layout, failure → null). Produces `<CoachLauncher teaser?: string dot?: boolean />`.

- [ ] Step 1: Round gold button fixed bottom-right (`bottom-6 right-6`, above `StreakCheckIn` toast — check its position and offset so they don't overlap), with a small teaser bubble when `dot`. Click → right slide-over panel (desktop width 440px, full height under the top bar; mobile full screen) with header "HDDhistory Coach" + close button; `CoachChat` mounts on first open and stays mounted (hidden) afterwards so the conversation survives closing and page navigation. Esc closes; focus moves into the panel on open and back to the button on close; `role="dialog"` `aria-modal="false"`.
- [ ] Step 2: `CoachChat` was laid out for a full page: make it fit the panel (scroll area fills the panel height) without breaking its own logic — prop `variant?: 'page' | 'panel'` if needed.
- [ ] Step 3: Opening via URL: `?coach=1` on any page opens the panel (read with `useSearchParams` inside a `Suspense` boundary); `/tro-ly` → `redirect('/?coach=1')`.
- [ ] Step 4: Verify: open, chat one turn, navigate to `/kham-pha`, conversation still there; Esc closes; `/tro-ly` opens it; 390px full screen.
- [ ] Step 5: Commit `feat: Coach thành nút nổi ở góc, mở khung trò chuyện trên mọi trang`.

**Phase 1 done** when the coordinator has checked `/`, `/thoi-ky/tayson`, the Coach panel and one legacy page at 1440 and 390, then messages the main session (`t6x`).

---

## Phase 2 — restyle every existing page into the new layout

Goal: no page keeps `LEGACY`; each uses `PAGE` and a layout that fits its job on a wide screen. Behaviour, data calls and server actions stay as they are — this phase changes markup/classes only (plus small shared components). Two workers in parallel, disjoint route sets. Each worker deletes `LEGACY` usages in its own routes only; Worker D removes the `LEGACY` export at the end once `grep -rn LEGACY src` shows none.

Shared look (both workers): page header = small breadcrumb/era label + H1 + one-line description; content in cards `rounded-2xl border border-hairline bg-surface`; wide pages use `lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]` (main + side) or 3–4-column grids; reading content (lesson text, posts) keeps a ~720px measure inside the main column. Put any new shared piece in `src/components/page-header.tsx` (`<PageHeader eyebrow? title description? actions? />`) — Worker C creates it first and commits it alone; Worker D imports it.

### Task 2.1: Learning pages (Worker C)
Routes: `kham-pha` (+`bo-suu-tap/[id]`), `chu-de/[id]` (show its era: link to `/thoi-ky/{slug}` via `getEras()`), `khoa-hoc/[id]` (main = roadmap/lessons, side = course facts, progress, badges, warm-up entry), `bai-hoc/[id]`, `phan/[id]` (+`hoan-thanh`), `khoi-dong` (+`khoa-hoc/[id]`), `on-tap`, `luyen-tap/xem-thu`.
- [ ] One commit per route group, e.g. `style: trang khoá học dàn hai cột trên màn rộng`. Verify each at 1440 and 390.

### Task 2.2: Library, progress, account, community, lookup, auth (Worker D)
Routes: `thu-vien/*`, `tien-do/*`, `ho-so/*`, `cong-dong/*` (feed main + side: topics, weekly, room suggestions; chat room full height), `tra-cuu` (accept `?periodId=&type=` and show era filter chips from `getEras()`), `thuc-the/[id]` (side: era card linking `/thoi-ky/{slug}`), `nhap-bai/*`, `bai-cua-toi/*`; `dang-nhap`, `dang-ky`, `quen-mat-khau` as a two-column page (form + era imagery from `/static/history/*.png` via `getEras()` without auth — if categories need auth, use a static gradient).
- [ ] One commit per route group. Verify each at 1440 and 390.

## Phase 3 — missing learning features

Reference code: `hddhistory-flutter/lib/src/<feature>/` (flow, rules, Vietnamese copy in `assets/i18n/vi/*.yaml`). Entry points: the roadmap stops already render on `phan/[id]` and `khoa-hoc/[id]` (`roadmapStops()` in `src/lib/content.ts`) — route each node type to its new page instead of the current fallback.

### Task 3.1: Output practice (Worker E, effort medium)
**Files:** `src/lib/output-practice.ts` (server REST), `src/app/api/socket-token/route.ts`, `src/components/practice/output-practice-chat.tsx` (client), `src/app/(app)/luyen-noi/[sectionId]/page.tsx`; dep `socket.io-client` (match the server's socket.io major in `hddhistory-api/package.json`).
**Interfaces:** REST (server, via `request`): GET `/api/v1/courses-output-practice-conversations/section/{sectionId}`, GET `.../section/{sectionId}/usage`, POST `/api/v1/courses-output-practice-conversations`, GET `/api/v1/courses-output-practice-messages`, POST `/api/v1/courses-output-practice-messages/send` (send = server action). Socket: `io(NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:4000', { transports: ['polling','websocket'], extraHeaders: { Authorization: 'Bearer <t>' } })` — the API reads only `handshake.headers.authorization`, which browsers can send only on polling; emit `joinRoom {room: conversationId}`, listen `joinedRoom`, `joinRoomError`, `output-practice:event` (`type`: `stream` | `end` | `metadata_update` | `error`), retry join once after 8s, `leaveRoom` + disconnect on unmount. `GET /api/socket-token` → `{ token }` from the access cookie, `Cache-Control: no-store`, 401 without session; the client fetches it right before every (re)connect and keeps it only in memory.
- [ ] Flow like the app: load/create conversation, show usage quota (no buy button when exhausted), send over REST, stream the reply, end state. Verify a full exchange in Chrome on a section that has output practice (find one via the roadmap API). Commit `feat: luyện nói (output practice) trên web qua socket`.

### Task 3.2: Video lesson with notes (Worker F)
**Files:** `src/lib/video-lesson.ts`, `src/app/(app)/video/[courseId]/[nodeId]/[lessonId]/page.tsx`, `src/components/learning/video-player.tsx`, `src/components/learning/video-notes.tsx`.
**Interfaces:** GET `/api/v1/courses-learning-items/{id}`; notes GET/POST/PATCH/DELETE `/api/v1/courses-user-video-lesson-activity[/{id}]` (notes carry a timestamp — clicking seeks); PUT `/api/v1/courses-user-progress/lesson/{lessonId}` at the end. Desktop: player main + notes side; mobile stacked. Intro and end as in-page states (not sheets).
- [ ] Commit `feat: bài học video kèm ghi chú theo mốc thời gian`.

### Task 3.3: Roleplay and speaking (Worker F, after 3.2)
**Files:** `src/lib/ai-service.ts` (server-only, base `AI_SERVICE_BASE_URL`, default `https://voice-dev.meup.training`; first confirm it answers from this machine — if not, report to the coordinator before building), `src/components/practice/recorder.tsx` (MediaRecorder → Blob), server action uploading to POST `/api/v1/cloudflares/upload` (multipart, prefix `audio_`, folder `user_lesson`), `src/app/(app)/nhap-vai/[itemId]/page.tsx` with intro → play → feedback → complete states.
**Interfaces:** AI service POST `/feedback-roleplay`, `/score-record` `{question, criteria, theory, user_answer_type, audio_url | answer_text}`, `/feedback-stream` (SSE — proxy through a route handler `src/app/api/ai-feedback/route.ts` so the browser never sees the AI host). Also wire speaking-type questions in the lesson runner (`src/components/practice/lesson-question.tsx`) to the same recorder + `/score-record`.
- [ ] Commit roleplay and speaking separately.

### Task 3.4: Lesson extras (Worker E, after 3.1)
- Keypoint-complete celebration between keypoints (copy from Flutter `keypoint_complete`), showing badge progress (`getBadgeProgress`) and "Luyện tập ngay".
- No-correct-answer explanation document (`no-correct-answer-document/:groupId` in Flutter) as an in-page panel.
- Issue report: "Báo lỗi" on question/keypoint → POST `/api/v1/courses-reports` (server action).
- Lesson audio narration: play keypoint audio with ±10s when the keypoint has audio.
- [ ] One commit each.

## Phase 4 — onboarding, account, themes, feedback

### Task 4.1: Onboarding + silent anonymous session (Worker G)
**Files:** `src/app/bat-dau/page.tsx` (outside `(app)`, public), `src/components/onboarding/*`, `src/lib/onboarding-actions.ts` (server actions), `src/app/(app)/layout.tsx` (no session → `redirect('/bat-dau')` instead of `/dang-nhap`), `src/proxy.ts` matcher (exclude `bat-dau`).
**Interfaces:** POST `/api/v1/users/anonymous` with `WEB_DEVICE` and language `vi` (read the DTO `AnonymousDto` in hddhistory-api) → `saveSession(...)` like email login; GET `/api/v1/onboarding-config`, `/api/v1/onboarding-taxonomy`; POST `/api/v1/onboarding-answers` `{branchCodes, packageCodes, desireCode, reminderEnabled: false, reminderTime: null, ageKey}`; PUT `/api/v1/users/{id}` name/age then `isOnboarded: true`; result step shows recommended courses; theme step uses Task 4.3's picker. Steps: intro → name → age → branch → problem/package → desire → how → result → theme (no reminder step). The anonymous login happens silently before submitting answers, as in `onboard_v2_cubit.dart` `loginAnonymousSilently`. "Đã có tài khoản? Đăng nhập" link on the intro. Read how the app keeps an anonymous user's data on register/login and do the same (if the API links anonymous → real account on register, pass what it needs).
- [ ] Verify in a fresh Chrome profile/incognito: `/` → `/bat-dau` → finish → home with anonymous session; profile shows "Đăng ký để giữ tiến độ". Commit `feat: làm quen lần đầu và vào học không cần tài khoản như app`.

### Task 4.2: Google sign-in (Worker H)
**Files:** dep `firebase`; `src/lib/firebase-client.ts` (config copied from `hddhistory-admin/src/config/firebase.js`, read-only — public web config), `src/components/google-sign-in-button.tsx` (client: `signInWithPopup(GoogleAuthProvider)` → `user.getIdToken()` → server action), `src/lib/auth-actions.ts` `loginWithGoogle(idToken)` → POST `/api/v1/users/login/provider` (read its DTO + `FirebaseAuthGuard` to see where the token goes) → `saveSession`. Button on `dang-nhap` and `dang-ky` and onboarding intro.
- [ ] Verify the popup opens on localhost:3001 (completing it needs the owner's Google account — report if you can't finish). Commit `feat: đăng nhập bằng Google trên web`.

### Task 4.3: Settings + study themes (Worker H, after 4.2)
**Files:** `src/app/(app)/cai-dat/page.tsx` (theme, terms `TERMS_URL`, support, delete account with typed confirmation → POST `/api/v1/users/delete-my-account` then clear session, sign in/register when anonymous, logout); `src/lib/study-themes.ts` GET `/api/v1/study-themes`; `src/components/study-theme-picker.tsx`; save the choice the way the app does (read `lib/src/study_theme/`); apply the chosen theme's image as the background of the home hero and era hero (video themes: use the poster/thumbnail image, no autoplay video). Add "Cài đặt" to the account menu.
- [ ] Commit settings and themes separately.

### Task 4.4: Course feedback, in-app survey, recap sharing (Worker G, after 4.1)
- Feedback popups on lesson complete/incomplete (`/courses-feedback` PUT, GET `/me` to avoid asking twice) — rules from `lib/src/feedback/`.
- In-app survey pill on home side column + dialog (`/courses-in-app-survey/config`, POST `/responses`).
- Week recap poster: "Tải ảnh" (render the poster to PNG in the browser, e.g. SVG → canvas) and `navigator.share` when available.
- [ ] One commit each.

## Phase 5 — wrap-up (coordinator)
- Whole-repo review of the web diff since `6963ada` (requesting-code-review), fix list to a worker.
- `npx tsc --noEmit`, `npx eslint src`, the node tests, click-through of every top-level route at 1440/390.
- Final report: built per phase, commits, left over, owner actions (Firebase authorized domain for the production web host; `AI_SERVICE_BASE_URL`, `NEXT_PUBLIC_SOCKET_URL`, `API_BASE_URL` env at deploy).

Worker order (≤2 at a time): P1 A+B → P2 C+D → P3 E (3.1→3.4) + F (3.2→3.3) → P4 G (4.1→4.4) + H (4.2→4.3) → P5.
