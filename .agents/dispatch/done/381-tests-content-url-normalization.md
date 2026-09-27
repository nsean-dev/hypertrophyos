---
tier: local
attempts: 0
commit_paths:
  - app/src/db/content.test.ts
  - PROGRESS.md
---

# Task: Extend content lookup and image URL coverage

## Context
Read `AGENTS.md`, `Dataset-Profile.md`, `Exercise-Dataset-Assessment.md`, `app/src/db/content.ts`, and existing content tests.

## Goal
Add small, non-duplicative tests for normalization of whitespace/punctuation in exercise names, bundled-vs-remote `imageUrl` resolution, and lookup behavior after custom hydration is cleared.

## Constraints
- Use the project skills named in the task template.
- Test-only; preserve the 875-row bundled catalog, curated alias behavior, and custom-content isolation.
- Do not modify dataset JSON or lookup implementation.
- Modify only the declared paths.

## Acceptance criteria
- Name normalization and image/lookup contracts are explicit without network access; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test content URL normalization` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T08:19:48Z | completed by codex-a @ 20f235a4e
