# AGENTS.md — Project Context for Codex

This file anchors Codex to the project's design. **Read it at the start of every session.** It is the bridge between the design work (done in Cowork, at the repo root) and the build (done in Codex, under `app/`). Both tools operate on this same folder.

---

## What this project is

**HypertrophyOS** — a free, **open-source**, local-first strength-training app: manual + generated workouts, set logging, recovery-aware programming, strength analytics, and weekly volume targets. All engines are original, transparent designs; no exercise demonstration videos.

## Actual stack (already in place — do not change without good reason)

- **React 19 + TypeScript + Vite + Tailwind**, in `app/`.
- **Offline-first** local storage via **Dexie (IndexedDB)** — no account, runs in the browser.
- **Vitest** for unit tests; **oxlint** for linting.
- This is a **React web app** (react-dom + react-router), *not* React Native. **Decided 2026-10-02:** it also ships as an iOS App Store app by wrapping this same build with **Capacitor** (`docs/NATIVE_IOS.md`); no rewrite. Native-only code goes behind `Capacitor.isNativePlatform()` and must keep the web build working. A React Native/SwiftUI rewrite would still be a deliberate decision — flag it, don't silently migrate.

## Build / test commands

```bash
npm --prefix app install
npm --prefix app run dev      # http://localhost:5173
npm --prefix app run test     # Vitest
npm --prefix app run test:targets-dst # DST-aware local-week boundary regressions
npm --prefix app run build    # tsc -b + vite build
```
(VS Code launch config: `.Codex/launch.json` → "hypertrophyos".)

---

## Where the design lives (read before implementing)

Design docs live in **`docs/specs/`**. Private competitor research lives in `docs/private/` (git-ignored, local only; never copy its wording, UI, or assets into the app). Reconcile against them before coding — don't invent behavior that contradicts them.

| Doc | Use it for |
|---|---|
| `docs/specs/Technical-Design-Document.md` | **Start here.** Consolidated spec + index. |
| `docs/specs/Free-First-Launch-Plan.md` | Distribution path: free PWA, backup/restore, optional account sync. |
| `docs/NATIVE_IOS.md` | iOS App Store app via Capacitor: decision, layout, Mac-free CI build, release checklist. |
| `docs/specs/Data-Model.md` | Schema — entities, fields, relationships. |
| `docs/specs/Dataset-Profile.md` | Exercise data + 14-group muscle taxonomy. |
| `docs/specs/Exercise-Dataset-Assessment.md` | Dataset source + licensing. |
| `docs/specs/Recovery-Model-Spec.md` / `docs/specs/Workout-Generator-Spec.md` / `docs/specs/Strength-Scoring-Spec.md` | The three engines. |
| `docs/specs/Exercise-Replacement-Spec.md` | Safe session-level exercise substitution and ranking. |
| `docs/specs/Activity-Logging-Spec.md` | Cardio and timed/stretching set entry over existing source fields. |
| `docs/specs/Superset-Execution-Spec.md` | Contiguous superset ordering and active-session execution blocks. |
| `docs/specs/Set-Notes-Spec.md` | Local per-set notes through active logging and history surfaces. |
| `docs/specs/Grouped-Set-Logging-Spec.md` | Atomic drop/myo entry, child-bout editing, and rest-timer behavior. |
| `app/src/data/exercises.json` | The 875-exercise dataset. |
| `app/README.md` | The build's own architecture notes. |

---

## Code map (app/src)

- `types.ts` — domain entities (mirrors `docs/specs/Data-Model.md`).
- `lib/` — pure, tested helpers: `units`, `volume`, `muscleMap`, `csv`, `date`, `num`.
- `db/` — `content.ts` (normalized exercise library), `db.ts` (Dexie), `operations.ts` (public mutation/query API; re-exports the domain modules in `db/operations/`), `exerciseAliases.ts`.
- `engines/` — `recovery`, `generator`, `strength`, `targets`, `achievements`, `calories` (each with `.test.ts`).
- `features/` — `workout`, `body`, `targets`, `history`, `library`, `plan`, `settings`.
- `ui/` — layout shell, shared components, hooks.

---

## Core invariants (do not violate)

1. **The logged set is the source of truth.** Recovery, scores, volume, target progress are *derived* and rebuildable.
2. **Weight stored in kg** internally; convert to lb only at display.
3. **14-group canonical muscle taxonomy** everywhere (`lib/muscleMap.ts`). Primary involvement = 1.0, secondary = 0.5.
4. **Engines are pure, unit-tested functions.** Tunable numbers in a single config per engine — no inline magic numbers.
5. **Out of scope for the local-first core:** exercise videos/how-to media; mandatory cloud/social features. Optional self-hosted community is a later P5+ decision.

---

## Build status & what's next

