# Dispatcher — Claude plans, Codex + Ollama churn

Continuous work loop: Claude (planner/reviewer) writes task files into `queue/`;
the dispatcher feeds them to two ChatGPT Codex accounts and falls back to a local
Ollama model when no usable Codex account remains. A revoked or expired login is
isolated to that account instead of pausing the whole queue.

## Layout

```
dispatch/
  queue/        # pending tasks (*.md). Prefix controls order: 010-foo.md runs before 020-bar.md
  active/       # task currently being worked (moved here by dispatcher)
  done/         # completed tasks (with result log appended)
  failed/       # tasks that failed twice (with error log) — Claude reviews these
  accounts.json # per-account rate-limit state (managed by dispatcher; editable by hand)
  dispatch.sh   # the loop (run inside WSL)
  status.sh     # read-only account/rate-limit snapshot refresher
  dispatch.ps1  # Windows wrapper: powershell -File dispatch.ps1
  admin.sh      # status/header/watch/close/free/limit/pause/resume/queue commands
  admin-watch.sh        # sticky-header live view (runs in the "Admin" tab)
  start-dispatcher.bat  # double-click: opens the 3-tab Windows Terminal session
  close-dispatcher.bat  # optional graceful drain; X-close is safe at any time
  task-template.md
```

## One-time setup (you do this, not Claude)

```bash
# inside WSL — use the native binary configured in accounts.json:
CODEX_BIN="$(jq -r '.codexBinary' .agents/dispatch/accounts.json)"
CODEX_HOME=~/.codex-a "$CODEX_BIN" login
CODEX_HOME=~/.codex-b "$CODEX_BIN" login

# optional local fallback:
ollama pull qwen3-coder:30b     # or the largest coder model your GPU fits
```

Do **not** paste account credentials into Claude/Codex chats or commit
`~/.codex-*` anywhere.

## Running

```powershell
powershell -ExecutionPolicy Bypass -File .agents\dispatch\dispatch.ps1
```

or directly in WSL: `bash .agents/dispatch/dispatch.sh`

`start-dispatcher.bat` opens one Windows Terminal window with three named,
pinned tabs (`--suppressApplicationTitle` keeps the names fixed instead of
bash overwriting them): **Live Work** (the dispatcher loop itself), **Admin**
(a sticky-header live status view — see below), **Shell** (a plain WSL shell
for you to poke around in).

The loop, per task: pick lowest-numbered file in `queue/` → move to `active/` →
run the configured native Linux Codex binary with `CODEX_HOME` set to the
least-recently-used available account's explicit `model` and `reasoningEffort`
from `accounts.json` → on rate-limit, flip account → on an auth failure, mark
that account unavailable and continue with the other account → no usable Codex
account: run
Ollama-tier tasks (files whose
frontmatter has `tier: local`) via `codex exec --oss`, otherwise sleep until the
earliest recorded reset → on success perform the verified move to `done/`, on
second failure move to `failed/` with the log.

Tasks whose frontmatter uses a review-only tier (`claude-review-first`, `review`,
`human`, `manual`, or `hold`) are intentionally skipped by both worker paths.
They remain in `queue/` until a primary review splits them into dispatchable
implementation tasks or handles them directly.

Every task must end green (`npm --prefix app run test`) and commit — that
contract lives in the task template, and the dispatcher verifies the
worktree after each task. Each task now declares `commit_paths` in its
frontmatter; the dispatcher stages only those paths when committing on the
agent's behalf. A task that passes gates but leaves undeclared changes is not
silently marked done. Before a new task starts, a dirty worktree causes a
visible safety pause instead of an implicit `git reset --hard` or `git clean`.
Review or clean the paths, then resume deliberately.

### Pushing to GitHub

After each task lands in `done/`, `push_to_origin` pushes `master` to
`origin/main` (github.com/nsean-dev/hypertrophyos, private). WSL git has no
credentials for it, so the push runs through Windows git (`git.exe` via WSL
interop), which uses the same Git Credential Manager login as a manual push.

