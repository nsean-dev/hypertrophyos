#!/usr/bin/env bash
# Dispatcher admin controls. Run inside WSL from repo root:
#   bash .agents/dispatch/admin.sh <command>
# Commands:
#   status            account limits/observed usage + worker + queue/active/done/failed counts
#   refresh-usage     read current Codex rate-limit snapshots into accounts.json
#   header            fixed-line-count compact status (used by admin-watch.sh's sticky header)
#   watch             live admin view (follows dispatch.log - decisions only, no codex firehose)
#   close             safe-close helper: pauses, waits for the current task to finish, tells
#                     you when it's actually safe to close the window (see README)
#   free a|b|all      clear an account's rate-limit mark (use after a known reset)
#   auth-ready a|b|all clear an account's sticky auth-unavailable mark after login
#   limit a|b [mins]  manually mark an account limited (default 60 min)
#   pause / resume    pause dispatcher after current task / resume
#   queue             list queued/active/failed tasks
set -u
D="$(cd "$(dirname "$0")" && pwd)"
S="$D/accounts.json"
STATE_LOCK="$D/accounts.state.lock"
DISPATCH_LOG="$D/dispatch.log"
# Keep this in sync with dispatch.sh; the flock, not the recoverable PID file,
# is the authoritative single-instance/liveness signal.
DISPATCH_LOCK="/tmp/hypertrophyos-dispatch.lock"

# ---- colors (auto-disable when not a real terminal) --------------------
if [ -t 1 ]; then
  C_DIM=$'\033[2m';    C_RESET=$'\033[0m'
  C_GREEN=$'\033[32m'; C_RED=$'\033[31m'; C_YELLOW=$'\033[33m'
  C_CYAN=$'\033[36m';  C_BOLD=$'\033[1m'; C_MAG=$'\033[35m'
else
  C_DIM=""; C_RESET=""; C_GREEN=""; C_RED=""; C_YELLOW=""; C_CYAN=""; C_BOLD=""; C_MAG=""
fi

hr() { # $1 = optional width
  local w="${1:-56}"
  printf '%s' "$C_DIM"; printf '%*s' "$w" '' | tr ' ' '-'; printf '%s\n' "$C_RESET"
}
heading() { printf '\n%s%s%s\n' "$C_BOLD$C_CYAN" "$1" "$C_RESET"; }

set_limit() { # $1=name $2=until(or null)
  local tmp
  exec 201>"$STATE_LOCK"
  if ! flock -w 10 -x 201; then
    echo "ERROR: timed out waiting for the accounts state lock" >&2
    exec 201>&-
    return 1
  fi
  tmp=$(mktemp "$D/.accounts.json.XXXXXX") || { echo "ERROR: could not create a temporary accounts.json" >&2; exec 201>&-; return 1; }
  if [ "$2" = "null" ]; then
    if ! jq --arg n "$1" '(.accounts[] | select(.name==$n)).limitedUntil = null' "$S" > "$tmp"; then
      rm -f -- "$tmp"; echo "ERROR: could not update $S" >&2; exec 201>&-; return 1
    fi
  else
    if ! jq --arg n "$1" --arg u "$2" '(.accounts[] | select(.name==$n)).limitedUntil = $u' "$S" > "$tmp"; then
      rm -f -- "$tmp"; echo "ERROR: could not update $S" >&2; exec 201>&-; return 1
    fi
  fi
  if ! mv -f -- "$tmp" "$S"; then
    rm -f -- "$tmp"; echo "ERROR: could not replace $S" >&2; exec 201>&-; return 1
  fi
  exec 201>&-
}

set_auth_ready() { # $1=name; clear the sticky auth-unavailable marker after a successful login
  local tmp
  exec 201>"$STATE_LOCK"
  if ! flock -w 10 -x 201; then
    echo "ERROR: timed out waiting for the accounts state lock" >&2
    exec 201>&-
    return 1
  fi
  tmp=$(mktemp "$D/.accounts.json.XXXXXX") || {
    echo "ERROR: could not create a temporary accounts.json" >&2
    exec 201>&-
    return 1
  }
  if ! jq --arg n "$1" '
    .accounts |= map(
      if .name == $n then
        .limitedUntil = null |
        del(.authUnavailable, .authUnavailableAt, .authError)
      else . end
    )' "$S" > "$tmp"; then
    rm -f -- "$tmp"
    echo "ERROR: could not update $S" >&2
    exec 201>&-
    return 1
  fi
  if ! mv -f -- "$tmp" "$S"; then
    rm -f -- "$tmp"
    echo "ERROR: could not replace $S" >&2
    exec 201>&-
    return 1
  fi
  exec 201>&-
}

