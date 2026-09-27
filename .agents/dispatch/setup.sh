#!/usr/bin/env bash
# One-time dispatcher setup. Run inside WSL: bash .agents/dispatch/setup.sh
set -e

echo "== 1/4 Creating Codex account homes =="
mkdir -p ~/.codex-a ~/.codex-b

echo "== 2/4 Login: ChatGPT account 1 (browser will open) =="
CODEX_HOME=~/.codex-a codex login status 2>/dev/null | grep -qi "logged in" \
  || CODEX_HOME=~/.codex-a codex login

echo
echo ">>> For account 2: use an INCOGNITO window or log out of chatgpt.com first,"
echo ">>> otherwise it will reuse account 1's session. Press Enter when ready."
read -r

echo "== 3/4 Login: ChatGPT account 2 =="
CODEX_HOME=~/.codex-b codex login status 2>/dev/null | grep -qi "logged in" \
  || CODEX_HOME=~/.codex-b codex login

echo "== 4/4 Verifying =="
echo "--- account a:"; CODEX_HOME=~/.codex-a codex login status || true
echo "--- account b:"; CODEX_HOME=~/.codex-b codex login status || true

if command -v ollama >/dev/null 2>&1; then
  echo "Ollama found. Pull the fallback model? (y/n)"
  read -r yn
  [ "$yn" = "y" ] && ollama pull qwen3-coder:30b
else
  echo "Ollama not found — skipping local fallback. (Set ollama.enabled=false in accounts.json, or install Ollama later.)"
fi

echo
echo "Setup complete. Start the loop from PowerShell:"
echo "  powershell -ExecutionPolicy Bypass -File .agents\\dispatch\\dispatch.ps1"
