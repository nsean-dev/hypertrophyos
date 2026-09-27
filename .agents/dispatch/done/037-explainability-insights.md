---
tier: codex
attempts: 1
---

# Task: Explainability surface for generator/recovery/progression decisions

## Context
Read `CLAUDE.md` first. Specs: `Workout-Generator-Spec.md`, `Recovery-Model-Spec.md`, `Progression-Rules-Spec.md`, `Competitive-Objectives-Feature-List.md`. Active-workout progression explanations already exist per PROGRESS.md — this task extends "why" surfacing to the generator and recovery model, the two engines that don't yet expose reasoning to the user.

## Goal
Add a lightweight "why this?" affordance wherever the generator picks an exercise/sets/reps/load and wherever the recovery model shows a muscle-group state. Each engine should already compute (or be extended to compute) the deciding factors as structured data; the UI just renders that structured explanation in plain language — no free-text generation, no new heuristics invented in the UI layer.

## Constraints
- Do not violate the Core invariants in CLAUDE.md (kg storage, logged set = source of truth, 14-muscle taxonomy, pure engines, no inline magic numbers).
- Explanations must be derived from actual engine inputs/outputs (e.g. recovery %, days since last trained, weekly target progress), not decorative text.
- If `Workout-Generator-Spec.md` or `Recovery-Model-Spec.md` don't already expose the needed reasoning fields, extend the engine's pure output first (with tests), then wire the UI.
- Small, focused change. If the spec is wrong or missing, STOP and write your findings into this file instead of diverging.

## Acceptance criteria
- Generated workout exercises show a short, factual reason tied to real recovery/target/progression data.
- Recovery view shows the specific factors behind each muscle group's recovery percentage.
- New/changed engine logic has unit tests (use spec worked examples as fixtures).

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: Generator/recovery explainability surface` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T09:14:12Z | completed by codex-b
