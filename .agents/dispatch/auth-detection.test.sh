#!/usr/bin/env bash
set -euo pipefail

D="$(cd "$(dirname "$0")" && pwd)"
. "$D/auth-detection.sh"

test_dir="$(mktemp -d /tmp/hypertrophyos-auth-detection.XXXXXX)"
successful_log="$test_dir/successful.log"
early_mention_log="$test_dir/early-mention.log"
unauthorized_log="$test_dir/unauthorized.log"
revoked_log="$test_dir/revoked.log"
generic_failure_log="$test_dir/generic-failure.log"

cleanup() {
  rm -f -- "$successful_log" "$early_mention_log" "$unauthorized_log" "$revoked_log" "$generic_failure_log"
  rmdir -- "$test_dir"
}
trap cleanup EXIT

assert_not_auth() {
  if has_terminal_auth_error "$1" "$2"; then
    echo "FAIL: classified $2 as an authentication error" >&2
    exit 1
  fi
}

assert_auth() {
  if ! has_terminal_auth_error "$1" "$2"; then
    echo "FAIL: did not classify $2 as an authentication error" >&2
    exit 1
  fi
}

printf '%s\n' 'agent quoted: 401 Unauthorized' 'completed successfully' >"$successful_log"
assert_not_auth 0 "$successful_log"

printf '%s\n' 'agent quoted: login again' >"$early_mention_log"
for line_number in $(seq 1 50); do
  printf 'ordinary final output %s\n' "$line_number" >>"$early_mention_log"
done
assert_not_auth 1 "$early_mention_log"

printf '%s\n' 'request failed: 401 Unauthorized' >"$unauthorized_log"
assert_auth 1 "$unauthorized_log"

printf '%s\n' 'refresh_token_invalidated' >"$revoked_log"
assert_auth 1 "$revoked_log"

printf '%s\n' 'worker exited because an assertion failed' >"$generic_failure_log"
assert_not_auth 1 "$generic_failure_log"

echo '[auth-detection-test] 5 cases passed'
