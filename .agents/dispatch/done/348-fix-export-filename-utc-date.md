---
tier: local
attempts: 0
commit_paths:
  - app/src/features/settings/Settings.tsx
  - app/src/features/history/WorkoutDetail.tsx
  - app/src/features/plan/PlanScreen.tsx
  - app/src/features/workout/WorkoutHome.tsx
  - PROGRESS.md
---

# Task: Exported file names are stamped with the UTC date, not the user's date

## Context
Read `CLAUDE.md` and `app/src/lib/date.ts`.

## The defect

Four download paths stamp the file name with `new Date().toISOString().slice(0, 10)`, which is the
**UTC** calendar date:

    app/src/features/settings/Settings.tsx:162    hypertrophyos-backup-${day}.json
    app/src/features/history/WorkoutDetail.tsx:330 hypertrophyos-backup-${day}.json
    app/src/features/plan/PlanScreen.tsx:515       hypertrophyos-program-${name}-${day}.json
    app/src/features/workout/WorkoutHome.tsx:310   hypertrophyos-template-${name}-${day}.json

For any timezone west of UTC — all of the Americas — an evening export is stamped with
**tomorrow's** date. At UTC-7, a backup taken Monday 6pm local is written as
`hypertrophyos-backup-2026-08-11.json` when the user's calendar says Monday the 10th.

Severity is low: nothing is lost or corrupted. But backups are exactly the artifact a user sorts by
date when restoring, and a file dated a day ahead of the session it contains is quietly misleading.

## Goal
Use the local calendar date for these names.

`app/src/lib/date.ts` already exports the correct helper — use it rather than hand-rolling:

```ts
/** Local YYYY-MM-DD key for a timestamp. */
export function localDayKey(ms: number): string
```

so each site becomes `const day = localDayKey(Date.now())`.

## Do NOT change the CSV export date format

`lib/csv.ts` `formatExportDate` deliberately emits UTC with an explicit offset:

    "YYYY-MM-DD HH:MM:SS +0000"

That is the portable interchange format and it round-trips through `parseExportDate`. It is
correct as written — leave it alone. This task is only about the four **file name** stamps above.

## Acceptance criteria
- All four sites use the local calendar date via `localDayKey`.
- No remaining `toISOString().slice(0, 10)` in `app/src/features/**`.
- `lib/csv.ts` is untouched, and the CSV round-trip tests still pass.
- A test covering at least one export path that pins the file name to the LOCAL date and would fail
  against a UTC stamp. Construct the timestamp with a local-date helper so the test does not depend
  on the runner's timezone.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `Fix: stamp exported file names with the local date` and append a dated entry to
`PROGRESS.md`.

---
2026-08-15T01:10:06Z | completed by codex-a @ ac158f050
