---
name: usage-efficient-loop
description: Run HypertrophyOS work with a compact, usage-aware loop. Use when the user invokes /loop, says to continue efficiently, asks to improve agent workflow, asks for agent/subagent orchestration, or gives a broad implementation request where Codex should scout specs, choose a small slice, use context deliberately, delegate only when useful, verify, and update PROGRESS.md.
---

# Usage Efficient Loop

Use this with `feature-build` and `spec-driven-build`. It optimizes the loop; it does not replace
the project invariants.

## Default Loop

1. **Scout narrowly.** Read `AGENTS.md`, the newest `PROGRESS.md` section, `Technical-Design-Document.md`,
   the companion spec for the slice, and the files likely to change. Prefer `rg`, `sed`, and parallel
   reads over whole-repo dumping.
2. **Choose one vertical slice.** Pick the smallest shippable P4/P5/content task in phase order.
   Avoid starting a second slice until the first is verified and logged.
3. **Set a context budget.** Keep enough budget for diff review, verification, `PROGRESS.md`, and a
   concise final handoff. If the remaining budget cannot complete a slice, stop after scouting and
   report the next action.
4. **Edit with stable contracts.** Pure helper or builder first, then thin DB/operation layer, then
   UI, then tests and docs. Do not add schema, backup, or engine contract changes without updating
   the spec first.
5. **Review before broad verification.** Run the diff through correctness, back-compat, invariants,
   and tests/UX lenses. Use `.agents/workflows/diff-review.md` when no workflow runner is available.
6. **Verify in a ladder.** Run focused tests for touched code first, then lint, full tests, build, and
   `git diff --check` when practical. If the shell only exposes Windows Node shims, use a temporary
   Linux Node in `/tmp/codex-node` and say so in `PROGRESS.md`. The build step is non-negotiable and
   must run on the exact final tree: `tsc -b` catches unused imports/vars Vitest ignores, and edits
   made after an earlier build invalidate that gate — re-run the ladder if anything changed.
7. **Sync.** Update `PROGRESS.md` newest-first with exact verification. Update design docs only when
   behavior or contracts changed.

## Context Discipline

- Read full specs only when the slice depends on them; otherwise use targeted `rg` and relevant
  sections.
- Batch independent reads with `multi_tool_use.parallel`.
- Do not re-read files just to reassure yourself after a trusted focused read; inspect the final diff
  instead.
- Treat dirty files — **staged or unstaged** — as user/other-agent-owned unless they are clearly
  your current changes. Never reset, restore, stash-without-pop, or clean them; scope any
  tree-modifying git command to your own explicit pathspec, never `.` or `-A`. *(Real incident:
  a concurrent agent's unstaged fixes were destroyed twice by tree-normalizing steps.)*
- Staged-tree verification must not strip foreign unstaged hunks from the shared working copy.
  Verify in a disposable `git worktree` if you need the exact index state; otherwise verify the
  working tree and commit with an explicit pathspec of your own files.
- Commit promptly once gates pass — minimize the window where your (or anyone's) work sits
  uncommitted in the shared tree.
- Keep generated/build output out of tracked diffs.

## Delegation Policy

Delegate only when it saves critical-path time or improves review quality. Do not spawn subagents for
ceremony. When sub-agent tooling is available and the user has authorized agent work, use the prompt
templates in `references/agent-roster.md`.

Good delegation targets:

- independent codebase questions that can be answered in parallel;
- disjoint implementation slices with clear file ownership;
- risk review while the main agent continues non-overlapping work;
- verification runs when the main agent can keep integrating.

Bad delegation targets:

- vague "look around" requests;
- duplicate work the main agent is already doing;
- overlapping file edits without ownership;
- subagents left open after their output has been consumed.

## Stop Conditions

Stop after a single complete slice unless there is enough budget for another full scout/edit/verify/sync
cycle. Prefer a useful handoff over starting an unverifiable second change.
