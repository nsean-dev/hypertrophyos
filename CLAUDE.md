# CLAUDE.md — Project Context for Claude Code

This file anchors Claude Code to the project's design. **Read it at the start of every session.** It is the bridge between the design work (done in Cowork, at the repo root) and the build (done in Claude Code, under `app/`). Both tools operate on this same folder.

---

## What this project is

**HypertrophyOS** — a free, **open-source** workout app reproducing Fitbod's capabilities: manual + AI-generated strength workouts, set logging, recovery-aware programming, strength analytics, and weekly volume targets. **Excludes** exercise demonstration videos and reimplements Fitbod's proprietary algorithms as original, transparent designs.

> _Naming lineage: formerly **Exercise-App**, then **OpenWorkout**, now **HypertrophyOS** (canonical). Older names survive only in historical logs, dated changelog entries, and memory-import references (e.g. `openworkout-project.md`) — those are archival and intentionally left as-is._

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
npm --prefix app run build    # tsc -b + vite build
```
(VS Code launch config: `.claude/launch.json` → "hypertrophyos-dev" (5173), "hypertrophyos-preview" (4173).)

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
| `Recovery-Model-Spec.md` / `Workout-Generator-Spec.md` / `Strength-Scoring-Spec.md` | The three core intelligence engines. |
| `Exercise-Replacement-Spec.md` | Safe session-level exercise substitution and ranking. |
| `Progression-Rules-Spec.md` | Transparent progression, RIR-target rule, deload, and equipment-rounding rules (`engines/progression`). |
| `Activity-Logging-Spec.md` / `Workout-Execution-Spec.md` | Timed/activity entry, warm-ups, set types, notes, and active-session behavior. |
| `Gym-Profile-Surface-Spec.md` / `Machine-Inventory-Spec.md` | Named equipment environments and exact loading inventories. |
| `Workout-Reports-Spec.md` / `Workout-Schedule-Surface-Spec.md` | Derived report/share surfaces and schedule context. |
| `Saved-Workouts-Spec.md` | Workout templates: data model, operations, portable JSON, backup rules. |
| `Programs-Spec.md` | Structured programs: ordered template days, cycles, scoped overrides, update-program flows. |
| `exercises.json` (root) / `app/src/data/exercises.json` | The 875-exercise dataset. |
| `app/README.md` | The build's own architecture notes. |

---

## Code map (app/src)

- `types.ts` — domain entities (mirrors `Data-Model.md`).
- `lib/` — pure, tested helpers: `units`, `volume`, `muscleMap`, `csv`, `date`, `num`, `plates`, `bodyweightLoad`, `programs`, `workoutReport`.
- `db/` — `content.ts` (normalized exercise library), `db.ts` (Dexie), `operations.ts` (mutations + CSV/JSON import/export/backup), `exerciseAliases.ts`, `equipmentBackfill.ts`, `exerciseSearch.ts`.
- `engines/` — `recovery`, `generator`, `strength`, `targets`, `achievements`, `calories`, `progression`, `replacement`, `programDeload`, and `maxEffort` (each with `.test.ts`).
- `features/` — `workout`, `body`, `targets`, `history`, `library`, `plan`, `settings`, and `onboarding`.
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
- 🔄 **P4 — Local-first parity & PWA (in progress; most of it has landed):** shipped so far — plan editor + gym profiles + plate/bar/plate-inventory config, onboarding, in-app guide, saved workouts/templates with portable JSON, structured programs (cycles, scoped day overrides, update-program flows, adherence, repeat blocks, import/export), the pure progression engine + RIR/failure logging, smart warm-ups, guided mode, manual supersets, timed intervals, on-demand workout catalog, explainability reasons, dashboard widgets, workout reports (PRs/targets/recovery-impact/next-session hints), custom exercise editing, body composition + progress photos, full JSON backup/restore + storage-durability status, PWA install/update/cache hardening, and the "Biological Precision" design-system foundation. Still open (per `PROGRESS.md`, `Competitive-Research-Grocery-List.md`, and the parity audits): richer structured-program UX polish, real-device PWA launch/content validation, per-screen design-language restyles, a future grouped `SetSegment` model for drop/myo records, reliable background timer delivery after page termination, richer explainability/insights, broader authored on-demand/custom-activity programming, and any source-backed content gaps.
- ⬜ **P5 — Native/platform & optional sync/community:** accounts/sync, app stores, health integrations, wearable surfaces, and optional community are deliberate later architecture decisions.
- ⬜ **Content/data tasks:** continue conservative source-backed review of secondary-muscle, instruction, force, and mechanic gaps; reviewed rows now have explicit app-authored links or documented no-link outcomes. ✅ Exercise images are fully bundled for offline use. ✅ Licensed images added for HypertrophyOS-authored entries; real-device quota/eviction validation remains.

Always update `PROGRESS.md` after meaningful work so the design side (Cowork) sees current state.

---

## Workflow rules

- **Before a feature:** open the relevant spec + `Data-Model.md`; match field names and behavior exactly.
- **If design is wrong/missing:** update the design doc *and* note it in `PROGRESS.md`. Don't silently diverge.
- **Tests:** each engine/helper has unit tests; use the worked examples in the spec docs as fixtures. Keep `npm --prefix app run test` green.
- **Commits:** small, focused, reference the phase/feature.
- **Licensing:** core dataset is Unlicense (public domain). wger-derived data is CC-BY-SA 4.0 — keep a `LICENSES`/attribution file. *(Not legal advice.)*
- **Dispatcher (multi-model work loop):** `.agents/dispatch/` — Claude writes atomic, test-gated task files into `.agents/dispatch/queue/` (copy `task-template.md`); `dispatch.sh`/`dispatch.ps1` feeds them to two Codex accounts with rate-limit rotation (`accounts.json`) and an Ollama fallback for `tier: local` grind tasks. Claude periodically reviews `done/` results and `failed/` logs, then re-plans the queue. See `.agents/dispatch/README.md`.
- **Repeatable workflows:** slash commands in `.claude/commands/` (`/implement-next-phase`, `/design-sync`, `/log-progress`, `/loop`); Codex-readable skills in `.agents/skills/` (`spec-driven-build`, `source-command-design-sync`, `feature-build`, `usage-efficient-loop`) plus `.agents/skills/usage-efficient-loop/references/agent-roster.md` for reusable subagent prompts; portable workflow notes in `.agents/workflows/` (`loop.md`, `diff-review.md`).

---

## Working alongside the dispatcher (parallel Claude session)

The dispatcher owns the `master` worktree. It no longer resets or cleans: if the tree is dirty
before a task, it refuses to start, touches `PAUSE`, and logs the dirty paths, so uncommitted work is
never wiped. Dirty work still blocks the queue, and a task's commit refuses undeclared changes, so
commit or move your edits before resuming. After each completed task it pushes `master` to
`origin/main` (see `.agents/dispatch/README.md`). To
build in parallel, use a second worktree. Four traps, all hit for real on 2026-08-18:

1. **Do not symlink `node_modules` into the worktree.** Vitest tolerates it, but Vite's dep-optimizer
   cache lives at `node_modules/.vite` and is then shared by both checkouts, so the dev server dies
   with "The server is being restarted or closed". Give the worktree its own `node_modules`.
2. **Remove the symlink BEFORE `npm install`**, or npm follows it and installs into the main repo
   the dispatcher is actively using.
3. **`npm install` there hits npm/cli#4828** and fetches only win32 optional deps. The linux natives
   must be copied from the main repo or every gate fails with "Cannot find native binding":
   `@rolldown/binding-linux-x64-gnu`, `lightningcss-linux-x64-gnu`, `@oxlint/binding-linux-x64-gnu`.
4. **The Bash tool is Git Bash, not WSL.** Its PIDs are a different namespace, so `kill <wsl-pid>`
   from Git Bash silently does nothing and the process looks unkillable. Use
   `wsl bash -lc 'kill ...'`, and remember `wsl bash /mnt/...` invoked from Git Bash gets its path
   mangled by MSYS - go through PowerShell or set `MSYS_NO_PATHCONV=1`.

### Landing the work

`touch .agents/dispatch/PAUSE` -> the dispatcher finishes its current task, commits, and idles
without taking another. Wait for `git status --porcelain` to be empty **and** the log to show
`paused (rm`, then merge, then `rm PAUSE`.

Merge **master into your branch first**, resolve there, and only then fast-forward master. Use
`git merge --ff-only` for the master-side step: your branch already contains master, so a refusal
means master moved while you waited and you must re-merge - which is exactly what you want to be
told, rather than a surprise merge commit landing on top of the dispatcher's work.

A long `effort=max` task can hold the tree for 30+ minutes, so expect to wait. `PROGRESS.md`
conflicts on every merge because both sides prepend entries; keep both.

---

## How Cowork ↔ Claude Code stay in sync

Both tools edit this one folder. Design changes (Cowork) show up as edited root `.md` docs; build progress (Claude Code) shows up as code under `app/` + `PROGRESS.md` updates. **Git history is the shared timeline** — commit often so either side can see what changed.