- ✅ **P1 — Tracker:** library, logging, rest timer, history, CSV import/export, Dexie. *(committed)*
- ✅ **P2 — Smart programming:** recovery model + workout generator. *(committed)*
- ✅ **P3 — Analytics & goals:** strength scoring, weekly targets, body map, calendar, calories, achievements, est-1RM PRs, trend charts. *(committed)*
- ⬜ **P4 — Local-first parity & PWA:** agents pick work themselves (see *Autonomous loop rules*). Background: `docs/specs/Free-First-Launch-Plan.md`; polish plan editing, structured programs/templates, saved/guided workouts, transparent progression rules, local backup/restore, progress photos, and PWA launch before account sync. The upstream exercise photos were removed (unverified rights); replacements are owner-reviewed AI images per `docs/EXERCISE_IMAGES.md`; real-device install/quota/update/eviction validation remains.
- 🟡 **Native iOS (Capacitor):** in progress — scaffold, OS rest alerts, haptics, icon/launch art, simulator CI, privacy manifest, and native file export are done. Remaining: signed App Store/TestFlight build, public privacy-policy URL and screenshots, and device acceptance (`docs/NATIVE_IOS.md`).
- ⬜ **P5 — Platform & optional sync/community:** accounts/sync, Google Play, health integrations, wearable surfaces, and optional community are deliberate later architecture decisions.
- ✅ **Content/data review:** all instruction/force/mechanic gaps have explicit backfill or reviewed no-link outcomes; 199 secondary-muscle links are reviewed and 73 rows intentionally remain primary-only. Add new links only with new movement evidence; image rights and real-device validation remain open (`docs/specs/Dataset-Profile.md`, `docs/EXERCISE_IMAGES.md`).

Always update `PROGRESS.md` after meaningful work so the design side (Cowork) sees current state.

---

## Workflow rules

- **Before a feature:** open the relevant spec + `Data-Model.md`; match field names and behavior exactly.
- **If design is wrong/missing:** update the design doc *and* note it in `PROGRESS.md`. Don't silently diverge.
- **Tests:** each engine/helper has unit tests; use the worked examples in the spec docs as fixtures. Keep `npm --prefix app run test` green.
- **Commits:** small, focused, reference the phase/feature.
- **Licensing:** the base dataset repository declares the Unlicense for its original work, the inherited exercise photos had unverified rights and were removed; never re-add third-party photos, and add exercise images only per `docs/EXERCISE_IMAGES.md`. record any new third-party content in `LICENSES.md`/`ATTRIBUTION.md` before adding it, and do not add CC-BY-SA data (e.g. wger) without an explicit decision. *(Not legal advice.)*
- **Repeatable workflows:** Codex-readable project skills in `.agents/skills/` (`spec-driven-build`, `source-command-design-sync`, `feature-build`); portable workflow notes in `.agents/workflows/` including `loop.md`. Legacy Claude slash commands remain in `.claude/commands/` (`/implement-next-phase`, `/design-sync`, `/log-progress`, `/loop`).

---

## Autonomous loop rules (dispatcher / scheduled runs)

These guide autonomous work under the user's authorized goal. Explicit user instructions take precedence.

1. **Choose your own work; no label is required.** Take, in order: any open GitHub issue (oldest
   first); otherwise the next open item in `PROGRESS.md` ("Open for the owner" excluded),
   `docs/NATIVE_IOS.md`, or the P4 list above; otherwise the most valuable improvement you can find
   by using the app at iPhone width (375px): bugs, confusing flows, wrong numbers, slow screens.
2. **Ship things a lifter would notice.** Prefer fixes and features over audits. Do not spend a run
   only on review notes, coverage-padding tests, or re-verifying finished work; add tests that pin
   the behavior you change. Product-intent decisions still go to rule 5.
3. **One focused change per run.** Work on a branch, open a PR describing the change (reference
   the issue if there is one), then stop. Never push directly to `main`.
   - Start every run from a fresh branch off `origin/main`:
     `git fetch origin && git switch -c <topic> origin/main`. Do not keep a local `master`/`main`
     with unpushed commits, and do not run "merge GitHub main into local master" syncs.
   - Push only that branch (`git push -u origin <topic>`), then open the PR. Never
     `git push origin main`, `git push origin HEAD:main`, or force-push to `main`.
   - Merging happens through the PR after the `verify` check passes. If `main` moved and the PR
     conflicts, merge `origin/main` into the branch (no rebase or force-push once pushed),
     re-run the checks, and push the branch again.
   - A ruleset on `main` enforces this: pull request required (squash merge), `verify` must
     pass, no force pushes or deletion. A direct push attempt to `main` is still a bug: report
     it in your final message.
4. **Done means GitHub CI is green on the PR.** If CI fails, you get at most two fix attempts, then stop and comment on the PR with what is blocking.
5. **Design questions go to a human.** If a spec and the code disagree on product intent (not a plain bug), write the options in the issue, PR, or final message and stop. Do not pick one yourself.
6. **`PROGRESS.md` gets one short entry per merged PR:** what changed and any decision made. No test-count reports or verification transcripts; CI records those.
7. **Stop when stuck:** stop after two runs in a row that end without a merged PR, and say why.

## How Cowork ↔ Codex stay in sync

Both tools edit this one folder. Design changes (Cowork) show up as edited `docs/specs/` docs; build progress (Codex) shows up as code under `app/` + `PROGRESS.md` updates. **Git history is the shared timeline** — commit often so either side can see what changed.

## Imported Claude Cowork project instructions

Objective is to build the most capable fitness app using only freely accessible tools and materials.