- Before pushing, it scans the unpushed range for private paths (`.env`, keys,
  `node_modules`, venvs, databases, logs, `WorkoutExport.csv`, `.agents/`,
  `CLAUDE.md`) and secret-looking strings. A hit **pauses the dispatcher and
  does not push**; remove the item from history before resuming.
- It never force-pushes. If GitHub has commits the local branch lacks, the
  push is rejected, logged, and the commits stay local for a human to merge.
- A failed push never fails the task; the work is already committed locally.
- Disable with `DISPATCH_PUSH=0`; override the target with `PUSH_REMOTE` /
  `PUSH_REFSPEC` (default `origin` / `master:main`).

## Closing it

You can close the dispatcher Windows Terminal window or tab with **X at any
time**. The dispatcher handles the terminal shutdown signal, leaves any
in-flight task recoverable in `active/`, and the next start moves it back to
`queue/` before new work begins. This may interrupt the current model attempt,
but it does not silently discard the task or reset a dirty worktree. If recovery
finds uncommitted changes, the existing safety pause still applies.

`close-dispatcher.bat` remains available as an optional graceful drain. It
writes `PAUSE`, waits (printing progress) for the current task to finish, and
then reports **`GRACEFUL DRAIN COMPLETE`**. The equivalent by hand is
`bash .agents/dispatch/admin.sh close`.

## Completing a task: verify the `active/` → `done/` hand-off

A commit is not, by itself, a completed dispatch task. The task file is the
dispatcher’s state marker: `active/` means in flight, while `done/` means the
work is complete. Startup recovery (`recover_orphaned_active` in
`dispatch.sh`) deliberately treats every Markdown file left in `active/` as
abandoned and moves it back to `queue/`; it does not inspect Git history or
`commit_paths` to guess whether the work had already been committed.

The chosen protection is a **verified completion move**, documented here rather
than changing the live dispatcher. `dispatch.sh` already uses `finish_task` →
`move_task`, which refuses a destination collision, checks that the source is
gone, and writes a safety pause when the move fails. Any manual completion or
operator recovery must provide the same postcondition. Never hide this move’s
error with `2>/dev/null`, and do not call a task complete until both checks pass:

```bash
task=".agents/dispatch/active/NNN-task-name.md"
base="$(basename -- "$task")"
done=".agents/dispatch/done/$base"

if ! mv --no-clobber -- "$task" "$done"; then
  printf 'ERROR: could not move %s to done/; task is not complete\n' "$base" >&2
  exit 1
fi
if [ -e "$task" ] || [ ! -f "$done" ]; then
  printf 'ERROR: completion hand-off was not verified for %s\n' "$base" >&2
  exit 1
fi
```

This failure mode happened twice: `505-exercise-detail-contracts` had already
been committed as `ecccd16` (`P4: verify exercise detail contracts`) on
2026-09-09, and `479-max-effort-prompt-boundaries` had likewise completed on
2026-09-07. In both cases the task later reappeared in `queue/` because its
file was still interpreted as an orphan in `active/`. A failed or hidden move
must therefore remain visible and be fixed before resuming the dispatcher;
otherwise the next worker may repeat a finished task.

## The Admin tab's sticky header

The **Admin** tab (`admin-watch.sh`) pins a compact status block — state, the
number of tasks currently being worked, the active task/account and elapsed time,
queue totals with a progress bar, each account's observed task count and live
quota window, Ollama's local model, and any failed-task warning — to the top of the
terminal via `tput`'s scroll-region support. The decision log (`dispatch.log`)
scrolls freely underneath it, so you always see the important numbers without
scrolling up.

The account rows show the last read-only Codex app-server snapshot: remaining
percentage, the reported window (for example weekly or 30d), reset countdown,
plan, and freshness. If a refresh fails, the last value remains visible with a
`stale` marker. Ollama is local capacity, not a remote account quota.

