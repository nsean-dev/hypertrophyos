#!/usr/bin/env bash
# HypertrophyOS dispatcher: feed queue/ tasks to Codex accounts, fall back to Ollama.
# Run from repo root inside WSL: bash .agents/dispatch/dispatch.sh
set -u

# The dispatcher is non-interactive. Keep workers from consuming the
# terminal's stdin while leaving stdout/stderr visible in the terminal.
exec </dev/null

# Load nvm (non-interactive shells, e.g. `wsl bash`, don't source ~/.bashrc)
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
D="$REPO/.agents/dispatch"
. "$D/auth-detection.sh"
STATE="$D/accounts.json"
STATE_LOCK="$D/accounts.state.lock"
LOG="$D/dispatch.log"
GATES_LOG="$D/gates.log"   # verbose npm/git output lives here, not in dispatch.log
POLL_SECS=300   # idle poll when queue is empty
WORKER_TIMEOUT_SECS="${WORKER_TIMEOUT_SECS:-21600}"   # 6h; generous, but finite
GATE_TIMEOUT_SECS="${GATE_TIMEOUT_SECS:-7200}"       # 2h
GIT_TIMEOUT_SECS="${GIT_TIMEOUT_SECS:-1800}"          # 30m
SLEEP_SLICE_SECS="${SLEEP_SLICE_SECS:-60}"            # recheck state at least this often

command -v jq      >/dev/null 2>&1 || { echo "FATAL: jq not installed"; exit 1; }
command -v timeout >/dev/null 2>&1 || { echo "FATAL: timeout not installed"; exit 1; }
CODEX_BIN="${CODEX_BIN:-$(jq -r '.codexBinary // empty' "$STATE" 2>/dev/null || true)}"
if [ -z "$CODEX_BIN" ]; then
  CODEX_BIN="$(command -v codex 2>/dev/null || true)"
fi
[ -n "$CODEX_BIN" ] && [ -f "$CODEX_BIN" ] || {
  echo "FATAL: no Codex binary configured; set .codexBinary in $STATE"
  exit 1
}

# Single-instance lock: refuse to start if another dispatcher holds it
exec 200>/tmp/hypertrophyos-dispatch.lock
flock -n 200 || { echo "FATAL: another dispatcher is already running"; exit 3; }

# The Windows supervisor uses this to terminate the Linux process group when a
# run is genuinely wedged. The flock remains the authoritative single-instance
# guard; this file is only a kill/recovery handle.
PID_FILE="$D/dispatcher.pid"
dispatcher_pgid=$(ps -o pgid= -p "$$" 2>/dev/null | tr -d ' ')
[ -n "$dispatcher_pgid" ] || dispatcher_pgid="$$"
if ! printf '%s %s\n' "$$" "$dispatcher_pgid" >"$PID_FILE"; then
  echo "FATAL: could not write dispatcher PID file: $PID_FILE"
  exit 1
fi

cleanup_pid() {
  local pid
  pid="$(awk '{print $1}' "$PID_FILE" 2>/dev/null)"
  if [ -f "$PID_FILE" ] && [ "$pid" = "$$" ]; then
    rm -f -- "$PID_FILE"
  fi
}
trap cleanup_pid EXIT

log() { echo "[$(date '+%F %T')] $*" | tee -a "$LOG"; }

stop_dispatcher() {
  local sig="$1" rc=143 active_count=0
  case "$sig" in
    HUP)  rc=129 ;;
    INT)  rc=130 ;;
    TERM) rc=143 ;;
  esac
  active_count=$(find "$D/active" -maxdepth 1 -type f -name '*.md' -print 2>/dev/null | wc -l)
  if [ "$active_count" -gt 0 ]; then
    log "dispatcher stopping on SIG${sig}; X-close is safe; ${active_count} active task(s) will be recovered and requeued on next start"
  else
    log "dispatcher stopping on SIG${sig}; X-close is safe; no task is in flight"
  fi
  exit "$rc"
}
trap 'stop_dispatcher HUP' HUP
trap 'stop_dispatcher INT' INT
trap 'stop_dispatcher TERM' TERM

sleep_slice() (
  # Do not let a long or wedged sleep hold the lock fd or block the loop forever.
  exec 200>&-
  local requested="$1" slice="$1" watchdog
  [ "$slice" -gt "$SLEEP_SLICE_SECS" ] && slice="$SLEEP_SLICE_SECS"
  watchdog=$((slice + 5))
  if ! timeout --signal=TERM --kill-after=30s "${watchdog}s" sleep "$slice"; then
    log "sleep interrupted or watchdog-expired after ${slice}s (requested ${requested}s)"
  fi
)

jqs() { jq -r "$1" "$STATE"; }

now_iso() { date -u +%Y-%m-%dT%H:%M:%SZ; }

write_state() { # jq arguments; writes accounts.json atomically on the same filesystem
  local tmp
  exec 201>"$STATE_LOCK"
  if ! flock -w 10 -x 201; then
    log "STATE ERROR: timed out waiting for the accounts state lock"
    exec 201>&-
    return 1
  fi
  if ! tmp=$(mktemp "$D/.accounts.json.XXXXXX"); then
    log "STATE ERROR: could not create a temporary accounts.json in $D"
    exec 201>&-
    return 1
  fi
  if ! jq "$@" "$STATE" >"$tmp"; then
    rm -f -- "$tmp"
    log "STATE ERROR: jq could not update $STATE"
    exec 201>&-
    return 1
  fi
  if ! mv -f -- "$tmp" "$STATE"; then
    rm -f -- "$tmp"
    log "STATE ERROR: could not replace $STATE"
    exec 201>&-
    return 1
  fi
  exec 201>&-
}