name_of() { case "$1" in a) echo codex-a;; b) echo codex-b;; *) echo "$1";; esac; }

# secs-from-now -> "2h14m" / "37m" / "now" / "" (past or null)
human_delta() { # $1 = ISO timestamp or empty/null
  local ts="$1"
  [ -z "$ts" ] || [ "$ts" = "null" ] && { echo ""; return; }
  local now target diff
  now=$(date -u +%s)
  target=$(date -u -d "$ts" +%s 2>/dev/null) || { echo ""; return; }
  diff=$(( target - now ))
  if [ "$diff" -le 0 ]; then echo "now"; return; fi
  local h=$(( diff / 3600 )) m=$(( (diff % 3600) / 60 ))
  if [ "$h" -gt 0 ]; then echo "${h}h${m}m"; else echo "${m}m"; fi
}

usage_window_label() { # $1 = duration in minutes
  case "$1" in
    300) echo "5h" ;;
    1440) echo "daily" ;;
    10080) echo "weekly" ;;
    43200) echo "30d" ;;
    *) echo "${1}m" ;;
  esac
}

format_usage_window() { # $1 = one cached usage window JSON
  local window="$1" duration label remaining delta reset
  [ "$window" != "null" ] || { echo ""; return; }
  duration=$(jq -r '.windowDurationMins // empty' <<<"$window")
  remaining=$(jq -r '.remainingPercent // empty' <<<"$window")
  [ -n "$remaining" ] || { echo ""; return; }
  label=$(usage_window_label "${duration:-?}")
  reset=$(jq -r '.resetsAt // empty' <<<"$window")
  delta=$(human_delta "$reset")
  if [ -n "$delta" ]; then
    echo "${remaining}% left ${label}, reset ${delta}"
  else
    echo "${remaining}% left ${label}"
  fi
}

usage_summary() { # $1 = account name; compact human-readable cached quota
  local name="$1" status plan checked age primary secondary first second stale=""
  status=$(jq -r --arg n "$name" '.accounts[] | select(.name==$n) | (.usage.status // "unavailable")' "$S")
  if [ "$status" = "unavailable" ]; then
    echo "unavailable (run admin.sh refresh-usage)"
    return
  fi
  plan=$(jq -r --arg n "$name" '.accounts[] | select(.name==$n) | (.usage.planType // "plan?")' "$S")
  checked=$(jq -r --arg n "$name" '.accounts[] | select(.name==$n) | (.usage.fetchedAt // .usage.checkedAt // empty)' "$S")
  age=$(human_age "$(printf '%s' "$checked" | sed 's/Z$/ UTC/' | sed 's/T/ /')")
  [ "$status" = "stale" ] && stale=" stale"
  primary=$(jq -c --arg n "$name" '.accounts[] | select(.name==$n) | (.usage.primary // null)' "$S")
  secondary=$(jq -c --arg n "$name" '.accounts[] | select(.name==$n) | (.usage.secondary // null)' "$S")
  first=$(format_usage_window "$primary")
  second=$(format_usage_window "$secondary")
  [ -n "$first" ] || first="$second"
  [ -n "$first" ] || first="no window reported"
  [ -n "$second" ] && [ "$second" != "$first" ] && first="$first; $second"
  echo "$first | $plan | checked ${age:-?} ago${stale}"
}

usage_header_summary() { # $1 = account name; shorter form for the fixed header
  local name="$1" status primary secondary first second
  status=$(jq -r --arg n "$name" '.accounts[] | select(.name==$n) | (.usage.status // "unavailable")' "$S")
  [ "$status" != "unavailable" ] || { echo "unavailable"; return; }
  primary=$(jq -c --arg n "$name" '.accounts[] | select(.name==$n) | (.usage.primary // null)' "$S")
  secondary=$(jq -c --arg n "$name" '.accounts[] | select(.name==$n) | (.usage.secondary // null)' "$S")
  first=$(format_usage_window "$primary")
  second=$(format_usage_window "$secondary")
  [ -n "$first" ] || first="$second"
  [ -n "$first" ] || first="no window"
  [ -n "$second" ] && [ "$second" != "$first" ] && first="$first; $second"
  [ "$status" = "stale" ] && first="$first (stale)"
  echo "$first"
}

