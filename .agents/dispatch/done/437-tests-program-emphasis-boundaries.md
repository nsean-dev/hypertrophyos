---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/programEmphasis.ts
  - app/src/lib/programEmphasis.test.ts
  - PROGRESS.md
---

# Task: Verify program emphasis normalization boundaries

## Context
Read `AGENTS.md`, `Data-Model.md` plan emphasis fields, `Programs-Spec.md`, and the existing helper tests.

## Goal
Cover fractional and non-finite ids/points, point-budget truncation, duplicate ordering, focus versus
deprioritized conflicts, the five-item deprioritized cap, malformed legacy arrays, and copy semantics.

## Acceptance criteria
- Only canonical muscle ids survive and total focus points never exceed the configured limit.
- Output ordering is deterministic and duplicate/conflicting ids are handled consistently.
- Applying emphasis returns a copied plan without mutating nested source arrays.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify program emphasis boundaries` and append exact gate results to `PROGRESS.md`.

## Reviewed recovery — 2026-09-10

The worker exited at its usage limit without a commit. The preserved test and handoff changes were
reviewed after the worker exited and intake was paused. Recovery retained the distinct-override
assertion as well as the new copy/normalization coverage. Commit
`8b5f23d3a71013563f2d393e0ad14fa07642cc12` records the completed work. Fresh focused tests (7/7),
lint, full tests (1,778/1,778 in 127/127 files; unhandled=0), TypeScript, production/public build
(1,806 files / 1,746 exercise images), and diff checks passed on the final tree using two workers.
This record moves to done only after that verified HEAD advance; dispatcher intake remains paused.
