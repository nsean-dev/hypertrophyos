---
tier: codex
attempts: 0
commit_paths:
  - app/src/lib/laterality.test.ts
  - PROGRESS.md
---

# Task: Cover exercise-set laterality normalization

## Context

Read `AGENTS.md`, `Data-Model.md` §ExerciseSet/custom laterality,
`app/src/lib/laterality.ts`, `app/src/types.ts`, and the existing normalization helper tests.

## Goal

Add `app/src/lib/laterality.test.ts` for the small pure laterality contract.

## Acceptance criteria

- `EXERCISE_SET_SIDES` contains exactly the supported ordered values without mutation.
- `normalizeExerciseSetSide` returns `left` and `right` unchanged.
- Null, undefined, empty, whitespace, casing variants, unrelated strings, numbers, and
  objects normalize to `null`.
- Tests make the bilateral/legacy null behavior explicit and do not change the type or helper.

## Constraints

- Modify only `app/src/lib/laterality.test.ts` and `PROGRESS.md`.
- Keep tests pure, deterministic, and independent of Dexie or browser APIs.

## Required gates

```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success

Commit as `Tests: cover exercise-set laterality normalization` and append a dated
`PROGRESS.md` entry listing the gates passed.

---
2026-08-08T14:45:00Z | completed manually on primary; committed as 36d2698
