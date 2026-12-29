"""启动一次本机离线对账。只读客户端与核准材料，无网络请求、数据库写入或角色导出。"""
import contextlib
from datetime import datetime
import hashlib
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import time

import skill_review
import mechanic_review
from review_latest import SCRIPTS, converter, node, preflight, select, strict

ROOT = SCRIPTS.parent
PLUGIN = "WoWButlerExporter"
EFFECT_CHECK = SCRIPTS/"wjdc/check-upgrade-effects.cjs"
TOOLTIPS = "upgrade-tooltips.json"
MARKS = {"waiting": "尚无完整的自动采集样本", "matched": "所列样本核对通过",
         "blocked": "有差异或缺项，需复核", "error": "本机核对未完成，将重试"}
PHYSICAL_MARKS = {"missing": "待采集", "partial": "部分已核对", "matched": "支持的档位均已核对",
                  "blocked": "有差异或材料不符，需复核"}
STATES = {"waiting": "等待安全时机", "running": "扫描中，尚未取得新结果",
          "interrupted": "本轮中断，保留旧结果", "failed": "本轮失败，保留旧结果",
          "done": "已完成", "disabled": "已关闭", "partial": "本轮有未取得的提示"}
REASONS = {"group": "组队", "instance": "在副本内", "combat": "战斗中", "journal": "正在使用冒险手册",
           "rest": "等待在休息区静止且未施法", "loading": "加载中", "disabled": "已关闭", "timeout": "超时",
           "error": "执行异常", "incomplete": "采样不完整", "leave": "离开世界", "manual": "手动导出",
           "ready": "等待开始"}


def fingerprint(retail, source, root):
    # 不以修改时间判断新扫描。时间只用于检测正在改写的文件，缓存键不含账号路径。
    files = sorted((retail/"WTF/Account").glob("*/SavedVariables/WoWButlerExporter.lua"))
    fixed = [retail.parent/".build.info", source/"raw.json", source/"reviewed-B.json",
             ROOT/"data/loot-checks-s2.json", SCRIPTS/"check-loot-release.cjs",
             SCRIPTS/"wjdc_convert.py", SCRIPTS/"validate-export.js", SCRIPTS/"wjdc/check-sample.cjs",
             SCRIPTS/"wjdc/review_latest.py", Path(skill_review.__file__), Path(__file__), EFFECT_CHECK, ROOT/"js/lootUpgradeEffects.js"]
    if (root/TOOLTIPS).is_file():
        fixed.append(root/TOOLTIPS)
    for base in (ROOT/"addon", retail/"Interface/AddOns"):
        fixed.extend(base/PLUGIN/name for name in skill_review.FILES)
    digest = hashlib.sha256()
    for f in fixed:
        digest.update(hashlib.sha256(f.read_bytes()).digest())
    policy = digest.hexdigest()
    for f in files:
        digest.update(hashlib.sha256(f.read_bytes()).digest())
    return digest.hexdigest(), files, policy


def activity(tables):
    # 只允许受控状态名，不能将插件保存的任意字符串复制进报告。
    states = [t.get("WJDCAutoState") for t in tables if isinstance(t.get("WJDCAutoState"), dict)]
    if not states:
        return None
    s = max(states, key=lambda entry: max(entry.get("attempt") or 0, entry.get("success") or 0))
    status = s.get("status") if s.get("enabled") is not False else "disabled"
    if status not in STATES:
        status = "waiting"
    return {"status":status, "reason":s.get("reason") if s.get("reason") in REASONS else None}


def physical_input(tables):
    # 实物和手册分别更新。传入所有账号中的实物白名单字段，不带角色、账号、时间和背包位置。
    # 时间变化不触发重算。保留损坏材料的占位，避免误当作没有材料。
    batches = []
    for saved in tables:
        data = saved.get("WJDCItemEvidence")
        if data is None:
            continue
        if not isinstance(data, dict):
            batches.append(None)
            continue
        batch = {k:data[k] for k in ("schema","addon","build","status","pending") if data.get(k) is not None}
        rows = data.get("rows")
        if rows == []:
            rows = {}
        if isinstance(rows, dict) and all(isinstance(k, str) for k in rows):
            batch["rows"] = {key: {k:row[k] for k in ("id","ilvl","effect","conflict") if k in row}
                              if isinstance(row, dict) else None for key,row in rows.items()}
        batches.append(batch)
    return json.dumps(batches, sort_keys=True).encode() if batches else b""


