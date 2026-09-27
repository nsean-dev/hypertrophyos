---
tier: local        # local (safe for Ollama when Codex accounts are limited)
attempts: 0        # dispatcher increments; 2 failures -> failed/
---

# Task: Enrich secondary muscles for 5 more blank-secondary exercises (batch 6)

## Context
Read `AGENTS.md` first. Relevant docs: `Dataset-Profile.md`, `Technical-Design-Document.md`, `AGENTS.md`.
Rows with blank secondary muscles remain across `exercises.json` (root) and `app/src/data/exercises.json`. Skip any exercises already enriched by a previous batch.

## Goal
Pick the next 5 blank-secondary exercises (group related variants), fill secondary muscles in BOTH dataset copies following existing local conventions for similar movements (see recent PROGRESS.md enrichment entries for the pattern).

## Constraints
- 14-group canonical taxonomy only (`lib/muscleMap.ts`).
- Follow existing conventions for the same movement family; do not invent broad unsupported secondaries.
- Update the remaining-count note in `Dataset-Profile.md`, `Technical-Design-Document.md`, and `AGENTS.md`.

## Acceptance criteria
- 5 exercises enriched identically in both dataset copies.
- Content tests pass: `npm --prefix app run test -- content --environment=node --run`.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit as `Content: secondary muscle enrichment (5 rows, batch 6)` and append a dated PROGRESS.md entry with the exercise names and new remaining count.

---
2026-07-10T20:25:37Z | completed by ollama, committed on behalf @ 500f9cda8
