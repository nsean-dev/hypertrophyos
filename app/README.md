# HypertrophyOS

A free, open-source Fitbod-style workout app. This build is a React + TypeScript +
Vite web app with local-first persistence in the browser through Dexie/IndexedDB.

See the planning docs in the project root (`Technical-Design-Document.md`,
`Fitbod-Feature-Audit.md`, and the companion specs) for the full product vision,
parity backlog, and engine contracts.

## What's implemented

- **Exercise library** - browse/search 875 exercises, filter by muscle group and
  equipment, and view instructions plus static start/end photos.
- **Workout logging** - build a session from scratch or use a generated workout;
  log reps, weight, warm-up flag, multiplier, notes, kg/lb display, and rest timer.
- **Smart programming** - recovery-aware workout generator driven by plan settings,
  split, equipment, goal, recent history, and weekly target deficits.
- **Onboarding** - first-run setup for goal, experience, split, schedule,
  bodyweight, units, and equipment, with a Settings control to rerun it.
- **Body tab** - per-muscle recovery map, strength scores, muscle detail pages,
  body-composition snapshots, progress photos, and weight/body-fat trends.
- **Targets tab** - weekly weighted set targets using primary = 1 and secondary =
  0.5 involvement.
- **Log tab** - workout history, calendar, workout detail, per-exercise history,
  estimated calories, achievements, streaks, and PR indicators.
- **Settings/data** - local rest/unit preferences, CSV import/export, full JSON
  backup/restore, gym profiles, and clearing imported workouts. The latest
  logged bodyweight feeds recovery and strength math.
- **Plate calculator** - unit-aware per-side barbell plate breakdown in the logging
  flow.

## Run

Use Node.js 22.22 or newer for the current build toolchain.

```bash
npm install
npm run dev
npm run test
npm run build
```

The dev server defaults to `http://localhost:5173`.

For the current privacy/data-handling disclosure, see
[`../docs/PRIVACY.md`](../docs/PRIVACY.md).

## Self-hosting and iOS install

HypertrophyOS builds to a static site in `dist/` and now includes PWA metadata,
home-screen icons, and a production service worker. See
[`../docs/SELF_HOSTING.md`](../docs/SELF_HOSTING.md) for HTTPS hosting, iOS
Home Screen install, and offline notes.

## Architecture

- `src/types.ts` - domain entities aligned to `Data-Model.md`.
- `src/lib/` - pure helpers for units, volume, muscle taxonomy, CSV, dates, numbers,
  and plates.
- `src/db/` - static exercise content normalization, Dexie schema, data operations,
  CSV import/export, JSON backup/restore, and exercise aliases.
- `src/engines/` - pure recovery, generator, strength, targets, achievements, and
  calories engines with unit tests.
- `src/features/` - Workout, Body, Targets, Log, Library, Plan, and Settings screens.
- `src/ui/` - layout, shared visual components, reactive hooks, and error surfacing.

Weight is stored in **kg** internally and converted only at display/input edges. The
logged set is the source of truth; recovery, volume, targets, PRs, scores, calories,
and achievements are derived and rebuildable.

## Data & licensing

- Exercise metadata: [free-exercise-db](https://github.com/yuhonas/free-exercise-db)
  (yuhonas), whose repository declares the **Unlicense** for its original work.
  There are 873 upstream exercises with 2 photos each, plus 2
  HypertrophyOS-authored text-only entries.
- Exercise images from pinned free-exercise-db commit
  `b0eed061e1c832b3ed815fbaa4b45b3cdc14df49` remain checked in under
  `public/exercise-images/` for local review. Distributable builds omit those
  files, render accessible placeholders, and disable photo caching while rights
  remain unverified.
- The inherited photos' redistribution rights are **unverified**. The
  [original source warns that it did not own their copyright](https://github.com/wrkout/exercises.json/blob/master/CONTRIBUTING.md#exercise-images).
  See `../LICENSES.md` before any public photo-bearing release.
- If wger-derived enrichment is added later, keep attribution and share-alike
  tracking for the CC-BY-SA 4.0 data.

Not legal advice - review licensing before publishing.

The application source code is MIT-licensed; see [`../LICENSE`](../LICENSE),
[`../LICENSES.md`](../LICENSES.md), and [`../ATTRIBUTION.md`](../ATTRIBUTION.md)
for third-party data and font notices.
