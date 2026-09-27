---
tier: codex
attempts: 0
---

# Task: Make quoted multiline CSV fields round-trip correctly

## Context
Read `AGENTS.md` and `Technical-Design-Document.md` first. Then read `Data-Model.md` section
"Import & export", `app/src/lib/csv.ts`, `app/src/lib/csv.test.ts`, and the CSV import call site in
`app/src/db/operations.ts`. The exporter already quotes embedded newlines, but the importer currently
splits physical lines and drops the exported record.

## Goal
Make the pure CSV parser tokenize logical records across quoted LF and CRLF newlines so that output
from `toWorkoutCsv` can be imported without losing a multiline note. Keep the exact legacy column
order and existing import contract.

## File ownership
- `app/src/lib/csv.ts`
- `app/src/lib/csv.test.ts`
- `PROGRESS.md`

Do not edit Dexie schema, JSON backup, operations, or add reordered-header behavior.

## Acceptance criteria
- Parse complete logical CSV records across quoted LF and CRLF newlines while preserving newline
  content inside the field.
- `parseWorkoutCsv(toWorkoutCsv([row]))` preserves a Unicode note containing commas, doubled quotes,
  LF/CRLF newlines, and leading/trailing meaningful content.
- A valid multiline record reports `rowsSkipped: 0`.
- Blank physical lines outside quoted fields remain ignored.
- Malformed/unclosed quoted records are counted as skipped rather than converted into partial data.
- Existing formula-injection protection, escaped-quote parsing, malformed-row accounting, numeric/date
  parsing, grouping, and fixed-header behavior stay green.
- Keep tokenization pure and local to `lib/csv.ts`.

## Required gates
```bash
npm --prefix app run test -- src/lib/csv.test.ts --run
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Append a newest-first dated entry to `PROGRESS.md`, then commit as
`P1: support multiline CSV round trips`.

---
2026-07-10T09:36:20Z | completed by codex-a, committed on behalf @ a99238ad3
