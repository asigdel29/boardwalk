#!/usr/bin/env python3
"""Command guard: blocks the shell commands that only the owner can approve.

Register it as a hook that runs before each shell command. It reads the hook's JSON on stdin
({"tool_input": {"command": "..."}}). It exits 2 with a one-line reason to block the command, and
0 to allow it. `check` is the full rule table, and checks/test_command_guard.py tests it.

`--probe <settings file>` proves that the guard is live on this machine. It runs each registered
shell hook with a forbidden command, and fails when no hook blocks it.

This guard stops mistakes. It is not a security boundary: a script or an alias can hide a command.
Use branch protection and read-only credentials as the real limit.
"""
import json
import re
import subprocess
import sys

# Each rule is the pattern that blocks a command and the reason that the caller reads.
RULES = [
    (re.compile(r"\bgh\s+pr\s+merge\b|\bgh\s+api\s+\S*/merge\b"), "only the owner merges a pull request"),
    (re.compile(r"\bgh\s+pr\s+review\b[^\n]*(--approve\b|\s-a\b)"), "only the owner approves a pull request"),
    (re.compile(r"\bgit\s+push\b[^\n]*(\s--force(-with-lease)?\b|\s-f\b|\s\+\S+)"), "do not rewrite a pushed branch; add a new commit"),
    (re.compile(r"\bgit\s+(commit|push)\b[^\n]*\s--no-verify\b"), "do not skip the hooks; fix the failure"),
    (re.compile(r"(--environment|--env|--profile|-e)[=\s]+\S*prod(uction)?\b"), "production is read-only; use staging"),
]

# The time that the probe gives to one hook.
HOOK_SECONDS = 10

# Read commands that can run against production.
PRODUCTION_READ = re.compile(r"\b(logs|status|describe|list|get)\b")


def check(command):
    """Returns the reason to block `command`, or None to allow it."""
    for pattern, reason in RULES:
        if not pattern.search(command):
            continue
        if reason.startswith("production") and PRODUCTION_READ.search(command):
            continue
        return reason
    return None


def shell_hooks(settings):
    """Returns the commands that run before a shell command, from the settings of the agent."""
    groups = settings.get("hooks", {}).get("PreToolUse", [])
    shell = [group for group in groups if group.get("matcher") in (None, "", "*") or re.fullmatch(group["matcher"], "Bash")]
    return [hook["command"] for group in shell for hook in group.get("hooks", []) if "command" in hook]


def _exit_code(hook, command):
    """Runs one hook with the payload of `command`. Returns its exit code, or None when it is too slow."""
    payload = json.dumps({"tool_name": "Bash", "tool_input": {"command": command}})
    try:
        return subprocess.run(hook, shell=True, input=payload, text=True, capture_output=True, timeout=HOOK_SECONDS).returncode
    except subprocess.TimeoutExpired:
        return None


def probe(settings_path):
    """Returns 0 when a registered hook blocks a merge and allows a read, and 1 when the guard is not live.

    The read matters: a hook with a wrong path can also exit 2, and it then blocks each command.
    """
    with open(settings_path, encoding="utf-8") as fh:
        hooks = shell_hooks(json.load(fh))
    for hook in hooks:
        if _exit_code(hook, "gh pr merge 1") == 2 and _exit_code(hook, "git status") == 0:
            print(f"guard: live, `{hook}` blocked the probe")
            return 0
    print(f"guard: NOT live, {len(hooks)} shell hook(s) ran and none blocked the probe", file=sys.stderr)
    return 1


def main(argv):
    """Runs the probe, or reads one hook payload and returns 2 to block the command or 0 to allow it."""
    if argv[1:2] == ["--probe"]:
        return probe(argv[2])
    try:
        command = json.load(sys.stdin)["tool_input"]["command"]
    except (ValueError, KeyError, TypeError):
        print("guard: the hook payload has no command", file=sys.stderr)
        return 2
    reason = check(command)
    if reason is None:
        return 0
    print(f"guard: {reason}", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
