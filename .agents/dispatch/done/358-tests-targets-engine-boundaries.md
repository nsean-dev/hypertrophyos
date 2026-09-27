---
tier: local
attempts: 0
commit_paths:
  - app/src/engines/targets.test.ts
  - PROGRESS.md
---

# Task: Extend weekly-target engine boundary coverage

## Context
Read `AGENTS.md`, `Data-Model.md`, `Recovery-Model-Spec.md`, `app/src/engines/targets.ts`, and the existing target tests.

## Goal
Add non-duplicative pure tests for Monday/Sunday `weekBounds`, empty regional summaries, zero-target deficit multipliers, and over-complete target capping.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Test-only; do not change target calculations or configuration.
- Use deterministic timestamps and canonical muscle ids; assert source arrays are not mutated.
- Modify only the declared paths.

## Acceptance criteria
- The missing boundary contracts are explicit and deterministic; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test weekly target engine boundaries` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T01:30:25Z | completed by codex-a @ 98fd591be
