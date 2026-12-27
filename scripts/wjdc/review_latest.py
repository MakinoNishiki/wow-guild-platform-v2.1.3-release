"""在维护机上将入选的真实导出与已验隔离快照比较。不联网，不执行 SQL。"""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

SCRIPTS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SCRIPTS))
import wjdc_convert as converter


def inputs(raw, rows):
    names = {r["id"]: r["name"] for r in raw["raids"] + raw["dungeons"]}
    bosses = []
    for b in raw["bosses"]:
        key = b.get("raid_id") or b.get("dungeon_id")
        if key in names:
            field = "raid_name" if b.get("raid_id") else "dungeon_name"
            bosses.append({"id": b["id"], "name": b["name"], field: names[key]})
    dictionary = dict(raids=raw["raids"], dungeons=raw["dungeons"], bosses=bosses)
    existing = {"boss_loot": [], "dungeon_loot": []}
    for r in rows:
        if r["source"] == "dungeon":
            existing["dungeon_loot"].append(dict(r, dungeon_id=r["instance_id"]))
        elif r["source"] == "raid":
            existing["boss_loot"].append(r)
        else:
            raise ValueError("unknown source")
    return dictionary, existing


def node(*args, input=None):
    result = subprocess.run([os.environ.get("WJDC_NODE") or "node", *args],
                            input=input, capture_output=True, check=False, timeout=60,
                            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if result.returncode not in (0, 2):
        raise RuntimeError("离线校验器未完成")
    return result


def preflight(retail, *, loot_only=False):
    args = ["--loot-only"] if loot_only else []
    return json.loads(node(SCRIPTS / "wjdc/check-sample.cjs", "--json", "--wow-dir", retail, *args).stdout)


def select(tables, latest, *, loot_only=False):
    # Python 再从同一份原始文件解析。两次读取之间若游戏重写了最新扫描则中止。
    matches = []
    for saved in tables:
        for key in ("WJDCDump", "WJDCAutoDump"):
            dump = saved.get(key)
            if dump is None:
                continue
            meta = dump["meta"]
            if loot_only and key == "WJDCDump" and meta.get("type") in ("me","smoke","raid","mplus","tier"):
                continue
            run = meta["run_id"]
            if run > latest["run"]:
                raise ValueError("changed scan")
            if run == latest["run"]:
                auto = key == "WJDCAutoDump"
                if latest["automatic"] != auto or meta.get("automatic", False) is not auto or (
                        auto and (meta.get("type") != "all" or dump.get("me") is not None)):
                    raise ValueError("changed source")
                if (meta.get("addon") != latest["addon"] or
                        f'{meta.get("client")}.{meta.get("build")}' != latest["build"]):
                    raise ValueError("changed version")
                matches.append({k:dump[k] for k in ("meta","raids","dungeons") if k in dump})
    if len(matches) != 1:
        raise ValueError("ambiguous scan")
    return matches[0]


def strict(source, out, dump, messages=None):
    snap = source / "reviewed-B.json"
    checker = SCRIPTS / "check-loot-release.cjs"
    if node(checker, "--snapshot", snap).returncode:
        reason = "本机隔离快照与审核基准不同，未继续。"
        if messages is not None:
            messages.append(reason)
        else:
            print(reason)
        return 2
    dictionary, existing = inputs(json.loads((source/"raw.json").read_bytes()), json.loads(snap.read_bytes()))
    for name, obj in (("dict", dictionary), ("existing", existing)):
        (out/(name+".json")).write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
    args = ["--input", "selected", "--dict", str(out/"dict.json"), "--existing", str(out/"existing.json"),
            "--outdir", str(out), "--loot-only", "--strict"]
    return converter.main(args, selected=dump, messages=messages)


def main():
    base = Path(os.environ["LOCALAPPDATA"]) / "WoWButler"
    source = Path(os.environ.get("WJDC_REFERENCE_DIR") or base/"preview"/"loot-refresh")
    retail = Path(os.environ.get("WOW_RETAIL_DIR") or "C:/Azeroth/World of Warcraft/_retail_")
    summary = preflight(retail)
    latest = summary.get("latest")
    if not latest or summary["unreadable"] or summary["ambiguous"]:
        print("未找到可唯一确定的扫描，请运行采样预检。")
        return 2
    tables = (converter.parse_saved_tables(f) for f in
              (retail / "WTF/Account").glob("*/SavedVariables/WoWButlerExporter.lua"))
    dump = select(tables, latest)
    print("扫描", latest["run"], "· 与隔离迁移后的已验快照比较，无生产操作。")
    for reason in summary["reasons"]:
        print("须复核", reason)
    root = Path(os.environ.get("WJDC_REVIEW_DIR") or base/"loot-reviews")
    root.mkdir(exist_ok=True, parents=True)
    out = Path(tempfile.mkdtemp(prefix=latest["run"]+"-", dir=str(root)))
    result = strict(source, out, dump)
    if summary["reasons"] or result:
        print("仅留存差异，发布核对未通过。")
        return 2
    print("文件比对通过。未批准发布，未自动更新审核基准。")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, KeyError, TypeError, ValueError, converter.LuaParseError, RuntimeError, subprocess.TimeoutExpired):
        sys.exit("无法完成离线核对，请检查本机客户端、导出文件、字典及隔离快照。")
