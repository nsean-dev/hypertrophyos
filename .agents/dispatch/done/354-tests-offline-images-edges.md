---
tier: local
attempts: 1
commit_paths:
  - app/src/lib/offlineImages.test.ts
  - PROGRESS.md
---

# Task: Cover offline image cache failure boundaries

## Context
Read `AGENTS.md`, `app/src/lib/offlineImages.ts`, `app/src/lib/offlineImages.test.ts`, and the offline/PWA design notes.

## Goal
Extend the cache helper tests for empty input and CacheStorage open failures while preserving successful partial-cache behavior.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Stub browser globals only within individual tests and restore them afterward.
- Assert the documented result counts and `unsupported` flag; do not make network calls.
- Modify only the declared paths.

## Acceptance criteria
- Empty URLs are a no-op and a cache-open rejection is reported as unsupported without throwing.
- Existing success/failure and cleanup tests remain green.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test offline image cache edges` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T17:59:58Z | completed after dispatcher-worker approval hang was reconciled; committed as a922c99 after focused 7/7, exact full 902/902, lint, build/public-build, and diff-check gates passed
