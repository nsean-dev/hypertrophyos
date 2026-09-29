# Exercise Dataset Profile

*Profiling of the actual dataset (`exercises.json`, mirrored into
`app/src/data/exercises.json`) to confirm it is buildable and to lock in the
muscle taxonomy. Metadata base: yuhonas/free-exercise-db, whose repository
declares the Unlicense for its original work. Inherited photo rights are
unverified; see `LICENSES.md`.
Project-authored additions are marked with `source: "hypertrophyos"`.*

---

## Headline

**875 exercises**: 873 from free-exercise-db plus 2 HypertrophyOS-authored
text-only entries (`Dead Hang` and `Biceps Curl To Shoulder Press`) added for
workout-export coverage.

Every exercise has a name, primary muscles, category, level, and instructions.
The upstream 873 entries have exactly 2 static position photos each. The 2
HypertrophyOS-authored entries intentionally have no photos yet, so the app
shows the generic local placeholder for them.

This is a viable foundation for the tracker, recovery model, generator, and
import flow.

---

## Field Completeness (raw source)

Out of 875 rows:

| Field | Complete | % | Notes |
|---|---:|---:|---|
| name | 875 | 100.0% | |
| primaryMuscles | 875 | 100.0% | Critical for recovery and target accounting. |
| category | 875 | 100.0% | strength / stretching / plyometrics / etc. |
| level | 875 | 100.0% | beginner / intermediate / expert |
| images | 873 | 99.8% | Upstream rows have 2 photos each; 2 project-authored entries are text-only. |
| instructions | 870 | 99.4% | 5 upstream rows are missing instructions. |
| force | 845 | 96.6% | push / pull / static; 30 are missing or null, all covered by 8 values and 22 reviewed null outcomes at runtime. |
| equipment | 798 | 91.2% | 77 upstream blanks are covered by app-side backfill. |
| mechanic | 788 | 90.1% | compound / isolation; 87 are missing, all covered by 6 values and 81 reviewed null outcomes at runtime. |
| secondaryMuscles | 603 | 68.9% | 272 have no source secondaries; runtime review records 199 links and 73 intentional no-link outcomes. |

The source table intentionally reports the upstream snapshot rather than
silently rewriting it. The normalized app view applies the existing equipment
backfill plus a conservative content backfill in
`app/src/db/contentBackfill.ts`: five original instruction sets, eight
unambiguous force values, twenty-two reviewed force rows that intentionally remain
null, six mechanic values, eighty-one reviewed mechanic rows that intentionally remain
null, one hundred and ninety-nine reviewed secondary-muscle links, and a ledger of
seventy-three reviewed rows that intentionally remain primary-only. Null remains the
honest result for cardio, stretching, carries, mobility, SMR, and combined movements
without one safe force or mechanic classification. The bundled source remains unchanged
throughout this normalization layer.

## Runtime content normalization

The app preserves both copies of `exercises.json` unchanged and layers the
following app-authored fallbacks at normalization time:

| Fallback | Rows | Policy |
|---|---:|---|
| Equipment | 77 | Fill a missing label when the movement is clearly body-only. |
| Instructions | 5 | Add short original instructions only where the source has none. |
| Force | 8 | Fill only a single, unambiguous push, pull, or static direction. |
| Force no-link reviews | 22 | Keep cardio, carries, mobility, and mixed-direction rows null. |
| Mechanic | 6 | Fill only clearly compound strength or athletic movement patterns. |
| Mechanic no-link reviews | 81 | Keep activity, stretching, SMR, and support-only rows null. |
| Secondary muscles | 199 | Add only reviewed links with a clear movement-pattern rationale. |
| Secondary no-link reviews | 73 | Record rows where an extra canonical target would be speculative. |

This keeps source provenance auditable while making the runtime library useful
for browsing and logging. All 272 rows without source secondaries now have an explicit
review outcome: 199 receive a conservative app-authored link and 73 remain primary-only
because the movement instructions do not support a safe additional canonical target.

---

## Content Composition

- **By category:** strength 583, stretching 123, plyometrics 61,
  powerlifting 38, olympic weightlifting 35, strongman 21, cardio 14.
- **By level:** beginner 525, intermediate 293, expert 57.
- **By equipment:** barbell 170, dumbbell 124, other 123, body only 111,
  cable 81, machine 67, kettlebells 53, bands 20, plus medicine ball,
  exercise ball, foam roll, and e-z curl bar. 77 upstream rows are unlabeled
  before app-side backfill.
- **By source:** free-exercise-db 873, hypertrophyos 2.

Cardio is intentionally thin. The app is lifting-first; cardio remains lower
priority for P4.

---

## Canonical Muscle Taxonomy

The dataset uses 17 raw muscle labels. These collapse into 14 canonical groups
for recovery, target sets, generator split logic, and the body map.

| Canonical group | Maps from raw labels |
|---|---|
| Chest | chest |
| Shoulders | shoulders |
| Triceps | triceps |
| Biceps | biceps |
| Upper Back | lats, middle back |
| Lower Back | lower back |
| Traps | traps, neck |
| Forearms | forearms |
| Quadriceps | quadriceps |
| Hamstrings | hamstrings |
| Glutes | glutes |
| Calves | calves |
| Hips / Adductors | adductors, abductors |
| Abdominals | abdominals |

### Current Coverage

Weighted load uses the app invariant: primary = 1.0, secondary = 0.5. If raw
primary and secondary labels collapse into the same canonical group, primary
wins. The totals below reflect the normalized runtime links, including reviewed
app-authored backfills; the raw source table above remains unchanged.

| Group | As primary | Weighted load |
|---|---:|---:|
| Shoulders | 128 | 244.0 |
| Quadriceps | 148 | 188.5 |
| Hamstrings | 79 | 178.5 |
| Triceps | 71 | 145.0 |
| Glutes | 22 | 139.0 |
| Abdominals | 93 | 121.5 |
| Calves | 28 | 122.5 |
| Chest | 84 | 115.5 |
| Upper Back | 72 | 107.0 |
| Biceps | 54 | 91.0 |
| Lower Back | 27 | 96.5 |
| Forearms | 26 | 105.0 |
| Traps | 23 | 72.0 |
| Hips / Adductors | 21 | 56.5 |

Every group has enough coverage to generate varied workouts. Glutes and calves
are light as primary movers but are well represented as secondary muscles in
compound lower-body work.

---

## Build Implications

1. The dataset is green-lit for the app: 875 exercises with guaranteed primary
   muscle mapping and 14-group canonical normalization.
2. The app can import the attached sample workout export at 100/100 unique
   exercise-name coverage after aliases plus the two project-authored entries.
3. Outstanding cleanup:
   - Keep the secondary-muscle review ledger aligned if the upstream source snapshot changes; do not force links onto the 73 primary-only rows without new evidence.
   - Establish redistribution rights or replace the inherited exercise-photo
     catalog before re-enabling it in public builds; then validate install
     quota, service-worker update, and eviction behavior on real devices.
   - Add exact photos for project-authored text-only entries when licensed
     assets are available.
   - Keep the force/mechanic review ledgers aligned if the upstream source snapshot changes; add a positive classification only with new movement-pattern evidence.

---

## Files

- `exercises.json` - root design-side copy of the 875-exercise dataset.
- `app/src/data/exercises.json` - app runtime copy of the same dataset.
- Images retain their upstream relative paths in the source JSON, while the
  1,746 upstream static images remain checked in under
  `app/public/exercise-images/` for local review. Public builds omit the files,
  disable photo requests, and render placeholders while rights are unverified.
  Authored text-only entries remain image-free. See `Offline-Content-Spec.md`.
