---
tier: local
attempts: 0
commit_paths:
  - app/src/db/contentBackfill.ts
  - app/src/db/content.test.ts
  - app/src/data/exercises.json
  - PROGRESS.md
---

# Task: Audit remaining exercise metadata gaps without guessing

## Context
Read `AGENTS.md`, `Dataset-Profile.md`, `Exercise-Dataset-Assessment.md`, `LICENSES.md`, and the
content backfill tests before touching data.

## Goal
Produce a measured inventory of remaining null/ambiguous instruction, mechanic, force, secondary-
muscle, equipment, and image metadata. Fill only gaps supported by the existing source evidence and
backfill rules.

## Acceptance criteria
- Record counts and representative IDs before any data change.
- Do not infer biomechanics from an exercise name alone; unresolved rows remain explicitly reviewed
  null outcomes.
- Every filled value has a deterministic rule or source-backed rationale and a regression assertion.
- Preserve attribution and the 875-row catalog shape; do not add remote dependencies.
- Run all required gates from the task template.

## On success
Commit with message `P4: audit exercise metadata quality` and append the counts, rules, and gate
results to `PROGRESS.md`.
