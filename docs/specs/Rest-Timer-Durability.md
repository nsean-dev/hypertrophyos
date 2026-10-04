# Rest-Timer Durability

What happens to a rest period when the app is backgrounded, reloaded, or terminated — and what is
genuinely achievable for a local-first PWA with no backend.

## The three cases

| case | what happens to the page | behaviour |
| --- | --- | --- |
| **Backgrounded** (tab hidden, phone locked briefly) | page alive, timers throttled | ✅ correct — the countdown is deadline-based, not tick-based |
| **Reloaded** (user refresh, PWA relaunch) | page destroyed, storage kept | ✅ correct — the deadline is persisted and restored |
| **Terminated** (iOS reclaims the backgrounded PWA) | page destroyed, no JS runs | ⚠️ partial — state is recovered on next launch, but **no alert fires while terminated** |

## Why the countdown survives backgrounding

`RestTimer` stores an absolute `deadlineMs = Date.now() + seconds * 1000` and derives the display
from `remainingFromClock()`. It never counts interval ticks. Browsers throttle or coalesce timers in
background tabs, so a tick-counting timer drifts badly; reading the wall clock does not. The 1-second
interval only drives repaints.

## Why termination needed work

The deadline lived only in a React ref. iOS routinely kills a backgrounded PWA to reclaim memory, so
locking the phone during a 3-minute rest destroyed the rest period outright: on relaunch the timer
was simply absent, with no indication it had ever been running.

`lib/restTimerPersistence.ts` now writes `{ deadlineMs, totalSeconds, workoutId }` to `localStorage`
on start and on every manual adjustment, and clears it on completion. On mount `RestTimer` reads it
back and either resumes the countdown with the true remaining time, or reports that the rest finished
while the app was closed.

Deliberate details:

- **Scoped by `workoutId`** so an abandoned rest period cannot resurrect inside a later session.
- **Stale records are dropped**: a rest that ended more than `MAX_ELAPSED_REPORT_SECONDS` (30 min)
  ago is not reported. "Rest finished 3 hours ago" is noise.
- **Backwards clock changes are clamped**: a stored deadline further out than the rest length itself
  means the device clock moved (travel, DST, manual change). Trusting it would strand the user on a
  countdown longer than any rest they configured.
- **Added time survives relaunch**: new records retain `maxRemainingSeconds`, the larger of the
  original prescription and the remaining time deliberately requested. Restoration clamps to this
  bound; legacy records still clamp to `totalSeconds`. Restart keeps the original prescription.
- **The alarm is not replayed on restore.** Buzzing about a rest period that ended minutes ago is a
  false cue, not a helpful one.
- **Storage failures are non-fatal.** Safari in private mode throws on `localStorage` access; the
  timer the user is looking at must keep working regardless.

## What is NOT achievable, and why

**An alert cannot be delivered while the app is terminated.** No JavaScript runs, so `setTimeout`,
intervals, and service-worker timers are all irrelevant. Only two mechanisms can wake a device on a
schedule:

1. **Notification Triggers** (`showTrigger` / `TimestampTrigger`) — lets a page schedule a
   notification that fires without the page running. **Not implemented in Safari/WebKit**, so it does
   nothing on the iPhone this app targets.
2. **Web Push** — works on iOS 16.4+ for installed PWAs, but requires a push service, a server
   holding VAPID keys, and a subscription per device. HypertrophyOS is local-first with no backend
   by design, and adding one to buzz a rest timer would trade the project's core property for a
   convenience.

So restoring state on relaunch is the honest ceiling. Do not add a "background notification" feature
that silently only works on Chromium — a rest alert that fires on Android and not iOS is worse than a
documented limitation, because the user learns to trust it.

### Mitigation worth considering (not implemented)

The **Screen Wake Lock API** (`navigator.wakeLock`, Safari 16.4+) keeps the screen awake while a rest
period runs, which makes termination far less likely and keeps the audio cue viable. It is a genuine
battery/UX trade-off and should be an explicit user setting rather than a default, so it is recorded
here as an option rather than shipped silently.

## Native iOS alerts and pause/skip persistence (2026-10-02)

- In the Capacitor iOS app (`docs/NATIVE_IOS.md`), the rest-complete alert is scheduled with the OS
  (`@capacitor/local-notifications`, one fixed id) for the timer's deadline, so it fires while the
  phone is locked or the app is closed. `lib/nativeRestAlert.ts` owns it; the timer routes every
  deadline change through `persistDeadline` / `forgetDeadline`, which save or clear the persisted
  record and schedule or cancel the alert together. The browser build is unchanged (no-ops).
- Permission is still requested only from the timer's explicit *Enable alerts* action; on native it
  maps the OS state onto the existing `granted` / `denied` / `default` vocabulary.
- Each live native alert also remembers its workout id in memory. Finishing or discarding that
  workout cancels its alert even when timer storage cannot be written or read. This live identity
  takes precedence over an older persisted record left by a failed write, so ending an older
  workout cannot cancel the new workout's alert. The OS alert also carries the workout id in its
  notification metadata, so cleanup after an app relaunch works without timer storage. Matching
  persisted records remain compatible with alerts from older app versions. No workout source
  field or backup-format change is needed.
- Fixed: **Pause** left the persisted deadline in place (a relaunch resumed the paused rest as
  running) and **Skip** left it too (a relaunch reported "Rest finished … while the app was closed").
  Pause now clears it, Resume persists a fresh deadline, and Skip clears it.
