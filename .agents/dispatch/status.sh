#!/usr/bin/env bash
# Refresh read-only Codex account rate-limit snapshots for the dispatcher UI.
# This uses the app-server protocol and never starts a model turn.
set -u

D="$(cd "$(dirname "$0")" && pwd)"
S="$D/accounts.json"
STATE_LOCK="$D/accounts.state.lock"
STATUS_TIMEOUT_SECS="${STATUS_TIMEOUT_SECS:-20}"
STATUS_INPUT_GRACE_SECS="${STATUS_INPUT_GRACE_SECS:-8}"

command -v jq >/dev/null 2>&1 || { echo "ERROR: jq not installed" >&2; exit 1; }
command -v timeout >/dev/null 2>&1 || { echo "ERROR: timeout not installed" >&2; exit 1; }

CODEX_BIN="${CODEX_BIN:-$(jq -r '.codexBinary // empty' "$S" 2>/dev/null || true)}"
if [ -z "$CODEX_BIN" ]; then
  CODEX_BIN="$(command -v codex 2>/dev/null || true)"
fi
if [ -z "$CODEX_BIN" ] || [ ! -f "$CODEX_BIN" ]; then
  echo "ERROR: no native Codex binary configured; set .codexBinary in $S" >&2
  exit 1
fi

now_iso() { date -u +%Y-%m-%dT%H:%M:%SZ; }

write_state() { # jq arguments; updates accounts.json atomically under the shared lock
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
  if ! jq "$@" "$S" >"$tmp"; then
    rm -f -- "$tmp"
    echo "ERROR: jq could not update $S" >&2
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

normalize_snapshot() { # $1=rateLimits JSON; prints the small cache object used by admin.sh
  local rate_json="$1" fetched="$2"
  jq -c --arg fetched "$fetched" '
    def window($w):
      if $w == null then null else
        ($w.usedPercent // 0) as $used |
        {
          usedPercent: $used,
          remainingPercent: ([0, (100 - $used), 100] | sort | .[1]),
          windowDurationMins: ($w.windowDurationMins // null),
          resetsAt: (if $w.resetsAt == null then null else ($w.resetsAt | todateiso8601) end)
        }
      end;
    {
      status: "ok",
      fetchedAt: $fetched,
      planType: (.planType // null),
      limitId: (.limitId // null),
      limitName: (.limitName // null),
      primary: window(.primary),
      secondary: window(.secondary),
      rateLimitReachedType: (.rateLimitReachedType // null),
      spendControlReached: (.spendControlReached // null)
    }
  ' <<<"$rate_json"
}

mark_unavailable() { # $1=name $2=checked-at $3=reason
  local name="$1" checked_at="$2" reason="$3"
  write_state --arg n "$name" --arg checked "$checked_at" --arg reason "$reason" '
    .accounts |= map(
      if .name == $n then
        if (.usage // null) == null then
          .usage = {
            status: "unavailable",
            checkedAt: $checked,
            error: $reason
          }
        else
          .usage.status = "stale" |
          .usage.checkedAt = $checked |
          .usage.error = $reason
        end
      else . end
    )'
}

probe_account() { # $1=name $2=home
  local name="$1" home="$2" checked_at raw_file rc rate_json snapshot
  checked_at=$(now_iso)
  home="${home/#\~/$HOME}"
  raw_file=$(mktemp "/tmp/hypertrophyos-usage-${name}.XXXXXX") || {
    mark_unavailable "$name" "$checked_at" "could not create probe scratch file"
    return
  }

  # Keep stdin open briefly: the app-server may need a moment to fetch the
  # account snapshot before it can answer account/rateLimits/read.
  {
    printf '%s\n' \
      '{"method":"initialize","id":1,"params":{"clientInfo":{"name":"hypertrophy-dispatch-status","version":"0.1.0"}}}' \
      '{"method":"initialized","params":null}' \
      '{"method":"account/rateLimits/read","id":2,"params":null}'
    sleep "$STATUS_INPUT_GRACE_SECS"
  } | env CODEX_HOME="$home" timeout --signal=TERM --kill-after=5s "${STATUS_TIMEOUT_SECS}s" \
      "$CODEX_BIN" app-server --stdio >"$raw_file" 2>/dev/null
  rc=$?

  rate_json=$(jq -c 'select(.id == 2 and (.result.rateLimits // null) != null) | .result.rateLimits' \
    "$raw_file" 2>/dev/null | tail -1)
  if [ -n "$rate_json" ]; then
    snapshot=$(normalize_snapshot "$rate_json" "$checked_at")
    if write_state --arg n "$name" --argjson usage "$snapshot" \
      '.accounts |= map(if .name == $n then .usage = $usage else . end)'; then
      printf '%s updated\n' "$name"
    else
      printf '%s state update failed\n' "$name" >&2
    fi
  else
    mark_unavailable "$name" "$checked_at" \
      "rate-limit snapshot unavailable (probe exit $rc)" || true
    printf '%s unavailable\n' "$name" >&2
  fi
  rm -f -- "$raw_file"
}

refresh() {
  local name home
  while IFS=$'\t' read -r name home; do
    [ -n "$name" ] || continue
    probe_account "$name" "$home" &
  done < <(jq -r '.accounts[] | [.name, .home] | @tsv' "$S")
  wait
}

case "${1:-refresh}" in
  refresh) refresh ;;
  *) echo "usage: $0 refresh" >&2; exit 2 ;;
esac
