---
tier: local
attempts: 0
commit_paths:
  - app/package.json
  - app/vite.config.ts
  - PROGRESS.md
---

# Task: Add a coverage provider and produce a gap report

## Why this exists
Targets for this test series have been found by hand: ranking files by lines-per-test, then scanning
exported function names for ones no test mentions. Both worked - the name scan found seven untested
exports in `operations.ts` (tasks 508, 509) and six more across `lib` (511-513) - but both are now
exhausted. Every exported function in `lib`, `engines` and `db` is named by at least one test, and
no source file over 60 lines lacks a test file.

What neither method can see is an untested **branch** inside a function that is otherwise covered.
That is where the remaining real gaps are, and there is currently no way to find them: the project
has no coverage provider installed (`@vitest/coverage-v8` is absent), so `--coverage` cannot run.

## Goal
Add `@vitest/coverage-v8` as a dev dependency, configure a `test:coverage` script, and produce a
report of the least-covered branches. Do NOT add a coverage threshold to the gates - a number that
must be met invites tests written to move the number rather than to catch defects, which is the
opposite of how this series has worked.

## Constraints
- **This adds a dev dependency and touches the lockfile.** That is the point of the task, but say so
  plainly in the commit: it is a toolchain change, easily reverted, and the reviewer should see it
  as a deliberate decision rather than a side effect.
- Do not change any existing test or source file to improve a number.
- Do not add the coverage run to the required gates; it is a reporting tool, not a gate.
- Leave the report itself in `PROGRESS.md` or a dated file under `deal_reports/`-style convention,
  whichever matches this repo - not committed as a large artefact.

## Acceptance criteria
- `npm --prefix app run test:coverage` works and the four existing gates are unchanged.
- The commit lists the specific least-covered branches worth turning into tasks, with enough detail
  that each could be queued without re-running the report.
- The commit states the dependency added and its size.

---
2026-09-23T09:34:14Z | completed by codex-a @ b2012b57d
