---
tier: codex
attempts: 0
---

# Task: Bundle exercise images for full offline use

## Context
Read `CLAUDE.md` first. Specs: `Dataset-Profile.md`, `Exercise-Dataset-Assessment.md`, `Data-Model.md` (Exercise entity), `app/README.md`. PROGRESS.md lists "bundle exercise images for full offline use" as an open content task; exercise-detail currently does online-first image labeling per PROGRESS.md, implying images aren't fully bundled yet.

## Goal
Audit which exercises already have a licensed/public-domain image source available (per `Exercise-Dataset-Assessment.md`) and bundle those images into the app's static assets so they work fully offline, wiring them into exercise-detail/library in place of (or alongside) the current online-first path. Do not fetch or embed any image whose license is unclear — for those, leave the existing online-first/placeholder behavior and list them explicitly as still-needing-licensed-images in `PROGRESS.md`.

## Constraints
- Do not violate the Core invariants in CLAUDE.md.
- Respect licensing exactly: only bundle images with clear, attributable licenses; maintain/extend the `LICENSES`/attribution file for anything bundled.
- Keep bundle size reasonable — prefer compressed/appropriately-sized images; note any build-size concern in PROGRESS.md rather than silently shipping huge assets.
- If the dataset's image-source metadata is missing or ambiguous for a given exercise, STOP and record it as a gap rather than guessing a source.

## Acceptance criteria
- A defined, licensed subset of exercises has offline-bundled images wired into the UI.
- Attribution file updated for every bundled image's source/license.
- `PROGRESS.md` lists exact counts: images bundled vs. still online-only/placeholder vs. licensing-blocked.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `Content: bundle offline exercise images (batch 1)` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T12:36:14Z | completed by codex-a
