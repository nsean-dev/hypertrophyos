---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/serviceWorker.test.ts
  - PROGRESS.md
---

# Task: Test service-worker registration lifecycle edges

## Context
Read `AGENTS.md`, `Free-First-Launch-Plan.md`, `app/src/ui/serviceWorker.ts`, and existing service-worker tests.

## Goal
Cover load-time registration success/failure, updatefound → installed announcement, and rejected pending-registration queries.

## Constraints
- Use the project skills named in the task template.
- Test-only; do not register a real worker or dispatch a real reload.
- Use isolated navigator/window event stubs and restore them after each test.
- Modify only the declared paths.

## Acceptance criteria
- Registration and update behavior remains no-throw and observable through the documented callback/event contracts; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test service worker lifecycle` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T05:27:00Z | completed by codex-a @ 4a0e07bc6
