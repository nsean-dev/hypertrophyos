---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/progression.test.ts
  - PROGRESS.md
---

# Task: Cover progression-base selection edges

## Context
Read `AGENTS.md`, `Progression-Rules-Spec.md`, `Data-Model.md`, `app/src/engines/progression.ts`, and existing progression tests.

## Goal
Add regression cases for empty history, unavailable latest values, current-target fallback, and explicit inventory/increment precedence in `selectProgressionBase` and adjacent pure helpers.

## Constraints
- Use the project skills named in the task template.
- Test-only; do not change progression rules, bar-floor behavior, or config values.
- Keep the cases distinct from existing bar-floor and deload tests.
- Modify only the declared paths.

## Acceptance criteria
- Selection precedence and fallback reasons are locked down with focused deterministic tests; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test progression selection edges` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-14T02:10:00Z | completed by codex-a @ f6328f9c0
