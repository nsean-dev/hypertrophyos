# free-exercise-db — Data Profile

*Profiling of the actual dataset (`exercises.json`, now in your project folder) to confirm it's buildable and to lock in a muscle taxonomy. Source: yuhonas/free-exercise-db, Unlicense (public domain).*

---

## Headline

**873 exercises**, every one with a name, primary muscles, category, instructions, and exactly **2 static position photos**. The data is clean, complete enough to build on, and maps cleanly onto a 14-group muscle taxonomy. This is a viable foundation.

---

## Field completeness (out of 873)

| Field | Complete | % | Notes |
|---|---|---|---|
| name | 873 | 100% | |
| primaryMuscles | 873 | 100% | Always present — critical for the recovery model. |
| category | 873 | 100% | strength / stretching / plyometrics / etc. |
| level | 873 | 100% | beginner / intermediate / expert |
| images | 873 | 100% | **2 photos each** (start + end position). No videos — matches scope. |
| instructions | 868 | 99.4% | 5 missing. |
| force | 844 | 96.7% | push/pull/static — 29 missing. |
| equipment | 796 | 91.2% | **77 missing** — need backfill. |
| mechanic | 786 | 90.0% | compound/isolation — 87 missing. |
| secondaryMuscles | 601 | 68.8% | **272 have none** — biggest gap; matters for recovery accuracy. |

**The two gaps that matter:** missing `equipment` (91% — needed for the generator's equipment filter) and sparse `secondaryMuscles` (69% — needed so the recovery model credits assisting muscles). Both are fixable by hand or by enriching from wger.

---

## Content composition

- **By category:** strength 581, stretching 123, plyometrics 61, powerlifting 38, olympic weightlifting 35, strongman 21, cardio 14.
- **By level:** beginner 523, intermediate 293, expert 57.
- **By equipment:** barbell 170, dumbbell 123, "other" 122, body only 111, cable 81, machine 67, kettlebells 53, bands 20, plus medicine/exercise ball, foam roll, e-z bar. (77 unlabeled.)

Plenty of strength coverage across all the common equipment a gym profile would specify. Cardio is thin (14) — expected, and lower priority for a lifting-focused app.

---

## Proposed 14-group muscle taxonomy

The dataset uses 17 raw muscle labels. These collapse cleanly into **14 canonical groups** for the recovery model and set targets. Every raw label is accounted for — no orphans.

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

### Coverage per group (weighted: primary = 1 set, secondary = 0.5 — same rule Fitbod uses)

| Group | As primary | Weighted load |
|---|---|---|
| Shoulders | 127 | 231.5 |
| Quadriceps | 148 | 189.0 |
| Hamstrings | 79 | 179.5 |
| Triceps | 71 | 144.5 |
| Glutes | 22 | 132.0 |
| Upper Back | 72 | 132.0 |
| Abdominals | 93 | 121.0 |
| Calves | 28 | 118.5 |
| Chest | 84 | 115.5 |
| Biceps | 53 | 90.0 |
| Lower Back | 27 | 79.0 |
| Forearms | 25 | 72.0 |
| Traps | 23 | 64.5 |
| Hips / Adductors | 21 | 59.0 |

Every group has enough exercises to generate varied workouts. Glutes and Calves look light as *primary* movers but are well-covered as secondary (which is physiologically correct — they assist heavily in compound lifts), so the weighted view is the honest one.

---

## What this means for the build

1. **Green light on the dataset.** 873 exercises with guaranteed primary-muscle mapping and static photos is enough for Phase 1 (tracker) and Phase 2 (generator).
2. **Cleanup tasks before the generator works well:**
   - Backfill **equipment** on the 77 blanks (otherwise they're invisible to equipment-filtered generation). Initial app-side normalization is implemented in `app/src/db/equipmentBackfill.ts`.
   - Enrich **secondaryMuscles** on the 272 blanks (otherwise the recovery model under-credits assisting muscles). wger is the source to pull from.
3. **Adopt the 14-group taxonomy** as the canonical muscle model across recovery, set targets, and the body map. Store the raw→canonical mapping as a lookup table in the app.

---

## Files now in your folder
- `exercises.json` — the full 873-exercise dataset (ready to import).
- Images are referenced by path; they can be pulled from the repo when needed (not downloaded yet — ~2,600 files).

## Suggested next step
Two natural directions: (a) **define the data model / schema** for the app (exercises + logged sets + recovery state), now that we know the real shape of the source data; or (b) **do the data cleanup** — backfill equipment and enrich secondary muscles. I'd suggest the schema first, since it tells us exactly what fields the cleanup needs to produce.
