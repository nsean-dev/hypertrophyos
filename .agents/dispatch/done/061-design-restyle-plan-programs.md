---
tier: codex
attempts: 0
---

# Task: Design-language restyle — Plan & Programs

## Context
Read `CLAUDE.md` first. Spec: `Design-Language-Spec.md`, `Programs-Spec.md`, `Feature-Inventory.md`. Visual-restyle-only pass on `features/plan` (plan editor, gym profiles, plate/bar config, program cycle/day views, adherence).

## Goal
Bring Plan/Programs screens' layout, spacing, typography, color usage, and component styling into line with `Design-Language-Spec.md`. If the "Program cycle/day overview navigation" task has landed, restyle that surface too, consistent with the rest of this screen family.

## Constraints
- Visual/styling change only — no changes to engines, data model, or business logic (program mechanics, adherence calculations, plate/bar math must be untouched).
- Use `Design-Language-Spec.md` tokens/typography/theme variables exclusively.
- Preserve all existing functionality and test coverage.
- If the spec doesn't specify something needed for these screens, STOP and write findings into this file rather than inventing an undocumented pattern.

## Acceptance criteria
- Plan/Programs screens visually match the spec's tokens/typography/theme rules.
- No regressions in existing tests; no new business logic introduced.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: Design-language restyle — Plan & Programs` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T23:17:41Z | completed by codex-a, committed on behalf @ a56d60810
