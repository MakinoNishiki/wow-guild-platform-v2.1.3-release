"""REQ-200. Offline review candidates, never imported by the public site.

Only natural class/spec sources that lacked a trustworthy learning level at
release are eligible. Never propagate a result to an unobserved specialization,
race, spell rank or override. Parsing delegates to the non-executing SV parser.
"""
from collections import defaultdict
from datetime import datetime
from hashlib import sha256
import json
from pathlib import Path
import time

from review_latest import SCRIPTS, converter, preflight

BUILD = "12.1.7.71586"
ADDON = "1.0.34"
PLUGIN = "WoWButlerExporter"
TARGETS = Path(__file__).with_name("skill-level-targets.json")
TARGET_HASH = "716fb20bc51baef8b4a1d980c8b1388ad97075af9914d26263066f4d5965ca06"
LUA_HASH = "0648601020ad44b6f9decfea14378796b22495ae6350b974eff6fb6135758029"
FILES = ["SkillLevelTargets.lua", "MechanicTargets.lua"] + [
    PLUGIN+x for x in (".toc", ".lua", "_Auto.lua", "_Skills.lua", "_Probe.lua", "_Mechanics.lua")]
STATES = {"done", "waiting", "disabled", "interrupted", "partial", "running", "failed"}
REASON = {"missing":"无等级记录", "zero":"零值", "low":"早于专精选择"}
RESULT = {"candidate":"待审核", "waiting":"待采集", "conflict":"冲突", "review":"需复核"}
CAPTURE = {
    "missing":"未找到正式服导出器存档", "legacy":"已有存档，尚未收到当前插件的进入世界记录",
    "delay":"等待进入世界后的安全时段", "combat":"战斗中暂停", "instance":"副本内暂停",
    "group":"组队中暂停", "journal":"正在使用冒险手册", "disabled":"已关闭自动采集",
    "rest":"等待在休息区静止且未施法", "loading":"等待加载", "busy":"等待其他采集结束",
    "running":"当前专精正在分批检查",
    "identity":"当前专精或有效等级暂不适用", "api":"插件接口暂不可用",
    "unsupported":"客户端或存档版本待核", "partial":"读数不全或存在冲突",
    "empty":"已检查，未取得符合条件的目标", "done":"已取得读数，见下方核对结果",
    "cached":"沿用当天检查结果", "unknown":"无可识别的采集状态"
}


def capture_status(tables, field):
    # 多账号分开观察，仅汇总固定类别。不记录账号、时间、角色或原始错误。
    marks = set()
    for saved in tables:
        state = saved.get("WJDCAutoState")
        info = state.get("capture") if isinstance(state, dict) else None
        if not isinstance(info, dict) or info.get("addon") != ADDON:
            continue
        mark = info.get(field) if info.get("build") == BUILD else "unsupported"
        marks.add(mark if isinstance(mark, str) and mark in CAPTURE and mark not in ("missing","legacy") else "unknown")
    return sorted(marks) or ["legacy" if tables else "missing"]


def capture_text(report):
    return "导出器 " + ADDON + " · " + "、".join(CAPTURE[value] for value in report["capture"])


def targets():
    raw = TARGETS.read_bytes().replace(b"\r\n", b"\n")
    data = json.loads(raw)
    lua = (SCRIPTS.parent/"addon"/PLUGIN/FILES[0]).read_bytes().replace(b"\r\n", b"\n")
    if (sha256(raw).hexdigest() != TARGET_HASH or data["build"] != BUILD
            or sha256(lua).hexdigest() != LUA_HASH):
        raise ValueError("target mismatch")
    return {r["id"]:r for r in data["targets"]}


def fingerprint(retail):
    files = sorted((retail/"WTF/Account").glob("*/SavedVariables/WoWButlerExporter.lua"))
    fixed = [retail.parent/".build.info", TARGETS, Path(__file__), SCRIPTS/"wjdc_convert.py",
             SCRIPTS/"wjdc/review_latest.py", SCRIPTS.parent/"data/loot-checks-s2.json",
             SCRIPTS/"wjdc/check-sample.cjs", SCRIPTS/"validate-export.js", SCRIPTS/"check-loot-release.cjs"]
    for base in (SCRIPTS.parent/"addon", retail/"Interface/AddOns"):
        fixed.extend(base/PLUGIN/name for name in FILES)
    digest = sha256()
    for path in fixed + files:
        digest.update(sha256(path.read_bytes()).digest())
    return digest.hexdigest(), files


def integer(value, low, high):
    return type(value) is int and low <= value <= high


