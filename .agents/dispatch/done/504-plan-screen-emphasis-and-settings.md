---
tier: local
attempts: 0
commit_paths:
  - app/src/features/plan/PlanScreen.tsx
  - app/src/features/plan/PlanScreen.test.tsx
  - PROGRESS.md
---

# Task: Verify the program emphasis and settings editors

## Why this exists
The last untouched areas of this 2888-line file. Task 486 scoped itself to the program lifecycle and
task 493 to the machine stations and load-list parsing; both explicitly left `ProgramSettingsEditor`
and `ProgramEmphasisFields` alone.

Emphasis and deload settings steer what the generator produces for weeks afterwards, so a bound that
is not enforced here is a wrong programme rather than a wrong number on a screen.

## Goal
Cover the emphasis fields at their bounds - focus muscle points, deprioritized muscles, focus
exercise selections - and the deload/settings patches. `db.ts` already clamps several of these
(`bounds focus muscle points, deprioritized muscles, and focus exercises`, `clamps focus exercise ids
to unique non-empty values and three selections`), so establish what the CLAMP already guarantees and
pin only what this editor itself decides. Do not restate the producer.

## Acceptance criteria
- What the editor sends is what the lifter chose - no silent reordering or truncation before the
  producer sees it.
- A selection at its documented limit is accepted and one past it is refused or clamped visibly.
- Guarantees already enforced by `db.ts` are identified as such and not duplicated.

## Context
Read `AGENTS.md` first. Read the existing tests and find what they do NOT pin. If a guarantee belongs to an engine or producer and is covered there, say so and cover only what this file decides.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: displayed weights are
  CONVERTED, never relabelled; an `aria-label` REPLACES a visible label so it must carry the unit;
  blank input means `null`, never 0.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, revert it and queue
  a follow-up declaring the files it needs (tasks 484 -> 487).
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, suspect the test
  first: can the FIXTURE express the difference, did you mutate the line the behaviour comes from,
  and is the test reaching the element by a path the mutation does not touch?
- A new top-level `describe` does not inherit the outer `beforeEach`; reset any mock you assert was
  not called.
- `npm run test` does not typecheck; `tsc -b` has caught six real errors in this series.
- Large test files are slow: run mutations two at a time or the command times out.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: verify program emphasis and settings editors` and append a dated entry to `PROGRESS.md`.
