---
tier: codex
attempts: 2
---

# Task: Home dashboard widgets (weekly volume, recovery, next workout, recent PRs)

## Context
Read `CLAUDE.md` first. Specs: `Feature-Inventory.md`, `Competitive-Objectives-Feature-List.md`, `Recovery-Model-Spec.md`, `Strength-Scoring-Spec.md`, `Design-Language-Spec.md`. Look at `features/workout` (Workout Home) for the existing entry-screen pattern before adding to it.

## Goal
Add a small set of at-a-glance dashboard widgets to Workout Home: current weekly volume-target progress (reuse `engines/targets`), per-muscle-group recovery snapshot (reuse `engines/recovery`), the next scheduled/recommended workout, and recent PRs (reuse `engines/strength` est-1RM PR data). Widgets are read-only summaries of existing derived data — no new engines.

## Constraints
- Do not violate the Core invariants in CLAUDE.md (kg storage, logged set = source of truth, 14-muscle taxonomy, pure engines, no inline magic numbers).
- Reuse existing engine outputs; do not duplicate scoring/recovery/target math in the UI layer.
- Follow `Design-Language-Spec.md` tokens/typography for any new components.
- Small, focused change. If the spec is wrong or missing, STOP and write your findings into this file instead of diverging.

## Acceptance criteria
- Workout Home shows the four widgets above, each backed by existing engine functions.
- Widgets render sensibly with no data (new user / empty history) and with partial data.
- New/changed logic has unit tests (use spec worked examples as fixtures) for any new selector/aggregation helpers.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: Home dashboard widgets` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T09:03:51Z | completed by codex-b

---
2026-07-04T17:51:11Z | gates passed but worktree left dirty x2 (log: failed/036-dashboard-widgets.md.log)