The header redraws on actual events (a task changes state, a rate-limit is
set, `PAUSE` toggles), via `inotifywait`, rather than repainting on a blind
timer — the same idea as Claude Code's own CLI. Install `inotify-tools` in
WSL (`sudo apt install inotify-tools`) to get this; without it, it falls back
to a 30-second poll instead of constantly redrawing. Either way there's a
30-second safety-net timeout even in event-driven mode, just so the
clock/reset-countdown in the header keeps ticking during a long quiet
stretch — that's not the normal trigger, the real event is.

Run `bash .agents/dispatch/admin.sh header` on its own if you just want that
block once, or `admin.sh status` for the fuller one-shot view with recent log
lines included.

## Resuming after an ungraceful stop

If the dispatcher gets closed mid-task (terminal killed, machine slept,
whatever) instead of via `admin.sh pause`, a task file is left sitting in
`active/` instead of `queue/` or `done/`. On every startup, `dispatch.sh` now
automatically moves anything found in `active/` back into `queue/` under its
original filename — since task order is just the numeric filename prefix,
this puts it back in its original position rather than the end of the line,
so the dispatcher genuinely continues where it left off instead of needing
someone to requeue it by hand.

If that recovery finds an orphaned task *and* the worktree has uncommitted
changes, it assumes that's real in-progress work from the interrupted task
and auto-pauses (writes `PAUSE`) before another task can start. Check `git
status --short` / `git diff`, commit or deliberately discard the changes, then
`admin.sh resume`.

## Two infrastructure failures that masqueraded as task failures (2026-07-26/27)

Both produced long runs of `failed/` tasks whose agent transcripts show the work
was actually **correct and complete**. Check these before believing a wall of
failures means the tasks or the model are bad.

