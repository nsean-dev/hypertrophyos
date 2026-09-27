---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/Sparkline.test.tsx
  - PROGRESS.md
---

# Task: Test the dependency-free sparkline

## Context
Read `AGENTS.md` and `app/src/ui/Sparkline.tsx`.

## Goal
Add focused SVG component coverage for empty/short series, flat values, and configured dimensions/colors.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Use jsdom and semantic SVG queries/attributes; avoid brittle full snapshots.
- Cover `<2` values returning no chart, a normal series producing a polyline and last-point circle, constant values staying finite, and custom width/height/color behavior.
- Modify only the declared paths.

## Acceptance criteria
- The tests catch NaN coordinates, missing terminal marker, and accidental rendering for an insufficient series.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test sparkline rendering` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T16:50:38Z | completed by codex-b @ e6270feee
