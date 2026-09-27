---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/workout/PlateBreakdown.test.tsx
---

# Task: Add focused tests for PlateBreakdown

## Context

Read CLAUDE.md, app/src/features/workout/PlateBreakdown.tsx, and app/src/lib/plates.ts
plus its tests. Add app/src/features/workout/PlateBreakdown.test.tsx.

## Goal

Cover current user-visible behavior:

- a target at or below the configured bar weight renders nothing;
- a loadable barbell target renders the per-side plate list;
- an unavailable exact load reports the achieved load;
- both kg and lb inputs pass through the component without inventing a second unit
  conversion in the test.

Use the real Units type and a small deterministic plate inventory. Prefer text assertions
that match the rendered "Plates", "per side", and "loads" messages.

## Constraints

- Modify only app/src/features/workout/PlateBreakdown.test.tsx.
- Do not edit PlateBreakdown.tsx or the plate engine.
- Do not add dependencies.

## Required gate

    npm --prefix app run test -- PlateBreakdown.test.tsx --run

Commit as: Tests: cover plate breakdown rendering

---
2026-08-02T05:47:40Z | completed by codex-a, committed on behalf @ 56fca8631
