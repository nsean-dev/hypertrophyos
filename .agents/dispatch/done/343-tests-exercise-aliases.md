---
tier: local
attempts: 0
commit_paths:
  - app/src/db/exerciseAliases.test.ts
  - PROGRESS.md
---

# Task: Add invariants for the curated exercise alias map

## Context
Read `AGENTS.md`, `Data-Model.md`, `app/src/db/exerciseAliases.ts`, and the lookup implementation in `app/src/db/content.ts`.

## Goal
Add focused Vitest coverage proving the hand-curated import aliases remain normalized and resolve to bundled exercises.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Do not add aliases or alter lookup behavior; this is a regression-test task.
- Assert that alias keys are non-empty normalized names, target ids exist in the bundled catalog, and representative high-confidence aliases resolve as documented.
- Avoid duplicating the existing handful of `findExerciseByName` examples in `content.test.ts`; cover the whole map's structural contract instead.
- Modify only the declared paths.

## Acceptance criteria
- `app/src/db/exerciseAliases.test.ts` catches missing target ids, blank/non-normalized keys, and representative mapping drift.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test exercise alias invariants` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T14:58:25Z | completed by codex-b @ 296b866a8