**1. The test gate flaked (fixed).** The per-task gate command was
`npm --prefix app run test -- <name>.ts --run`, but Vitest matches that filter
against *test file paths* — `recovery.ts` is not a substring of
`recovery.test.ts`, so it found no test files and failed. Separately, the full
suite intermittently died with `Failed to start forks worker` /
`Timeout waiting for worker to respond`: on a 32-logical-core host the default
forks pool oversubscribed the box on the ~1800-test suite. Fixes: gate commands
now say `<name>.test.ts`; `app/vite.config.ts` caps `maxWorkers`; and
`run_gates` retries up to 3× **only** on that worker-startup signature (a real
assertion failure still fails immediately, so regressions can't be masked).

**2. `git commit` exited non-zero while succeeding (fixed).** `commit_on_behalf`
returns git's exit code, and git was returning non-zero because a background
maintenance task failed:

```
error: failed to perform geometric repack
error: task 'geometric-repack' failed
```

Root cause was a **Windows path-length limit**, not git corruption: a
`refs/codex/turn-diffs/checkpoints/<64-hex>/<64-hex>/<ts>/<uuid>` ref path was
too long for Windows to `stat`, so git read it as an invalid all-zeros pointer
and aborted every repack. Loose objects had climbed to ~3,900 because `gc` never
completed. Removing that one unreadable ref restored maintenance (loose objects
→ 0) and `git commit` now exits 0. If `commit-on-behalf failed` reappears, run
`git fsck --connectivity-only` and look for `failed to stat` / `invalid sha1
pointer` before suspecting the dispatcher.

## Liveness watchdog (the loop dies silently)

The loop has died silently at least five times — 2026-07-27 17:41, 07-28 05:18, 07-28 18:53,
07-29 04:07, 07-29 18:19. It stops writing to `dispatch.log` mid-sleep and never exits cleanly, so
nothing notices and the queue sits idle for hours. `rm PAUSE` does nothing: the process is gone,
not paused. The cause is environmental (the WSL tab being closed / machine sleep), not `dispatch.sh`.

The visible PowerShell supervisor monitors the WSL process and the newest of
`dispatch.log`, `current-task.log`, and `gates.log`. If the process stops
making progress for 45 minutes, it terminates the recorded Linux process group
and restarts it in the same visible tab. No hidden scheduler is required for
this recovery path.

It respects `PAUSE`: a deliberate pause suspends stale recovery and an exit
while paused stays stopped. A fresh launch and a resume each receive a full
45-minute grace period before old log timestamps can be considered stale.
Expected terminal-close signal exits (`129`, `130`, or `143`) leave the
dispatcher stopped for the user to restart deliberately. Unexpected exits are
still restarted unless the single-instance code `3` proves another dispatcher
is already alive.

Liveness is the **newest** mtime across `dispatch.log`, `current-task.log` and `gates.log`, stale
past the supervisor's 45-minute window. Using the newest of all three matters: during a long codex run
`dispatch.log` is silent for ~19 min while `current-task.log` streams, so watching `dispatch.log`
alone would kill a healthy task. `dispatch.sh`'s `flock` makes a redundant launch refuse itself
("FATAL: another dispatcher is already running"), so a spurious restart cannot create a second loop.

The restart message is printed in the Live Work tab, so repeated restarts stay visible rather than
silently papering over the underlying environment problem.

## Circuit breaker: a red main stops the queue instead of eating it

Every task must pass the **shared** test + build gate, so if `main` itself goes red, every
subsequent task fails before it starts — doing correct work that is then thrown away.

That happened on 2026-07-29. A content commit (`5a2765b`, "deduplicate brachialis SMR images")
removed `Brachialis-SMR/1.jpg` from the dataset but neither deleted the now-orphaned file nor
updated the `toHaveLength(1_746)` assertion in `exerciseImageAssets.test.ts`. The asset-sync test
went red, and the next **ten** tasks (196–205) failed back-to-back over ~2.5 hours of gpt-5.6
max-effort budget. Their agents had done the work correctly — 205's transcript even reports
"Targeted gate passed: 11/11" — and every one of those diffs was discarded by `clean_worktree`.

`dispatch.sh` now tracks `GATE_FAIL_STREAK`. A task's own failure (`rc != 0`) does not count; only
a run where codex finished cleanly and the **shared gate** failed does. Any success resets it.
At `GATE_FAIL_MAX` (3) consecutive gate failures across unrelated tasks, the dispatcher writes
`PAUSE` and logs:

```
CIRCUIT BREAKER: N consecutive gate failures across unrelated tasks — main is almost
certainly red, not these tasks. ...
```

One task *can* break the shared gate with its own bad test, but the next task touches a different
file and would pass — so a streak across consecutive unrelated tasks means main is broken. When
this fires: `tail -60 gates.log`, fix main, requeue anything in `failed/` that failed for that
reason (reset its `attempts:` to 0), then `rm PAUSE`.

## Account availability and usage-limit state

`accounts.json` tracks `limitedUntil` (ISO timestamp) per account and caches a
read-only `usage` snapshot from Codex's `account/rateLimits/read` app-server
method. The snapshot includes the plan, used/remaining percentage, window
length, and reset time for the primary and secondary windows. `admin.sh status`
shows the last successful snapshot; `admin.sh refresh-usage` fetches both
accounts immediately, and the Admin tab refreshes it every five minutes. A
failed fetch preserves the last value and labels it `stale` rather than
pretending the quota is current.

An authentication failure (401, revoked refresh token, or an explicit
re-login-required response) sets `authUnavailable: true` for only the account
that produced it. The failed task is requeued untouched, the other Codex
account keeps receiving work, and the local Ollama path is used when no usable
remote account remains. This marker survives dispatcher restarts so a dead
login is not retried every five hours.

The detector only accepts an authentication phrase from the final 40 transcript
lines when the Codex worker itself exited non-zero. This keeps source or docs
that quote the detector's own phrases from disabling a healthy account. Run
`bash .agents/dispatch/auth-detection.test.sh` after changing this contract.

After re-authenticating an account, run:

```bash
bash .agents/dispatch/admin.sh auth-ready b
bash .agents/dispatch/admin.sh resume
```

Use `auth-ready a`, `auth-ready b`, or `auth-ready all`; the command clears the
account's authentication marker and stale rate-limit mark. `admin.sh status`
and the Admin tab show `auth unavailable` so this state is visible.

The top-level `codexBinary` entry is intentionally a native Linux Codex binary.
The dispatcher runs inside WSL, and using the Windows app shim here would ignore
the Linux `CODEX_HOME` values and make both account workers use the default
Windows profile. Keep the binary path valid when updating Codex.

Every time
`dispatch.sh` starts, it clears both accounts' `limitedUntil` (logged as
"account rate-limit marks cleared for this run") so a restart always gets a
fresh attempt rather than trusting a mark from a previous session — a real
limit re-flags itself within seconds if it's still in force. It deliberately
does not clear `authUnavailable`; authentication state is sticky until a
successful re-login is followed by `admin.sh auth-ready`.

