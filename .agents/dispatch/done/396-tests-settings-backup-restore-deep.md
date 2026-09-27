---
tier: local
attempts: 0
commit_paths:
  - app/src/features/settings/Settings.tsx
  - app/src/features/settings/Settings.test.tsx
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Deepen the local backup and restore contract

## Context
Read `AGENTS.md`, `Technical-Design-Document.md` §3 and §6, `Free-First-Launch-Plan.md` §Phase A,
`Data-Model.md` §Import & export, and the existing Settings/operations tests.

## Goal
Exercise the user-visible backup, restore, import, export, and local-data-protection paths at their
failure boundaries. Preserve the logged-set source of truth and never allow a rejected file to
partially replace local data.

## Acceptance criteria
- Cover wrong-format, malformed, missing-required-field, and older-version backup inputs.
- Cover a successful round trip with optional arrays absent and with future-dated rows excluded from
  current views while still remaining in the backup.
- Verify rejected restore/import leaves the pre-existing database untouched and reports an actionable
  error through Settings.
- Keep file/download behavior deterministic and testable without a real browser download.
- Add only evidence-backed fixes; otherwise add regression tests and document findings in `PROGRESS.md`.
- Run all required gates from the task template.

## On success
Commit with message `P4: deepen backup and restore contract coverage` and append the gate results to
`PROGRESS.md`.

---
2026-08-19T00:44:37Z | completed by codex-a @ cca37dd30
