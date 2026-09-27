---
tier: local
attempts: 0
commit_paths:
  - app/src/features/plan/PlanScreen.tsx
  - app/src/features/plan/PlanScreen.test.tsx
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Verify program-day editing preserves history and order

## Context
Read `AGENTS.md`, `Data-Model.md` §Program entities, `Programs-Spec.md`, the relevant sections of
`Technical-Design-Document.md`, and the current `PlanScreen` and operations tests.

## Goal
Add focused coverage for adding, removing, replacing, copying, renaming, reordering, and making
rest days in the structured-program day editor. Future prescriptions may change, but existing
workouts and logged sets must never be rewritten.

## Acceptance criteria
- Cover empty-day creation, last-slot removal, copy/reorder boundaries, and rest-day toggling.
- Verify slot order, cycle ownership, template/program ownership, and selected-day state after each
  operation.
- Verify an existing logged workout remains byte-for-byte equivalent after future-plan edits.
- Cover rejected/failed mutations without leaving a partially edited day.
- Keep accessible names and test selectors stable; fix only demonstrated defects.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify program day editor invariants` and append the gate results to
`PROGRESS.md`.

---
2026-08-19T01:22:06Z | completed by codex-a @ e6ebd711a