# ---- account selection -------------------------------------------------
pick_account() { # echoes the least-recently-used available account, or empty
  local now; now=$(now_iso)
  jq -r --arg now "$now" '
    [.accounts[]
      | select(.authUnavailable != true)
      | select(.limitedUntil == null or .limitedUntil < $now)]
    | sort_by(.lastSelectedAt // "") | .[0]
    | if . == null then empty else [.name, .home, .model, .reasoningEffort] | @tsv end' "$STATE"
}

mark_selected() { # $1=name
  write_state --arg n "$1" --arg now "$(now_iso)" \
    '(.accounts[] | select(.name==$n)).lastSelectedAt = $now'
}

mark_limited() { # $1=name $2=until-iso
  if write_state --arg n "$1" --arg u "$2" \
    '(.accounts[] | select(.name==$n)).limitedUntil = $u'; then
    log "account $1 rate-limited until $2"
  else
    return 1
  fi
}

mark_auth_unavailable() { # $1=name $2=reason
  local name="$1" reason="$2" marked_at
  marked_at=$(now_iso)
  if write_state --arg n "$name" --arg at "$marked_at" --arg reason "$reason" \
    '.accounts |= map(
      if .name == $n then
        .authUnavailable = true |
        .authUnavailableAt = $at |
        .authError = $reason |
        .limitedUntil = null
      else . end
    )'; then
    log "account $name marked authentication-unavailable; it will be skipped until re-enabled"
  else
    return 1
  fi
}

earliest_reset() {
  jq -r '[.accounts[].limitedUntil | select(.!=null)] | min // empty' "$STATE"
}

reset_all_limits() { # clear stale limitedUntil marks from a previous run
  write_state '(.accounts[].limitedUntil) = null'
}

parse_reset_minutes() { # $1=tasklog; echoes minutes if the CLI reported a reset, else empty
  local tail; tail=$(tail -n 30 "$1" 2>/dev/null)
  local h m ap target_epoch now_epoch

  # The real format Codex CLI actually sends (confirmed 2026-07-04 from
  # last-ratelimit-*.log snapshots): an absolute wall-clock time, e.g.
  # "...or try again at 6:27 AM." - NOT a relative duration. This must be
  # checked first since it's the one format we've actually observed in the
  # wild; the relative-duration patterns below are a speculative fallback
  # for a format Codex may or may not ever actually use.
  if [[ $tail =~ try\ again\ at\ ([0-9]{1,2}):([0-9]{2})[[:space:]]*([AaPp][Mm]) ]]; then
    h="${BASH_REMATCH[1]}"; m="${BASH_REMATCH[2]}"; ap="${BASH_REMATCH[3]}"
    now_epoch=$(date +%s)
    target_epoch=$(date -d "today $h:$m $ap" +%s 2>/dev/null)
    if [ -n "$target_epoch" ]; then
      # that clock time already passed today -> it means tomorrow
      [ "$target_epoch" -le "$now_epoch" ] && target_epoch=$(date -d "tomorrow $h:$m $ap" +%s 2>/dev/null)
      if [ -n "$target_epoch" ]; then
        echo $(( (target_epoch - now_epoch + 59) / 60 )); return   # round up
      fi
    fi
  fi

  # A DATE-qualified reset, e.g. "or try again at Sep 10th, 2026 9:25 PM."
  #
  # Observed live 2026-08-18: an exhausted account reported a reset three WEEKS out. The
  # time-only branch above cannot match this (it requires digits straight after "at "), so the
  # caller fell through to cooldownMinutesDefault and re-tried a dead account every 5 hours.
  # Checked before the time-only branch so a dated reset is never mistaken for a same-day one.
  if [[ $tail =~ try\ again\ at\ ([A-Za-z]{3,9})[[:space:]]+([0-9]{1,2})(st|nd|rd|th)?,?[[:space:]]+([0-9]{4})[[:space:]]+([0-9]{1,2}):([0-9]{2})[[:space:]]*([AaPp][Mm]) ]]; then
    local mon="${BASH_REMATCH[1]}" day="${BASH_REMATCH[2]}" yr="${BASH_REMATCH[4]}"
    local hh="${BASH_REMATCH[5]}" mi="${BASH_REMATCH[6]}" apm="${BASH_REMATCH[7]}"
    now_epoch=$(date +%s)
    target_epoch=$(date -d "$mon $day $yr $hh:$mi $apm" +%s 2>/dev/null)
    # Only accept a reset in the future; a stale/past date must fall through, not yield 0.
    if [ -n "$target_epoch" ] && [ "$target_epoch" -gt "$now_epoch" ]; then
      echo $(( (target_epoch - now_epoch + 59) / 60 )); return
    fi
  fi

  # "try again in 7h30m" / "in 7h 30m" / "in 7 hours 30 minutes" / "in 45 minutes"
  if [[ $tail =~ in[[:space:]]+([0-9]+)h[[:space:]]*([0-9]+)?m ]]; then
    h="${BASH_REMATCH[1]}"; m="${BASH_REMATCH[2]:-0}"
    echo $(( h * 60 + m )); return
  fi
  if [[ $tail =~ in[[:space:]]+([0-9]+)[[:space:]]+hours?([,[:space:]]+([0-9]+)[[:space:]]+minutes?)? ]]; then
    h="${BASH_REMATCH[1]}"; m="${BASH_REMATCH[3]:-0}"
    echo $(( h * 60 + m )); return
  fi
  if [[ $tail =~ in[[:space:]]+([0-9]+)[[:space:]]+minutes? ]]; then
    echo "${BASH_REMATCH[1]}"; return
  fi
}

