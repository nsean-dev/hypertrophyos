---
tier: local
attempts: 0
commit_paths:
  - app/src/features/history/Log.test.tsx
  - app/src/features/workout/ActiveWorkout.test.tsx
  - app/src/lib/enhancedWorkoutReport.test.ts
  - PROGRESS.md
---

# Task: Exercise the pounds path in the three files task 501 deferred

## Why this exists
Task 501 swept the kg-only test files and closed three of them. It deliberately left these three,
which were being worked the same day, and recorded them as outstanding:

| file | weight conversions in source |
| --- | --- |
| `Log.tsx` | 2 |
| `ActiveWorkout.tsx` | 2 |
| `enhancedWorkoutReport.ts` | 5 |

The class is verified, not speculative: a kg-only fixture hid a real bug in `BodyCompositionWidget`
where a delta subtracted kilograms and labelled the result pounds, understating every change 2.2x.

Note `enhancedWorkoutReport` emits text through `enhancedReportToText`, so its pounds path is
assertable on the produced string rather than on rendered markup.

## Goal
For each file, exercise it in pounds and assert every displayed or emitted weight is CONVERTED, not
relabelled. If a fixture types `units` as a literal (`'kg' as const`), widen it and say so - that
narrowing has now been found four times and it makes the pounds path unreachable rather than merely
untested.

## Acceptance criteria
- Each file has at least one test that runs in pounds and asserts a converted value.
- A mutation that relabels rather than converts reddens a test in every one of them.
- Report for each file whether it was already correct or actually broken; "already correct, now
  pinned" is the expected outcome and should be said plainly.
- Any real conversion bug belongs to a source file NOT declared here: revert it and queue a
  follow-up.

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
Commit with message `P4: exercise the remaining pounds paths` and append a dated entry to `PROGRESS.md`.
