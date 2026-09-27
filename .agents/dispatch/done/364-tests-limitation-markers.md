---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/limitations.test.ts
  - PROGRESS.md
---

# Task: Test movement-limitation marker families

## Context
Read `AGENTS.md`, `Movement-Limitations-Spec.md`, `app/src/lib/limitations.ts`, and existing limitation tests.

## Goal
Add representative positive and negative cases for each documented limitation family, including plyometric-category impact detection and generic metadata that must not match.

## Constraints
- Use the project skills named in the task template.
- Test-only; do not broaden regexes or infer restrictions from equipment/muscles alone.
- Keep fixtures minimal and name each expected movement-family decision.
- Modify only the declared paths.

## Acceptance criteria
- All six marker families and the any-tag helper have useful regression coverage; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test limitation marker families` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T03:16:35Z | completed by codex-a @ e194c982d
