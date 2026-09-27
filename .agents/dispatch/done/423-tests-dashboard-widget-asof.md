---
tier: local
attempts: 2
owner: primary
commit_paths:
  - app/src/ui/widgets
  - app/src/ui/hooks.ts
  - app/src/ui/hooks.test.ts
  - app/src/lib
  - Data-Model.md
  - PROGRESS.md
---

# Task: Verify dashboard widgets share one as-of boundary

## Context
Read `AGENTS.md`, `Data-Model.md` §Derived / computed entities, `Technical-Design-Document.md` §4,
and every widget test under `app/src/ui/widgets`.

## Goal
Audit recovery, volume, weekly target, strength, PR, adherence, next-workout, body-composition,
on-demand, and max-effort widgets for consistent loading, empty, future-row, and missing-data rules.

## Acceptance criteria
- Future-dated source rows are excluded consistently and no widget displays NaN/undefined.
- Empty and loading states name the correct next action or reassuring reason.
- Shared calculations remain in pure helpers; do not duplicate engine logic in JSX.
- Add tests for every changed widget and document deliberate exceptions.
- Run all required gates from the task template.

## Primary takeover
The dispatcher exhausted two attempts without producing a commit because the local agent session could
not authenticate. The primary review owns this retry while `.agents/dispatch/PAUSE` is present. The
commit paths include the shared analytics hook and design contract needed to establish one captured
as-of boundary per widget pipeline.

## On success
Commit with message `P4: align dashboard widget boundaries` and append gate results to `PROGRESS.md`.

---
2026-09-07T17:37:36Z | completed by primary @ 6286c49; gates: 124 test files / 1,503 tests, lint, build, public-build check, and git diff --check passed