# ---- task selection ----------------------------------------------------
# Review-only tasks are deliberately held outside the dispatcher contract. Their frontmatter may
# name a tier such as `claude-review-first` when the task itself says it must be reviewed and split
# before any Codex/Ollama worker sees it. Keep this guard here, rather than relying on filename
# conventions or an operator remembering to move the file by hand.
task_tier() {
  sed -n 's/^tier:[[:space:]]*\([^#[:space:]]*\).*$/\1/p' "$1" | head -1
}

is_review_only_task() {
  case "$(task_tier "$1")" in
    claude-review-first|review|human|manual|hold) return 0 ;;
    *) return 1 ;;
  esac
}

next_task() { # $1 = tier filter: "any" or "local"
  local f
  if [ "$1" = "local" ]; then
    while IFS= read -r -d '' f; do
      grep -q '^tier: *local' "$f" && ! is_review_only_task "$f" && { printf '%s\n' "$f"; return; }
    done < <(find "$D/queue" -maxdepth 1 -type f -name '*.md' -print0 2>/dev/null | sort -z)
    return
  fi
  # "any" (codex path): prefer non-local (harder) tasks first, so a Codex
  # account's quota isn't spent on Ollama-grade busywork while a codex-tier
  # task sits queued behind it. Only fall back to a local-tier task if that's
  # all that's left, so idle Codex capacity doesn't go to waste.
  while IFS= read -r -d '' f; do
    ! grep -q '^tier: *local' "$f" && ! is_review_only_task "$f" && { printf '%s\n' "$f"; return; }
  done < <(find "$D/queue" -maxdepth 1 -type f -name '*.md' -print0 2>/dev/null | sort -z)
  while IFS= read -r -d '' f; do
    ! is_review_only_task "$f" && { printf '%s\n' "$f"; return; }
  done < <(find "$D/queue" -maxdepth 1 -type f -name '*.md' -print0 2>/dev/null | sort -z)
}

move_task() { # $1=source $2=destination $3=reason
  if [ -e "$2" ]; then
    touch "$D/PAUSE"
    log "SAFETY PAUSE: destination already exists for $(basename "$1") ($3); refusing to overwrite $2"
    return 1
  fi
  if mv --no-clobber -- "$1" "$2" && [ ! -e "$1" ]; then
    return 0
  fi
  touch "$D/PAUSE"
  log "SAFETY PAUSE: could not move $(basename "$1") ($3); task remains at its source path"
  return 1
}

bump_attempts() { # $1=file; echoes new count
  local n
  n=$(grep -oP '^attempts: *\K[0-9]+' "$1" | head -1 || true)
  if grep -q '^attempts:' "$1"; then
    [ -n "$n" ] && n=$((n+1)) || n=1
    sed -i "0,/^attempts:.*/s//attempts: $n/" "$1"
  else
    n=1
    if grep -q '^---$' "$1"; then
      sed -i '0,/^---$/a attempts: 1' "$1"
    else
      sed -i '1i attempts: 1' "$1"
    fi
  fi
  echo "$n"
}

