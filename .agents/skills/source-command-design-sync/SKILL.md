---
name: "source-command-design-sync"
description: "Reconcile the current code against the design docs and report drift."
---

# source-command-design-sync

Use this skill when the user asks to run the migrated source command `design-sync`.

## Command Template

Compare the current codebase against the design docs and report any drift. Do **not** make large changes without confirmation — this is a review pass.

Check:
1. **Schema vs `Data-Model.md`** — entity/field names, types, units (kg internal), the primary/secondary involvement weights (1.0 / 0.5).
2. **Muscle taxonomy vs `Dataset-Profile.md`** — code uses the 14 canonical groups, not raw dataset labels.
3. **Engines vs their specs** — recovery formula, generator pipeline stages, est-1RM/strength scoring match `Recovery-Model-Spec.md`, `Workout-Generator-Spec.md`, `Strength-Scoring-Spec.md`. Confirm config objects hold all tunables (no inline magic numbers).
4. **Scope** — nothing out-of-scope was built (videos, social).
5. **Invariants** — logged set is source of truth; derived data is rebuildable.

Output a short table: item | matches design? | note. For each mismatch, say whether the **code** should change or the **design doc** should change, and update `PROGRESS.md` with the findings. If a design doc is genuinely wrong, propose the edit but ask before applying.
