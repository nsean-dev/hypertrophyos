---
tier: local
attempts: 0
commit_paths:
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Cover the body-metric and exercise-feedback operations

## Why this exists
Measured, not guessed. Every exported function in `operations.ts` was checked against every test
file for even a mention of its name; **seven have none at all**. Four of them are here:

| function | line | why it matters |
| --- | --- | --- |
| `updateBodyMetric` | 5065 | edits a stored bodyweight, which feeds every bodyweight-loaded est-1RM |
| `latestBodyMetric` | 5080 | the value other screens read back |
| `listExerciseFeedback` | 899 | feedback steers exercise selection |
| `clearExerciseFeedback` | 934 | removes it |

Each has exactly one non-test caller, so they are live code, not leftovers.

Reproduce the scan with:
```
for fn in $(grep -oE "^export (async )?function [a-zA-Z0-9_]+" app/src/db/operations.ts | awk '{print $NF}' | sort -u); do
  grep -rq "$fn" app/src --include=*.test.ts --include=*.test.tsx || echo "$fn"
done
```

## Goal
Cover what each does at its edges: a partial body-metric update (fields not mentioned must survive,
per the singleton-patch rule pinned in task 496), an update to a row that does not exist,
`latestBodyMetric` with no rows and with several, and clearing feedback that was never set.

## Acceptance criteria
- A partial body-metric update leaves unmentioned fields untouched and does not zero them.
- `latestBodyMetric` returns the newest row, asserted against out-of-order input rather than a
  fixture that happens to be sorted.
- Clearing absent feedback is a no-op rather than an error.

## Context
Read `AGENTS.md` first. Read the existing tests and find what they do NOT pin. Closing a task by reporting its premise was already satisfied is a good outcome.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg; blank input means
  `null`, never 0.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, revert it and queue
  a follow-up declaring the files it needs (tasks 484 -> 487).
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, suspect the test
  first: can the FIXTURE express the difference, and did you mutate the copy the behaviour actually
  comes from? (Task 504 lost a mutation to a duplicated function; task 507 to a fixture whose value
  matched the literal being tested.)
- A new top-level `describe` does NOT inherit the outer `beforeEach`.
- `npm run test` does not typecheck; `tsc -b` has caught seven real errors in this series.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: verify body metric and feedback writers` and append a dated entry to `PROGRESS.md`.
