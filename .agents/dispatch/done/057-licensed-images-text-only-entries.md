---
tier: codex
attempts: 0
---

# Task: Source/attach licensed images for HypertrophyOS-authored text-only exercise entries

## Context
Read `CLAUDE.md` first. Specs: `Exercise-Dataset-Assessment.md`, `Dataset-Profile.md`. PROGRESS.md flags "add exact licensed images for HypertrophyOS-authored text-only entries" as still open — these are exercises the project itself authored (not sourced from wger) that currently have no image at all.

## Goal
Identify the HypertrophyOS-authored, text-only (no image) exercise entries. For each, find and attach a clearly-licensed (public domain / CC-BY / CC0, or originally-authored) image, recorded in the same attribution convention used for the rest of the dataset. If no suitably-licensed image can be found for an entry, leave it as text-only and list it explicitly in `PROGRESS.md` rather than using an unlicensed or ambiguous-source image.

## Constraints
- Do not violate the Core invariants in CLAUDE.md.
- Never attach an image without a clear, checkable license; err toward leaving an entry text-only over guessing.
- Update `LICENSES`/attribution file for every image added.
- Small, focused change — this can be split across multiple future task runs if the list is long; do as many as can be done with a real, verifiable license and stop there.

## Acceptance criteria
- Every image added has a recorded, verifiable license/source.
- `PROGRESS.md` lists exactly which entries got images and which remain text-only with no available licensed source.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `Content: licensed images for authored text-only entries (batch 1)` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T12:45:47Z | completed by codex-a
