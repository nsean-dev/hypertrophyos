---
tier: codex
attempts: 0
commit_paths:
  - app/src/features
  - app/src/ui
  - PROGRESS.md
---

# Task: UI copy is inconsistent — audit and fix the voice across every screen

## Context
Read `CLAUDE.md`. Copy and presentation only: no engine, generation, or stored-data changes.

## Why this is a real task, not a style opinion

A pass on 2026-08-13/14 found concrete copy defects by simply reading the screens:

- `Body.tsx` used a bare `-` as the empty value in 7 places. On screen the Body tab read as a lone
  hyphen, which looks like a rendering failure rather than "no entry yet".
- `Settings.tsx` said `Default rest (sec)` — the only abbreviated unit on that screen.
- `Library.tsx` rendered `first 400 of 875` next to `875 shown`: two branches of one label that were
  not grammatically parallel. Its offline-photo line used the number `50` twice with two different
  meanings plus an unexplained `(100 total)`.

Those were found by looking at four screens. The rest of the app has not been read this way. The
defect class is "copy written per-screen with no shared voice", so more of it exists.

## Goal

Read every user-facing string in `app/src/features/` and `app/src/ui/` and make the voice
consistent. First, write down the rules the app already mostly follows (derive them from the
existing good copy, do not invent a new tone), then apply them.

Expected rules, to confirm or correct against the codebase:
- short, plain, sentence-case labels; no marketing tone; no exclamation marks;
- units spelled out in labels (`seconds`, not `sec`), abbreviated only inside dense data rows where
  space genuinely forbids it — and then consistently;
- em dash (—) for an absent value, never a bare hyphen;
- every number in a sentence is labelled, so no sentence contains two unexplained numerics;
- empty states say what to do next, not just that something is missing;
- terminology is consistent: the app must not call the same concept a "session" in one place, a
  "workout" in another, and a "day" in a third — pick one per concept and record the glossary.

## Constraints
- Do not change any `data-testid`, `role`, or accessible name that a test queries without updating
  the test in the same change.
- Do not change engine output strings that are persisted or exported (CSV headers, backup fields) —
  those are data contracts, not copy. If you are unsure whether a string is copy or contract, leave
  it and list it.
- No behaviour changes.

## Acceptance criteria
- A short voice/terminology guide added to `PROGRESS.md` (or a `docs/` file it links to), derived
  from the codebase.
- Every screen in `app/src/features/` read and brought in line; list the screens you changed AND the
  ones you read and found already correct, so the next pass knows the audit was complete.
- No bare `-` placeholder anywhere in `app/src/features/`.
- No abbreviated unit in a form label.
- Full suite green, with any test copy assertions updated deliberately.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `Verbiage: one consistent voice across every screen` and append a dated entry to
`PROGRESS.md`.

---
2026-08-14T17:37:10Z | completed by codex-a @ 4940d14ee
