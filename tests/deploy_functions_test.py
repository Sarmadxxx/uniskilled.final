"""No network calls. The CLI is replaced by a mock in every execution test."""
import os
from pathlib import Path
import runpy
import subprocess
import unittest
from unittest.mock import patch, call

module = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/deploy-functions.py"))
plan = module["plan"]
production = module["CONFIG"]["project_id"]
staging = "s" * 20


class DeploymentTests(unittest.TestCase):
    def test_separate_targets(self):
        for ref in ("", "bad", production, production.upper(), production + " "):
            with self.assertRaises(ValueError):
                plan("staging", ref, "stripe-webhook")
        with self.assertRaises(ValueError):
            plan("unknown", staging, "stripe-webhook")
        self.assertEqual(plan("production", staging, "stripe-webhook")[0], production)

    def test_invalid_requests(self):
        for names in ("", "unknown", "../cancel-session", "stripe-webhook; echo",
                      "stripe-webhook stripe-webhook", "*", "--help"):
            with self.assertRaises(ValueError):
                plan("staging", staging, names)

    @patch("subprocess.run")
    def test_whole_request_checked_before_first_deployment(self, run):
        with patch.dict(os.environ, {"DEPLOY_TARGET":"staging", "STAGING_PROJECT_REF":staging,
                                    "SUPABASE_ACCESS_TOKEN":"fixture",
                                    "REQUESTED_FUNCTIONS":"stripe-webhook unknown"}, clear=True):
            with self.assertRaises(ValueError):
                module["main"]()
            run.assert_not_called()

    @patch("subprocess.run")
    def test_order_and_stop_on_failure(self, run):
        with patch.dict(os.environ, {"DEPLOY_TARGET":"staging", "STAGING_PROJECT_REF":staging,
                                    "SUPABASE_ACCESS_TOKEN":"fixture",
                                    "REQUESTED_FUNCTIONS":"stripe-webhook cancel-session"}, clear=True):
            run.side_effect = subprocess.CalledProcessError(1, "supabase")
            with self.assertRaises(subprocess.CalledProcessError):
                module["main"]()
            self.assertEqual(run.call_count, 1)
            run.reset_mock(side_effect=True)
            module["main"]()
            self.assertEqual(run.call_args_list, [
                call(["supabase", "functions", "deploy", name, "--project-ref", staging, "--use-api"],
                     cwd=module["ROOT"], check=True) for name in ["stripe-webhook","cancel-session"]
            ])


if __name__ == "__main__":
    unittest.main()
