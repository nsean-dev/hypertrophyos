---
tier: local
attempts: 0
commit_paths:
  - .agents/dispatch/README.md
  - PROGRESS.md
---

# Task: Stop completed tasks being requeued as orphans

## Why this exists
A real defect observed twice, costing duplicate work.

Task `505-exercise-detail-contracts` was claimed (`queue/` -> `active/`), completed, and committed as
`ecccd16` on 2026-09-09 with gates green - and then reappeared in `queue/` afterwards, where the
dispatcher would have handed it to someone to do a second time. Task `479-max-effort-prompt-boundaries`
did the same thing on 2026-09-07. Both were caught only because a human-run agent happened to look at
the queue listing and recognise the number.

The mechanism is the dispatcher's orphan recovery: a task left in `active/` when the dispatcher
restarts is assumed abandoned and returned to `queue/`. That is correct behaviour for a genuinely
abandoned task and wrong for a finished one, and nothing distinguishes them.

Contributing factor worth fixing in the same pass: the completion step is usually written as
`mv .agents/dispatch/active/NNN-*.md .agents/dispatch/done/ 2>/dev/null`, which **hides its own
failure**. If the move fails the task silently stays in `active/`, which is exactly the state orphan
recovery then misreads.

## Goal
Make completion verifiable rather than assumed. Options worth weighing (pick one and justify it):
record the completing commit in the task's frontmatter before moving it; have orphan recovery check
whether the task's `commit_paths` already appear in a commit whose message matches the task's stated
commit message; or have the completion step assert the file arrived in `done/` and fail loudly if
not.

## Constraints
- **Read `.agents/dispatch/dispatch.sh` and `admin.sh` before changing any documented flow.** The
  dispatcher is live and running tasks right now; do not edit a script it is executing.
- Prefer a documented convention over a code change if the code is in use - a README rule that the
  completion step must verify the move, and never use `2>/dev/null`, would prevent the contributing
  factor without touching a running process.
- Do not delete or rewrite any task file in `done/`.

## Acceptance criteria
- The chosen mechanism is written down where a future agent will actually read it.
- The failure mode is described concretely, with both observed instances cited, so the next person
  recognises it rather than rediscovering it.
- If a code change is genuinely required, say why the documentation-only route is insufficient.

---
2026-09-23T09:48:19Z | completed by codex-a, committed on behalf @ ffc6b2c92
