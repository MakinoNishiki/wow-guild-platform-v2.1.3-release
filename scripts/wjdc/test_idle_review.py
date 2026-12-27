"""Local scheduler checks without starting game processes or reading real user data."""
import os
import subprocess
import unittest
from unittest.mock import patch
import run_when_idle as job


@unittest.skipUnless(os.name == "nt", "Windows task runner")
class IdleTask(unittest.TestCase):
    @patch("run_when_idle.subprocess.run")
    def test_game_open_skips_all_file_processing(self, run):
        for name in ("WoW.exe", "WowT.exe", "WowClassic.exe", "WowForever.exe"):
            run.return_value.stdout = ('"'+name+'","123","Console"\r\n').encode("ascii")
            with patch("auto_review.main") as check:
                self.assertEqual(job.main("node.exe", "fake-game"), 0)
                check.assert_not_called()
            self.assertTrue(run.call_args.kwargs["creationflags"] & subprocess.CREATE_NO_WINDOW)

    @patch("run_when_idle.subprocess.run", side_effect=subprocess.TimeoutExpired("tasklist", 15))
    def test_process_query_failure_does_not_start_processing(self, _):
        with patch("auto_review.main") as check, self.assertRaises(subprocess.TimeoutExpired):
            job.main("node.exe", "fake-game")
        check.assert_not_called()

    @patch("run_when_idle.subprocess.run")
    def test_no_game_reconciles_once_and_preserves_failure(self, run):
        run.return_value.stdout = b'"WowUp.exe","123","Console"\r\n'
        with patch.dict(os.environ, {}), patch("auto_review.main", return_value=2) as check:
            self.assertEqual(job.main("node.exe", "fake-game"), 2)
            check.assert_called_once_with()
            self.assertEqual(os.environ["WOW_RETAIL_DIR"], "fake-game")
            self.assertEqual(os.environ["WJDC_NODE"], "node.exe")
