---
tier: codex
attempts: 1
commit_paths:
  - app/src/features/history/ExerciseHistory.test.tsx
---

# Task: Add focused tests for ExerciseHistory

## Context

Read CLAUDE.md, app/src/features/history/ExerciseHistory.tsx, the strength/progression
helpers, and existing hook/component tests. Add app/src/features/history/ExerciseHistory.test.tsx.

## Goal

Mock dexie-react-hooks useLiveQuery, db/content, navigation, settings, plan, and trend
hooks. Cover current behavior:

- loading state while sessions are undefined;
- empty history state;
- a latest session renders working sets, warm-up distinction, top weight, and session count;
- a personal-record set is labeled when findPRSetIds identifies it;
- the next-progression copy and reasons render when the latest session supports a target.

Keep fixtures aligned with the current Set and WorkoutExercise types; do not add fields
from historical task specifications that are absent here.

## Constraints

- Modify only app/src/features/history/ExerciseHistory.test.tsx.
- Do not edit ExerciseHistory.tsx, db code, or engines.
- Do not add dependencies.

## Required gate

    npm --prefix app run test -- ExerciseHistory.test.tsx --run

Commit as: Tests: cover exercise history states

---
2026-08-02T06:33:00Z | completed manually after the verified test commit a79be85
