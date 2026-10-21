# HypertrophyOS

HypertrophyOS is a free, local-first strength-training web app for logging
workouts, understanding recovery, and generating transparent prescriptions.
It runs in the browser without an account and keeps user data in local
IndexedDB storage.

## What it includes

- Manual and recovery-aware generated workouts
- Set logging with kg/lb display, RIR/failure effort, rest timer, and plate loading
- Exercise library, history, recovery, strength, volume targets, body metrics, and PRs
- Saved workouts and structured multi-week programs with portable JSON import/export
- Full JSON backup/restore plus HypertrophyOS CSV import/export and Strong, Hevy, and FitNotes iOS workout CSV import
- Installable PWA behavior for static self-hosting

The product is intentionally local-first: the logged set is the source of truth,
derived analytics are rebuildable, and there is no required account, cloud sync,
social layer, or exercise-video service.

## Run locally

The current build toolchain requires Node.js 22.22 or newer.

```bash
npm --prefix app install
npm --prefix app run dev
```

Before shipping a build, run:

```bash
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
```

The production site is emitted to `app/dist/`. See
[`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md) for HTTPS hosting, SPA routing,
PWA installation, and offline limitations. See [`docs/PRIVACY.md`](docs/PRIVACY.md)
for the current data-handling disclosure.

## Project docs

- [`app/README.md`](app/README.md) — implementation map and feature inventory
- [`Free-First-Launch-Plan.md`](docs/specs/Free-First-Launch-Plan.md) — free PWA launch direction
- [`Technical-Design-Document.md`](docs/specs/Technical-Design-Document.md) — architecture and contracts
- [`PROGRESS.md`](PROGRESS.md) — build handoff and verification history
- [`SECURITY.md`](SECURITY.md) — reporting guidance and dependency audit notes

## Health disclaimer

HypertrophyOS provides general training information, not medical advice.
Generated workouts, load suggestions, and recovery estimates are heuristics.
Consult a qualified professional before starting a new program, and stop if
an exercise causes pain.

## Data and attribution

The bundled exercise library is based on free-exercise-db data, attributed in
[`Exercise-Dataset-Assessment.md`](docs/specs/Exercise-Dataset-Assessment.md) and the app
README. Review [`LICENSE`](LICENSE), [`LICENSES.md`](LICENSES.md), and
[`ATTRIBUTION.md`](ATTRIBUTION.md) before redistributing a deployment.
