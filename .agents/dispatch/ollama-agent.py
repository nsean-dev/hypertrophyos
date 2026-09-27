#!/usr/bin/env python3
"""Small, constrained Ollama tool loop for dispatcher local-tier tasks.

The Codex OSS adapter is not reliable for every local model/tool-call format.
This adapter talks to Ollama's native chat API, keeps the repository as the
only command working directory, and leaves commits and final gates to the
dispatcher.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


MAX_TURNS = int(os.environ.get("OLLAMA_AGENT_MAX_TURNS", "48"))
COMMAND_TIMEOUT = int(os.environ.get("OLLAMA_AGENT_COMMAND_TIMEOUT", "180"))
OUTPUT_LIMIT = int(os.environ.get("OLLAMA_AGENT_OUTPUT_LIMIT", "16000"))

FORBIDDEN_COMMAND = re.compile(
    r"(?:"
    r"\bgit\s+(?:reset|clean|checkout|restore|init|add|commit|merge|rebase|push)\b|"
    r"\brm\s+-[a-z]*r[a-z]*f?\b|"
    r"\brm\s+-rf\b|"
    r"\b(?:del|rmdir)\s+/s\b|"
    r"\b(?:shutdown|reboot|format)\b|"
    r"\b(?:curl|wget)\b[^|;&]*\|\s*(?:sh|bash)\b"
    r")",
    re.IGNORECASE,
)


def trim_output(value: str) -> str:
    if len(value) <= OUTPUT_LIMIT:
        return value
    half = OUTPUT_LIMIT // 2
    return f"{value[:half]}\n... output truncated ...\n{value[-half:]}"


def declared_paths(task_file: Path) -> set[str]:
    paths: set[str] = set()
    in_paths = False
    for raw_line in task_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.rstrip("\r")
        if re.match(r"^commit_paths:\s*$", line):
            in_paths = True
            continue
        if in_paths and re.match(r"^  - ", line):
            paths.add(line[4:].replace("\\", "/"))
            continue
        if in_paths and line and not line.startswith(" "):
            break
    return paths


def normalize_patch_path(value: str) -> str | None:
    path = value.strip().split("\t", 1)[0]
    if path == "/dev/null":
        return None
    if path.startswith("a/") or path.startswith("b/"):
        path = path[2:]
    path = path.replace("\\", "/")
    if path.startswith("/") or path == "." or "/../" in f"/{path}/" or path.startswith("../"):
        raise ValueError(f"unsafe patch path: {value}")
    return path


def patch_paths(patch: str) -> set[str]:
    paths: set[str] = set()
    for line in patch.splitlines():
        if line.startswith("--- ") or line.startswith("+++ "):
            normalized = normalize_patch_path(line[4:])
            if normalized:
                paths.add(normalized)
        elif line.startswith("diff --git "):
            parts = line.split()
            if len(parts) >= 4:
                for raw_path in parts[2:4]:
                    normalized = normalize_patch_path(raw_path)
                    if normalized:
                        paths.add(normalized)
    return paths


def openai_patch_paths(patch: str) -> set[str]:
    paths: set[str] = set()
    for line in patch.splitlines():
        match = re.match(r"\*\*\* (?:Update|Add|Delete) File: (.+)$", line)
        if match:
            normalized = normalize_patch_path(match.group(1))
            if normalized:
                paths.add(normalized)
    return paths


def replace_sequence(lines: list[str], old: list[str], new: list[str]) -> None:
    if not old:
        lines[0:0] = new
        return
    for index in range(len(lines) - len(old) + 1):
        if lines[index : index + len(old)] == old:
            lines[index : index + len(old)] = new
            return
    raise ValueError("patch context was not found in the current file")


def apply_openai_patch(repo: Path, patch: str, allowed: set[str]) -> str:
    lines = patch.splitlines(keepends=True)
    touched = openai_patch_paths(patch)
    if not touched:
        return "rejected: no OpenAI patch file paths found"
    undeclared = sorted(touched - allowed)
    if undeclared:
        return f"rejected: patch touches undeclared paths: {', '.join(undeclared)}"
    index = 0
    while index < len(lines):
        match = re.match(r"\*\*\* (Update|Add|Delete) File: (.+)$", lines[index].rstrip("\r\n"))
        if not match:
            index += 1
            continue
        operation, raw_path = match.groups()
        relative = normalize_patch_path(raw_path)
        if relative is None:
            raise ValueError(f"invalid OpenAI patch path: {raw_path}")
        target = repo / relative
        index += 1
        section_start = index
        while index < len(lines) and not lines[index].startswith("*** "):
            index += 1
        section = lines[section_start:index]
        if operation == "Delete":
            if target.exists():
                target.unlink()
            continue
        if operation == "Add":
            content = "".join(line[1:] for line in section if line.startswith("+"))
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content, encoding="utf-8", newline="")
            continue

        if not target.exists():
            raise ValueError(f"update target does not exist: {relative}")
        file_lines = target.read_text(encoding="utf-8").splitlines(keepends=True)
        hunks: list[list[str]] = []
        current: list[str] | None = None
        for line in section:
            if line.startswith("@@"):
                current = []
                hunks.append(current)
            elif current is not None and (line.startswith(" ") or line.startswith("+") or line.startswith("-")):
                current.append(line)
        if not hunks:
            raise ValueError(f"update patch has no hunks: {relative}")
        for hunk in hunks:
            old = [line[1:] for line in hunk if line.startswith((" ", "-"))]
            new = [line[1:] for line in hunk if line.startswith((" ", "+"))]
            replace_sequence(file_lines, old, new)
        target.write_text("".join(file_lines), encoding="utf-8", newline="")
    return f"applied OpenAI patch to: {', '.join(sorted(touched))}"


def run_command(repo: Path, command: str) -> str:
    if not command.strip():
        return "rejected: empty command"
    if FORBIDDEN_COMMAND.search(command):
        return "rejected: destructive or external-install command is not allowed"
    large_doc = re.fullmatch(r"\s*(?:cat|type)\s+(?:\./)?(AGENTS\.md|Data-Model\.md|PROGRESS\.md)\s*", command, re.IGNORECASE)
    if large_doc:
        command = f"sed -n '1,120p' {large_doc.group(1)}"
    try:
        completed = subprocess.run(
            ["bash", "-lc", command],
            cwd=repo,
            capture_output=True,
            text=True,
            timeout=COMMAND_TIMEOUT,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        stdout = exc.stdout or ""
        stderr = exc.stderr or ""
        return trim_output(f"timed out after {COMMAND_TIMEOUT}s\n{stdout}{stderr}")
    output = f"exit code: {completed.returncode}\n{completed.stdout}{completed.stderr}"
    return trim_output(output)


def apply_patch(repo: Path, patch: str, allowed: set[str]) -> str:
    if not patch.strip():
        return "rejected: empty patch"
    if patch.lstrip().startswith("*** Begin Patch"):
        try:
            return apply_openai_patch(repo, patch, allowed)
        except (OSError, ValueError) as exc:
            return f"OpenAI patch failed: {exc}"
    normalized_lines: list[str] = []
    in_hunk = False
    for line in patch.splitlines(keepends=True):
        if line.startswith("@@"):
            in_hunk = True
            normalized_lines.append(line)
        elif in_hunk and line and not line.startswith((" ", "+", "-", "\\", "--- ", "+++ ", "diff ", "index ")):
            normalized_lines.append(" " + line)
        else:
            normalized_lines.append(line)
    patch = "".join(normalized_lines)
    try:
        touched = patch_paths(patch)
    except ValueError as exc:
        return f"rejected: {exc}"
    if not touched:
        return "rejected: no standard unified-diff paths found"
    undeclared = sorted(touched - allowed)
    if undeclared:
        return f"rejected: patch touches undeclared paths: {', '.join(undeclared)}"
    completed = subprocess.run(
        ["git", "apply", "--whitespace=nowarn", "--recount", "-"],
        cwd=repo,
        input=patch,
        capture_output=True,
        text=True,
        check=False,
    )
    if completed.returncode != 0:
        return trim_output(f"git apply failed (exit {completed.returncode})\n{completed.stdout}{completed.stderr}")
    return f"applied patch to: {', '.join(sorted(touched))}"


def tool_definitions() -> list[dict[str, Any]]:
    return [
        {
            "type": "function",
            "function": {
                "name": "exec_command",
                "description": "Run a repository command with the fixed repository as its working directory. Use for inspection and tests; do not edit files with shell redirection.",
                "parameters": {
                    "type": "object",
                    "properties": {"cmd": {"type": "string"}},
                    "required": ["cmd"],
                    "additionalProperties": False,
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "apply_patch",
                "description": "Apply a standard unified diff. Only task-declared commit paths are accepted; do not include a commit.",
                "parameters": {
                    "type": "object",
                    "properties": {"patch": {"type": "string"}},
                    "required": ["patch"],
                    "additionalProperties": False,
                },
            },
        },
    ]


def request_chat(url: str, model: str, messages: list[dict[str, Any]]) -> dict[str, Any]:
    body = json.dumps(
        {
            "model": model,
            "stream": False,
            "messages": messages,
            "tools": tool_definitions(),
            "options": {"num_ctx": int(os.environ.get("OLLAMA_CONTEXT", "32768"))},
        }
    ).encode("utf-8")
    request = Request(url, data=body, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urlopen(request, timeout=COMMAND_TIMEOUT) as response:
            return json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError) as exc:
        raise RuntimeError(f"Ollama request failed: {exc}") from exc


def call_arguments(call: dict[str, Any]) -> dict[str, Any]:
    arguments = call.get("function", {}).get("arguments", {})
    if isinstance(arguments, str):
        return json.loads(arguments)
    if isinstance(arguments, dict):
        return arguments
    raise ValueError("tool arguments were not an object")


def legacy_tool_calls(content: str) -> list[dict[str, Any]]:
    """Accept the JSON-in-text format emitted by some older coder models."""
    calls: list[dict[str, Any]] = []
    decoder = json.JSONDecoder()
    for match in re.finditer(r"```(?:json)?\s*(.*?)\s*```", content, re.IGNORECASE | re.DOTALL):
        try:
            value = json.loads(match.group(1))
        except json.JSONDecodeError:
            continue
        if isinstance(value, dict) and isinstance(value.get("name"), str) and "arguments" in value:
            calls.append({"function": {"name": value["name"], "arguments": value["arguments"]}})
    if calls:
        return calls
    for match in re.finditer(r"\{\s*\"name\"\s*:", content):
        try:
            value, _ = decoder.raw_decode(content[match.start() :])
        except json.JSONDecodeError:
            continue
        if isinstance(value, dict) and isinstance(value.get("name"), str) and "arguments" in value:
            calls.append({"function": {"name": value["name"], "arguments": value["arguments"]}})
    return calls


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", required=True, type=Path)
    parser.add_argument("--task", required=True, type=Path)
    parser.add_argument("--model", required=True)
    parser.add_argument("--url", default=os.environ.get("OLLAMA_CHAT_URL", "http://127.0.0.1:11434/api/chat"))
    args = parser.parse_args()

    repo = args.repo.resolve()
    task_file = args.task.resolve()
    if not (repo / ".git").exists():
        print("ollama-agent: repository has no .git directory", file=sys.stderr)
        return 2
    task_text = task_file.read_text(encoding="utf-8")
    allowed = declared_paths(task_file)
    if not allowed:
        print("ollama-agent: task has no declared commit_paths", file=sys.stderr)
        return 2

    system = (
        "You are the local low-risk coding worker for HypertrophyOS. "
        f"The only repository you may touch is {repo}. Read AGENTS.md and the task file content below. "
        "Use exec_command for inspection and tests and apply_patch for edits. "
        "Never use shell redirection to edit files. Never run git reset, git clean, git checkout, git restore, or destructive commands. "
        "Never run git init, git add, git commit, or other history-changing commands. "
        "Modify only the declared commit_paths. Do not invent new domain fields or change the source helper for a test-only task. "
        "Do not commit; the dispatcher commits after gates pass. Keep the change small. "
        "Run only focused tests after editing; the dispatcher runs lint, the full suite, build, and diff checks. "
        "For apply_patch, send a complete standard unified diff with exact current context and omit fake index hashes. "
        "If a patch is rejected, inspect the current file and retry; do not broaden the task. "
        "Use targeted sed/rg reads for large documents; do not dump all of AGENTS.md, Data-Model.md, or PROGRESS.md into context. "
        "Report blockers clearly.\n\n"
        f"Declared commit paths: {', '.join(sorted(allowed))}\n\nTask file:\n{task_text}"
    )
    messages: list[dict[str, Any]] = [
        {"role": "system", "content": system},
        {"role": "user", "content": "Begin by reading the relevant source and tests, then implement the task."},
    ]
    seen_calls: dict[str, int] = {}

    for turn in range(1, MAX_TURNS + 1):
        response = request_chat(args.url, args.model, messages)
        message = response.get("message") or {}
        calls = message.get("tool_calls") or []
        content = message.get("content") or ""
        if not calls:
            calls = legacy_tool_calls(content)
        print(f"[ollama-agent] turn {turn}, tool calls: {len(calls)}", flush=True)
        if content:
            print(content, flush=True)
        if not calls:
            return 0

        messages.append(message)
        for call in calls:
            name = call.get("function", {}).get("name", "")
            try:
                arguments = call_arguments(call)
                fingerprint = json.dumps([name, arguments], sort_keys=True)
                seen_calls[fingerprint] = seen_calls.get(fingerprint, 0) + 1
                if seen_calls[fingerprint] > 3:
                    result = "rejected: repeated identical tool call three times; reassess the task"
                elif name == "exec_command":
                    result = run_command(repo, str(arguments.get("cmd", "")))
                elif name == "apply_patch":
                    result = apply_patch(repo, str(arguments.get("patch", "")), allowed)
                else:
                    result = f"rejected: unknown tool {name}"
            except (ValueError, TypeError, json.JSONDecodeError) as exc:
                result = f"tool call failed: {exc}"
            print(f"[ollama-agent] {name}:\n{trim_output(result)}", flush=True)
            messages.append({"role": "tool", "tool_name": name, "content": trim_output(result)})

    print(f"ollama-agent: reached MAX_TURNS={MAX_TURNS}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # keep the dispatcher log actionable
        print(f"ollama-agent: {exc}", file=sys.stderr)
        raise SystemExit(1)
