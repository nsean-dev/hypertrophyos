---
name: spec-driven-build
description: Use when implementing any feature, engine, or data task for the workout app. Ensures code is built from the design docs (Technical-Design-Document.md and its companions) rather than guessed, and keeps design and code in sync. Trigger whenever about to write app code, import the dataset, or implement the recovery/generator/strength engines.
---

# Spec-Driven Build

This project has a complete written design **before** the code. Your job is to implement it faithfully, not to reinvent it.

## Procedure

1. **Locate the spec.** Open `Technical-Design-Document.md` first, then the specific companion doc for the task:
   - data/schema → `Data-Model.md`
   - exercise data / muscle taxonomy → `Dataset-Profile.md`, `exercises.json`
   - recovery → `Recovery-Model-Spec.md`
   - generation → `Workout-Generator-Spec.md`
   - strength/1RM → `Strength-Scoring-Spec.md`
   - scope/order → `Feature-Inventory.md`, `MVP-Prioritization.md`

2. **Match the contract exactly.** Use the field names, units (kg internal), the 14-group taxonomy, and the involvement weights (primary 1.0 / secondary 0.5) from the docs. Don't introduce parallel names.

3. **Respect the invariants** (see `CLAUDE.md`): logged set is source of truth; derived data is rebuildable; engines are pure functions with a single config object; no inline magic numbers.

4. **Implement in phase order.** Don't build P2/P3 engines before the P1 tracker and the imported dataset exist to feed them.

5. **Write tests.** Each engine function gets unit tests, including the worked examples in its spec doc (e.g. the chest-recovery and bench-1RM examples) as fixtures — they're known-good outputs.

6. **Keep design and code in sync.** If you find the spec is wrong, ambiguous, or incomplete: update the relevant `.md` design doc, and record the change in `PROGRESS.md`. Never let code silently diverge from the docs.

7. **Update `PROGRESS.md`** with what you completed and what's next, so the design side (Cowork) can pick up the thread.

## Guardrails
- Out of scope: exercise videos/how-to media, social features. Don't build them.
- Licensing: keep wger-derived data attributed (CC-BY-SA); core dataset is public domain.
