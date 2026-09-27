---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/limitations.ts
  - app/src/lib/limitations.test.ts
  - app/src/db/equipmentBackfill.ts
  - app/src/db/equipmentBackfill.test.ts
  - app/src/features/plan/PlanScreen.tsx
  - app/src/features/plan/PlanScreen.test.tsx
  - PROGRESS.md
---

# Task: Harden gym equipment and limitation filtering

## Context
Read `AGENTS.md`, `Movement-Limitations-Spec.md`, `Machine-Inventory-Spec.md`, `Data-Model.md`, and
the existing limitation/equipment tests.

## Goal
Verify equipment normalization/backfill and limitation tags as they flow from gym profile to plan
editing, generator inputs, and exercise choices.

## Acceptance criteria
- Cover missing/duplicate/unknown equipment, blank machine stations, all limitations, and conflicting
  profile updates.
- Verify a restriction excludes unsafe exercises without removing valid bodyweight or free-weight
  alternatives.
- Preserve the 14-group taxonomy and do not infer medical advice from a tag.
- Run all required gates from the task template.

## On success
Commit with message `P4: harden gym equipment limitation filtering` and append gate results to
`PROGRESS.md`.
