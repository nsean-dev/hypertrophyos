---
tier: codex        # codex | local (local = safe for Ollama when Codex accounts are limited)
attempts: 0        # dispatcher increments; 2 failures -> failed/
commit_paths:      # repo-relative paths the dispatcher may stage on the agent's behalf
  - app/src/<path-to-changed-file>
---

# Task: <one-line imperative summary>

## Context
Read `AGENTS.md` first. Relevant specs: `Technical-Design-Document.md`, `<Spec-Doc.md>` §<section>, `Data-Model.md`.

## Goal
<What must exist/change when done. Match spec field names and behavior exactly.>

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Do not violate the Core invariants in `AGENTS.md` (kg storage, logged set = source of truth, 14-muscle taxonomy, pure engines, no inline magic numbers).
- Modify only the declared `commit_paths` (plus this task file if the dispatcher is explicitly told to update it).
- Small, focused change. If the spec is wrong or missing, STOP and write your findings into this file instead of diverging.

## Acceptance criteria
- <specific, checkable outcomes>
- New/changed logic has unit tests (use spec worked examples as fixtures).

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: <summary>` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.
