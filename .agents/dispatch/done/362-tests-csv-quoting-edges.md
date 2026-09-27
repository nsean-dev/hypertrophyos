---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/csv.test.ts
  - PROGRESS.md
---

# Task: Cover CSV quoting and grouping edges

## Context
Read `AGENTS.md`, `Data-Model.md`, `app/src/lib/csv.ts`, and existing CSV tests.

## Goal
Add non-duplicative tests for embedded commas, escaped quotes, multiline quoted fields, empty optional fields, and deterministic day/session grouping.

## Constraints
- Use the project skills named in the task template.
- Test-only; preserve legacy 11/12-column compatibility and formula-injection guards.
- Do not add a new CSV column or change import semantics.
- Modify only the declared paths.

## Acceptance criteria
- The parser/exporter contract remains round-trippable for quoted and optional values; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test CSV quoting edges` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T02:30:58Z | completed by codex-a @ dfc213b9d
