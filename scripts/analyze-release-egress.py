"""REQ-259. Offline summary; stdout contains aggregates only.

python -B scripts/analyze-release-egress.py DIR --date 2027-01-01 \
    --window 16:29:23-16:32:34 --window 16:34:06-16:36:54

pages.tsv in start order: HH:MM:SS.sss variant status encoding bytes
    connect_ms wait_after_connect_ms body_ms total_ms (UTC+08; date of first row).
rates*.json: list of one-second deltas. rates*.jsonl: one delta per line.
    [unix_start_s, duration_s, nic_tx_bytes, nic_rx_bytes, tx_drops, tx_errors,
     gateway_OutSegs, gateway_RetransSegs, gateway_tx_bytes, host_OutSegs, host_RetransSegs]
"failed" counts non-200 rows in pages.tsv only. Compare the release monitor
for aborted requests. "unmatched" counts successful requests without exactly
one non-empty interval at request start. Wait/body are independent medians.
The 4 Mbps and 3% splits are diagnostics, not capacity, loss or cause.
"""
import argparse
from datetime import date, datetime, time, timedelta, timezone
import json
import math
from pathlib import Path
from statistics import median

CN = timezone(timedelta(hours=8))
TRAFFIC = 4
RETRANS = 0.03


def parse_pages(lines, day):
    pages = []
    last = None
    for line in lines:
        if not line.strip():
            continue
        clock, _, status, _, size, connect, wait, body, total = line.split()
        now = time.fromisoformat(clock)
        if now.tzinfo or min(map(int, (size, connect, wait, body, total))) < 0:
            raise ValueError
        if last and now < last:
            if last.hour - now.hour < 12:
                raise ValueError  # Unordered input would associate the wrong counters.
            day += timedelta(days=1)
        last = now
        pages.append((datetime.combine(day, now, CN), status, int(wait), int(body), int(total)))
    return pages


def decode_samples(text, jsonl):
    return [json.loads(line) for line in text.splitlines() if line.strip()] if jsonl else json.loads(text)


def summary(rows):
    totals = sorted(r[-1] for r in rows)
    n = len(rows)
    return {
        "n": n, "over_1s": sum(t > 1000 for t in totals), "over_2s": sum(t > 2000 for t in totals),
        "median_ms": median(totals) if n else None,
        "p95_ms": totals[math.ceil(n * .95) - 1] if n else None,
        "wait_ms": median(r[2] for r in rows) if n else None,
        "body_ms": median(r[3] for r in rows) if n else None,
    }


def mbps(sample):
    return sample[2] * 8e-6 / sample[1]


def counters(samples):
    # Keep the original timestamp precision in the diagnostic join. For the
    # rolling 60 x ~1 s mean only, tolerate 10 ms clock rounding between samples.
    consecutive = 0
    last_end = None
    peak = None
    for i, sample in enumerate(samples):
        start, duration = sample[:2]
        consecutive = consecutive + 1 if last_end and abs(start - last_end) <= .011 else 1
        last_end = start + duration
        if consecutive >= 60:
            block = samples[i - 59:i + 1]
            rate = sum(r[2] for r in block) * 8e-6 / sum(r[1] for r in block)
            peak = max(peak or 0, rate)
    tx = sum(r[2] for r in samples)
    return {
        "samples": len(samples),
        "peak_sample_mbps": round(max(map(mbps, samples)), 3),
        "peak_60s_mbps": round(peak, 3) if peak is not None else None,
        "tx_dropped": sum(r[4] for r in samples), "tx_errors": sum(r[5] for r in samples),
        "gateway_tx_bytes": sum(r[8] for r in samples), "nic_tx_bytes": tx,
        "gateway_out": sum(r[6] for r in samples), "gateway_retrans": sum(r[7] for r in samples),
    }


def analyze(pages, samples, windows=()):
    if not pages or not samples:
        raise ValueError
    for row in samples:
        if (not isinstance(row, list) or len(row) != 11 or
                any(type(v) not in (int, float) or not math.isfinite(v) or v < 0 for v in row) or
                not .95 <= row[1] <= 1.05):
            raise ValueError
    samples = sorted(samples)
    good = [p for p in pages if p[1] == "200"]
    groups = {k: [] for k in ("neither", "traffic", "retrans", "both")}
    unmatched = 0
    active = []
    i = 0
    for page in good:
        stamp = page[0].timestamp()
        while i < len(samples) and samples[i][0] <= stamp:
            active.append(samples[i])
            i += 1
        active = [r for r in active if stamp < r[0] + r[1]]
        if len(active) != 1 or not active[0][6]:
            unmatched += 1
            continue
        row = active[0]
        traffic, retrans = mbps(row) >= TRAFFIC, row[7] >= RETRANS * row[6]
        key = "traffic" if traffic else "neither"
        if retrans:
            key = "both" if traffic else "retrans"
        groups[key].append(page)
    report = {
        "all": summary(good), "failed": len(pages) - len(good), "unmatched": unmatched,
        "counters": counters(samples),
        "thresholds": {"nic_mbps": TRAFFIC, "retrans_per_out": RETRANS},
        "groups": {key: summary(rows) for key, rows in groups.items()},
    }
    if windows:
        spans = []
        for window in windows:
            a, b = (time.fromisoformat(v) for v in window.split("-"))
            if a == b or a.tzinfo or b.tzinfo:
                raise ValueError
            spans.append((a, b))
        inside, outside = [], []
        for page in good:
            t = page[0].time()
            selected = any((a <= t < b) if a < b else (t >= a or t < b) for a, b in spans)
            (inside if selected else outside).append(page)
        report.update(in_windows=summary(inside), outside_windows=summary(outside))
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--date", required=True, type=date.fromisoformat)
    parser.add_argument("--window", action="append", default=[], help="UTC+08 [HH:MM:SS-HH:MM:SS), repeatable")
    args = parser.parse_args()
    try:
        pages = parse_pages((args.directory / "pages.tsv").read_text(encoding="utf-8-sig").splitlines(), args.date)
        samples = []
        for f in args.directory.glob("rates*.json*"):
            if f.suffix in (".json", ".jsonl"):
                samples.extend(decode_samples(f.read_text(encoding="utf-8-sig"), f.suffix == ".jsonl"))
        result = analyze(pages, samples, args.window)
    except (OSError, ValueError, TypeError, OverflowError):
        parser.error("Missing or invalid pages, counters or window. See --help for formats.")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
