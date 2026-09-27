---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/library/CustomExerciseForm.test.tsx
  - PROGRESS.md
---

# Task: Cover custom-exercise form validation and failure paths

## Context
Read `AGENTS.md`, `Custom-Exercise-Spec.md`, `app/src/features/library/CustomExerciseForm.tsx`, and existing form tests.

## Goal
Add UI tests for invalid required fields, cancel behavior, save rejection through the shared error surface, and editing while retaining the canonical id.

## Constraints
- Use the project skills named in the task template.
- Test-only; keep operation/error mocks isolated and do not change validation copy or persistence.
- Avoid duplicating existing create/cardio/bodyweight cases.
- Modify only the declared paths.

## Acceptance criteria
- Invalid and rejected saves are visible and do not call success callbacks; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test custom exercise form failures` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-14T03:35:38Z | completed by codex-a @ b43fa0efe
