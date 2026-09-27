---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/icons.test.tsx
  - PROGRESS.md
---

# Task: Add accessibility coverage for the icon library

## Context
Read `AGENTS.md`, `app/src/ui/icons.tsx`, and existing jsdom component-test conventions.

## Goal
Add a compact test rendering every exported icon and asserting the shared SVG accessibility, viewBox, default sizing, and class override contract.

## Constraints
- Use the project skills named in the task template.
- Test-only; do not snapshot path geometry or alter icon artwork.
- Assert icons remain decorative (`aria-hidden`) and render valid SVG elements.
- Modify only the declared paths.

## Acceptance criteria
- All current icon exports are covered without brittle geometry assertions; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test icon accessibility contract` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T06:03:44Z | completed by codex-a @ 1f8838fca
