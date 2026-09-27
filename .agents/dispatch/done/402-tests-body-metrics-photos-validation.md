---
tier: local
attempts: 3
commit_paths:
  - app/src/features/body/Body.tsx
  - app/src/features/body/Body.test.tsx
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Harden body metrics and progress-photo validation

## Context
Read `AGENTS.md`, `Data-Model.md` §BodyMetric and §ProgressPhoto, and the current Body/operations
tests.

## Goal
Cover metric parsing, kg/lb display conversion, date boundaries, empty history, future rows, photo
file validation, pose comparison, and cleanup behavior without exposing raw errors.

## Acceptance criteria
- Verify blank, malformed, zero, negative, decimal, and unit-converted metric inputs.
- Verify local-today inclusion and future-date exclusion for metrics and photos.
- Cover size/type/read failures for image files and ensure rejected files do not mutate the database.
- Verify before/after comparison chooses the correct same-pose rows and handles one/no photo.
- Keep local-only image storage and the 6 MB safety boundary intact.
- Run all required gates from the task template.

## On success
Commit with message `P4: harden body metrics and photo validation` and append the gate results to
`PROGRESS.md`.

---
2026-08-24T01:00:12Z | no new commit produced x2 (ollama; log: failed/402-tests-body-metrics-photos-validation.md.log)

---
2026-08-27T08:33:33Z | no new commit produced x3 (ollama; log: failed/402-tests-body-metrics-photos-validation.md.log)

---
2026-08-28T02:04:10Z | reconciled as done after codex-a quota requeue: commit 933fba4 is in master; current master passed 211/211 focused tests, 1,247/1,247 full-suite tests across 124/124 files with integrity accounting, lint, build, public-build, and diff checks
