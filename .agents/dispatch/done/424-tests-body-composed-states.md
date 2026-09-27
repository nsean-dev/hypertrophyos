---
tier: local
attempts: 0
commit_paths:
  - app/src/features/body/Body.tsx
  - app/src/features/body/Body.test.tsx
  - app/src/features/body/BodyMap.tsx
  - app/src/features/body/BodyMap.test.tsx
  - app/src/features/body/MuscleStrengthDetail.tsx
  - app/src/features/body/MuscleStrengthDetail.test.tsx
  - PROGRESS.md
---

# Task: Verify composed body, recovery, and strength states

## Context
Read `AGENTS.md`, `Recovery-Model-Spec.md`, `Strength-Scoring-Spec.md`, `Data-Model.md`, and the
current Body/BodyMap tests.

## Goal
Cover unresolved hooks, no-history first run, partial recovery/strength data, canonical muscle
navigation, zero scores, and empty body metrics/photos in the composed screen.

## Acceptance criteria
- Every canonical muscle remains represented exactly once where the UI promises a full map.
- Missing data is distinguishable from zero and does not create duplicate rows.
- Navigation into and out of muscle detail preserves the selected canonical ID.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify composed body states` and append gate results to `PROGRESS.md`.
