---
tier: local
attempts: 1
commit_paths:
  - app/src/lib/analyticsScope.test.ts
  - PROGRESS.md
---

# Task: Cover analytics scope relationship boundaries

## Context
Read `AGENTS.md`, `app/src/lib/analyticsScope.ts`, `app/src/lib/analyticsScope.test.ts`, and the dashboard analytics scope design.

## Goal
Extend pure selector tests for missing parent links, unrelated program rows, duplicate references, and input immutability.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Preserve the documented distinction between `undefined` (all), `null` (empty active scope), and a concrete program id.
- Do not change selector behavior; this is a regression-test task.
- Modify only the declared paths.

## Acceptance criteria
- Tests prove orphaned sets are excluded from a concrete program scope and source arrays are not mutated.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test analytics scope boundaries` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T17:26:18Z | completed after dispatcher-worker approval hang was reconciled; committed as 17f6423 after focused 6/6, full 900/900, lint, build/public-build, and diff-check gates passed
