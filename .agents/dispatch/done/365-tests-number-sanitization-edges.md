---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/num.test.ts
  - PROGRESS.md
---

# Task: Extend numeric sanitization boundary tests

## Context
Read `AGENTS.md`, `Data-Model.md`, `app/src/lib/num.ts`, and existing numeric tests.

## Goal
Add direct boundary coverage for signed zero, decimal exponent limits, null/undefined numeric guards, multiplier positivity, and inclusive clamp endpoints.

## Constraints
- Use the project skills named in the task template.
- Test-only; preserve strict parsing and the no-NaN/Infinity persistence invariant.
- Do not change parsing grammar or coercion behavior.
- Modify only the declared paths.

## Acceptance criteria
- Numeric helper boundaries are explicit and deterministic; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test numeric sanitization edges` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T04:33:44Z | completed by codex-a @ 73058da4e
