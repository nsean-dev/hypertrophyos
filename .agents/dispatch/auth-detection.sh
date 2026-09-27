#!/usr/bin/env bash

AUTH_ERROR_PATTERN='401 Unauthorized|refresh_token_invalidated|Please log out and sign in|login again'

# A real Codex authentication rejection exits non-zero and leaves its banner at the end of the
# transcript. Requiring both properties prevents source/docs/model reasoning from self-matching the
# detector while preserving the sticky unavailable-account behavior for actual login failures.
has_terminal_auth_error() { # $1=worker rc $2=task log
  local worker_rc="$1" tasklog="$2"
  [ "$worker_rc" -ne 0 ] || return 1
  tail -n 40 -- "$tasklog" | grep -qiE "$AUTH_ERROR_PATTERN"
}
