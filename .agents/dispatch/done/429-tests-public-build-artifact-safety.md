---
tier: codex
attempts: 0
commit_paths:
  - app/scripts/check-public-build.mjs
  - app/package.json
  - docs/SELF_HOSTING.md
  - docs/PRIVACY.md
  - PROGRESS.md
---

# Task: Harden the public-build artifact safety gate

## Context
Read `AGENTS.md`, `Free-First-Launch-Plan.md`, `docs/SELF_HOSTING.md`, `docs/PRIVACY.md`, and
`app/scripts/check-public-build.mjs`.

## Goal
Audit the deploy artifact for source maps, local paths, credentials, development-only files, and
unexpected remote dependencies. Strengthen the existing deterministic check only where a measured gap exists.

## Acceptance criteria
- The check remains offline and deterministic after a production build.
- It rejects sensitive/local artifacts without false positives on legitimate exercise assets.
- Document inspected paths and results in `PROGRESS.md` or the appropriate self-hosting note.
- Run all required gates from the task template.

## On success
Commit with message `P4: harden public build artifact safety` and append gate results to `PROGRESS.md`.

---
2026-08-18T19:44:27Z | completed by codex-a @ ec15551c0
