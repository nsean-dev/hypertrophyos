---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/plates.test.ts
  - PROGRESS.md
---

# Task: Cover plate-inventory edge handling

## Context
Read `AGENTS.md`, `Data-Model.md`, `app/src/lib/plates.ts`, the plate section of the design docs, and existing plate tests.

## Goal
Add focused tests for empty, duplicate, zero, unsorted, and unusable plate inventories plus exact bar-only and unit-conversion boundaries.

## Constraints
- Use the project skills named in the task template.
- Test-only; preserve greedy breakdown semantics and kg-internal storage.
- Do not make invalid inventory values silently usable; if current behavior is ambiguous, document the observed contract in the test rather than redesigning it.
- Modify only the declared paths.

## Acceptance criteria
- Invalid and boundary inventory behavior is explicit and deterministic; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test plate inventory edges` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T02:09:57Z | completed by codex-a @ acf175d83