def review(retail, source, files, root, policy, prev):
    pre = preflight(retail, loot_only=True)
    latest = pre["latest"]
    reasons = list(pre["reasons"])
    result = {"status":"blocked", "source":None, "run":None, "client":pre["client"],
              "reference":pre["reference"], "reasons":reasons, "checks":[]}
    if pre["unreadable"] or pre["ambiguous"]:
        return result
    tables = [converter.parse_saved_tables(f) for f in files]
    result["activity"] = activity(tables)
    result["capture"] = skill_review.capture_status(tables, "items")
    if not latest:
        if pre["verified"] and pre["client"] == pre["reference"]:
            result.update(status="waiting", reasons=[])
        return result
    dump = select(tables, latest, loot_only=True)
    result.update(source="auto" if latest["automatic"] else "manual", run=latest["run"],
                  addon=latest["addon"], build=latest["build"],
                  counts={k:latest[k] for k in ("rows","levels","matched","required","matchedLevels","issues")})
    # 中断或不完整的手动样本也不能覆盖为成功。其余有差异的完整样本仍做逐件核对。
    if not pre["verified"] or not latest["full"] or latest["failed"]:
        return result
    # 退出时其它插件状态、手动角色档案和 Lua 字段顺序可能改变。只对有效载荷或基准变化重算。
    physical = physical_input(tables)
    key = hashlib.sha256((policy + json.dumps(dump, sort_keys=True)).encode() + physical).hexdigest()
    if prev.get("evidenceKey") == key and prev.get("status") in ("matched", "blocked"):
        return dict(prev, activity=result["activity"], capture=result["capture"])
    result["evidenceKey"] = key
    with tempfile.TemporaryDirectory(prefix=".checking-", dir=root) as folder:
        out = Path(folder)
        # 普通命令行输出包括临时目录。定时报告只保留审核工具打印的编号、固定原因和计数。
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            code = strict(source, out, dump, result["checks"])
        if (out/"loot-evidence.json").is_file():
            evidence = json.loads((out/"loot-evidence.json").read_bytes())
            if evidence["unmatched"]:
                reasons.append("手册中有 %d 条未匹配来源。" % evidence["unmatched"])
        if code:
            reasons.append("严格核对未通过，请查看下方编号和差异。")
        if not code and not reasons:
            args = [EFFECT_CHECK, source/"reviewed-B.json", out/"loot-evidence.json"]
            if (root/TOOLTIPS).is_file():
                args.append(root/TOOLTIPS)
            # 标准输入只在内存中使用。实物资料不进命令行、临时文件或合并导出。
            fx = node(*args, "--saved", input=physical) if physical else node(*args)
            result["effects"] = json.loads(fx.stdout)
            if fx.returncode:
                reasons.extend(result["effects"]["issues"])
        if not code and not reasons:
            result["status"] = "matched"
    return result


def markdown(report):
    lines = ["# 魔兽管家 · 副本掉落本机对账", "", "**%s**　%s" % (MARKS[report["status"]],report["at"]), ""]
    if report.get("capture"):
        lines.append("- 实物采集　" + skill_review.capture_text(report))
    a = report.get("activity")
    if a:
        reason = REASONS.get(a["reason"]) if a["status"] != "done" else None
        lines.append("- 插件状态　" + STATES[a["status"]] + (" · " + reason if reason else ""))
        if a["status"] in ("interrupted", "failed", "running", "waiting") and report.get("run"):
            lines.append("- 尚未收到本轮自动采集新结果，以下对账沿用已有样本。")
    if report.get("run"):
        label = "自动采集" if report["source"] == "auto" else "手动全量导出"
        lines.append("- 本次核对的样本　%s　%s　插件 %s　客户端 %s" %
                     (label,report["run"],report["addon"],report["build"]))
        if report["source"] == "manual":
            lines.append("- 当前依据为手动样本，尚不能据此确认游戏内自动采集成功。")
        lines.append("- 手册 {rows} 行、{levels} 档。本季命中 {matched}/{required} 件、{matchedLevels} 档。".format(**report["counts"]))
    if report.get("reference"):
        lines.append("- 本机当前客户端 %s　核准基准 %s" % (report["client"],report["reference"]))
    lines.extend("- " + why for why in report["reasons"])
    if report.get("checks"):
        lines.extend(["", "## 逐项核对", ""])
        lines.extend("- " + check for check in report["checks"])
    fx = report.get("effects")
    if fx and "anchors" in fx:
        lines.extend(["", "## 五件地下城装备特效", "",
                      "- 手册 276 / 292 符合 %d / 10 档，时空漫游 266 符合 %d / 4 档。" %
                      (fx["anchors"], fx["timewalking"]),
                      "- 以上为倍率校准资料。高于 292 的实物提示相符 %d 档。" % len(fx["items"])])
        if fx["items"]:
            lines.append("- 已对照的物品编号 / 装等　" + "、".join(fx["items"]))
        physical = fx.get("physical")
        if physical:
            statuses = [STATES[s] for s in physical["states"]]
            lines.append("- 高装等实物　%s。扫描状态　%s。" %
                         (PHYSICAL_MARKS[physical["status"]], "、".join(statuses) or "尚无有效插件记录"))
            if physical["pending"]:
                lines.append("- 仍有 %d 份提示未取到，未据此判定特效。" % physical["pending"])
            if any(s != "done" for s in physical["states"]):
                lines.append("- 扫描未全部完成或已关闭。仅核对已保存的有效实物，不代表本次登录取得新样本。")
            lines.append("- 相符来源　插件 %d 档，手工 %d 档。同一物品同一装等只计一次。" %
                         (physical["automatic"], physical["manual"]))
            missing, disputed = physical["missing"], physical["disputed"]
            if missing or disputed:
                lines.append("- 未采到 %d 档，差异或冲突 %d 档。未确认的档位仍为推算。" %
                             (len(missing), len(disputed)))
            if missing:
                levels = {}
                for key in missing:
                    item, level = key.split("/")
                    levels.setdefault(item, []).append(level)
                for item, values in levels.items():
                    lines.append("  - %s 待采装等　%s" % (item, "、".join(values)))
        lines.append("- 手册不会导出大秘境、宝库或升级实物。未单独核对的装等仍为推算。")
    else:
        lines.append("- 尚未完成全量手册及特效基准核对，实物验证待处理。")
    if report.get("lastMatch"):
        lines.extend(["", "上次通过核对的样本编号　" + report["lastMatch"]])
    lines.extend(["", "只读本机导出、核准资料和可选的实物提示。未上传、未修改网站数据或更新核准基准。", ""])
    return "\n".join(lines)


