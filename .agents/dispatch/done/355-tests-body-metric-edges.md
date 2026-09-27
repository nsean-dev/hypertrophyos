---
tier: local
attempts: 1
commit_paths:
  - app/src/lib/bodyMetricTrend.test.ts
  - PROGRESS.md
---

# Task: Cover body metric trend boundaries

## Context
Read `AGENTS.md`, `app/src/lib/bodyMetricTrend.ts`, `app/src/lib/bodyMetricTrend.test.ts`, and the body-metric design fields in `Data-Model.md`.

## Goal
Extend pure trend-summary tests for invalid numeric snapshots, tie timestamps, and unusual point limits.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Preserve non-mutating chronological ordering and the documented finite-value filtering.
- Do not change production behavior; test the existing contract.
- Modify only the declared paths.

## Acceptance criteria
- Tests prove NaN/Infinity values do not become trend values, tied timestamps use deterministic ids, and point limits remain bounded to at least one point.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test body metric trend edges` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T18:12:03Z | completed after dispatcher-worker approval hang was reconciled; committed as c61d999 after focused 11/11, exact full 910/910, lint, build/public-build, and diff-check gates passed
