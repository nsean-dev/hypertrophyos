#!/bin/bash
# Installs the app's npm dependencies so lint, tests, and builds work in Claude Code on the web.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-$(pwd)}"
# npm install (not ci) so the cached container keeps node_modules between sessions.
npm --prefix app install --no-audit --no-fund
