---
description: Keep shipping the next HypertrophyOS slice until blocked or usage is nearly exhausted.
---

Run an autonomous implementation loop for HypertrophyOS. In Codex, use `$usage-efficient-loop`,
`$feature-build`, and `$spec-driven-build`; in Claude, follow the same budget gates manually.

Repeat until the context/usage budget is low enough that only verification and handoff should remain,
or until a real blocker prevents safe progress:

1. Read `AGENTS.md`, `PROGRESS.md`, `Technical-Design-Document.md`, and the relevant companion spec
   for the next unbuilt item. If $ARGUMENTS is provided, use it as the lane or constraint.
2. Check `git status --short`; treat unrelated dirty files as user-owned and do not revert them.
3. Pick the smallest coherent P4/P5 slice in roadmap order that can be implemented and verified in
   the remaining budget. Do not start a second slice until the current one is verified and logged. Do
   not start a schema-heavy feature until its design doc is updated.
4. Implement code, tests, and docs together. Keep source-of-truth logging, kg units, 14-group taxonomy,
   pure engines, and local-first backup/restore invariants intact.
5. Run focused tests for touched modules, then `npm --prefix app run lint`,
   `npm --prefix app run test`, and `npm --prefix app run build` when budget allows.
6. Update `PROGRESS.md` with what changed, verification results, design deltas, and next work.
7. Delegate to subagents only for independent, bounded work with clear file ownership or review
   scope; use `.agents/skills/usage-efficient-loop/references/agent-roster.md` as the roster.
8. Start the next loop only if enough budget remains for another complete edit/verify/handoff cycle.

Stop conditions:
- a required design/product decision is genuinely missing,
- the same failure repeats after three concrete fix attempts,
- verification cannot be run safely,
- remaining budget is low enough that continuing would risk losing the handoff.

Never end with unreported work. Always leave the repo in the best verified state possible and name
any tests that could not be run.
