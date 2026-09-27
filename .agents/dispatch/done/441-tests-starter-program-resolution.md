---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/starterPrograms.ts
  - app/src/lib/starterPrograms.test.ts
  - PROGRESS.md
---

# Task: Verify starter-program resolution invariants

## Context
Read `AGENTS.md`, `Free-First-Launch-Plan.md`, the starter-program definitions, and existing tests.

## Goal
Add tests for resolved copies versus authored definitions, unknown slugs, missing exercise resolution,
malformed schedule/day/prescription values, stable ordering, and repeated list calls not sharing mutable
arrays with the catalog.

## Acceptance criteria
- Every published starter resolves only when all of its prescriptions are valid and bundled.
- Returned data is deterministic and cannot mutate the authored catalog through nested arrays.
- An invalid or unknown slug returns the documented empty/undefined result without throwing unexpectedly.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify starter program resolution` and append exact gate results to `PROGRESS.md`.

## Completion note — 2026-09-16

Completed and committed as `a3e3813` on `master`. The dispatcher's codex-a run hit a rate limit
mid-task (reset window logged as 276m, until 2026-09-17T06:43:45Z) leaving the finished diff
uncommitted in the working tree; Claude reviewed it, confirmed it fully met the acceptance
criteria, restored win32 native bindings (a WSL npm install had clobbered them with Linux
binaries — see PROGRESS.md), reran all gates, and committed it directly rather than discarding
completed work. PROGRESS.md entry added.
