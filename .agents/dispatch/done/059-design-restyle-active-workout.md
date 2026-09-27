---
tier: codex
attempts: 0
---

# Task: Design-language restyle — Active Workout logging screen

## Context
Read `CLAUDE.md` first. Spec: `Design-Language-Spec.md`, `Feature-Inventory.md`. Visual-restyle-only pass on the active-workout logging surface (set logging, rest timer, guided mode, superset grouping, progression explanations) in `features/workout`.

## Goal
Bring the active-workout screen's layout, spacing, typography, color usage, and component styling into line with `Design-Language-Spec.md`. This screen has the most interactive density in the app (set rows, rest timer, warm-up ladder, progression hints) — pay particular attention to legibility and touch-target sizing per the spec.

## Constraints
- Visual/styling change only — no changes to engines, data model, or business logic (progression, warm-up, recovery calculations must be untouched).
- Use `Design-Language-Spec.md` tokens/typography/theme variables exclusively.
- Preserve all existing functionality and test coverage.
- If the spec doesn't specify something needed for this screen, STOP and write findings into this file rather than inventing an undocumented pattern.

## Acceptance criteria
- Active-workout screen visually matches the spec's tokens/typography/theme rules.
- No regressions in existing tests; no new business logic introduced.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: Design-language restyle — Active Workout` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T22:59:52Z | completed by codex-a, committed on behalf @ fa2e5c15f