When a rate-limit is detected mid-run, the dispatcher tries to parse an
explicit reset out of the CLI's own tail output; if it can't find one it
falls back to `cooldownMinutesDefault`. **2026-07-04 correction:** the actual
Codex CLI message (confirmed from `last-ratelimit-*.log` snapshots) is an
absolute wall-clock time — `"...or try again at 6:27 AM."` — not a relative
duration. The parser originally only looked for relative phrasing ("in Xh
Ym"), so it never matched and always fell through to the default, which is
why every trip was landing on the same guessed cooldown regardless of the
real reset. It now parses `"try again at H:MM AM/PM"` directly: converts it
to today's (or tomorrow's, if that clock time already passed) matching
moment and marks the account limited until exactly then — so the dispatcher
picks the account back up right after the real reset instead of guessing.
The relative-duration patterns are kept as a fallback in case Codex ever
phrases it differently. `cooldownMinutesDefault` is `300` (5h, the confirmed
real limit window) purely as a last-resort fallback for if parsing ever
fails outright. Every rate-limit trip still saves a transcript snapshot to
`last-ratelimit-<task>.log` so the real message is always available to
check, rather than getting silently overwritten by the next task's log.

You can still edit `accounts.json` by hand — e.g. set `"limitedUntil": null`
to force an early retry, or set it in advance if you know you've burned an
account in the Codex app. The two Codex workers are currently pinned to
`gpt-5.6-luna` with `reasoningEffort: "max"`; keep those fields valid for the
installed Codex CLI because the dispatcher passes them as explicit overrides.

**Model switched sol → luna on 2026-08-01.** An update cut Luna's cost by ~80%, and the practical
difference for the dispatcher is large: on `gpt-5.6-sol` both accounts were being rate-limited
within *seconds* of starting a task, so the loop spent most of its time in 5-hour
`all accounts limited` sleeps instead of doing work (on 2026-07-30 it burned the entire afternoon
that way). On `gpt-5.6-luna` tasks run without tripping the limit. Verified before switching that
the CLI accepts `--model gpt-5.6-luna` together with `-c model_reasoning_effort="max"` — the exact
invocation `run_codex` builds — since an unknown model id would fail every task in the queue.

Note that `dispatch.sh` re-reads `accounts.json` each iteration, but a loop already inside a long
rate-limit sleep will not notice a model change until it wakes; restart it to apply one immediately.
`lastSelectedAt` is dispatcher-managed and alternates ordinary work across the
two accounts while still skipping either account during its recorded limit window.

## Claude's role

- Write task files (copy `task-template.md`) into `queue/` — small, atomic,
  spec-referenced, test-gated.
- Periodically: review `failed/`, review accumulated commits (`/loop`,
  `diff-review`), re-plan the queue, update `PROGRESS.md`.
- Tag grind work (`tier: local`) so Ollama has a drain queue: dataset
  enrichment, lint fixes, test scaffolding, doc syncs.