run_gates() (
  # The dispatcher keeps fd 200; gate children must not inherit the lock.
  exec 200>&-
  # Returns 0 only if the test suite passes. Lint is enforced when it can run,
  # but a broken toolchain (e.g. oxlint's native binding missing under WSL —
  # npm optional-dep bug #4828) must NOT masquerade as a code failure: that was
  # silently failing the gate for every task regardless of correctness. We
  # distinguish a lint *crash* (skip, warn) from real lint *violations* (fail).
  local lint_out lint_rc
  echo "--- gates @ $(now_iso) ---" >>"$GATES_LOG"
  log "gate: lint started"
  lint_out=$(timeout --signal=TERM --kill-after=60s "$GATE_TIMEOUT_SECS" \
    npm --prefix "$REPO/app" run lint 2>&1); lint_rc=$?
  echo "$lint_out" >>"$GATES_LOG"
  if [ $lint_rc -ne 0 ]; then
    if echo "$lint_out" | grep -qiE 'Cannot find native binding|binding-linux|@oxlint/binding|Cannot find module .*oxlint'; then
      echo "NOTE: lint toolchain unavailable in this environment (oxlint native binding) - lint SKIPPED, not a code failure. Fix in WSL: rm -rf app/node_modules/oxlint && npm --prefix app i oxlint" >>"$GATES_LOG"
      log "gate: lint skipped (native binding unavailable; see gates.log)"
    else
      echo "GATE FAIL: lint reported violations (see above)" >>"$GATES_LOG"
      log "gate: lint failed (see gates.log)"
      return 1
    fi
  else
    log "gate: lint passed"
  fi
  # Test AND build both gate. build was previously NOT run here, so a committed file that broke
  # tsc (e.g. an untracked orphan referencing missing exports) sailed past as "passing". The task
  # template lists build as required; enforce it.
  #
  # The full suite can intermittently hit a vitest forks-pool worker STARTUP flake
  # ("Failed to start forks worker" / "Timeout waiting for worker to respond") on
  # heavy jsdom dashboard-widget tests when the box is oversubscribed. That is an
  # infrastructure flake, NOT a code failure, and it was failing correct tasks
  # wholesale (~60% of a batch). vite.config.ts now caps fork concurrency to make
  # it rare; here we also retry the test gate a few times, but ONLY when the
  # failure carries that pool-infra signature. Real assertion failures still fail
  # fast (no retry), so this cannot mask a genuine regression.
  local test_attempt=1 test_max=3 test_rc mark this_out
  log "gate: tests started (full suite)"
  while : ; do
    mark=$(wc -l <"$GATES_LOG" 2>/dev/null || echo 0)
    timeout --signal=TERM --kill-after=60s "$GATE_TIMEOUT_SECS" \
      npm --prefix "$REPO/app" run test -- --run >>"$GATES_LOG" 2>&1; test_rc=$?
    [ $test_rc -eq 0 ] && break
    this_out=$(tail -n +$((mark + 1)) "$GATES_LOG")
    if echo "$this_out" | grep -qiE 'Failed to start forks worker|Timeout waiting for worker to respond|\[vitest-pool'; then
      if [ $test_attempt -lt $test_max ]; then
        echo "NOTE: test gate hit the vitest forks-worker startup flake (attempt $test_attempt/$test_max) - retrying; not a code failure" >>"$GATES_LOG"
        test_attempt=$((test_attempt + 1))
        continue
      fi
      echo "GATE FAIL: test gate still hitting the worker-startup flake after $test_max attempts (infra, not code)" >>"$GATES_LOG"
      log "gate: tests failed after worker-startup retries (see gates.log)"
      return 1
    fi
    echo "GATE FAIL: test suite reported real failures (not the worker flake)" >>"$GATES_LOG"
    log "gate: tests failed (see gates.log)"
    return 1
  done
  log "gate: tests passed"
  log "gate: build started"
  timeout --signal=TERM --kill-after=60s "$GATE_TIMEOUT_SECS" \
    npm --prefix "$REPO/app" run build >>"$GATES_LOG" 2>&1
  local build_rc=$?
  if [ "$build_rc" -ne 0 ]; then
    echo "GATE FAIL: build reported failures (exit $build_rc)" >>"$GATES_LOG"
    log "gate: build failed (exit $build_rc; see gates.log)"
    return "$build_rc"
  fi
  log "gate: build passed"
  log "gate: diff check started"
  if ! ( cd "$REPO" && git diff --check ) >>"$GATES_LOG" 2>&1; then
    echo "GATE FAIL: git diff --check reported whitespace errors" >>"$GATES_LOG"
    log "gate: diff check failed (see gates.log)"
    return 1
  fi
  log "gate: diff check passed"
)

# The commit SHA at HEAD (used to prove a task actually committed something).
head_rev() { ( cd "$REPO" && git rev-parse HEAD 2>/dev/null ); }

worktree_dirty() { # echoes git status --short output, empty if clean
  ( cd "$REPO" && git status --short )
}

clean_worktree() { # verify clean; never discard user changes implicitly
  local dirty
  dirty=$(worktree_dirty)
  if [ -n "$dirty" ]; then
    touch "$D/PAUSE"
    log "SAFETY PAUSE: refusing to reset a dirty worktree before a task; review these paths first: $(echo "$dirty" | tr '\n' ' ')"
    return 1
  fi
  return 0
}

# Pull the intended commit message out of a task file. The task template writes it as
# "Commit as `MSG`" / "Commit with message `MSG`" (backtick-wrapped). Empty if none found.
extract_commit_message() { # $1 = task file
  # Only the "## On success" section states the commit message. Scanning the whole file picked up
  # backticked prose near the word "commit" (a path, a hash, a function name) - task 516 landed as
  # "done/". Without an On-success message the caller falls back to "dispatcher: complete <task>".
  awk '/^## On success/ { on=1; next } on && /^## / { exit } on' "$1" \
    | grep -iE 'commit .*`' | grep -oP '`\K[^`]+' | head -1
}

task_commit_paths() { # $1 = task file; emits repo-relative paths from frontmatter
  awk '
    /^commit_paths:[[:space:]]*$/ { in_paths=1; next }
    in_paths && /^  - / { sub(/^  - /, ""); sub(/\r$/, ""); print; next }
    in_paths && /^[^[:space:]]/ { exit }
  ' "$1"
}

