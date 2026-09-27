---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/ExerciseImage.test.tsx
  - PROGRESS.md
---

# Task: Test the exercise image fallback

## Context
Read `AGENTS.md`, `app/src/ui/ExerciseImage.tsx`, and `app/src/db/content.ts`. Follow the existing jsdom Testing Library patterns.

## Goal
Add component tests for lazy image rendering and the offline/missing-image placeholder.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Mock only the content URL helper as needed; do not load real image assets or make network calls.
- Cover no path, a valid path with alt/loading/class attributes, and the `onError` transition to the accessible placeholder.
- Modify only the declared paths.

## Acceptance criteria
- `app/src/ui/ExerciseImage.test.tsx` protects both initial fallback and runtime image failure behavior.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test exercise image fallback` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T15:56:40Z | completed by codex-b @ b019b68e6
