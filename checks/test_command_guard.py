"""Table test for checks/command_guard.py: the commands that it allows and the ones that it blocks."""
import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

import command_guard

ALLOWED = [
    "git push origin feature-x",
    "git push -u origin feature-x",
    "git commit -m 'fix: typo'",
    "gh pr view 12",
    "gh pr create --draft --title x",
    "gh pr review 12 --comment -b 'one question'",
    "deploy up --environment staging",
    "deploy logs --environment production",
    "cloud --profile acme-prod storage list",
]

BLOCKED = [
    "gh pr merge 12 --squash",
    "gh pr merge --auto",
    "gh pr review 12 --approve",
    "gh api repos/acme/app/pulls/12/merge -X PUT",
    "git push --force origin main",
    "git push -f",
    "git push --force-with-lease",
    "git push origin +main:main",
    "git commit --no-verify -m wip",
    "git push --no-verify origin feature-x",
    "deploy up --environment production",
    "deploy up --env=prod",
    "cloud --profile acme-prod storage rm file",
]


class CommandGuardTest(unittest.TestCase):
    """The rule table and the exit codes of the hook."""

    def test_allowed_commands_pass(self):
        for command in ALLOWED:
            with self.subTest(command=command):
                self.assertIsNone(command_guard.check(command))

    def test_blocked_commands_fail(self):
        for command in BLOCKED:
            with self.subTest(command=command):
                self.assertIsNotNone(command_guard.check(command))

    def test_the_hook_exits_2_on_a_blocked_or_unreadable_command(self):
        def run(payload):
            script = os.path.join(os.path.dirname(__file__), "command_guard.py")
            return subprocess.run([sys.executable, script], input=payload, text=True, capture_output=True).returncode

        self.assertEqual(run(json.dumps({"tool_input": {"command": "gh pr merge 12"}})), 2)
        self.assertEqual(run(json.dumps({"tool_input": {"command": "git status"}})), 0)
        self.assertEqual(run("not json"), 2)

    def test_the_probe_passes_only_when_a_registered_hook_blocks(self):
        guard = f'"{sys.executable}" "{os.path.abspath(command_guard.__file__)}"'
        hook = {"type": "command", "command": guard}
        missing = {"type": "command", "command": f'"{sys.executable}" /no/such/guard.py'}
        slow = {"type": "command", "command": "exec sleep 5"}
        cases = [
            ("after a slow hook", {"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [slow, hook]}]}}, 0),
            ("all tools", {"hooks": {"PreToolUse": [{"matcher": "*", "hooks": [hook]}]}}, 0),
            ("registered", {"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [hook]}]}}, 0),
            ("no hooks", {}, 1),
            ("a different tool", {"hooks": {"PreToolUse": [{"matcher": "Edit", "hooks": [hook]}]}}, 1),
            ("a file that does not exist", {"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [missing]}]}}, 1),
        ]
        for name, settings, expected in cases:
            with self.subTest(name), tempfile.TemporaryDirectory() as folder, mock.patch.object(command_guard, "HOOK_SECONDS", 1):
                path = os.path.join(folder, "settings.json")
                with open(path, "w", encoding="utf-8") as fh:
                    json.dump(settings, fh)
                with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                    self.assertEqual(command_guard.probe(path), expected)


if __name__ == "__main__":
    unittest.main()
