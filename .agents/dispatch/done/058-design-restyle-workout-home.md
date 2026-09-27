---
tier: codex
attempts: 1
---

# Task: Design-language restyle — Workout Home

## Context
Read `CLAUDE.md` first. Spec: `Design-Language-Spec.md` ("Biological Precision" tokens, typography, themes/accents, per-screen patterns), `Feature-Inventory.md`. This is a visual-restyle-only pass on `features/workout` Workout Home — no behavior/data changes.

## Goal
Bring Workout Home's layout, spacing, typography, color usage, and component styling into line with `Design-Language-Spec.md`'s per-screen guidance, including the dashboard widgets added in the "P4: Home dashboard widgets" slice if present. Reuse existing shared `ui/` components/tokens; do not invent new one-off styles that duplicate what the design system already defines.

## Constraints
- Visual/styling change only — no changes to engines, data model, or business logic.
- Use `Design-Language-Spec.md` tokens/typography/theme variables exclusively; no hard-coded colors/spacing that bypass the token system.
- Preserve all existing functionality and test coverage; UI restyles should not break existing component tests.
- If `Design-Language-Spec.md` doesn't specify something needed for this screen, STOP and write findings into this file rather than inventing an undocumented pattern.

## Acceptance criteria
- Workout Home visually matches the spec's tokens/typography/theme rules.
- No regressions in existing tests; no new business logic introduced.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: Design-language restyle — Workout Home` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T22:49:46Z | completed by codex-a, committed on behalf @ 0a4974c37
