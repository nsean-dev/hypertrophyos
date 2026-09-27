---
tier: local
attempts: 0
commit_paths:
  - app/src/engines/strength.ts
  - app/src/engines/strength.test.ts
  - PROGRESS.md
---

# Task: Make personal-record detection independent of input array order

## Why this exists
Found while verifying PR boundaries in task 469, and left unfixed there because `strength.ts` was
outside that task's `commit_paths`.

`findPRSetIds` sorts by `loggedAt` alone:

```ts
const ordered = [...sets].filter((s) => !s.isWarmup).sort((a, b) => a.loggedAt - b.loggedAt)
```

`Array.prototype.sort` is stable, so for sets sharing an identical `loggedAt` the comparator is a
no-op and the original array order decides the outcome. Measured with two sets at the same
millisecond, 90kg and 100kg:

| input order | sets marked as PRs |
| --- | --- |
| lighter first | **both** |
| heavier first | heavier only |

Same data, different order, different answer - so "was this a PR?" is not a pure function of the
data. The lighter set earns a PR badge it did not deserve, because it beat a running best of 0
before the heavier set in the same instant raised it.

Identical millisecond timestamps are reachable: CSV import, the sample export, and
`createPastWorkout` can all write several sets with the same `loggedAt`, and rapid logging can too.

## Goal
Make the ordering total so the result depends only on the data. Add a deterministic tie-break after
`loggedAt` - `setIndex` is the meaningful within-session order, with the set id as a final
stabiliser - and decide explicitly what a same-instant tie should report.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`.
- Modify only the declared `commit_paths`.
- This changes a derived signal a lifter sees. State in the commit which set is credited when two
  sets share an instant, and why that is the right one.
- **Break the new guard and confirm it fails.** Reverting the tie-break must redden the test.

## Acceptance criteria
- `findPRSetIds` returns the same set of ids for a given collection regardless of input array order.
- A set that only equals the running best is still not a PR (task 469 pins this; keep it green).
- The chosen tie-break is asserted directly, not implied by an example that happens to pass.
- Existing PR, achievement and recent-PR tests stay green.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: make PR detection order-independent` and append a dated entry to
`PROGRESS.md` describing what changed and which gates passed.
