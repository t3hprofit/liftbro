# LiftBro

Gym workout tracking PWA. Goal: eventually sellable / ad-supported; current
version just needs to work.

## Product

- Log sets with reps and weight per exercise; multiple exercises per workout
- History view (duration, set count, total volume; shows plan name if any).
  Top of tab: three tiles (sessions this week, weekly streak, lifetime lb)
  and a 12-week Monday-first consistency grid. Sets that were a personal
  record get a red "PR" pill, in History and live in the logger; the logger
  header and Today's "Last session" show a PR count. PR = heavier than any
  earlier set of that exercise, or more reps at the same top weight, or
  longer for timed; an exercise's first session never counts. All in
  `src/lib/stats.ts` (pure, `now` injectable). No chart library — inline
  markup only; per-exercise sparklines are the natural next step once
  there's enough data.
- Plans: reusable templates (name + ordered exercises with sets × reps
  targets), all editable. Built-in library (`PROGRAM_LIBRARY` in storage.ts):
  Full Body, Push/Pull/Legs, Upper/Lower, GZCLP, Arnold Split, each with a
  level badge + blurb. Plans page → LIBRARY re-adds deleted ones. Pull Day
  uses Lat Pulldown, not Pull-Up (owner request).
- Today: "Next up" suggests the day after the last finished plan within its
  program (wraps); plans listed grouped by program; Freestyle for a blank one.
- Logger: "2/4 sets · target 4 × 6" per planned exercise; reps pre-filled
  from target, weight pre-filled from last time ("Last time: 135×10, …").
  Exercises with zero sets are dropped on finish.
- Timed exercises (plank, battle ropes…): `Store.timedExercises` holds
  lower-cased names; timed sets are `{ weight: 0, reps: 0, seconds }` and a
  plan target is `{ sets, seconds }` instead of `{ sets, reps }`. Logger shows
  min + sec boxes (`DurationInput`; the phone number pad has no colon, so
  one box meant typing 3600 for an hour). Plan editor: tap a timed target's
  "s" to flip it to "min". Picker's "Create … · timed"
  row creates a new timed exercise. Plans → EXERCISES toggles timed per name
  and offers to convert past weight×reps sets (reps or weight column →
  seconds). Display is always driven by the set's own data, never the toggle.
  Names match via `exerciseKey` (case/space-insensitive, trailing "s"
  ignored) so the owner's hand-typed "Battle rope" = seed "Battle Ropes";
  first load after the timed release auto-converts legacy sets when one
  column is all zeros (`upgradeLegacyTimedSets`), else leaves them.
- Cardio (treadmill, bike, rower…): `Store.cardioExercises` (lower-cased,
  never overlaps `timedExercises`; `exerciseKind()` → reps | timed | cardio).
  A cardio entry is `{ weight: 0, reps: 0, seconds?, distance?, calories? }`
  — miles, time or distance required, calories optional. Logger shows Time
  (min + sec boxes) / Miles / Calories, read off the
  machine. Plan target is `{ sets: 1, seconds }`, edited in minutes. PR =
  farther (longer if no distance). Session header and History show miles
  instead of "0 lb" for cardio-only sessions. Picker has "Create … · cardio";
  Plans → EXERCISES is a Reps/Timed/Cardio picker. Cardio has no sets (plan
  rows show "–", saved as 1). `Store.cardioNoDistance` = cardio that skips
  miles (Yoga, Pilates seeded; "Track miles" switch per exercise): logger shows
  time + calories only. First load after that shipped moves a timed "Yoga"
  over (`seedNoDistanceExercises`). Seeds marked cardio on
  first load after release (`seedCardioExercises`), moving any timed ones
  over (a timed set is a valid time-only cardio entry).
- Backup (bottom of History, also on the empty state so a new phone can
  restore): SAVE BACKUP writes `liftbro-backup-YYYY-MM-DD.json`
  (`{ app, format: 1, exportedAt, data: Store }`) via the share sheet on
  touch devices, a download elsewhere. RESTORE never deletes: on a device
  with no history it replaces the store; otherwise it merges (sessions/plans/
  programs missing by id or name, exercise kinds only for unknown names).
  Pure logic in `src/lib/backup.ts`; files go through `migrateStore` like
  localStorage does. "Last backup" date lives in `liftbro.lastBackup`, outside
  the store. `navigator.storage.persist()` requested on load. Stopgap until
  the planned database + logins.
- Target audience includes the owner's wife, who is new to lifting and to
  apps: favour fewer decisions, pre-filled values, plain-English labels.
- Planned next: TBD (ideas: per-exercise progress view with sparkline,
  weekly schedule, target weights / progression, planned-vs-actual in
  history, rest timer, cardio pace / mph, km setting)
- Look & feel: "gym bro" vibe — dark iron/steel, blood-red accent, Anton
  display font, uppercase headings. Explicitly NOT Planet Fitness purple/yellow.

## Stack

Mirrors ClearInspect's frontend (`D:\code\ttw\ClearInspect\web`), minus server
bits: Next.js 16 **static export** (`output: "export"`) · TypeScript · Tailwind
CSS 4 · shadcn/ui on Base UI · lucide-react · Vitest. No backend yet — data is
localStorage only (`src/lib/storage.ts`, versioned key `liftbro.v1`). No Azure
yet (deliberate, owner decision Nov 2026).

## Commands

- `npm run dev` — dev server on port 3200
- `npm test` / `npm run lint` / `npm run build` (exports to `out/`)
- `npm run icons` — regenerate PWA icons (`scripts/generate-icons.mjs`, no
  image deps — hand-encoded PNG)

## Architecture notes

- All storage mutations are pure functions (Store in → Store out) in
  `src/lib/storage.ts`. Library seeding is versioned: `LIBRARY_VERSION` +
  `Program.since`; `loadStore` → `syncLibrary` adds only programs newer than
  the store's `libraryVersion`, skipping plan names already present, so
  deletions stick. Bump `LIBRARY_VERSION` when adding a program; persistence + React binding live in
  `src/hooks/use-workout-store.ts` via `useSyncExternalStore` (server snapshot
  is null so static HTML hydrates cleanly).
- PWA: `src/app/manifest.ts` + `public/sw.js` (network-first navigations,
  cache-first assets). No blocking browser dialogs anywhere — destructive
  actions use the two-tap `ConfirmButton`.
- Pages are client components; keep everything statically exportable (no
  server actions, no dynamic routes) or the GitHub Pages deploy breaks.

## Deployment

GitHub Pages via `.github/workflows/deploy.yml` (push to `main`: lint → test →
build → deploy). Custom domain `liftbro.app` — GoDaddy DNS already points at
GitHub Pages; repo Settings → Pages needs Source = GitHub Actions + custom
domain + Enforce HTTPS on first setup. `.app` requires HTTPS to resolve.

## Name & domains

Product name **LiftBro**. Domains (GoDaddy, Nov 2026): `liftbro.ai` (primary),
`liftbro.app` (web app, deploy target), `liftbro.fit` (defensive).

## Working with the owner

- Solo hobby project; keep decisions pragmatic, avoid over-engineering.
- Flesh out requirements conversationally before building big pieces.
