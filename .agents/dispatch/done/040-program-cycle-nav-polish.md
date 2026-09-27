---
tier: codex
attempts: 0
---

# Task: Structured-program UX polish — cycle/day overview navigation

## Context
Read `CLAUDE.md` first. Specs: `Programs-Spec.md`, `Feature-Inventory.md`, `Design-Language-Spec.md`. Structured programs (cycles, scoped day overrides, update-program flows, adherence, repeat blocks, import/export) are functionally done per PROGRESS.md; this task is UX polish on top, not new program mechanics.

## Goal
Improve at-a-glance navigation of a multi-cycle program: a compact overview showing all cycles and days with current position, completion/adherence state per day, and quick-jump to any day (past or upcoming) without leaving the program screen. Reuse existing adherence/program-day data — this is a UI/navigation change, not a data model change.

## Constraints
- Do not violate the Core invariants in CLAUDE.md (kg storage, logged set = source of truth, 14-muscle taxonomy, pure engines, no inline magic numbers).
- No changes to `Data-Model.md` program entities; if the overview needs data that doesn't exist yet, STOP and write findings into this file instead of adding new persisted fields silently.
- Follow `Design-Language-Spec.md` tokens/typography.
- Small, focused change.

## Acceptance criteria
- User can see all cycles/days of an active program at once with adherence/completion state and jump to any day.
- Works for both short (single-cycle) and long (many-cycle, repeat-block) programs without layout breakage.
- Any new selector/aggregation helpers have unit tests.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: Program cycle/day overview navigation` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T12:32:48Z | completed by codex-a

---
2026-07-04T19:20:40Z | completed by codex-a, committed on behalf @ 56fa3d626
