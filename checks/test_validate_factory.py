"""Tests for checks/validate_factory.py: factory/ is valid, and each broken copy fails."""
import os
import shutil
import tempfile
import unittest

import validate_factory

FACTORY = os.path.join(os.path.dirname(__file__), "..", "factory")


class FactoryTest(unittest.TestCase):
    """Each test breaks one rule in a temporary copy of the factory."""

    def setUp(self):
        self.root = os.path.join(tempfile.mkdtemp(), "factory")
        shutil.copytree(FACTORY, self.root)

    def tearDown(self):
        shutil.rmtree(os.path.dirname(self.root))

    def edit(self, relative, old, new):
        """Replaces the first `old` text of one file in the copy."""
        path = os.path.join(self.root, relative)
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
        self.assertIn(old, text)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text.replace(old, new, 1))

    def assert_error(self, text):
        """Fails when no error of the copy contains `text`."""
        errors = validate_factory.validate(self.root)
        self.assertTrue(any(text in error for error in errors), errors)

    def test_the_factory_is_valid(self):
        self.assertEqual(validate_factory.validate(self.root), [])

    def test_two_foremen_fail(self):
        self.edit("workers/judge/worker.md", "workerRole: review", "workerRole: foreman")
        self.assert_error("exactly one foreman")

    def test_a_missing_stage_file_fails(self):
        os.remove(os.path.join(self.root, "stages", "verify.md"))
        self.assert_error("stages/verify.md does not exist")

    def test_a_short_sha_fails_the_schema(self):
        self.edit("benchmarks/example/tasks/slopgate-overload-rank.yaml", "@35684f4fd0", "@35684f4fd")
        self.assert_error("tasks/slopgate-overload-rank.yaml")

    def test_a_task_file_outside_the_suite_list_fails(self):
        self.edit("benchmarks/example/suite.yaml", "  - slopgate-overload-rank\n", "  - other\n")
        self.assert_error("differs from task files")

    def test_an_unknown_key_fails_and_an_extension_key_passes(self):
        self.edit("factory.yaml", "codeForges:", "owner: a\ncodeForges:")
        self.assert_error("owner")
        self.edit("factory.yaml", "owner: a\n", "x-owner: a\n")
        self.assertEqual(validate_factory.validate(self.root), [])

    def test_an_edge_to_an_unknown_stage_fails(self):
        self.edit("factory.yaml", "      to: pull-request", "      to: deliver")
        self.assert_error("`deliver`")

    def test_an_automation_with_an_unknown_target_or_no_trigger_fails(self):
        self.edit("automations/bug-report/automation.md", "worker: lead", "worker: nobody")
        self.assert_error("unknown worker `nobody`")
        self.edit("automations/bug-report/automation.md", "worker: nobody", "worker: [lead]")
        self.assert_error("automation.md: worker: ['lead'] is not of type 'string'")
        self.edit("automations/bug-report/automation.md", "worker: [lead]", "stage: intake")
        self.assert_error("unknown stage `intake`")
        self.edit("automations/bug-report/automation.md", "triggers:", "x-triggers:")
        self.assert_error("'triggers' is a required property")

    def test_a_duplicate_yaml_key_fails(self):
        self.edit("factory.yaml", "workerDefaults:", "name: again\nworkerDefaults:")
        with self.assertRaises(Exception):
            validate_factory.validate(self.root)


if __name__ == "__main__":
    unittest.main()
