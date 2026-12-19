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


def main():
    base = Path(os.environ["LOCALAPPDATA"]) / "WoWButler"
    source = base / "preview" / "loot-refresh"
    retail = Path(os.environ.get("WOW_RETAIL_DIR") or "C:/Azeroth/World of Warcraft/_retail_")
    sample = subprocess.run(["node", SCRIPTS / "wjdc/check-sample.cjs", "--json"],
                            stdout=subprocess.PIPE, check=False)
    summary = json.loads(sample.stdout)
    latest = summary.get("latest")
    if not latest:
        print("未找到可唯一确定的扫描，请运行采样预检。")
        return 2
    # Python 再从同一份原始文件解析。两次读取之间若游戏重写了最新扫描则中止。
    matches = []
    for file in (retail / "WTF/Account").glob("*/SavedVariables/WoWButlerExporter.lua"):
        dump = converter.parse_saved_variables(file)
        run = dump["meta"]["run_id"]
        if run > latest["run"]:
            raise ValueError("changed scan")
        if run == latest["run"]:
            matches.append(dump)
    if len(matches) != 1:
        raise ValueError("ambiguous scan")
    if sample.returncode not in (0, 2):
        raise ValueError("preflight failed")
    print("扫描", latest["run"], "· 与隔离迁移后的已验快照比较，无生产操作。")
    for reason in summary["reasons"]:
        print("须复核", reason)
    snap = source / "reviewed-B.json"
    checker = SCRIPTS / "check-loot-release.cjs"
    if subprocess.run(["node", checker, "--snapshot", snap], check=False).returncode:
        print("本机隔离快照与审核基准不同，未继续。")
        return 2
    dictionary, existing = inputs(json.loads((source/"raw.json").read_bytes()), json.loads(snap.read_bytes()))
    root = base / "loot-reviews"
    root.mkdir(exist_ok=True, parents=True)
    out = Path(tempfile.mkdtemp(prefix=latest["run"]+"-", dir=str(root)))
    for name, obj in (("dict", dictionary), ("existing", existing)):
        (out/(name+".json")).write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
    args = ["--input", "selected", "--dict", str(out/"dict.json"), "--existing", str(out/"existing.json"),
            "--outdir", str(out), "--loot-only", "--strict"]
    result = converter.main(args, selected=matches[0])
    if sample.returncode or result:
        print("仅留存差异，发布核对未通过。")
        return 2
    print("文件比对通过。未批准发布，未自动更新审核基准。")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, KeyError, TypeError, ValueError, converter.LuaParseError):
        sys.exit("无法完成离线核对，请检查本机客户端、导出文件、字典及隔离快照。")
