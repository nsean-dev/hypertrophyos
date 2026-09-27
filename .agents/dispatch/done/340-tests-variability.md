---
tier: codex
attempts: 0
commit_paths:
  - app/src/lib/variability.test.ts
  - PROGRESS.md
---

# Task: Cover exercise-rotation explanations

## Context

Read `AGENTS.md`, `Workout-Generator-Spec.md` §Stage 4/parameters,
`app/src/lib/variability.ts`, `app/src/types.ts`, and the generator explanation tests.

## Goal

Add `app/src/lib/variability.test.ts` for the pure user-facing variability descriptions.

## Acceptance criteria

- Every supported `Variability` value has a non-empty description.
- `variabilityGenerationReason` includes the exact current description for consistent,
  balanced, and varied preferences.
- The reason remains deterministic and clearly distinguishes familiar-repeat, balanced, and
  recent-rotation behavior.
- Do not add assertions for unsupported runtime values or alter the wording implementation.

## Constraints

- Modify only `app/src/lib/variability.test.ts` and `PROGRESS.md`.
- Keep tests pure and independent of the generator, database, and current date.

## Required gates

```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success

Commit as `Tests: cover variability generation explanations` and append a dated
`PROGRESS.md` entry listing the gates passed.

---
2026-08-08T14:50:00Z | completed manually on primary; committed as ad8054a
