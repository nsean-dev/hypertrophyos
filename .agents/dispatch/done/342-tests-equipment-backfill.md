---
tier: local
attempts: 0
commit_paths:
  - app/src/db/equipmentBackfill.test.ts
  - PROGRESS.md
---

# Task: Add invariants for the equipment backfill map

## Context
Read `AGENTS.md`, `Data-Model.md`, `app/src/db/equipmentBackfill.ts`, and the bundled exercise dataset before editing.

## Goal
Add focused Vitest coverage for the curated equipment backfill contract without changing the data map.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Keep the test read-only and deterministic; do not rewrite `exercises.json` or the backfill map.
- Verify every mapped exercise id exists in the bundled source, source equipment is actually missing where the contract requires it, and mapped values are non-empty and valid for the current equipment vocabulary.
- Include representative rows and a clear failure message for invalid ids or values.
- Modify only the declared paths.

## Acceptance criteria
- `app/src/db/equipmentBackfill.test.ts` protects the map's source-id and value invariants and representative mappings.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test equipment backfill invariants` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T14:38:36Z | completed by codex-a @ 3e97b3e1d
