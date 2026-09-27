---
tier: local
attempts: 0
commit_paths:
  - Exercise-Replacement-Spec.md
  - Movement-Limitations-Spec.md
  - app/scripts/split-exercise-instructions.mjs
  - app/src/data/exerciseLimitations.json
  - app/src/engines/replacement.ts
  - app/src/engines/replacement.test.ts
  - app/src/lib/limitationMatcher.d.mts
  - app/src/lib/limitationMatcher.mjs
  - app/src/lib/limitations.ts
  - app/src/lib/limitations.test.ts
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - app/src/features/workout/ExerciseLogCard.tsx
  - app/src/features/workout/ExerciseLogCard.test.tsx
  - PROGRESS.md
---

# Task: Verify safe exercise replacement ranking and application

## Context
Read `AGENTS.md`, `Exercise-Replacement-Spec.md`, `Movement-Limitations-Spec.md`, `Data-Model.md`,
and the current replacement and logging tests.

## Goal
Cover limitation/equipment/muscle compatibility, feedback, laterality, focus, excluded/current
exercise filtering, deterministic ties, and session-only versus future-program replacement.

## Acceptance criteria
- The current exercise cannot be selected as its own replacement and unsafe candidates are excluded.
- Cover no candidate, tied candidates, custom exercises, unilateral sides, and missing metadata.
- Applying a replacement preserves slot identity/order and clears only documented prescription fields.
- Explicit approval is required before changing future program slots.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify exercise replacement safety` and append gate results to
`PROGRESS.md`.
