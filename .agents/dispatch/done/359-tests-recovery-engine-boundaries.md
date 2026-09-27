---
tier: local
attempts: 0
commit_paths:
  - app/src/engines/recovery.test.ts
  - PROGRESS.md
---

# Task: Extend recovery-engine boundary coverage

## Context
Read `AGENTS.md`, `Recovery-Model-Spec.md`, `Data-Model.md`, `app/src/engines/recovery.ts`, and existing recovery tests.

## Goal
Add focused tests for zero/negative half-life decay, exact lookback and capacity cutoffs, unknown exercise links, and non-mutating source handling.

## Constraints
- Use the project skills named in the task template.
- Test-only; preserve the pure recovery contract, 14-group output, and current tunables.
- Keep fixtures small and use existing exercise ids/helpers.
- Modify only the declared paths.

## Acceptance criteria
- Boundary behavior is covered without changing production recovery math; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test recovery engine boundaries` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T01:49:10Z | completed by codex-a @ 268a3d0fe
