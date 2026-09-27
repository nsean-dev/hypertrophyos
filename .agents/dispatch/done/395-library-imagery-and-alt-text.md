---
tier: codex
attempts: 0
commit_paths:
  - app/src/ui/ExerciseImage.tsx
  - app/src/features/library
  - PROGRESS.md
---

# Task: Exercise imagery — coverage, fallbacks, and alt text

## Context
Read `CLAUDE.md`, `app/src/ui/ExerciseImage.tsx` and its test, and the Library screen. Presentation
and content-metadata only; do not change exercise data definitions without saying why.

## Why

Exercise images are the main way a user confirms they are about to do the right movement, and the
Library is the screen where an unfamiliar exercise gets checked. Three things are unverified:

1. **Coverage.** How many of the bundled exercises actually resolve an image, and how many fall back?
   Count it. If a meaningful fraction fall back, the Library is mostly placeholders and that is worth
   knowing before any styling work.
2. **The fallback itself.** What renders when an image is missing or fails to load — and does it
   fail *gracefully*? A broken-image icon, a layout that collapses, or a jump in row height as
   images load are all visible defects. Check whether images reserve their space before loading
   (an explicit aspect ratio or dimensions); without it the list reflows as the user scrolls, which
   on a phone means tapping the wrong exercise.
3. **Alt text.** Verify what `ExerciseImage` emits. For a screen-reader user the exercise name is
   usually already adjacent in the DOM, in which case a *decorative* image (`alt=""`) is correct and
   a repeated name is noise. Decide deliberately and document the reasoning — this is a case where
   the naive "always add descriptive alt text" answer is likely wrong.

## Goal

Answer all three with measurements, then fix what is actually broken.

## Constraints
- Do not add remote image dependencies. The app is local-first and must work offline — any image
  must be bundled or already cached. Check `offlineImages` handling before assuming.
- Do not silently drop images to "fix" a layout problem.
- Keep the existing `ExerciseImage` tests passing without loosening them.

## Acceptance criteria
- Counts in `PROGRESS.md`: total bundled exercises, how many resolve an image, how many fall back.
- A stated, justified decision on alt text (descriptive vs decorative) with the accessibility
  reasoning, applied consistently.
- Images reserve layout space before load — verified by observing the Library list while scrolling,
  not only from source.
- The missing-image fallback is deliberate and styled, never a browser default broken-image icon.
- Full suite green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `Library: fix exercise image fallbacks, layout stability, and alt text` and append a dated
entry to `PROGRESS.md`.

---
2026-08-15T00:48:31Z | completed by codex-a @ c93cf4629
