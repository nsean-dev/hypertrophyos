# Exercise Dataset Assessment

*Evaluating openly-licensed exercise databases to build the open-source app on. The exercise library is the project's hardest content dependency — without good data and accurate muscle mapping, the workout generator and recovery model can't function. Demonstration videos are out of scope, so a dataset's video/GIF coverage is not a factor.*

---

## What the app needs from a dataset

- **Per-exercise metadata:** name, equipment, **primary & secondary muscles**, movement type, level, text instructions.
- **Accurate muscle mapping** — this is the critical field. The recovery model and set-target accounting both depend on knowing which muscles each exercise loads (primary vs secondary).
- **Static imagery** (optional, nice to have) — start/end position photos or illustrations. **Not** videos.
- **A permissive license** compatible with a free, open-source release.

---

## Candidates

### 1. free-exercise-db (yuhonas) — RECOMMENDED
- **License:** **Unlicense (public domain).** Maximum freedom — no attribution or share-alike obligations. Best possible license for an open-source project.
- **Size:** ~870 exercises.
- **Format:** clean per-exercise JSON, already structured for app use. Schema includes: `id, name, force, level, mechanic, equipment, primaryMuscles, secondaryMuscles, instructions, category, images`.
- **Images:** 2 static photos per exercise (start/end position) — exactly the static imagery we want, no video.
- **Access:** download the repo, or hit a combined `exercises.json` + raw image URLs on GitHub. Includes Postgres import helpers.
- **Caveats:** `force`, `mechanic`, and `equipment` are incomplete on *some* entries (schema allows null). A few duplicate images. Muscle taxonomy is coarser than Fitbod's (see "the muscle-mapping gap" below).
- **Why it wins:** permissive license + already-app-shaped JSON + static photos = least friction. It's literally built by someone who wanted to make a fitness app.

### 2. wger — strong secondary source
- **License:** code AGPL-3.0; **exercise data CC-BY-SA 4.0** (commercial use OK *with attribution*, and derivative datasets must be shared under the same license).
- **Size:** ~845+ exercises, **multilingual**, with muscle groups, equipment, images, and per-item license metadata.
- **Strengths:** mature project, REST API, translations, contributor community.
- **Caveats:** CC-BY-SA **share-alike** is "viral" for the dataset — if you modify and distribute the data, your dataset must stay CC-BY-SA. Fine for open-source, but more obligation than Unlicense.
- **Best use:** **enrich** the primary dataset — pull muscle mappings/translations to fill gaps in free-exercise-db.

### 3. ExerciseDB (exercisedb.dev / GitHub) — large but GIF-centric
- **License:** AGPL-3.0 (self-hostable, one-click Vercel deploy). Hosted full dataset has freemium tiers.
- **Size:** 1,300+ in the open repo; the commercial API advertises 11,000+.
- **Caveats:** built around **GIFs/videos** for visual guidance — the part we're *excluding* — so its main draw is wasted here. AGPL + freemium data muddies a clean open-source story.
- **Verdict:** not worth the licensing complexity given we don't need the media.

### 4. exercises.json (wrkout) — the original upstream
- The source free-exercise-db was derived from. Less structured. No reason to use it directly over free-exercise-db.

---

## The muscle-mapping gap (the real work)

No open dataset matches Fitbod's granularity out of the box. free-exercise-db uses broad muscle labels (e.g. "chest", "biceps", "quadriceps"); Fitbod tracks **~14 muscle groups** for recovery and weights primary=1 / secondary=0.5 set.

You will need a **normalization layer**:
1. Define your own canonical muscle taxonomy (~14 groups, matching what the recovery model and set targets need).
2. Map each dataset's labels onto your taxonomy.
3. Spot-check and correct primary/secondary assignments — this directly affects recovery accuracy.

This is a one-time data-cleaning task, not a blocker. Budget real time for it; it's the difference between a credible recovery model and a fake one.

---

## Recommendation

**Build on free-exercise-db as the base** (public domain, app-ready JSON, static photos), and **enrich muscle mapping from wger** where free-exercise-db is thin. Layer your own canonical muscle taxonomy + a normalization/cleanup pass on top.

**Licensing note for the repo:** if you stay purely on free-exercise-db, you owe nothing (Unlicense). The moment you incorporate wger data, you take on **CC-BY-SA 4.0 attribution + share-alike for that data** — keep wger-derived data clearly tracked so you can comply (attribution file + same-license release of your exercise dataset). This is compatible with open-source; just document it.

*Not legal advice — confirm license compatibility with a real source review before publishing.*

---

## Suggested next step

I can **pull the free-exercise-db dataset into your project folder and profile it** — counts by muscle/equipment, completeness of each field, and how its muscle labels would map onto a 14-group taxonomy. That turns this assessment into concrete data you can build the schema around.

Sources: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) · [wger](https://github.com/wger-project/wger) · [ExerciseDB](https://github.com/ExerciseDB/exercisedb-api) · [exercises.json](https://github.com/wrkout/exercises.json)
