---
tier: codex
attempts: 0
commit_paths:
  - app/src/ui/serviceWorker.ts
  - app/src/ui/pwaInstall.ts
  - app/src/features
  - PROGRESS.md
---

# Task: The PWA update and offline experience is invisible to the user

## Context
Read `CLAUDE.md`, `app/src/ui/serviceWorker.ts`, `app/src/ui/pwaInstall.ts`, and their tests. This
is UX and copy around existing machinery — do not change the caching strategy without saying why.

## Why this matters for THIS app

HypertrophyOS is local-first and installable, so the service worker is not a nice-to-have: it is the
reason the app opens in a gym basement with no signal. Two user-visible questions follow from that,
and neither appears to be answered in the UI today. **Verify both before changing anything.**

### 1. Does the user ever learn a new version is available?

A service worker installs the update in the background and, depending on the strategy, holds it
until every tab closes. A PWA on a phone is rarely "closed", so a user can sit on a stale version
indefinitely — including one with a bug that has already been fixed. Determine the actual behaviour
in `serviceWorker.ts`: is there a `waiting` worker, is `skipWaiting` called, is the user prompted?

If updates apply silently on next launch, that is a legitimate choice — but **check that it cannot
swap the app out from under an in-progress workout**. Reloading mid-session to apply an update, with
unsaved set data, is the failure that would actually cost the user something. Report what you find.

### 2. Does the user know when they are offline?

The app works offline by design, so an offline indicator should be reassuring, not alarming — the
right message is closer to "working offline, your data is saved on this device" than to an error.
Check whether anything surfaces connectivity at all, and whether any action *does* require the
network (there should be very few — identify them precisely rather than assuming).

## Goal

Make both states legible, in keeping with the app's voice (plain, short, no alarm).

Guidance:
- an update prompt should be dismissible and must never interrupt an active workout;
- an offline state should be quiet and reassuring, and must not imply data loss;
- do not add a network dependency to anything that currently works offline.

## Acceptance criteria
- Written findings for both questions, citing file and line, BEFORE any change.
- An explicit statement of whether an update can currently interrupt an in-progress workout, and a
  fix if it can.
- Any new UI has a test, and the existing `serviceWorker` / `pwaInstall` tests still pass without
  being loosened.
- Verified in the running app (an update can be simulated; state how you did it).
- Full suite green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `PWA: make update and offline state legible to the user` and append a dated entry to
`PROGRESS.md`.

---
2026-08-15T00:19:16Z | completed by codex-a @ 2e1fcf514
