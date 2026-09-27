---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/workout/WarmupVisibilityToggle.test.tsx
  - PROGRESS.md
---

# Task: Cover warm-up visibility toggle semantics

## Context

Read `AGENTS.md`, `Workout-Execution-Spec.md` §Warm-up row visibility during logging,
`app/src/features/workout/WarmupVisibilityToggle.tsx`, and existing logger test patterns.

## Goal

Add `app/src/features/workout/WarmupVisibilityToggle.test.tsx` for the presentational toggle.

## Acceptance criteria

- The shown state renders `Hide warm-ups`, `aria-pressed=true`, and the matching label.
- The hidden state renders `Show warm-ups`, `aria-pressed=false`, and the matching label.
- Clicking each state calls `onChange` exactly once with the opposite boolean.
- The control is a button with the current explicit type and no persistence or database calls.

## Constraints

- Modify only `app/src/features/workout/WarmupVisibilityToggle.test.tsx` and `PROGRESS.md`.
- Do not edit the toggle or logger components.

## Required gates

```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success

Commit as `Tests: cover warm-up visibility toggle` and append a dated `PROGRESS.md` entry
listing the gates passed.

---
2026-08-08T14:39:00Z | completed manually on primary; committed as 4041f0f
