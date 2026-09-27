---
tier: codex
attempts: 0
commit_paths:
  - app/src/db/setSegments.test.ts
  - app/src/db/operations.ts
  - PROGRESS.md
---

# Task: Cover set-segment update and delete arms (updateSetSegment)

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`updateSetSegment` (9 of 18 missed) plus the neighbouring delete/reindex path. Uncovered: a missing segment id; a segment whose parent set is missing; each patch field applied on its own (`reps`, `weightKg`, `partialReps`, `rir`, `hitFailure`, `restSeconds`, `loggedAt`), including out-of-range values being sanitized rather than stored raw; deleting an already-absent segment being a no-op; and a reindex where no sibling changes (no write). Assert the stored row after each call and that the parent set is never modified.

## Constraints
- Use the project `spec-driven-build` skill. Test observable behavior through public entry points or the rendered component; do not export private helpers just to test them.
- Change production code only if a test exposes a real defect; if so, fix it minimally, update the relevant spec, and say so in `PROGRESS.md`.
- Mutation-check: temporarily break each newly covered arm and confirm at least one new test fails, then restore. Report which arms you checked.
- Do not duplicate cases an existing test already asserts; extend an existing describe block where one fits.

## Acceptance criteria
- Every listed arm is exercised by a test that asserts its outcome, not just executes it.
- Re-run coverage and state the before/after branch-arm count for the named function(s).

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test -- --run --maxWorkers=2
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: cover set segment update arms` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.

---
2026-09-24T22:48:38Z | completed by codex-a @ 23e87ce4d