bar() { # $1=done $2=total -> a compact progress bar, 20 chars wide, plain ASCII
  local d="$1" total="$2" width=20 filled empty
  if [ "$total" -le 0 ]; then printf '%*s' "$width" '' | tr ' ' '.'; return; fi
  filled=$(( d * width / total )); [ "$filled" -gt "$width" ] && filled="$width"
  empty=$(( width - filled ))
  printf '%s' "$C_GREEN"; printf '%*s' "$filled" '' | tr ' ' '#'
  printf '%s' "$C_DIM";   printf '%*s' "$empty" '' | tr ' ' '.'
  printf '%s' "$C_RESET"
}

task_counts() { # sets Q A DN FL TOTAL globals
  Q=$(ls "$D/queue"/*.md 2>/dev/null | wc -l)
  A=$(ls "$D/active"/*.md 2>/dev/null | wc -l)
  DN=$(ls "$D/done"/*.md 2>/dev/null | wc -l)
  FL=$(ls "$D/failed"/*.md 2>/dev/null | wc -l)
  TOTAL=$(( Q + A + DN + FL ))
}

dispatcher_runtime_state() {
  local pause_requested=0 lock_rc
  [ -f "$D/PAUSE" ] && pause_requested=1

  if [ ! -e "$DISPATCH_LOCK" ]; then
    [ "$pause_requested" -eq 1 ] && printf 'paused-stopped\n' || printf 'stopped\n'
    return
  fi
  if ! command -v flock >/dev/null 2>&1; then
    printf 'unknown\n'
    return
  fi

  flock -n "$DISPATCH_LOCK" true >/dev/null 2>&1
  lock_rc=$?
  case "$lock_rc" in
    0) [ "$pause_requested" -eq 1 ] && printf 'paused-stopped\n' || printf 'stopped\n' ;;
    1) [ "$pause_requested" -eq 1 ] && printf 'paused\n' || printf 'running\n' ;;
    *) printf 'unknown\n' ;;
  esac
}

dispatcher_state_line() {
  local view="$1" state label color detail
  state="$(dispatcher_runtime_state)"
  case "$state" in
    running)
      label="RUNNING"; color="$C_GREEN"
      if [ "$view" = "status" ]; then
        detail="loop alive; X-close is safe; active work recovers on restart"
      else
        detail="loop alive; X-close safe"
      fi
      ;;
    paused)
      label="PAUSED"; color="$C_YELLOW"
      if [ "$view" = "status" ]; then
        detail="loop alive; remove .agents/dispatch/PAUSE or run 'admin.sh resume'"
      else
        detail="loop alive; resume is deliberate"
      fi
      ;;
    paused-stopped)
      label="PAUSED / STOPPED"; color="$C_YELLOW"
      detail="PAUSE marker remains, but no dispatcher loop is running"
      ;;
    stopped)
      label="STOPPED"; color="$C_RED"
      detail="queue will not advance; start the Live Work tab"
      ;;
    *)
      label="UNKNOWN"; color="$C_YELLOW"
      detail="could not verify the dispatcher lock"
      ;;
  esac

  if [ "$view" = "status" ]; then
    printf '\n  state: %s%s%s | %s\n' "$color" "$label" "$C_RESET" "$detail"
  else
    printf 'state: %s%s%s | %s\n' "$color" "$label" "$C_RESET" "$detail"
  fi
}

# The Codex CLI does not expose a numeric remaining-quota value to this
# dispatcher. These helpers surface the observable signals we do have without
# pretending that a task count is a token/quota measurement.
session_task_count() {
  local account="$1"
  [ -f "$DISPATCH_LOG" ] || { echo 0; return; }
  awk -v needle="[$account] starting " '
    /dispatcher started/ { count=0 }
    index($0, needle) > 0 { count++ }
    END { print count + 0 }
  ' "$DISPATCH_LOG"
}

last_account_start() {
  local account="$1"
  [ -f "$DISPATCH_LOG" ] || return 0
  awk -v needle="[$account] starting " '
    /dispatcher started/ { latest="" }
    index($0, needle) > 0 { latest=$0 }
    END { if (latest != "") print latest }
  ' "$DISPATCH_LOG"
}

last_worker_start_for_task() {
  local task="$1"
  [ -f "$DISPATCH_LOG" ] || return 0
  awk -v needle="] starting $task " '
    /dispatcher started/ { latest="" }
    index($0, needle) > 0 { latest=$0 }
    END { if (latest != "") print latest }
  ' "$DISPATCH_LOG"
}

worker_from_start_line() {
  local line="$1" worker
  worker=$(printf '%s\n' "$line" | sed -n 's/.*\[\([^]]*\)\] starting .*/\1/p')
  printf '%s\n' "${worker:-unknown}"
}

task_from_start_line() {
  local line="$1" task
  task=$(printf '%s\n' "$line" | sed -n 's/.* starting \([^ (]*\).*/\1/p')
  printf '%s\n' "${task:-unknown}"
}

timestamp_from_log_line() {
  printf '%s\n' "$1" | sed -n 's/^\[\([^]]*\)\].*/\1/p'
}

human_age() { # $1 = log timestamp -> "2h14m", "37m", "12s", or "?"
  local ts="$1" then now diff h m s
  [ -n "$ts" ] || { echo "?"; return; }
  then=$(date -d "$ts" +%s 2>/dev/null) || { echo "?"; return; }
  now=$(date +%s)
  diff=$(( now - then )); [ "$diff" -lt 0 ] && diff=0
  h=$(( diff / 3600 )); m=$(( (diff % 3600) / 60 )); s=$(( diff % 60 ))
  if [ "$h" -gt 0 ]; then echo "${h}h${m}m"
  elif [ "$m" -gt 0 ]; then echo "${m}m"
  else echo "${s}s"
  fi
}

active_work_line() {
  local active_file base start_line worker started age suffix=""
  if [ "${A:-0}" -le 0 ]; then
    printf "working: %s0 task(s)%s | idle - waiting on queue/accounts\n" "$C_DIM" "$C_RESET"
    return
  fi
  active_file=$(find "$D/active" -maxdepth 1 -type f -name '*.md' -print 2>/dev/null | sort | head -1)
  base=$(basename "${active_file:-task}")
  start_line=$(last_worker_start_for_task "$base")
  worker=$(worker_from_start_line "$start_line")
  started=$(timestamp_from_log_line "$start_line")
  age=$(human_age "$started")
  [ "$A" -gt 1 ] && suffix=" (+$((A - 1)) more)"
  printf "working: %s%s task(s)%s | %s | %s | elapsed %s\n" "$C_BOLD" "$A" "$C_RESET" "$worker" "$base" "$age$suffix"
}

account_status_line() {
  local name="$1" until="$2" auth_unavailable="${3:-false}" count line last_task age usage
  count=$(session_task_count "$name")
  usage=$(usage_summary "$name")
  line=$(last_account_start "$name")
  if [ -n "$line" ]; then
    last_task=$(task_from_start_line "$line")
    age=$(human_age "$(timestamp_from_log_line "$line")")
    last_task="last: $last_task ($age ago)"
  else
    last_task="last: none this run"
  fi
  if [ "$auth_unavailable" = "true" ]; then
    printf "  %s%-10s%s %sauth unavailable%s | run 'admin.sh auth-ready %s' after login | tasks this run: %s | %s\n" \
      "$C_BOLD" "$name" "$C_RESET" "$C_RED" "$C_RESET" "${name#codex-}" "$count" "$last_task"
  elif [ "$until" = "null" ]; then
    printf "  %s%-10s%s %savailable%s | tasks this run: %s | usage remaining: %s | %s\n" \
      "$C_BOLD" "$name" "$C_RESET" "$C_GREEN" "$C_RESET" "$count" "$usage" "$last_task"
  else
    local delta; delta=$(human_delta "$until")
    printf "  %s%-10s%s %slimited%s | reset in %s%s%s | tasks this run: %s | usage remaining: %s | %s\n" \
      "$C_BOLD" "$name" "$C_RESET" "$C_RED" "$C_RESET" "$C_YELLOW" "${delta:-?}" "$C_RESET" "$count" "$usage" "$last_task"
  fi
}

account_header_line() {
  local name="$1" until="$2" auth_unavailable="${3:-false}" count delta status status_color usage
  count=$(session_task_count "$name")
  usage=$(usage_header_summary "$name")
  if [ "$auth_unavailable" = "true" ]; then
    status="auth unavailable"; status_color="$C_RED"; delta=""
  elif [ "$until" = "null" ]; then
    status="available"; status_color="$C_GREEN"; delta=""
  else
    delta=$(human_delta "$until")
    status="limited${delta:+, reset ${delta}}"; status_color="$C_RED"
  fi
  printf "%s%-8s%s %s%-24s%s | this run: %-2s | usage left: %s\n" \
    "$C_BOLD" "$name" "$C_RESET" "$status_color" "$status" "$C_RESET" "$count" "$usage"
}

case "${1:-status}" in
  status)
    heading "Accounts"
    jq -r '.accounts[] | [.name, (.limitedUntil // "null"), (if .authUnavailable == true then "true" else "false" end)] | @tsv' "$S" | while IFS=$'\t' read -r n u auth; do
      account_status_line "$n" "$u" "$auth"
    done
    ollama_model=$(jq -r 'if .ollama.enabled then .ollama.model else "disabled" end' "$S")
    printf "  %s%-10s%s %s | local capacity (no remote usage quota)\n" "$C_BOLD" "ollama" "$C_RESET" "$ollama_model"

    dispatcher_state_line status

    heading "Tasks"
    task_counts
    printf "  queue %s%-3s%s  active %s%-3s%s  done %s%-3s%s  failed %s%-3s%s\n" \
      "$C_CYAN" "$Q" "$C_RESET" "$C_MAG" "$A" "$C_RESET" "$C_GREEN" "$DN" "$C_RESET" \
      "$([ "$FL" -gt 0 ] && echo "$C_RED" || echo "$C_DIM")" "$FL" "$C_RESET"
    printf "  %s %s/%s done\n" "$(bar "$DN" "$TOTAL")" "$DN" "$TOTAL"
    active_work_line
    if [ "$FL" -gt 0 ]; then
      printf "  %s! failed/ has items - review with 'admin.sh queue'%s\n" "$C_RED" "$C_RESET"
    fi

    printf "  %sUsage note:%s quota is read-only from Codex app-server; refreshes are cached per account and marked stale if unavailable.\n" "$C_DIM" "$C_RESET"

    heading "Recent activity"
    hr
    tail -10 "$D/dispatch.log" 2>/dev/null | sed -E \
      -e "s/(rate-limited|AUTH ERROR|paused)/${C_RED}\1${C_RESET}/" \
      -e "s/(-> done| completed by )/${C_GREEN}\1${C_RESET}/"
    hr
    ;;
  header)
    # Fixed-line-count compact status for the sticky header in admin-watch.sh.
    # IMPORTANT: every branch below must emit exactly one line, and the total
    # line count here must match HEADER_LINES in admin-watch.sh, or the sticky
    # region and the scrolling log will overlap.
    cols=$(tput cols 2>/dev/null || echo 60)
    ts=$(date '+%Y-%m-%d %H:%M:%S')
    printf "%s%sHypertrophyOS Dispatcher%s  %s%s%s\n" "$C_BOLD" "$C_CYAN" "$C_RESET" "$C_DIM" "$ts" "$C_RESET"

    dispatcher_state_line header

    task_counts
    active_work_line
    printf "queue %s%-3s%s active %s%-3s%s done %s%-3s%s failed %s%-3s%s  %s\n" \
      "$C_CYAN" "$Q" "$C_RESET" "$C_MAG" "$A" "$C_RESET" "$C_GREEN" "$DN" "$C_RESET" \
      "$([ "$FL" -gt 0 ] && echo "$C_RED" || echo "$C_DIM")" "$FL" "$C_RESET" "$(bar "$DN" "$TOTAL")"

    codex_a_until=$(jq -r '.accounts[] | select(.name=="codex-a") | (.limitedUntil // "null")' "$S")
    codex_b_until=$(jq -r '.accounts[] | select(.name=="codex-b") | (.limitedUntil // "null")' "$S")
    codex_a_auth=$(jq -r '.accounts[] | select(.name=="codex-a") | (if .authUnavailable == true then "true" else "false" end)' "$S")
    codex_b_auth=$(jq -r '.accounts[] | select(.name=="codex-b") | (if .authUnavailable == true then "true" else "false" end)' "$S")
    account_header_line "codex-a" "${codex_a_until:-null}" "${codex_a_auth:-false}"
    account_header_line "codex-b" "${codex_b_until:-null}" "${codex_b_auth:-false}"
    ollama_model=$(jq -r 'if .ollama.enabled then .ollama.model else "disabled" end' "$S")
    printf "ollama: %-18s | local capacity | no remote usage quota\n" "$ollama_model"
    printf "%susage:%s live rate-limit snapshots are cached per account; run 'admin.sh refresh-usage' for an immediate refresh.\n" "$C_DIM" "$C_RESET"

    if [ "$FL" -gt 0 ]; then
      printf "%s! failed/ has %s item(s) - see 'admin.sh queue'%s\n" "$C_RED" "$FL" "$C_RESET"
    else
      printf "%s(no failed tasks)%s\n" "$C_DIM" "$C_RESET"
    fi

    hr "$cols"
    ;;
  watch)
    bash "$D/admin.sh" status
    heading "Following dispatch.log (Ctrl+C to stop)"
    tail -f "$D/dispatch.log"
    ;;
  refresh-usage)
    bash "$D/status.sh" refresh
    ;;
  close)
    touch "$D/PAUSE"
    echo "Graceful drain requested... waiting for the current task (if any) to finish."
    echo "This wait is optional: closing the dispatcher window/tab with X is safe; active work is recovered on the next start."
    echo "(Ctrl+C here is fine any time - it just stops this wait, it doesn't touch the dispatcher.)"
    waited=0
    while [ -n "$(ls "$D/active"/*.md 2>/dev/null)" ]; do
      active_file=$(ls "$D/active"/*.md 2>/dev/null | head -1)
      printf "  still finishing %s (waited %ss)...\n" "$(basename "${active_file:-task}")" "$waited"
      sleep 10; waited=$((waited + 10))
    done
    echo ""
    echo "${C_BOLD}${C_GREEN}GRACEFUL DRAIN COMPLETE${C_RESET} - no task is in flight."
    echo "Close this window/tab now, or use X at any time. To pick back up later: restart the"
    echo "dispatcher normally (start-dispatcher.bat) - it auto-clears PAUSE on the next"
    echo "'admin.sh resume', or just delete .agents/dispatch/PAUSE."
    ;;
  free)
    if [ "${2:-}" = "all" ]; then
      if set_limit codex-a null && set_limit codex-b null; then echo "cleared both"; else exit 1; fi
    else
      n=$(name_of "${2:?usage: free a|b|all}")
      if set_limit "$n" null; then echo "cleared $n"; else exit 1; fi
    fi
    ;;
  auth-ready)
    if [ "${2:-}" = "all" ]; then
      if set_auth_ready codex-a && set_auth_ready codex-b; then echo "cleared authentication-unavailable markers for both"; else exit 1; fi
    else
      n=$(name_of "${2:?usage: auth-ready a|b|all}")
      if set_auth_ready "$n"; then echo "re-enabled $n; run 'admin.sh resume' if the dispatcher is paused"; else exit 1; fi
    fi
    ;;
  limit)
    n=$(name_of "${2:?usage: limit a|b [mins]}"); mins="${3:-60}"
    u=$(date -u -d "+${mins} minutes" +%Y-%m-%dT%H:%M:%SZ)
    if set_limit "$n" "$u"; then echo "$n limited until $u"; else exit 1; fi
    ;;
  pause)  touch "$D/PAUSE"; echo "paused (takes effect after current task)" ;;
  resume) rm -f "$D/PAUSE"; echo "resumed" ;;
  queue)
    heading "queue";  ls "$D/queue"  2>/dev/null | grep .md || echo "  (empty)"
    heading "active"; ls "$D/active" 2>/dev/null | grep .md || echo "  (empty)"
    heading "failed"; ls "$D/failed" 2>/dev/null | grep -v '\.log$' | grep .md || echo "  (empty)"
    ;;
  *) echo "unknown command: $1 (status|header|watch|refresh-usage|close|free|auth-ready|limit|pause|resume|queue)"; exit 1 ;;
esac
