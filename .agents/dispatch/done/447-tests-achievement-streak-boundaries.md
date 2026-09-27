---
tier: local
attempts: 0
commit_paths:
  - app/src/engines/achievements.ts
  - app/src/engines/achievements.test.ts
  - PROGRESS.md
---

# Task: Deepen achievement and streak boundary coverage

## Context
Read `AGENTS.md`, the achievements/derived-data rules, and `achievements.ts` plus tests.

## Goal
Cover current-week grace, Monday/Sunday boundaries, future and incomplete workouts, zero/negative
weekly goals, repeated workouts in one week, exact milestone thresholds, and optional PR badges.

## Acceptance criteria
- Only completed workouts at or before `now` count.
- Streak behavior is explicit at exact week boundaries and does not break prematurely during an
  in-progress week.
- Badge ids/earned states remain deterministic and there are no duplicate milestone rows.
- Run all required gates from the task template.

## On success
Commit with message `P4: deepen achievement streak coverage` and append exact gate results to `PROGRESS.md`.

---
2026-09-23T04:15:10Z | completed by codex-a @ 2b35b60f2
