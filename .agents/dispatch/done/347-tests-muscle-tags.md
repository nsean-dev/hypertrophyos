---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/MuscleTags.test.tsx
  - PROGRESS.md
---

# Task: Test canonical muscle tag rendering

## Context
Read `AGENTS.md`, `app/src/ui/MuscleTags.tsx`, `app/src/lib/muscleMap.ts`, and `app/src/types.ts`.

## Goal
Add a small component test proving primary and secondary exercise muscles render through the canonical taxonomy.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Use real canonical ids from `MUSCLE_GROUPS` rather than inventing labels.
- Assert labels, order, accessible text, and the role-specific class distinction without snapshotting the whole DOM.
- Modify only the declared paths.

## Acceptance criteria
- The test catches raw numeric ids or incorrect role rendering leaking into the UI.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test canonical muscle tags` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T16:25:01Z | completed by codex-a @ 2f2d4fb1c