# Commit the current (dirty) worktree ON BEHALF of the agent. Codex's unattended workspace-write
# sandbox makes
# .git read-only, so the agent does the work + passes gates but physically cannot `git commit`
# (fails with "index.lock: Read-only file system"). The dispatcher runs OUTSIDE that sandbox, so it
# lands only the task-declared paths here using the task's own commit message. Returns non-zero
# if the task has no commit path declaration or nothing was committed.
commit_on_behalf() { # $1 = task file
  local base msg path commit_rc
  local -a paths=()
  base=$(basename "$1" .md)
  msg=$(extract_commit_message "$1")
  [ -z "$msg" ] && msg="dispatcher: complete $base"
  mapfile -t paths < <(task_commit_paths "$1")
  if [ "${#paths[@]}" -eq 0 ]; then
    log "COMMIT ERROR: $base has no commit_paths frontmatter; refusing broad staging"
    return 1
  fi
  ( exec 200>&-
    cd "$REPO" &&
    for path in "${paths[@]}"; do
      case "$path" in
        ''|/*|../*|*/../*|.|./*|.git|.git/*|*/.git|*/.git/*|*'*'*|*'?'*|*'['*)
          echo "invalid commit path in $base: $path" >&2
          exit 2
          ;;
      esac
    done
    unexpected=0
    while IFS= read -r changed_path; do
      [ -z "$changed_path" ] && continue
      declared=false
      for path in "${paths[@]}"; do
        if [ "$changed_path" = "$path" ]; then
          declared=true
          break
        fi
      done
      if [ "$declared" = false ]; then
        echo "undeclared worktree change in $base: $changed_path" >&2
        unexpected=1
      fi
    done < <({ git diff --name-only; git diff --cached --name-only; git ls-files --others --exclude-standard; } | sort -u)
    if [ "$unexpected" -ne 0 ]; then
      exit 3
    fi
    timeout --signal=TERM --kill-after=60s "$GIT_TIMEOUT_SECS" git add -u -- "${paths[@]}" &&
    timeout --signal=TERM --kill-after=60s "$GIT_TIMEOUT_SECS" git add -A -- "${paths[@]}" &&
    if git diff --cached --quiet; then
      echo "no staged changes for declared commit paths" >&2
      exit 2
    fi
    timeout --signal=TERM --kill-after=60s "$GIT_TIMEOUT_SECS" git commit \
      -m "$msg" \
      -m "Committed by the dispatcher on behalf of the agent (sandbox makes .git read-only). Task: $base." &&
    if [ -n "$(git status --short)" ]; then
      echo "undeclared changes remain after commit for $base; refusing to mark the task done" >&2
      exit 3
    fi
  ) >>"$GATES_LOG" 2>&1
  commit_rc=$?
  if [ "$commit_rc" -eq 3 ]; then
    touch "$D/PAUSE"
    log "SAFETY PAUSE: commit-on-behalf found undeclared worktree changes for $base; task was not marked done"
  fi
  return "$commit_rc"
}

# ---- worker invocation -------------------------------------------------
# Live activity streams to the console AND $D/current-task.log (+ dispatch.log).
run_codex() { # $1=home $2=model $3=effort $4=taskfile ; returns 0 ok, 42 rate-limited, 43 auth-unavailable, 1 other failure
  local rc tasklog="$D/current-task.log"
  : > "$tasklog"
  ( set -o pipefail
    exec 200>&-
    cd "$REPO" && cat "$4" | timeout --signal=TERM --kill-after=60s "$WORKER_TIMEOUT_SECS" \
      env CODEX_HOME="${1/#\~/$HOME}" "$CODEX_BIN" exec --approve-for-me \
      -m "$2" -c "model_reasoning_effort=\"$3\"" \
      --cd "$REPO" -- - 2>&1 |
      timeout --signal=TERM --kill-after=60s "$WORKER_TIMEOUT_SECS" tee -a "$tasklog" )
  rc=$?
  if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ]; then
    echo "dispatcher timeout: Codex worker exceeded ${WORKER_TIMEOUT_SECS}s" >>"$tasklog"
    return "$rc"
  fi
  # Authentication is an exit-time CLI condition, not arbitrary transcript content. Agents inspect
  # this script and can quote the detector's own literals; scanning a successful full transcript
  # therefore requeued completed work and disabled a healthy account on 2026-08-26.
  if has_terminal_auth_error "$rc" "$tasklog"; then
    cp "$tasklog" "$D/last-auth-error.log" 2>/dev/null
    return 43
  fi
  # Only trust rate-limit phrases in the tail of the transcript (the CLI's own
  # exit-time error banner), not anywhere in the model's reasoning/output.
  # Scanning the whole transcript caused a false positive on 2026-07-04: both
  # accounts flipped to "limited" within 5 seconds of each other while real
  # usage remained, almost certainly because a benign mention of one of these
  # words (e.g. in reasoning text or a loaded skill doc) tripped the old
  # anywhere-in-file match. Always snapshot the transcript when this fires so
  # a false positive can be diagnosed instead of silently overwritten by the
  # next task's log.
  if tail -n 20 "$tasklog" | grep -qiE '429|rate.?limit|usage limit|too many requests|you.?ve (hit|reached) your (usage|rate) limit'; then
    cp "$tasklog" "$D/last-ratelimit-$(basename "$4" .md).log" 2>/dev/null
    return 42
  fi
  return $rc
}

run_ollama() { # $1=taskfile
  local model rc; model=$(jqs '.ollama.model')
  local tasklog="$D/current-task.log"
  : > "$tasklog"
  ( set -o pipefail
    exec 200>&-
    cd "$REPO" && timeout --signal=TERM --kill-after=60s "$WORKER_TIMEOUT_SECS" \
      python3 "$D/ollama-agent.py" --repo "$REPO" --task "$1" --model "$model" 2>&1 |
      timeout --signal=TERM --kill-after=60s "$WORKER_TIMEOUT_SECS" tee -a "$tasklog" )
  rc=$?
  return $rc
}

finish_task() { # $1=file $2=done|failed $3=note
  local base; base=$(basename "$1")
  if ! printf '\n---\n%s | %s\n' "$(now_iso)" "$3" >> "$1"; then
    touch "$D/PAUSE"
    log "SAFETY PAUSE: could not append completion note to $base; task remains in active/"
    return 1
  fi
  if ! move_task "$1" "$D/$2/$base" "active -> $2"; then
    return 1
  fi
  log "task $base -> $2 ($3)"
  [ "$2" = done ] && push_to_origin
  return 0
}

# Push landed commits to GitHub after each completed task. The repo is private and WSL git has no
# credentials, so the push goes through Windows git (git.exe via WSL interop), which uses the same
# Git Credential Manager login as a manual push. Rules: scan the unpushed range for secrets and
# private files first (a hit pauses the dispatcher instead of pushing); never force; if GitHub has
# commits we lack, log the rejection and keep the commits local rather than merging unattended.
# A failed push never fails the task: the work is already committed locally.
PUSH_REMOTE="${PUSH_REMOTE:-origin}"
PUSH_REFSPEC="${PUSH_REFSPEC:-master:main}"
WIN_GIT="${WIN_GIT:-/mnt/c/Program Files/Git/cmd/git.exe}"
push_to_origin() {
  [ "${DISPATCH_PUSH:-1}" = 1 ] || return 0
  if [ ! -x "$WIN_GIT" ]; then
    log "push skipped: Windows git not found at $WIN_GIT"
    return 0
  fi
  local winrepo range ahead leaked secret out
  winrepo=$(wslpath -w "$REPO")
  timeout --signal=TERM --kill-after=30s 120s "$WIN_GIT" -C "$winrepo" fetch -q "$PUSH_REMOTE" \
    || { log "push skipped: could not fetch $PUSH_REMOTE"; return 0; }
  range="$PUSH_REMOTE/${PUSH_REFSPEC#*:}..${PUSH_REFSPEC%%:*}"
  ahead=$(cd "$REPO" && git rev-list --count "$range" 2>/dev/null || echo 0)
  [ "$ahead" -gt 0 ] || return 0
  leaked=$(cd "$REPO" && git log "$range" --format= --name-only | sort -u | grep -iE \
    '(^|/)\.env($|\.)|\.pem$|\.key$|(^|/)secrets?\.|(^|/)credentials?\.|node_modules/|(^|/)\.?venv/|\.(db|sqlite3?)$|\.log$|(^|/)logs/|WorkoutExport\.csv$|(^|/)\.agents/|(^|/)CLAUDE\.md$')
  secret=$(cd "$REPO" && git log "$range" -p | grep -cE \
    'sk-(ant-|proj-)?[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY')
  if [ -n "$leaked" ] || [ "${secret:-0}" -gt 0 ]; then
    touch "$D/PAUSE"
    log "SAFETY PAUSE: not pushing $ahead commit(s): the range $range adds private paths ($(echo "$leaked" | tr '\n' ' ')) or $secret secret-looking line(s). Remove them from history before pushing."
    return 0
  fi
  if out=$(timeout --signal=TERM --kill-after=30s 180s "$WIN_GIT" -C "$winrepo" push "$PUSH_REMOTE" "$PUSH_REFSPEC" 2>&1); then
    log "pushed $ahead commit(s) to $PUSH_REMOTE ${PUSH_REFSPEC#*:}"
  else
    log "push failed (commits kept locally, no force, no auto-merge): $(echo "$out" | tail -2 | tr '\n' ' ')"
  fi
  return 0
}

recover_orphaned_active() {
  # A task left sitting in active/ means the last run stopped ungracefully
  # (closed terminal, crash) mid-task rather than between tasks. Put it back
  # in queue/ under its original filename so it resumes in its original
  # position — the numeric prefix is what next_task() sorts on, so this is
  # "continue where it left off" rather than going to the back of the line.
  local f base recovered=false
  for f in "$D"/active/*.md; do
    [ -e "$f" ] || continue
    base=$(basename "$f")
    if move_task "$f" "$D/queue/$base" "recover active -> queue"; then
      log "recovered orphaned task from active/ (ungraceful stop last run): $base -> requeued in original position"
      recovered=true
    fi
  done
  if [ "$recovered" = true ]; then
    local dirty; dirty=$(cd "$REPO" && git status --short 2>/dev/null)
    if [ -n "$dirty" ]; then
      touch "$D/PAUSE"
      log "SAFETY PAUSE: recovered orphaned task(s) AND the worktree has uncommitted changes — this may be real in-progress work from the interrupted task. Review with 'git status --short' / 'git diff', commit or intentionally discard, then 'admin.sh resume'."
    fi
  fi
}

# ---- main loop ---------------------------------------------------------
log "dispatcher started (repo: $REPO; codex: $CODEX_BIN)"
prior_limits=$(jq -c '[.accounts[].limitedUntil]' "$STATE" 2>/dev/null || echo unknown)
if reset_all_limits; then
  log "account rate-limit marks cleared for this run (were: $prior_limits) — each account gets a fresh attempt; a real limit will re-mark itself within seconds"
else
  touch "$D/PAUSE"
  log "SAFETY PAUSE: could not reset account rate-limit state; review $STATE before resuming"
fi
auth_unavailable=$(jq -r '[.accounts[] | select(.authUnavailable == true) | .name] | join(", ")' "$STATE" 2>/dev/null || true)
[ -z "$auth_unavailable" ] || log "authentication-unavailable account(s) skipped: $auth_unavailable — run admin.sh auth-ready a|b after re-login"
recover_orphaned_active

# Circuit breaker for a systemically broken gate. Each task touches a different file, so one task
# CAN break the shared test/build gate with its own bad test — but the next task, on a different
# file, would then pass. Repeated gate failures across consecutive, unrelated tasks therefore mean
# main itself is red, and every further task is doomed before it starts.
# History: on 2026-07-29 a content commit removed an image from the dataset without deleting the
# now-orphaned file or updating the asset-count assertion. The shared gate went red and the next
# TEN tasks failed back-to-back over ~2.5 hours of gpt-5.6 max-effort budget, each doing correct
# work that was thrown away. Stop after GATE_FAIL_MAX instead of burning the queue.
GATE_FAIL_STREAK=0
GATE_FAIL_MAX=3

while true; do
  if [ -f "$D/PAUSE" ]; then log "paused (rm .agents/dispatch/PAUSE to resume); sleeping 60s"; sleep_slice 60; continue; fi
  acct=$(pick_account)
  if [ -n "$acct" ]; then
    name=$(cut -f1 <<<"$acct"); home=$(cut -f2 <<<"$acct")
    model=$(cut -f3 <<<"$acct"); effort=$(cut -f4 <<<"$acct")
    task=$(next_task any)
    if [ -z "$task" ]; then
      sleep_for=$(( POLL_SECS < SLEEP_SLICE_SECS ? POLL_SECS : SLEEP_SLICE_SECS ))
      log "queue empty; sleeping ${sleep_for}s"
      sleep_slice "$POLL_SECS"
      continue
    fi
    base=$(basename "$task"); active="$D/active/$base"
    if ! move_task "$task" "$active" "queue -> active"; then
      continue
    fi
    if ! mark_selected "$name"; then
      touch "$D/PAUSE"
      move_task "$active" "$D/queue/$base" "requeue after account-selection state failure"
      log "SAFETY PAUSE: could not record account selection for $name; task requeued if possible"
      continue
    fi
    log "[$name] starting $base ($model, effort=$effort)"
    if ! clean_worktree; then
      touch "$D/PAUSE"
      if move_task "$active" "$D/queue/$base" "requeue after clean_worktree failure"; then
        log "SAFETY PAUSE: clean_worktree failed before $base; task requeued; see gates.log"
      else
        log "SAFETY PAUSE: clean_worktree failed before $base and requeue failed; task remains in active/; see gates.log"
      fi
      continue
    fi
    head_before=$(head_rev)
    run_codex "$home" "$model" "$effort" "$active"; rc=$?
    if [ $rc -eq 43 ]; then
      if ! move_task "$active" "$D/queue/$base" "requeue after authentication error"; then
        continue
      fi
      if mark_auth_unavailable "$name" "Codex authentication rejected (401/token revoked)"; then
        log "AUTH ERROR on $name — token revoked/expired; task requeued and remaining accounts continue. Run: CODEX_HOME=${home} codex login  then: admin.sh auth-ready ${name#codex-} and admin.sh resume"
      else
        touch "$D/PAUSE"
        log "SAFETY PAUSE: could not record authentication state for $name; task requeued if possible"
      fi
      continue
    fi
    if [ $rc -eq 42 ]; then
      mins=$(parse_reset_minutes "$D/current-task.log")
      if [ -n "$mins" ]; then
        log "$name reported an explicit reset window: ${mins}m"
      else
        mins=$(jqs '.cooldownMinutesDefault')
        log "$name gave no parseable reset window; using cooldownMinutesDefault (${mins}m)"
      fi
      if ! mark_limited "$name" "$(date -u -d "+${mins} minutes" +%Y-%m-%dT%H:%M:%SZ)"; then
        touch "$D/PAUSE"
        move_task "$active" "$D/queue/$base" "requeue after rate-limit state failure"
        log "SAFETY PAUSE: could not record rate-limit state for $name; task requeued if possible"
        continue
      fi
      move_task "$active" "$D/queue/$base" "requeue after rate limit"   # requeue untouched
      continue
    fi
    if [ $rc -eq 0 ] && run_gates; then
      GATE_FAIL_STREAK=0
      dirty=$(worktree_dirty)
      head_after=$(head_rev)
      if [ -n "$dirty" ]; then
        # Gates passed and the agent produced changes but could not commit them itself: Codex's
        # unattended workspace-write sandbox makes .git read-only, so its own `git commit` fails. The dispatcher
        # runs outside that sandbox, so we land the diff on the agent's behalf using the task's own
        # commit message. This is what actually lets tasks complete; without it every task loops
        # forever (work done, never committed, wiped by the next clean_worktree).
        log "task $base passed gates with a dirty worktree (agent can't write .git) - committing on its behalf"
        if commit_on_behalf "$active"; then
          head_after=$(head_rev)
          finish_task "$active" done "completed by $name, committed on behalf @ ${head_after:0:9}"
        else
          log "task $base: commit-on-behalf FAILED (nothing staged or git error) - see gates.log"
          n=$(bump_attempts "$active")
          if [ "$n" -ge 2 ]; then cp "$D/current-task.log" "$D/failed/$base.log" 2>/dev/null; finish_task "$active" failed "commit-on-behalf failed x$n (log: failed/$base.log)"
           else move_task "$active" "$D/queue/$base" "requeue after commit-on-behalf failure"; log "task $base requeued (commit-on-behalf failed, attempt $n)"; fi
        fi
      elif [ "$head_after" = "$head_before" ]; then
        # Clean worktree AND HEAD never moved => the task committed NOTHING (or
        # its commit was wiped before we got here). This is the failure mode
        # that let ~20 "done" tasks evaporate on 2026-07-04: a clean tree at the
        # old HEAD looked identical to success. Never mark this done.
        log "task $base passed gates but produced NO new commit (HEAD still $head_before) - NOT marking done"
        n=$(bump_attempts "$active")
        if [ "$n" -ge 2 ]; then cp "$D/current-task.log" "$D/failed/$base.log" 2>/dev/null; finish_task "$active" failed "no new commit produced x$n (log: failed/$base.log)"
           else move_task "$active" "$D/queue/$base" "requeue after no-commit result"; log "task $base requeued - needs a real commit (attempt $n)"; fi
      else
        finish_task "$active" done "completed by $name @ ${head_after:0:9}"
      fi
    else
      # rc==0 means codex finished fine and it was the shared gate that failed — the signal the
      # circuit breaker cares about. A non-zero rc is this task's own failure and must not count.
      if [ $rc -eq 0 ]; then GATE_FAIL_STREAK=$((GATE_FAIL_STREAK + 1)); fi
      n=$(bump_attempts "$active")
      if [ "$n" -ge 2 ]; then cp "$D/current-task.log" "$D/failed/$base.log" 2>/dev/null; finish_task "$active" failed "failed x$n (log: failed/$base.log)"
       else move_task "$active" "$D/queue/$base" "requeue after task failure"; log "task $base failed (attempt $n); requeued"; fi
      if [ "$GATE_FAIL_STREAK" -ge "$GATE_FAIL_MAX" ]; then
        touch "$D/PAUSE"
        log "CIRCUIT BREAKER: $GATE_FAIL_STREAK consecutive gate failures across unrelated tasks — main is almost certainly red, not these tasks. Paused so the rest of the queue is not burned on a doomed gate. Diagnose with: tail -60 .agents/dispatch/gates.log — fix main, requeue anything in failed/ that failed for this reason, then rm PAUSE."
        GATE_FAIL_STREAK=0
      fi
    fi
  else
    # No usable Codex account -> try a local-tier task on Ollama.
    ollama_up=false
    for _try in 1 2; do
      probe_err=$(curl -4 -sS --max-time 10 http://127.0.0.1:11434/api/tags -o /dev/null 2>&1); probe_rc=$?
      if [ $probe_rc -eq 0 ]; then ollama_up=true; break; fi
      log "ollama probe attempt $_try failed (curl rc=$probe_rc): $probe_err"
      sleep_slice 3
    done
    if [ "$(jqs '.ollama.enabled')" = "true" ] && [ "$ollama_up" = "true" ] && task=$(next_task local) && [ -n "${task:-}" ]; then
      base=$(basename "$task"); active="$D/active/$base"
      if ! move_task "$task" "$active" "queue -> active (ollama)"; then
        continue
      fi
      log "[ollama] starting $base"
      if ! clean_worktree; then
        touch "$D/PAUSE"
        if move_task "$active" "$D/queue/$base" "requeue after clean_worktree failure (ollama)"; then
          log "SAFETY PAUSE: clean_worktree failed before $base; task requeued; see gates.log"
        else
          log "SAFETY PAUSE: clean_worktree failed before $base and requeue failed; task remains in active/; see gates.log"
        fi
        continue
      fi
      head_before=$(head_rev)
      if run_ollama "$active" && run_gates; then
        dirty=$(worktree_dirty)
        head_after=$(head_rev)
        if [ -n "$dirty" ]; then
          log "task $base passed gates with a dirty worktree (agent can't write .git) - committing on its behalf"
          if commit_on_behalf "$active"; then
            head_after=$(head_rev)
            finish_task "$active" done "completed by ollama, committed on behalf @ ${head_after:0:9}"
          else
            log "task $base: commit-on-behalf FAILED (nothing staged or git error) - see gates.log"
            n=$(bump_attempts "$active")
            if [ "$n" -ge 2 ]; then cp "$D/current-task.log" "$D/failed/$base.log" 2>/dev/null; finish_task "$active" failed "commit-on-behalf failed x$n (ollama; log: failed/$base.log)"
             else move_task "$active" "$D/queue/$base" "requeue after commit-on-behalf failure (ollama)"; log "task $base requeued (commit-on-behalf failed, attempt $n)"; fi
          fi
        elif [ "$head_after" = "$head_before" ]; then
          log "task $base passed gates but produced NO new commit (HEAD still $head_before) - NOT marking done"
          n=$(bump_attempts "$active")
          if [ "$n" -ge 2 ]; then cp "$D/current-task.log" "$D/failed/$base.log" 2>/dev/null; finish_task "$active" failed "no new commit produced x$n (ollama; log: failed/$base.log)"
           else move_task "$active" "$D/queue/$base" "requeue after no-commit result (ollama)"; log "task $base requeued - needs a real commit (attempt $n)"; fi
        else
          finish_task "$active" done "completed by ollama @ ${head_after:0:9}"
        fi
      else
        n=$(bump_attempts "$active")
        if [ "$n" -ge 2 ]; then cp "$D/current-task.log" "$D/failed/$base.log" 2>/dev/null; finish_task "$active" failed "failed x$n (ollama; log: failed/$base.log)"
        else move_task "$active" "$D/queue/$base" "requeue after Ollama failure"; fi
      fi
    else
      reset=$(earliest_reset)
      secs=$(( $(date -d "${reset:-+30 minutes}" +%s) + 90 - $(date +%s) )); [ $secs -lt 90 ] && secs=90
      [ "$ollama_up" = "false" ] && log "NOTE: Ollama server not reachable at localhost:11434 — local tasks on hold"
      sleep_for=$(( secs < SLEEP_SLICE_SECS ? secs : SLEEP_SLICE_SECS ))
      log "all Codex accounts unavailable or limited, no runnable local tasks; sleeping ${sleep_for}s; rechecking state (target ${reset:-fallback} + 90s buffer)"
      sleep_slice "$secs"
    fi
  fi
done
