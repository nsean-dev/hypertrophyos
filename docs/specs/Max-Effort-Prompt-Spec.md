# Max-Effort Prompt Spec

*A derived, conservative readiness prompt for a familiar high-effort top set. It does not prescribe a
one-rep max, change a workout, or provide medical advice.*

## Contract

`findMaxEffortPrompt(histories, recovery, options)` returns either one deterministic
`MaxEffortPrompt` or `null`. It is a pure function over logged working sets, exercise metadata,
and the current recovery state. It never writes a flag, workout, set, or plan preference.

The default `MAX_EFFORT_CONFIG` is the single tuning table:

| Setting | Default | Purpose |
|---|---:|---|
| `lookbackDays` | 42 | Recent training/performance window |
| `recentPerformanceWindowDays` | 14 | Window used to judge current performance |
| `minimumSessions` | 3 | Distinct logged workout sessions for consistency |
| `minimumWorkingSets` | 4 | Minimum valid strength sets for a candidate |
| `minimumRecoveryPct` | 90 | Minimum recovery for every primary muscle |
| `minimumCurrentPerformanceRatio` | 0.95 | Recent best est-1RM as a share of the lookback best |
| `prCooldownDays` | 7 | Do not repeat a prompt immediately after an est-1RM PR |
| `suggestedRepMin` / `suggestedRepMax` | 3 / 5 | Familiar controlled top-set range shown in the prompt |

## Readiness rules

Only strength exercises with at least one primary canonical muscle link are candidates. Warm-ups,
cardio/timed sets, future sets, and sets without a positive est-1RM are ignored. Est-1RM uses the
configured formula, per-estimator rep cap, and bodyweight rules in `Strength-Scoring-Spec.md`;
Epley remains the default.

A candidate is ready only when all of these are true:

1. It has at least `minimumSessions` distinct workout sessions and
   `minimumWorkingSets` valid working sets within the inclusive `[now − lookbackDays, now]` window.
2. Every primary muscle's current `recovered_pct` is at least `minimumRecoveryPct`.
3. The best est-1RM in the recent-performance window is at least
   `minimumCurrentPerformanceRatio` of the best est-1RM in the full lookback window.
4. The candidate's latest logged session contains no set marked `hitFailure`.
5. The candidate has no est-1RM PR within `prCooldownDays`.

The prompt selects the ready candidate by highest minimum primary-muscle recovery, then current
performance ratio, session count, latest training time, and finally exercise id for a stable tie.
It includes these facts as human-readable reasons so the user can understand why it appeared.

## User surface

Workout Home shows at most one `Controlled top set` card. When ready, it says that a familiar
`suggestedRepMin`–`suggestedRepMax`-rep top set may be worth considering on the named exercise and
shows the current est-1RM, recovery, and consistency context. It explicitly says to keep technique
strict and stop if form changes. The card does not create or mutate a workout and does not tell the
user to attempt a one-rep maximum. Its exercise name wraps on narrow phone cards so the prompt stays
fully readable.

When no candidate is ready, the card explains that prompts require consistent recent performance,
recovered primary muscles, and a recent non-failure history. No prompt is shown while the derived
inputs are loading.

## Boundaries

- The logged `ExerciseSet` rows remain the source of truth; readiness is rebuilt from them.
- No schema, backup version, Dexie table, or persisted prompt-dismissal state is added.
- This slice does not alter generator prescriptions, progression actions, or PR detection.
- Medical conditions, injury clearance, pregnancy guidance, and automatic max testing remain out
  of scope.

## Verification

- Pure tests cover recovery/session/set thresholds, stable performance, recent PR cooldown, recent
  failure guard, candidate ordering, bodyweight/est-1RM compatibility, and empty results.
- Widget tests cover loading, ready, and not-ready copy.
