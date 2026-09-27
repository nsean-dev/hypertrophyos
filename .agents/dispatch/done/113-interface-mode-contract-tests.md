---
tier: codex
attempts: 2
---

# Task: Add interface-mode contract tests

## Context
Read `AGENTS.md` and `Technical-Design-Document.md` first. Then read the Simple/Advanced interface
mode requirements in `Design-Language-Spec.md`, `Feature-Inventory.md`, and
`app/src/ui/interfaceModes.ts`. The old failed dispatcher task 109 created passing tests but was lost
to a bad filename filter/read-only Git failure; create the current test cleanly from the real source.

## Goal
Add a small pure test suite that protects the shared Simple/Advanced guide and comparison contract
used by Onboarding, Guide, and Settings.

## File ownership
- New `app/src/ui/interfaceModes.test.ts`
- `PROGRESS.md`

Do not change product copy, selection defaults, persistence, UI components, or object ordering merely
to satisfy the tests.

## Acceptance criteria
- Assert both `simple` and `advanced` guide definitions exist and are exhaustively typed against
  `InterfaceMode`.
- Every definition has a non-empty title, summary, and non-empty bullet strings.
- Comparison rows have unique non-empty labels and non-empty, distinct copy for both modes.
- Avoid pinning the full prose or treating object insertion order as a default-selection contract.
- The focused test command targets the test file, not the non-test source filename.

## Required gates
```bash
npm --prefix app run test -- src/ui/interfaceModes.test.ts --run
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Append a newest-first dated entry to `PROGRESS.md`, then commit as
`test: cover interface mode contracts`.

---
2026-07-10T09:58:43Z | failed x2 (log: failed/113-interface-mode-contract-tests.md.log)

---
2026-07-10T19:45:31Z | completed by codex-b, committed on behalf @ 65ffd411e
