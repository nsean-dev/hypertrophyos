# loop workflow

Use this as the Codex-readable equivalent of `.claude/commands/loop.md`.

Use `$usage-efficient-loop` plus `$feature-build` and `$spec-driven-build` for repeated spec-first
implementation cycles:

1. Re-read `AGENTS.md`, `PROGRESS.md`, `Technical-Design-Document.md`, and the companion spec for the
   next buildable item.
2. Inspect `git status --short` and keep unrelated dirty work intact.
3. Choose the smallest coherent slice in phase order that can be edited, tested, documented, and
   handed off with the remaining budget. Do not start a second slice until the current one is
   verified and logged.
4. Implement vertically: design doc, types/schema, pure helpers/engines, DB ops, UI, tests, and
   `PROGRESS.md` as needed.
5. Verify with focused tests, then lint, full test, and build when practical.
6. Use agent delegation only when the task is independent, bounded, and likely to save critical-path
   time; see `.agents/skills/usage-efficient-loop/references/agent-roster.md`.
7. Continue to the next slice only if enough budget remains for another complete cycle and final
   handoff.

Reserve budget for a final status. Do not literally consume the final usable context on new work.
