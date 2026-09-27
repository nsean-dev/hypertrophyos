---
tier: codex
attempts: 0
commit_paths:
  - app/src/ui/errors.ts
  - app/src/ui/ErrorToast.tsx
  - app/src/features
  - PROGRESS.md
---

# Task: Audit every error message the user can actually see

## Context
Read `CLAUDE.md`, then `app/src/ui/errors.ts` and `app/src/ui/ErrorToast.tsx` (the shared error
reporter and its surface). Copy and presentation only.

## Why

There are ~40 `reportError(...)` call sites across `app/src/**/*.tsx`. They are the app's entire
failure vocabulary, and they have never been read as a set. The risk with a local-first app is
specific: **a failure here often means the user's logged training is at stake** — a failed save
mid-workout, a failed backup restore, a rejected import. An error that says "Something went wrong"
in that moment is not a minor copy problem; it decides whether the user retries, loses a session, or
force-quits the app.

## Goal

Read every error string the user can reach and make each one answer three questions: what failed,
whether their data is safe, and what to do next.

Specifically:
- **Never surface a raw exception message or stack** to the user. Check whether any call site passes
  `err.message` straight through — that leaks internals like Dexie/IndexedDB jargon that no lifter
  can act on. Log the detail, show a human sentence.
- **Say whether data was lost.** "Could not save that set" and "That set was not saved — tap retry"
  read very differently to someone mid-workout. Where the code knows the write did not commit, say
  so plainly.
- **Distinguish the user's fault from the app's.** A malformed import file needs a different message
  ("this file is not a HypertrophyOS backup") from a storage failure ("your device is out of space").
  Check `operations.ts` restore/import paths, which already throw distinguishable errors — the
  information exists and may be being flattened at the view layer.
- **Offer the action.** If a retry is possible, the toast should let them retry.

## Constraints
- Do not change what is thrown, or any error *type* the engines rely on — this is the presentation
  layer only. If an engine throws something too vague to present well, report it as a finding rather
  than changing engine behaviour here.
- Do not change persisted or exported strings (backup fields, CSV headers) — data contracts.
- Existing tests that assert on error copy must be updated deliberately, not loosened.

## Acceptance criteria
- A table in `PROGRESS.md` of every user-reachable error: trigger, old copy, new copy.
- No user-facing string contains a raw exception message, class name, or stack.
- Each message states whether data was affected where the code can know it.
- Import/restore failures distinguish "wrong or corrupt file" from "device/storage problem".
- Full suite green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `Verbiage: make every error message actionable` and append a dated entry to `PROGRESS.md`.

---
2026-08-14T21:51:51Z | completed by codex-a @ 4176a9e42
