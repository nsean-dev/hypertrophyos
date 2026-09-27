---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/customExercise.test.ts
  - PROGRESS.md
---

# Task: Extend custom-exercise normalization coverage

## Context
Read `AGENTS.md`, `Data-Model.md`, `Custom-Exercise-Spec.md`, `app/src/lib/customExercise.ts`, and existing tests.

## Goal
Cover alias trimming/deduplication against the canonical name, secondary-muscle bounds and deduplication, legacy optional fields, and invalid finite-value inputs.

## Constraints
- Use the project skills named in the task template.
- Test-only; preserve custom id, category, tracking-metric, laterality, and weighted-muscle contracts.
- Use canonical taxonomy ids and keep fixtures independent of IndexedDB.
- Modify only the declared paths.

## Acceptance criteria
- Normalization edge behavior is documented by deterministic tests; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test custom exercise normalization edges` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T02:50:49Z | completed by codex-a @ 334188742
