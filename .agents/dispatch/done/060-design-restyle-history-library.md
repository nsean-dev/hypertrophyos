---
tier: codex
attempts: 0
---

# Task: Design-language restyle — History & Library

## Context
Read `CLAUDE.md` first. Spec: `Design-Language-Spec.md`, `Feature-Inventory.md`. Visual-restyle-only pass on `features/history` (completed-workout reports, calendar, trend charts, PRs) and `features/library` (exercise search/detail/pickers).

## Goal
Bring History and Library screens' layout, spacing, typography, color usage, and component styling into line with `Design-Language-Spec.md`, including chart/trend styling conventions if the spec defines data-viz tokens.

## Constraints
- Visual/styling change only — no changes to engines, data model, or business logic.
- Use `Design-Language-Spec.md` tokens/typography/theme variables exclusively.
- Preserve all existing functionality and test coverage.
- If the spec doesn't specify something needed for these screens, STOP and write findings into this file rather than inventing an undocumented pattern.

## Acceptance criteria
- History and Library screens visually match the spec's tokens/typography/theme rules.
- No regressions in existing tests; no new business logic introduced.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: Design-language restyle — History & Library` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T23:09:09Z | completed by codex-a, committed on behalf @ c55cf8f63
