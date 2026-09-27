---
tier: codex
attempts: 0
commit_paths:
  - app/src/ui/TrendChart.test.tsx
  - PROGRESS.md
---

# Task: Add regression coverage for trend chart states

## Context
Read `AGENTS.md`, `app/src/ui/TrendChart.tsx`, `app/src/ui/Sparkline.tsx`, and existing widget tests.

## Goal
Test the trend card's loading, insufficient-history, chart-statistics, formatting, and timeframe interactions.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Mock `Sparkline` if that keeps the tests focused on TrendChart's contract.
- Cover undefined series, one-point series, a multi-point series with custom formatter, selected timeframe styling, and callback values for all four timeframe buttons.
- Modify only the declared paths.

## Acceptance criteria
- The test suite protects user-visible state transitions and exact Current/Average/Personal record calculations.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test trend chart states` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T12:38:16Z | completed by codex-a @ 116df1688
