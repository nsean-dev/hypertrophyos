# AGENTS.md — Project Context for Codex

This file anchors Codex to the project's design. **Read it at the start of every session.** It is the bridge between the design work (done in Cowork, at the repo root) and the build (done in Codex, under `app/`). Both tools operate on this same folder.

---

## What this project is

**HypertrophyOS** — a free, **open-source** workout app reproducing Fitbod's capabilities: manual + AI-generated strength workouts, set logging, recovery-aware programming, strength analytics, and weekly volume targets. **Excludes** exercise demonstration videos and reimplements Fitbod's proprietary algorithms as original, transparent designs.

## Actual stack (already in place — do not change without good reason)

- **React 19 + TypeScript + Vite + Tailwind**, in `app/`.
- **Offline-first** local storage via **Dexie (IndexedDB)** — no account, runs in the browser.
- **Vitest** for unit tests; **oxlint** for linting.
- This is a **React web app** (react-dom + react-router), *not* React Native. If a true native mobile app is wanted later, that's a deliberate future decision — flag it, don't silently migrate.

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

Design docs are at the **repo root**. Reconcile against them before coding — don't invent behavior that contradicts them.

| Doc | Use it for |
|---|---|
| `Technical-Design-Document.md` | **Start here.** Consolidated spec + index. |
| `Feature-Inventory.md` | What every feature/screen does. |
| `Fitbod-Feature-Audit.md` | Current Fitbod parity audit and roadmap deltas. |
| `MacroFactor-Workouts-Feature-Audit.md` | Program-first, RIR/progression, import/export, and logging deep dive. |
| `Competitive-Research-Grocery-List.md` | Grocery list from MacroFactor Workouts, Fitbod, and gym-tracker market research. |
| `Free-First-Launch-Plan.md` | Distribution path: free PWA first, backup/restore, optional account sync, app stores later. |
| `MVP-Prioritization.md` | Build order (P1→P5). |
| `Data-Model.md` | Schema — entities, fields, relationships. |
| `Dataset-Profile.md` | Exercise data + 14-group muscle taxonomy. |
| `Exercise-Dataset-Assessment.md` | Dataset source + licensing. |
| `Recovery-Model-Spec.md` / `Workout-Generator-Spec.md` / `Strength-Scoring-Spec.md` | The three engines. |
| `Exercise-Replacement-Spec.md` | Safe session-level exercise substitution and ranking. |
| `Activity-Logging-Spec.md` | Cardio and timed/stretching set entry over existing source fields. |
| `Superset-Execution-Spec.md` | Contiguous superset ordering and active-session execution blocks. |
| `Set-Notes-Spec.md` | Local per-set notes through active logging and history surfaces. |
| `Grouped-Set-Logging-Spec.md` | Atomic drop/myo entry, child-bout editing, and rest-timer behavior. |
| `exercises.json` (root) / `app/src/data/exercises.json` | The 875-exercise dataset. |
| `app/README.md` | The build's own architecture notes. |

---

## Code map (app/src)

- `types.ts` — domain entities (mirrors `Data-Model.md`).
- `lib/` — pure, tested helpers: `units`, `volume`, `muscleMap`, `csv`, `date`, `num`.
- `db/` — `content.ts` (normalized exercise library), `db.ts` (Dexie), `operations.ts` (mutations + CSV import/export), `exerciseAliases.ts`.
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
- ⬜ **P4 — Local-first parity & PWA:** continue the free-first plan in `Free-First-Launch-Plan.md` and the market grocery list in `Competitive-Research-Grocery-List.md`; polish plan editing, structured programs/templates, saved/guided workouts, transparent progression rules, local backup/restore, progress photos, and PWA launch before account sync. The upstream exercise-photo catalog remains checked in for local review but is excluded from public builds pending rights clearance; real-device install/quota/update/eviction validation remains.
- ⬜ **P5 — Native/platform & optional sync/community:** accounts/sync, app stores, health integrations, wearable surfaces, and optional community are deliberate later architecture decisions.
- ⬜ **Content/data tasks:** enrich the remaining secondary-muscle rows, validate the bundled exercise-image catalog on real devices, and fill remaining instruction/mechanic/force metadata gaps.

Always update `PROGRESS.md` after meaningful work so the design side (Cowork) sees current state.

---

## Workflow rules

- **Before a feature:** open the relevant spec + `Data-Model.md`; match field names and behavior exactly.
- **If design is wrong/missing:** update the design doc *and* note it in `PROGRESS.md`. Don't silently diverge.
- **Tests:** each engine/helper has unit tests; use the worked examples in the spec docs as fixtures. Keep `npm --prefix app run test` green.
- **Commits:** small, focused, reference the phase/feature.
- **Licensing:** the base dataset repository declares the Unlicense for its original work, but the inherited exercise photos have unverified rights; do not call those images public domain. wger-derived data is CC-BY-SA 4.0 — keep `LICENSES.md`/`ATTRIBUTION.md` current. *(Not legal advice.)*
- **Repeatable workflows:** Codex-readable project skills in `.agents/skills/` (`spec-driven-build`, `source-command-design-sync`, `feature-build`); portable workflow notes in `.agents/workflows/` including `loop.md`. Legacy Claude slash commands remain in `.claude/commands/` (`/implement-next-phase`, `/design-sync`, `/log-progress`, `/loop`).

---

## How Cowork ↔ Codex stay in sync

Both tools edit this one folder. Design changes (Cowork) show up as edited root `.md` docs; build progress (Codex) shows up as code under `app/` + `PROGRESS.md` updates. **Git history is the shared timeline** — commit often so either side can see what changed.

## Imported Claude Cowork project instructions

Objective is to build the most capable fitness app using only freely accessible tools and materials.
