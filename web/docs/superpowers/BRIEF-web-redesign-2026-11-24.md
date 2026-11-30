# Brief: build the HDDhistory web redesign

You are the **coordinator** for this task. Work in
`/Users/nguyenvietha/Source/HDDhistory`. Read `HDDhistory/CLAUDE.md` and
`hddhistory-web/AGENTS.md` first.

## What to build

The approved design: `hddhistory-web/docs/superpowers/specs/2026-11-24-web-timeline-redesign-design.md`
(commit 6963ada). The owner approved it and said "just do it" — no more
questions unless something truly blocks you.

## How

1. Write the implementation plan with the `superpowers:writing-plans` skill,
   saved next to the spec (`docs/superpowers/plans/...`). Phase 1 = new shell +
   timeline home + era page + Coach floating button, so the owner sees the new
   look early. Then the missing features, grouped into independent phases.
2. Execute with worker panes: Claude Opus 5.5, `--effort low` by default
   (medium only for genuinely hard parts such as output-practice sockets),
   `--permission-mode auto`, binary `/Users/nguyenvietha/.local/bin/claude`,
   add `--chrome` for workers that check pages in a browser. Workers report to
   you; kill each worker (`hc kill <t>`) once its work is verified.
3. After phase 1, send a short note to the main session (`hc send t6x '...'`,
   single quotes, no backticks) with what to look at on http://localhost:3001,
   then continue with the next phases.

## Environment (already running)

- API http://localhost:4000 (terminal `hdd-api`, plain `node dist/main`; if you
  change API code, rebuild with `npm run build` in `hddhistory-api` and restart
  that terminal with `NEO4J_PASSWORD=kg-research-pw node -r source-map-support/register dist/main`).
- Web dev server http://localhost:3001 (terminal `hdd-web`, `next dev -p 3001`).
- Admin http://localhost:3000 (terminal `hdd-admin`).
- DBs on Kiri (`docker --context kiri ...`; never start Docker Desktop).
- Local accounts: `admin@hddhistory.local` / `123456` (ADMIN), `dev@hddhistory.local`.
- Another coordinator (t135) is taking screenshots; don't touch its simulator
  `hdd-shots` or its folder `screenshots-2026-11-24/`.

## Rules

- RAM: 16 GB Mac, already swapping. At most 2 workers at a time; no full test
  suites (`npx tsc --noEmit` + lint per change; one targeted test file if
  needed). Never build iOS/Android.
- Web commits on `hddhistory-web` `main` (only branch, no remote), one commit
  per topic, Vietnamese conventional subjects, stage exact files by path.
  API changes only if needed, additive only, on `hddhistory-api` `develop`.
  The API tree is shared and dirty: never `git stash`/`restore`/`add <dir>`.
- Don't change admin or the Flutter app. No selling on the web.
- Don't push anywhere.
- Final report in your pane: what was built per phase, commits, what is left,
  and anything the owner must do (e.g. Firebase authorized domain at deploy).
