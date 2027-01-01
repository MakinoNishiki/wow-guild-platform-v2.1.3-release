#!/usr/bin/python3 -I
"""Anonymous release telemetry. Run with --seconds N for stdout only.
One JSON row per valid interval. See scripts/analyze-release-egress.py.
"""
import argparse
import contextlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import threading
import time


def _private(path):
    """Pin each directory. No symlink traversal, truncation or inherited permissions."""
    p = Path(path)
    if not p.is_absolute() or ".." in p.parts or not re.fullmatch(r"rates[\w.-]*\.jsonl", p.name):
        raise ValueError
    flags = os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW
    base = os.open("/", flags)
    try:
        uid = os.geteuid()
        for component in p.parent.parts[1:]:
            child = os.open(component, flags, dir_fd=base)
            os.close(base)
            base = child
            s = os.fstat(base)
            # Permit a private temporary test directory beneath root-owned /tmp.
            sticky = s.st_uid == 0 and s.st_mode & stat.S_ISVTX
            if s.st_uid not in (0, uid) or (s.st_mode & 0o022 and not sticky):
                raise PermissionError
        s = os.fstat(base)
        if s.st_uid != uid or s.st_mode & 0o077:
            raise PermissionError
        fd = os.open(p.name, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600, dir_fd=base)
        try:
            os.fchmod(fd, 0o600)
            return os.fdopen(fd, "w", encoding="ascii", buffering=1)
        except Exception:
            os.close(fd)
            raise
    finally:
        os.close(base)


def _gateway(name):
    if name != "supabase-caddy":
        raise ValueError
    result = subprocess.check_output(
        ["/usr/bin/docker", "--host=unix:///var/run/docker.sock", "inspect", "--type", "container",
         "--format", "{{.State.Pid}}", name],
        stdin=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=0.6,
        env={"PATH": "/usr/bin:/bin", "HOME": "/proc/self", "DOCKER_CONFIG": "/proc/self"})
    pid = int(result)
    if pid <= 1:
        raise ValueError
    proc = Path("/proc") / str(pid)
    return proc, _identity(proc)


def _identity(proc):
    return proc.stat().st_ino, (proc / "ns/net").stat().st_ino


def _tcp(proc):
    keys, values = [line.split() for line in (proc / "net/snmp").read_text().splitlines()
                    if line.startswith("Tcp:")]
    return [int(values[keys.index(k)]) for k in ("OutSegs", "RetransSegs")]


def _device():
    routes = [line.split() for line in Path("/proc/net/route").read_text().splitlines()[1:]]
    choices = sorted({(int(r[6]), r[0]) for r in routes if r[1] == r[7] == "00000000" and int(r[3], 16) & 1})
    if not choices or (len(choices) > 1 and choices[0][0] == choices[1][0]):
        raise ValueError
    dev = choices[0][1]
    if not re.fullmatch(r"[\w.-]+", dev) or dev in (".", "..", "lo"):
        raise ValueError
    return Path("/sys/class/net") / dev


def _read(source):
    if not source["gateway"]:
        source["gateway"] = _gateway(source["name"])
    proc, identity = source["gateway"]
    nic = _device()
    idx = int((nic / "ifindex").read_text())
    values = [int((nic / "statistics" / field).read_text())
              for field in ("tx_bytes", "rx_bytes", "tx_dropped", "tx_errors")]
    values += _tcp(proc)
    links = [line.rsplit(":", 1) for line in (proc / "net/dev").read_text().splitlines()[2:]]
    tx = {name.strip(): int(cols.split()[8]) for name, cols in links if name.strip() != "lo"}
    values.append(sum(tx.values()))
    values += _tcp(Path("/proc/self"))
    if not tx or identity != _identity(proc) or idx != int((nic / "ifindex").read_text()):
        raise ValueError
    return (identity, idx, nic, tuple(sorted(tx))), values


def _sample(stream, stop, name, seconds=None):
    source = {"name": name, "gateway": None}
    deadline = time.monotonic()
    previous = None
    count = skipped = tick = 0
    while seconds is None or tick <= seconds:
        if stop.wait(max(0, deadline - time.monotonic())):
            break
        tick += 1
        deadline = time.monotonic() + 1
        try:
            key, current = _read(source)
        except Exception:
            # Re-resolve PID after a restart. Never span a missed tick.
            previous = None
            source["gateway"] = None
            skipped += 1
            continue
        stamp, clock = time.time(), time.monotonic()
        if previous is None:
            deadline = clock + 1  # exclude the initial Docker lookup
        if previous and not stop.is_set():
            start, before, device, values = previous
            duration = stamp - start
            diff = [x - y for x, y in zip(current, values)]
            if (key == device and min(diff) >= 0 and .95 <= duration <= 1.05
                    and abs(duration - (clock - before)) < .02):
                stream.write(json.dumps([round(start, 6), round(duration, 6), *diff],
                                        separators=(",", ":")) + "\n")
                stream.flush()
                count += 1
            else:
                skipped += 1
        previous = stamp, clock, key, current
    return count, skipped


def _notice(message):
    try:
        print("[release-egress] " + message, file=sys.stderr, flush=True)
    except Exception:
        pass


def _run(path, stop, name, seconds=None):
    try:
        with (_private(path) if path is not None else contextlib.nullcontext(sys.stdout)) as stream:
            count, skipped = _sample(stream, stop, name, seconds)
    except Exception:
        _notice("recording failed; samples incomplete or no valid samples")
        return 2
    if not count:
        _notice("no valid samples")
        return 2
    if skipped or path is not None:
        _notice(f"samples={count} skipped={skipped}")
    return 0


@contextlib.contextmanager
def observe(path, name="supabase-caddy"):
    """Telemetry has no veto over cutover, recovery, or their exceptions."""
    thread = None
    try:
        stop = threading.Event()
        thread = threading.Thread(target=_run, args=(Path(path), stop, name),
                                  daemon=True, name="release-egress")
        thread.start()
    except Exception:
        thread = None
        _notice("sampler unavailable; no valid samples")
    try:
        yield
    finally:
        if thread is not None:
            try:
                stop.set()
                thread.join(timeout=.75)
                if thread.is_alive():
                    _notice("sampler stopping; last interval unavailable")
            except Exception:
                _notice("could not confirm sampler shutdown")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seconds", required=True, type=int)
    args = parser.parse_args()
    if not 1 <= args.seconds <= 3600:
        parser.error("--seconds must be between 1 and 3600")
    sys.exit(_run(None, threading.Event(), "supabase-caddy", args.seconds))
