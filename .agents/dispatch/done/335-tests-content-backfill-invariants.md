---
tier: codex
attempts: 1
commit_paths:
  - app/src/db/contentBackfill.test.ts
  - PROGRESS.md
---

# Task: Add invariants for conservative content backfills

## Context

Read `AGENTS.md`, `Exercise-Dataset-Assessment.md`, `app/src/db/contentBackfill.ts`,
`app/src/db/content.ts`, `app/src/db/content.test.ts`, and both exercise JSON copies.

## Goal

Add `app/src/db/contentBackfill.test.ts` covering the exported app-authored backfill
contracts without changing the backfill data or source JSON.

## Acceptance criteria

- Force and mechanic map values stay within their supported unions, map keys are unique,
  and every mapped exercise id resolves in the bundled source dataset.
- Each corresponding no-link review list has unique ids and is disjoint from its positive
  backfill map.
- Secondary-muscle entries have non-empty labels and instruction backfills have non-empty
  instruction arrays; representative known rows prove the maps remain wired.
- The test reports the offending id when an invariant fails and does not rely on machine
  time, network access, or exact incidental map counts.

## Constraints

- Modify only `app/src/db/contentBackfill.test.ts` and `PROGRESS.md`.
- Do not edit `contentBackfill.ts`, either JSON copy, normalization behavior, or schema.
- Keep the test deterministic and aligned with the canonical 14-muscle/content policy.

## Required gates

```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success

Commit as `Tests: protect conservative content backfill invariants` and append a dated
`PROGRESS.md` entry listing the gates passed.

---
2026-08-08T14:08:55Z | completed manually after the worker timed out; focused content tests, full test suite (730/730 across 88 files), lint, build/public-build, and git diff --check passed; committed as 55e2878.