def replace(file, text):
    with tempfile.NamedTemporaryFile(delete=False, dir=file.parent, encoding="utf-8", mode="w") as tmp:
        tmp.write(text)
    try:
        os.replace(tmp.name, file)
    finally:
        Path(tmp.name).unlink(missing_ok=True)


def run(retail, source, root):
    state = root/"latest.json"
    page = root/"latest.md"
    try:
        prev = json.loads(state.read_bytes())
        if not isinstance(prev,dict):
            prev = {}
    except (OSError, ValueError):
        prev = {}
    try:
        signature, files, policy = fingerprint(retail, source, root)
        if prev.get("input") == signature and page.is_file() and prev.get("status") in ("matched","waiting","blocked"):
            return 2 if prev["status"] == "blocked" else 0
        if any(time.time()-f.stat().st_mtime < 2 for f in files):
            time.sleep(0.5)
            if fingerprint(retail, source, root)[0] != signature:
                return 0  # 写入未稳定，保留之前结果，不记录新指纹
        report = review(retail, source, files, root, policy, prev)
        if fingerprint(retail, source, root)[0] != signature:
            return 0
        report["input"] = signature
    except FileNotFoundError:
        report = {"status":"error","reasons":["未找到客户端、插件、审核材料或本机核对工具。"]}
    except Exception:
        # 原始解析错误可能包含角色名称、账号路径或装备描述，禁止输出或保存。
        report = {"status":"error","reasons":["未能读取或核对本机资料。请核实游戏版本、导出文件和审核材料。"]}
    if report["status"] == "matched":
        report["lastMatch"] = report["run"]
    elif prev.get("lastMatch"):
        report["lastMatch"] = prev["lastMatch"]
    report["at"] = datetime.now().astimezone().isoformat(timespec="seconds")
    replace(page, markdown(report))
    replace(state, json.dumps(report, ensure_ascii=False, indent=2)+"\n")
    return {"error":1,"blocked":2}.get(report["status"], 0)


def main():
    base = Path(os.environ["LOCALAPPDATA"])/"WoWButler"
    root = Path(os.environ.get("WJDC_REVIEW_DIR") or base/"loot-reviews")
    source = Path(os.environ.get("WJDC_REFERENCE_DIR") or base/"preview"/"loot-refresh")
    retail = Path(os.environ.get("WOW_RETAIL_DIR") or "C:/Azeroth/World of Warcraft/_retail_")
    root.mkdir(exist_ok=True, parents=True)
    with (root/".review.lock").open("a+b") as lock:
        if os.name == "nt":
            import msvcrt
            lock.seek(0)
            try:
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError:
                return 0  # 已有任务在执行。句柄关闭或进程退出后自动解锁。
        if os.name == "nt":
            from run_when_idle import game_open
            if game_open():
                return 0
        loot = run(retail, source, root)
        if os.name == "nt" and game_open():
            return loot  # 游戏若已重开，本次不再读存档，下次空闲继续。
        skills = skill_review.run(retail, root, replace)
        mechanics = 0
        if os.name != "nt" or not game_open():
            mechanics = mechanic_review.run(retail, root, replace)
        return 1 if 1 in (loot, skills, mechanics) else (loot or skills or mechanics)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        if sys.stderr:
            print("本机对账结果未能保存，请检查目录和写权限。", file=sys.stderr)
        sys.exit(1)
