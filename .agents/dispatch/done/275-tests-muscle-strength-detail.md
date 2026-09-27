---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/body/MuscleStrengthDetail.test.tsx
---

# Task: Add focused tests for MuscleStrengthDetail

## Context

Read CLAUDE.md, app/src/features/body/MuscleStrengthDetail.tsx, ui/hooks, the muscle map,
and the existing Body tests. Add app/src/features/body/MuscleStrengthDetail.test.tsx.

## Goal

Mock route/navigation and the strength hooks/TrendChart as needed. Cover:

- the selected muscle name and current score render from mocked state;
- a missing current score displays the component's fallback;
- the back button calls navigate(-1);
- the trend hook receives the selected muscle id and the default week window;
- changing the trend window passes the selected value to TrendChart.

Use a valid canonical muscle id from the current muscle map and assert current UI copy.

## Constraints

- Modify only app/src/features/body/MuscleStrengthDetail.test.tsx.
- Do not edit MuscleStrengthDetail.tsx or shared hooks.
- Do not add dependencies.

## Required gate

    npm --prefix app run test -- MuscleStrengthDetail.test.tsx --run

Commit as: Tests: cover muscle strength detail

---
2026-08-02T06:01:45Z | completed by codex-a, committed on behalf @ 551cc4982
