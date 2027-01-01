"""Offline regression tests. No site access, fixtures on disk or real identities."""
import datetime as dt
import json
from pathlib import Path
import runpy
import unittest

m = runpy.run_path(str(Path(__file__).resolve().parents[2] / "scripts/analyze-release-egress.py"))
DAY = dt.date(2027, 1, 1)
START = 1798732800  # 00:00:00 in UTC+08


def req(t, ms=100, status=200):
    return f"{t} private-label {status} gzip 1024 10 20 {ms - 30} {ms}"


def tick(sec, mbps=1, ret=0, out=100):
    return [START + sec, 1, int(mbps * 125000), 0, 0, 0, out, ret, 300, 100, 0]


def run(rows, samples, windows=()):
    return m["analyze"](m["parse_pages"](rows, DAY), samples, windows)


class Egress(unittest.TestCase):
    def test_boundaries_and_summary_privacy(self):
        rows = [req(f"00:00:0{i}", v) for i, v in enumerate([1000, 1100, 1200, 2500])]
        data = run(rows, [tick(0), tick(1, 4), tick(2, ret=3), tick(3, 5, 12)])
        self.assertEqual(data["all"]["over_1s"], 3)
        self.assertEqual(data["all"]["p95_ms"], 2500)
        self.assertEqual(data["all"]["over_2s"], 1)
        for name in ("neither", "traffic", "retrans", "both"):
            self.assertEqual(data["groups"][name]["n"], 1)
        self.assertEqual(data["groups"]["both"]["body_ms"], 2470)
        self.assertNotIn("private-label", json.dumps(data))

    def test_no_interpolation_or_error_masking(self):
        rows = [req(f"00:00:0{i}") for i in range(4)] + [req("00:00:04", status=502)]
        data = run(rows, [tick(0), tick(1), tick(1), tick(3, out=0), tick(4)])
        self.assertEqual(data["all"]["n"], 4)
        self.assertEqual(data["failed"], 1)
        self.assertEqual(data["unmatched"], 3)
        self.assertEqual(data["groups"]["neither"]["n"], 1)
        self.assertIsNone(data["groups"]["both"]["p95_ms"])
        self.assertIsNone(data["counters"]["peak_60s_mbps"])

    def test_midnight_clock_and_window(self):
        rows = [req("23:59:59.5"), req("00:00:00.1"), req("00:00:01")]
        samples = [tick(i) for i in (86400, 86399, 86401)]
        data = run(rows, samples, ["23:59:59-00:00:01"])
        self.assertEqual(data["unmatched"], 0)
        self.assertEqual(data["in_windows"]["n"], 2)
        self.assertEqual(data["outside_windows"]["n"], 1)

    def test_counter_gaps_resets_and_rates(self):
        samples = [tick(i, 1 if i < 60 else 8) for i in range(61)]
        self.assertEqual(run([req("00:00:00")], samples)["counters"]["peak_60s_mbps"], 1.117)
        del samples[30]
        self.assertIsNone(run([req("00:00:00")], samples)["counters"]["peak_60s_mbps"])
        with self.assertRaises(ValueError):
            run([req("00:00:00")], [tick(0, ret=-1)])
        with self.assertRaises(ValueError):
            run(["malformed"], [tick(0)])

    def test_empty_coverage_cannot_look_like_good_health(self):
        data = run([req("00:00:00", status=502)], [tick(0)])
        self.assertEqual(data["failed"], 1)
        self.assertEqual(data["all"]["n"], 0)
        self.assertIsNone(data["all"]["median_ms"])
        for pages, samples in (([], [tick(0)]), ([req("00:00:00")], [])):
            with self.assertRaises(ValueError):
                run(pages, samples)

    def test_both_counter_formats(self):
        samples = [tick(0), tick(3)]
        self.assertEqual(m["decode_samples"](json.dumps(samples), False), samples)
        self.assertEqual(m["decode_samples"]("\n".join(map(json.dumps, samples)), True), samples)


if __name__ == "__main__":
    unittest.main()
