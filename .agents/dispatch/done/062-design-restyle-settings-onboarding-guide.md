---
tier: codex
attempts: 0
---

# Task: Design-language restyle — Settings, Onboarding & Guide

## Context
Read `CLAUDE.md` first. Spec: `Design-Language-Spec.md`, `Feature-Inventory.md`. Visual-restyle-only pass on `features/settings`, `features/onboarding`, and `features/guide`.

## Goal
Bring Settings (backup/durability status, appearance preferences), Onboarding (first-run flow, interface-mode selection), and Guide (in-app help) into line with `Design-Language-Spec.md`. These are lower-frequency screens but are the user's first impression (onboarding) and safety-net (backup/durability status), so clarity and legibility matter as much as visual polish.

## Constraints
- Visual/styling change only — no changes to engines, data model, or business logic (backup/durability logic, onboarding completion atomicity must be untouched).
- Use `Design-Language-Spec.md` tokens/typography/theme variables exclusively.
- Preserve all existing functionality and test coverage.
- If the spec doesn't specify something needed for these screens, STOP and write findings into this file rather than inventing an undocumented pattern.

## Acceptance criteria
- Settings, Onboarding, and Guide screens visually match the spec's tokens/typography/theme rules.
- No regressions in existing tests; no new business logic introduced.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: Design-language restyle — Settings/Onboarding/Guide` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T23:26:17Z | completed by codex-a, committed on behalf @ bd0010847
