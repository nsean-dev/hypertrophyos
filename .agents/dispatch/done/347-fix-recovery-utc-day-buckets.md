---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/recovery.ts
  - app/src/engines/recovery.test.ts
  - PROGRESS.md
---

# Task: Recovery capacity buckets sessions by UTC day, so evening workouts merge with the next day

## Context
Read `CLAUDE.md`, `Recovery-Model-Spec.md` §4 (capacity), and `computeRecovery` in
`app/src/engines/recovery.ts`.

## The defect

`Recovery-Model-Spec.md` §4 defines capacity as

    capacity(m) = k x (trailing average PER-SESSION load for muscle m over the last 4-6 weeks)

The implementation approximates a session with a **UTC calendar-day bucket**:

    const dayBucket = Math.floor(set.loggedAt / DAY_MS)     // recovery.ts ~line 194

`Math.floor(epochMs / 86_400_000)` splits days at **UTC midnight**, not the user's local midnight.
For any timezone west of UTC — all of the Americas — an evening workout has already rolled over
into the next UTC day, so it lands in the same bucket as the FOLLOWING day's session.

Measured at UTC-7 (this machine, `getTimezoneOffset() === 420`), identical training volume on two
consecutive local days, varying only the hour of day:

    Mon 9am + Tue 9am   -> UTC buckets [20675, 20676]  two sessions  -> chest 31% recovered
    Mon 6pm + Tue 3pm   -> UTC buckets [20676, 20676]  ONE session   -> chest  0% recovered

Same two training days. Same sets, reps and load. **31% vs 0%** purely because of clock time.

### Why the impact is larger than a rounding wobble
Capacity is the denominator of `fatigue_ratio`, and `capacityFor` requires **at least 2 buckets**
before it personalizes at all. Merging two real sessions into one bucket therefore:
- halves the observed session count, which can drop a user below that threshold and silently fall
  back to the experience baseline instead of their own history; and
- doubles the load attributed to the surviving bucket, distorting the trailing average.

It also interferes with the qualifying-session floor (`capacitySessionFloorFraction`), because a
merged bucket looks like one unusually hard session rather than two ordinary ones.

Recovery feeds the generator (muscles under `recoveryDropThreshold` are skipped), so this
propagates into which muscles get trained.

### The codebase already has the correct helper — reuse it, do not invent a second one

`lib/programAdherence.ts` already does local-day math properly:

```ts
function startOfLocalDay(ms: number): number {
  const date = new Date(ms)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}
```

Recovery is the outlier. Prefer lifting/sharing that helper over adding a parallel implementation,
so the two do not drift apart later.

For reference, the other `/ DAY_MS` divisions in the codebase were checked and are NOT this bug —
`strength.ts:186` (`ageDays`), `Body.tsx:682` (`daysSince`) and `Targets.tsx:181` (`daysLeft`) are
elapsed-duration math, where integer division is correct. `recovery.ts:194` is the only place
integer division is used to decide a calendar BOUNDARY.

## Goal
Group capacity observations by something that actually corresponds to a training session, and make
the boundary local rather than UTC. Implementer's judgement; justify the choice:
- preferred: group by the owning workout (`WorkoutExercise.workoutId`) when that identity is
  available to the engine — that is what "per-session" means, and it also handles two workouts in
  one day and a single workout spanning midnight;
- if the engine cannot see workout identity without a signature change, at minimum bucket by
  **local** calendar day (derive year/month/day from a `Date`, not integer division on epoch ms),
  and say in the code comment why that is still an approximation.

Keep the engine pure and deterministic; do not read the DB from inside it. Any new option must
default to current behaviour for callers that do not supply it, so nothing else silently changes.

## Acceptance criteria
- Two sessions on different LOCAL days are counted as two capacity observations regardless of the
  hour of day (assert the 9am/9am and 6pm/3pm pairs above yield the same session count).
- A test that pins the recovered percentage as clock-time-independent for identical training on the
  same two local days — it must FAIL against current `main` (write it first and watch it fail).
- Two workouts on the SAME local day are still handled per the chosen grouping, and the choice is
  documented in the code.
- The existing capacity floor tests (`capacitySessionFloorFraction`, "a token session does not make
  the muscle read more fatigued") still pass unchanged.
- Tests must not depend on the machine's timezone being UTC-7 — construct times with local-date
  helpers so they hold in any zone.

## Required gate
```
npm --prefix app run test -- recovery.test.ts --run
```

## On success
Commit as `Fix: bucket recovery capacity by session/local day, not UTC day` and append a dated
entry to `PROGRESS.md`.

---
2026-08-14T01:49:31Z | completed by codex-b @ 18c404d8f
