---
tier: local
attempts: 2
commit_paths:
  - app/src/lib/activity.test.ts
  - PROGRESS.md
---

# Task: Cover remaining activity helper boundaries

## Context
Read `AGENTS.md`, `app/src/lib/activity.ts`, `app/src/lib/activity.test.ts`, and `Activity-Logging-Spec.md`.

## Goal
Extend the existing unit tests with non-duplicative boundaries around stretching/cardio routing and invalid duration input.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Preserve the documented positive-duration and 24-hour cap behavior; do not alter tunables.
- Add meaningful cases such as stretching precedence over a missing generated target, negative/non-finite input, and flooring at the cap boundary as appropriate to the existing implementation.
- Modify only the declared paths.

## Acceptance criteria
- The tests clearly document the edge behavior and remain deterministic.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test activity helper boundaries` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T17:03:27Z | completed after dispatcher-worker approval hang was reconciled; committed as 2cb7b02 after focused 6/6, full 896/896, lint, build/public-build, and diff-check gates passed