def compare(tables):
    ref = targets()
    rejected = 0
    states = set()
    observed = defaultdict(lambda: defaultdict(set))
    disputed = set()
    # Keep only known keys and validated numbers. Neither raw SV rows, accounts,
    # timestamps, player level, nor diagnostic strings travel into reports.
    for saved in tables:
        batch = saved.get("WJDCSkillEvidence")
        if batch is None:
            continue
        if (not isinstance(batch, dict) or not integer(batch.get("schema"),1,1)
                or batch.get("build") != BUILD or batch.get("addon") not in ("1.0.32", "1.0.33", ADDON)
                or not isinstance(batch.get("status"),str) or batch["status"] not in STATES
                or not isinstance(batch.get("rows"),dict) or len(batch["rows"]) > 10000):
            rejected += 1
            continue
        states.add(batch["status"])
        for key,r in batch["rows"].items():
            if not isinstance(r,dict):
                rejected += 1
                continue
            i,c,s,race,player,a,b = (r.get(k) for k in (
                "id","classId","specId","raceId","playerLevel","spellLevel","bookLevel"))
            third = r.get("currentLevel")
            if (not integer(i,1,10**7) or i not in ref or not integer(c,1,13)
                    or not integer(s,1,10000) or s not in ref[i]["source"].get(str(c),())
                    or not integer(race,1,255) or key != f"{i}/{c}/{s}/{race}"
                    or not integer(player,1,90) or not integer(a,1,player) or not integer(b,1,player)
                    or third is not None and not integer(third,1,player)
                    or type(r.get("conflict",False)) is not bool
                    or not integer(r.get("at"),1,int(time.time())+86400)):
                rejected += 1
                continue
            observed[i][(c,s,race)].add((a,b,third or 0,r.get("conflict",False)))
            if a != b or third and third != a or r.get("conflict"):
                disputed.add(i)
    result = []
    counts = dict.fromkeys(RESULT,0)
    for i,target in ref.items():
        entries = observed.get(i,{})
        rows, levels = [], set()
        for (c,s,race),values in sorted(entries.items()):
            for a,b,third,conflict in sorted(values):
                evidence = dict(classId=c,specId=s,raceId=race,spellLevel=a,bookLevel=b)
                if conflict:
                    evidence["conflict"] = True
                if third:
                    evidence["currentLevel"] = third
                rows.append(evidence)
                levels.add(a)
        state = "waiting"
        if rows:
            if i in disputed or len(levels) != 1:
                state = "conflict"
            elif (min(levels) < (10 if target["kind"]=="spec" else 1)
                  or target["flags"] or target["reason"] == "low"):
                state = "review"
            else:
                state = "candidate"
        counts[state] += 1
        # No automatic learnLevel field. A reviewer must establish applicability
        # beyond these observed contexts before changing the published catalogue.
        result.append(dict(target, status=state, observations=rows))
    status = ("blocked" if rejected or counts["conflict"] else
              "waiting" if not observed else "review")
    return dict(status=status, counts=counts, rejected=rejected, states=sorted(states), skills=result)


def markdown(report):
    text = ["# 魔兽管家 · 技能习得等级本机对账", "",
            f"国服 {BUILD} · 导出器 {ADDON} · {report['at']}", "",
            "仅供逐项审核，未写入网站。只代表已观察到的职业、专精及种族组合。角色等级与技能等级不当作习得等级。", ""]
    if "skills" not in report:
        return "\n".join(text + ["未能核对客户端、插件版本、目标清单或存档。保留未知，不使用旧结论。", ""])
    if report.get("capture"):
        text.extend([capture_text(report), ""])
    text.append("　".join(f"{label} {report['counts'][key]}" for key,label in RESULT.items()))
    if report["rejected"]:
        text.append(f"版本或结构不符的批次或记录 {report['rejected']} 个，已隔离，本次禁止直接采用。")
    if not report["states"]:
        text.append("尚未收到有效技能记录。仅在正式服单人休息区空闲时检查当前专精，退出游戏后对账。")
    else:
        text.append("采集状态　" + "、".join(report["states"]))
    text += ["", "冲突包括多接口不一致、同一技能不同来源或历史读数不一致。专精替换、进阶、混合来源及异常低等级均须额外复核。",
             "", "| ID | 技能 | 原缺口 | 结果 | 实测等级（法术 / 法术书 / 可选等级记录） |", "|---:|---|---|---|---|"]
    for r in report["skills"]:
        samples = sorted({str(x["spellLevel"]) + "/" + str(x["bookLevel"]) +
                          ("/" + str(x["currentLevel"]) if "currentLevel" in x else "")
                          for x in r["observations"]})
        text.append("| %d | %s | %s | %s | %s |" % (r["id"],r["name"],REASON[r["reason"]],
                    RESULT[r["status"]],"、".join(samples) or "—"))
    return "\n".join(text) + "\n"


def run(retail,root,replace):
    state,page = root/"skills-latest.json",root/"skills-latest.md"
    try:
        signature,files = fingerprint(retail)
        if state.exists() and page.exists():
            try:
                old = json.loads(state.read_bytes())
                if isinstance(old,dict) and old.get("input")==signature and old.get("status") in ("waiting","review","blocked"):
                    return 2 if old.get("status")=="blocked" else 0
            except ValueError:
                pass
        if any(time.time()-p.stat().st_mtime < 2 for p in files):
            return 0  # writes may still be settling
        pre = preflight(retail,loot_only=True)
        if not (pre["verified"] and pre["client"] == BUILD and pre["addon"] == ADDON):
            raise ValueError("version mismatch")
        tables = [converter.parse_saved_tables(p) for p in files]
        report = compare(tables)
        report["capture"] = capture_status(tables,"skills")
        if fingerprint(retail)[0] != signature:
            return 0
        report["input"] = signature
    except Exception:
        # Never include raw errors from Lua, node, filenames or account directories.
        report = {"status":"error"}
    report.update(build=BUILD,addon=ADDON,targets=TARGET_HASH,
                  at=datetime.now().astimezone().isoformat(timespec="seconds"))
    replace(page,markdown(report))
    replace(state,json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    return {"blocked":2,"error":1}.get(report["status"],0)
