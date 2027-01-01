"""Synthetic counters only. Never queries Docker or the active interfaces."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("egress", Path(__file__).resolve().parents[2] / "scripts/release/egress.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class EgressSampling(unittest.TestCase):
    def test_data_gap_does_not_mix_epochs(self):
        # Each sample has the same nine counters to make alignment visible.
        values = [("A", 3), ("A", 8), ("B", 12), ("B", 2), ("B", 5),
                  OSError("redacted"), ("B", 20), ("B", 24)]
        reads = [(x[0], [x[1]] * 9) if isinstance(x, tuple) else x for x in values]
        clock = iter(range(len(reads)))
        now = [0]
        def monotonic():
            return now[0]
        def advance(delay):
            now[0] = next(clock)
            return False
        event = threading.Event()
        event.wait = advance
        buf = io.StringIO()
        with patch.object(m, "_read", side_effect=reads), patch.object(m.time, "monotonic", monotonic), \
                patch.object(m.time, "time", lambda: 100 + now[0]):
            good, skipped = m._sample(buf, event, "supabase-caddy", len(reads) - 1)
        self.assertEqual(good, 3)
        self.assertGreaterEqual(skipped, 3)
        self.assertEqual([json.loads(s) for s in buf.getvalue().splitlines()],
                         [[100, 1] + [5] * 9, [103, 1] + [3] * 9, [106, 1] + [4] * 9])

    def test_gateway_refresh_and_anonymous_counter_order(self):
        nic = Path("/sys/class/net/a0")
        proc = Path("/proc/100")
        # Both default routes are up. Lowest metric wins. A loopback device can
        # carry application traffic but must not count towards gateway egress.
        files = {
            Path("/proc/net/route"): "header\nb0 00000000 0 3 0 0 2 00000000\na0 00000000 0 3 0 0 1 00000000",
            nic / "ifindex": "3",
            proc / "net/snmp": "Tcp: RetransSegs Other OutSegs\nTcp: 6 0 5",
            proc / "net/dev": "header\nheader2\n lo: 1 2 3 4 5 6 7 8 1000\nprivate-device: 1 2 3 4 5 6 7 8 7",
            Path("/proc/self/net/snmp"): "Tcp: OutSegs Other RetransSegs\nTcp: 8 0 9",
        }
        for i, k in enumerate(("tx_bytes", "rx_bytes", "tx_dropped", "tx_errors"), 1):
            files[nic / "statistics" / k] = str(i)
        source = {"name": "supabase-caddy", "gateway": None}
        with patch.object(Path, "read_text", lambda path: files[path]), \
                patch.object(m, "_identity", side_effect=[101, 102]), \
                patch.object(m, "_gateway", return_value=(proc, 101)) as inspect:
            _, metrics = m._read(source)
            self.assertEqual(metrics, list(range(1, 10)))
            with self.assertRaises(ValueError):
                m._read(source)
            inspect.assert_called_once()

    def test_local_inspect_only(self):
        with patch.object(m.subprocess, "check_output", return_value=b"123") as run, \
                patch.object(m, "_identity", return_value=45):
            self.assertEqual(m._gateway("supabase-caddy"), (Path("/proc/123"), 45))
            with self.assertRaises(ValueError):
                m._gateway("another-service")
            run.assert_called_once()
            command = run.call_args.args[0]
            self.assertIn("--host=unix:///var/run/docker.sock", command)
            self.assertIn("{{.State.Pid}}", command)
            self.assertLess(run.call_args.kwargs["timeout"], 1)

    def test_invalid_only_stdout_remains_empty(self):
        stop = threading.Event()
        stderr, stdout = io.StringIO(), io.StringIO()
        with patch.object(m, "_read", side_effect=OSError("private-label")), \
                patch.object(stop, "wait", return_value=False), \
                contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            self.assertEqual(m._run(None, stop, "supabase-caddy", 2), 2)
        self.assertEqual(stdout.getvalue(), "")
        self.assertIn("no valid samples", stderr.getvalue())
        self.assertNotIn("private-label", stderr.getvalue())

    def test_output_failure_preserves_deploy_exception(self):
        stderr = io.StringIO()
        with patch.object(m, "_private", side_effect=PermissionError("private-token")), contextlib.redirect_stderr(stderr):
            with self.assertRaisesRegex(RuntimeError, "cutover"):
                with m.observe(Path("/path/rates.jsonl"), "supabase-caddy"):
                    raise RuntimeError("cutover")
        self.assertIn("no valid samples", stderr.getvalue())
        self.assertNotIn("private-token", stderr.getvalue())

    def test_worker_start_failure_is_nonfatal(self):
        with patch.object(m.threading.Thread, "start", side_effect=RuntimeError), contextlib.redirect_stderr(io.StringIO()):
            with m.observe("rates.jsonl", "supabase-caddy"):
                pass

    def test_stop_interrupts_pending_tick(self):
        waiting = threading.Event()
        def read(_):
            waiting.set()
            return 1, [1] * 9
        with patch.object(m, "_private", return_value=io.StringIO()), patch.object(m, "_read", read), \
                contextlib.redirect_stderr(io.StringIO()):
            with m.observe("rates.jsonl", "supabase-caddy"):
                self.assertTrue(waiting.wait(1))
        self.assertNotIn("release-egress", [t.name for t in threading.enumerate()])

    def test_reject_path_traversal(self):
        for name in ["rates.jsonl", "/tmp/../rates.jsonl", "/tmp/keys"]:
            with self.assertRaises(ValueError):
                m._private(Path(name))

    @unittest.skipUnless(sys.platform.startswith("linux"), "Linux directory handles required")
    def test_private_exclusive_nofollow(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            path = root / "rates-1.jsonl"
            with m._private(path) as f:
                f.write("one")
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            with self.assertRaises(FileExistsError):
                m._private(path)
            self.assertEqual(path.read_text(), "one")
            (root / "rates-sym.jsonl").symlink_to(path)
            (root / "symdir").symlink_to(root)
            for filename in ["rates-sym.jsonl", "symdir/rates-2.jsonl"]:
                with self.assertRaises(OSError):
                    m._private(root / filename)
            root.chmod(0o755)
            with self.assertRaises(PermissionError):
                m._private(root / "rates-3.jsonl")


if __name__ == "__main__":
    unittest.main()
