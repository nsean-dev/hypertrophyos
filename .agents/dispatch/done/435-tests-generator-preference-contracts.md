---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/trainingSplits.ts
  - app/src/lib/trainingSplits.test.ts
  - app/src/lib/variability.ts
  - app/src/lib/variability.test.ts
  - PROGRESS.md
---

# Task: Verify generator preference descriptions and fallbacks

## Context
Read `AGENTS.md`, `Workout-Generator-Spec.md`, and the training-split and variability helpers/tests.

## Goal
Add small contract tests proving every supported split and variability preference has a stable,
distinct, user-facing explanation; unknown runtime values fall back safely where the helper promises
it; and the exported option/description collections are readonly in practice.

## Acceptance criteria
- The supported values remain exactly aligned with the type-level generator choices.
- Fallback behavior is deterministic and does not fabricate an undefined label or reason.
- Tests cover immutability/non-mutation and preserve the current wording contract.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify generator preference contracts` and append exact gate results to `PROGRESS.md`.
