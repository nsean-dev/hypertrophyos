---
tier: local
attempts: 0
commit_paths:
  - app/src/db/content.ts
  - app/src/db/content.test.ts
  - app/src/features/library/Library.tsx
  - app/src/features/library/Library.test.tsx
  - PROGRESS.md
---

# Task: Measure and harden large-catalog search behavior

## Context
Read `AGENTS.md`, `Dataset-Profile.md`, `Exercise-Dataset-Assessment.md`, and the current content
and Library tests.

## Goal
Measure the 875-exercise catalog search/filter path and verify normalized names, aliases, equipment,
muscle filters, empty results, custom exercises, image lookups, and repeated query updates.

## Acceptance criteria
- Record a baseline measurement before changing code; do not optimize without a measured issue.
- Search results are deterministic, bounded, and do not mutate bundled content or custom rows.
- Cover whitespace/punctuation/case, alias collisions, missing metadata, and empty states.
- If rendering cost is material, make the smallest local-first improvement and add a regression test;
  otherwise document the baseline and leave behavior unchanged.
- Run all required gates from the task template.

## On success
Commit with message `P4: measure catalog search behavior` and append the gate results to
`PROGRESS.md`.
