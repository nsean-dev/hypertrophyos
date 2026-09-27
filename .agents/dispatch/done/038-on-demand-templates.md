---
tier: codex
attempts: 0
---

# Task: On-demand ("just give me a workout today") templates outside a structured program

## Context
Read `CLAUDE.md` first. Specs: `Saved-Workouts-Spec.md`, `Workout-Generator-Spec.md`, `Programs-Spec.md`, `Feature-Inventory.md`. Saved workouts/templates and structured programs are both done per PROGRESS.md; this task adds the missing middle ground: a one-tap ad hoc session for a user with no active program.

## Goal
Add an on-demand flow: from Workout Home, a user with no active program (or who wants a one-off session) can request a single generated workout for today using the existing generator + recovery model, then optionally save it as a template via the existing saved-workouts data model. This is a thin composition of existing engines/data model — no new persistence entities unless `Saved-Workouts-Spec.md` genuinely lacks a field for it.

## Constraints
- Do not violate the Core invariants in CLAUDE.md (kg storage, logged set = source of truth, 14-muscle taxonomy, pure engines, no inline magic numbers).
- Reuse `engines/generator` and `db/operations.ts` saved-workout mutations; do not fork a parallel workout-creation path.
- Must work fully offline with no active program present.
- Small, focused change. If the spec is wrong or missing, STOP and write your findings into this file instead of diverging.

## Acceptance criteria
- A user with zero programs/templates can get a generated workout in one flow and start logging it immediately.
- Saving the on-demand session as a template round-trips through existing saved-workout JSON export/import.
- New/changed logic has unit tests (use spec worked examples as fixtures).

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: On-demand workout templates` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T09:20:31Z | completed by codex-b

---
2026-07-04T18:59:52Z | completed by codex-a, committed on behalf @ c6b158d44
