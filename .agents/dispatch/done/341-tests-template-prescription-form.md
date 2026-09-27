---
tier: codex
attempts: 0
commit_paths:
  - app/src/ui/TemplatePrescriptionForm.test.tsx
  - PROGRESS.md
---

# Task: Cover template prescription form validation and save behavior

## Context

Read `AGENTS.md`, `Saved-Workouts-Spec.md`, `Programs-Spec.md`,
`app/src/ui/TemplatePrescriptionForm.tsx`, `app/src/types.ts`, the operation patch types,
`app/src/ui/errors.ts`, and existing Plan/Workout component test patterns.

## Goal

Add focused component coverage in `app/src/ui/TemplatePrescriptionForm.test.tsx` without
changing the form or operation implementation.

## Acceptance criteria

- A strength slot initializes current sets/reps/load/rest and saves normalized numeric fields;
  blank optional values become null and the selected program scope is passed through.
- Invalid negative/non-finite values, invalid RIR, rep bounds, progression mode, set type,
  warm-up rows, and round schedules surface an error and do not call `onSave`.
- Entering a positive duration disables/clears strength-only fields, accepts exact round
  schedules, and sends timed fields while clearing incompatible strength/warm-up fields.
- Warm-up add/remove controls preserve order, enforce the four-ramp cap, and are absent or
  ignored when `supportsWarmup` is false; program-scoped current-cycle/all-program choices
  are passed to `onSave`.
- Saving disables duplicate submission while pending and reports rejected saves through the
  existing error surface; assert visible/accessibility behavior rather than implementation
  details.

## Constraints

- Modify only `app/src/ui/TemplatePrescriptionForm.test.tsx` and `PROGRESS.md`.
- Do not edit `TemplatePrescriptionForm.tsx`, operation signatures, error handling, or types.
- Use a minimal typed `TemplateExercise` fixture and mock only the existing error/database
  collaborators needed by the current component.

## Required gates

```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success

Commit as `Tests: cover template prescription form validation` and append a dated
`PROGRESS.md` entry listing the gates passed.

---
2026-08-08T14:59:00Z | completed manually on primary; committed as 73f3c9b
