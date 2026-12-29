"""REQ-200 · 84 mechanics. Compare local, non-executed SV rows after game exit.

Rows are display observations scoped to a specialization and context. This
module has no path for writing the catalogue, calling a service, or emitting
player text, account paths, log messages or role identifiers.
"""
from collections import Counter, defaultdict
from datetime import datetime
from hashlib import sha256
import json
import math
from pathlib import Path
import time

import mechanic_fields as fields
import skill_review as levels
from review_latest import SCRIPTS, converter, preflight
from skill_review import ADDON, BUILD, PLUGIN, integer

BATCH = "req200-84-v1"
TARGETS = Path(__file__).with_name("mechanic-targets.json")
TARGET_HASH = "61c4a1ced3ea7ff1a6f8070a5cc822cb6dedf1183a01a944905ca00ed6e2d2af"
LUA = SCRIPTS.parent/"addon"/PLUGIN/"MechanicTargets.lua"
LUA_HASH = "393ac256744da338ad9ee51c4cdcb91b968a78183d6df1e717b85277b0d7b91f"
HEADER = {"schema":1, "addon":ADDON, "build":BUILD, "batch":BATCH, "locale":"zhCN"}
STATES = ("waiting", "running", "done", "partial", "interrupted")
RESULT = {"waiting":"待采", "unreadable":"缺有效字段", "partial":"部分字段或分支",
          "display":"说明候选", "condition":"条件待对照", "contrast":"已有条件对照",
          "external":"仍需独立证据", "conflict":"冲突隔离"}
GROUPS = {"A1":"固定说明", "A2":"资源范围", "B1":"状态或属性", "B2":"等级法力",
          "C1":"浮动区间", "C2":"缺少计算依据", "C3":"需触发证据"}
SPECS = {63:"火焰",64:"冰霜",65:"神圣",66:"防护",70:"惩戒",102:"平衡",103:"野性",104:"守护",
         105:"恢复",250:"鲜血",251:"冰霜",252:"邪恶",254:"射击",255:"生存",256:"戒律",
         259:"奇袭",260:"狂徒",261:"敏锐",262:"元素",263:"增强",264:"恢复",265:"痛苦",
         266:"恶魔学识",267:"毁灭",268:"酒仙",269:"踏风",270:"织雾",577:"浩劫",581:"复仇",
         1467:"湮灭",1468:"恩护",1473:"增辉",1480:"噬灭"}
CLASSES = "无 战士 圣骑士 猎人 潜行者 牧师 死亡骑士 萨满祭司 法师 术士 武僧 德鲁伊 恶魔猎手 唤魔师".split()
STATS = {"ap":"攻击强度", "sp":"各学派最高法强", "heal":"治疗加成", "intellect":"智力",
         "mastery":"精通点", "masteryEffect":"精通效果", "masteryCoeff":"精通系数",
         "haste":"急速", "versatility":"全能", "maxMana":"最大法力"}
# Only known fields can distinguish observations. Never treat a missing stat as zero.
# Context controls do not prove an aura is active or establish causality.
FACTORS = {
    162243: ("258876",), 344859: ("258876",), 267316: ("mastery", "405278", "404512"),
    384376: ("31884", "389539", "231895"), 394088: ("31884", "216331"),
    30884: ("rank",), 185314: ("haste",), 42650: ("mastery", "versatility", "ap"),
    288848: ("mastery", "versatility", "ap"), 1241705: ("mastery", "versatility", "ap"),
    390378: ("mastery", "sp", "versatility"), 394046: ("mastery", "sp", "versatility"),
    424113: ("mastery",), 433831: ("mastery", "ap"), 206416: ("mastery", "ap"),
    358267: ("mastery", "375517"), 431874: ("mastery",)
}


def targets():
    raw = TARGETS.read_bytes().replace(b"\r\n", b"\n")
    if (sha256(raw).hexdigest() != TARGET_HASH or
            sha256(LUA.read_bytes().replace(b"\r\n", b"\n")).hexdigest() != LUA_HASH):
        raise ValueError("mechanic manifest drift")
    data = json.loads(raw)
    rows = {t["id"]:t for t in data["targets"]}
    scopes = {(i,s) for i,t in rows.items() for src in t["source"] for s in src["specIds"]}
    if (any(data[k] != HEADER[k] for k in ("batch","build","locale")) or
            len(rows) != 84 or rows.keys() != fields.GAPS.keys() or rows.keys() != fields.CUES.keys() or
            len(scopes) != 105 or {s for _,s in scopes} != SPECS.keys() or
            Counter(fields.GAPS[i][0][0] for i in rows) != {"A":27,"B":24,"C":33}):
        raise ValueError("mechanic scope drift")
    return rows


def validate(ref, key, r, now):
    if not isinstance(r, dict):
        return False
    i,c,s,at = (r.get(k) for k in ("id","classId","specId","at"))
    if (not integer(i,1,10**7) or i not in ref or i == 105174 or not integer(c,1,13)
            or not integer(s,1,10000) or not integer(at,1,now+86400) or key != f"{i}/{c}/{s}/{at}"
            or any(not integer(r.get(k),1,90) for k in ("playerLevel","effectiveLevel"))
            or r["playerLevel"] != r["effectiveLevel"]
            or any(not integer(r.get(k),1,10**7) for k in ("baseId","displayId","overrideId"))
            or r.get("known") is not True or r.get("name") != ref[i]["name"]):
        return False
    entry = ref[i]
    src = next((x for x in entry["source"] if x["classId"] == c and s in x["specIds"]), None)
    if not src or ("heroId" in r and not integer(r["heroId"],1,10000)):
        return False
    if "heroId" in src and r.get("heroId") != src["heroId"]:
        return False
    if i == 1250273:
        if (r["displayId"] != 105174 or r["baseId"] not in (172,i) or
                r["overrideId"] not in (i,105174)):
            return False
    elif r["baseId"] != i or r["overrideId"] != i:
        return False
    trait = entry["kind"] in ("trait","hero")
    if r.get("source") != ("trait" if trait else "book"):
        return False
    ids = ("entryId","nodeId","definitionId")
    if trait:
        if not integer(r.get("rank"),1,100) or not all(integer(r.get(k),1,10**7) for k in ids):
            return False
        if not any(l["spell"] == i and l["via"] == "SpellID" and (l["visible"] or i) == r["displayId"] and
                   (l["entry"],l["node"],l["definition"]) == tuple(r[k] for k in ids)
                   for l in entry["traitLinks"]):
            return False
    elif r["displayId"] != i or any(k in r for k in (*ids,"rank")):
        return False
    stats, mods = r.get("stats",{}), r.get("modifiers",{})
    if not isinstance(stats,dict) or not isinstance(mods,dict):
        return False
    if any(k not in STATS or type(x) not in (int,float) or not 0 <= x < 10**9
           or not math.isfinite(x) for k,x in stats.items()):
        return False
    if any(k not in set(map(str,entry["modifiers"])) or not integer(v,0,1) for k,v in mods.items()):
        return False
    texts = [r[k] for k in ("description","tooltip") if k in r]
    return bool(texts) and all(isinstance(t,str) and t.strip() and len(t.encode()) <= 1200 for t in texts)


def condition(target, row):
    prefix = fields.GAPS[target["id"]][0]
    context = {k:row[k] for k in ("playerLevel","effectiveLevel","heroId","entryId","rank") if k in row}
    mods = row.get("modifiers",{})
    context.update(mods)
    if not prefix.startswith("A"):
        context.update(row.get("stats",{}))
    return context


def observation(i, context, rows):
    readings = defaultdict(lambda: defaultdict(set))
    for row in rows:
        for label, options in fields.read_fields(i,row["specId"],row).items():
            for numbers, sources in options.items():
                readings[label][numbers].update(sources)
    conflicts, uncertain, measures = [], [], []
    for label, options in sorted(readings.items()):
        if len(options) > 1:
            conflicts.append(label)
        if () in options:
            uncertain.append(label)
        for values, sources in sorted(options.items()):
            if values:
                measures.append(dict(field=label, values=list(values), sources=sorted(sources)))
    result = dict(context=context, readings=measures)
    if conflicts:
        result["conflicts"] = conflicts
    if uncertain:
        result["invalid"] = uncertain
    if not conflicts and not uncertain and measures:
        # This is a comparison with a predicted display, not a confirmed mechanic.
        mastery = context.get("mastery")
        if i in (358267,431874) and mastery is not None and (i != 358267 or "375517" in context):
            expected = (6 if i == 358267 else 15) * (1 + 0.005*mastery)
            if i == 358267:
                expected += 4*context["375517"]
            value = measures[0]["values"][0]
            result["durationCheck"] = dict(expectedSeconds=round(expected,5),
                                           differenceSeconds=round(value-expected,5))
    return result


def contrasts(target, samples):
    """Pair B observations only within a specialization and stable known context.

    Permit varying mastery effect with mastery points and mana with level. No
    inference from repeats, scaled-down characters or differing hidden states.
    """
    i = target["id"]
    group = fields.GAPS[i][0]
    if not group.startswith("B"):
        return []
    required = set(map(str,target["modifiers"]))
    axes = FACTORS[i] if group == "B1" else ("playerLevel",)
    required.update(axes)
    if group == "B2":
        required.add("maxMana")
    pairs = []
    for axis in axes:
        ignore = {axis}
        if axis == "mastery":
            ignore.add("masteryEffect")
        if axis == "playerLevel":
            ignore.update(("maxMana","effectiveLevel"))
        unique = {}
        for index, sample in enumerate(samples):
            ctx = sample["context"]
            if (not required <= ctx.keys() or ctx["playerLevel"] != ctx["effectiveLevel"]
                    or "conflicts" in sample or "invalid" in sample
                    or len(sample["readings"]) != len(fields.CUES[i])):
                continue
            fixed = tuple(sorted((k,v) for k,v in ctx.items() if k not in ignore))
            other = unique.setdefault(fixed,index)
            if ctx[axis] != samples[other]["context"][axis]:
                pairs.append(dict(axis=axis, observations=[other,index]))
    return pairs


def review_branch(target, spec, records):
    i = target["id"]
    group = fields.GAPS[i][0]
    contexts = defaultdict(list)
    for r in records:
        contexts[tuple(sorted(condition(target,r).items()))].append(r)
    samples = [observation(i,dict(ctx),rows) for ctx,rows in sorted(contexts.items())]
    pairs = contrasts(target,samples)
    status = "waiting"
    if any(s.get("conflicts") for s in samples):
        status = "conflict"
    elif any(s["readings"] for s in samples):
        complete = any(not s.get("invalid") and len(s["readings"]) == len(fields.CUES[i]) for s in samples)
        if group.startswith("C"):
            status = "external"
        elif not complete:
            status = "partial"
        elif group.startswith("B"):
            status = "contrast" if pairs else "condition"
        else:
            status = "display"
    elif samples:
        status = "unreadable"
    return dict(specId=spec,status=status,observations=samples,comparisons=pairs)


def compare(tables):
    ref = targets()
    observed = defaultdict(list)
    states, checked = set(), set()
    rejected, accepted, now = 0,0,int(time.time())
    for saved in tables:
        batch = saved.get("WJDCMechanicEvidence")
        if batch is None:
            continue
        if (not isinstance(batch,dict) or not integer(batch.get("schema"),1,1)
                or any(batch.get(k) != v for k,v in HEADER.items()) or batch.get("status") not in STATES
                or not isinstance(batch.get("rows"),dict) or len(batch["rows"]) > 2000):
            rejected += 1
            continue
        states.add(batch["status"])
        history = batch.get("checked")
        if isinstance(history,dict):
            for c in range(2,14):
                for s in SPECS:
                    mark = history.get(f"{c}/{s}")
                    if isinstance(mark,dict) and integer(mark.get("at"),1,now+86400) and integer(mark.get("playerLevel"),1,90):
                        checked.add((c,s))
        for key,row in batch["rows"].items():
            if not validate(ref,key,row,now):
                rejected += 1
                continue
            observed[(row["id"],row["specId"])].append(row)
            accepted += 1
    results = []
    counts = dict.fromkeys(RESULT,0)
    branches = dict.fromkeys(RESULT,0)
    for i,t in ref.items():
        group, gap, needs = fields.GAPS[i]
        specs = sorted({s for src in t["source"] for s in src["specIds"]})
        items = [review_branch(t,s,observed[i,s]) for s in specs]
        statuses = {v["status"] for v in items}
        for v in items:
            v["specChecked"] = (t["source"][0]["classId"],v["specId"]) in checked
            branches[v["status"]] += 1
        status = (next(iter(statuses)) if len(statuses)==1 else
                  "conflict" if "conflict" in statuses else "partial")
        counts[status] += 1
        results.append(dict(id=i,name=t["name"],classId=t["source"][0]["classId"],
                            group=group,gap=gap,needs=needs,status=status,branches=items))
    status = "blocked" if rejected or counts["conflict"] else "review" if accepted else "waiting"
    return dict(status=status, counts=counts, branchCounts=branches, states=sorted(states),
                accepted=accepted, rejected=rejected, skills=results)


def number_text(measure):
    values = "–".join(str(v) for v in measure["values"])
    source = "、".join("法术说明" if s=="description" else "提示" for s in measure["sources"])
    return f"{measure['field']} {values}（{source}）"


def context_text(ctx):
    names = dict(STATS,playerLevel="等级",heroId="英雄分支",entryId="天赋条目",rank="天赋等级")
    return "，".join(names[k] + " " + str(v) if k in names else k + (" 已学" if v else " 未学")
                    for k,v in ctx.items() if k != "effectiveLevel")


def markdown(report):
    lines = ["# 魔兽管家 · 技能机制本机对账", "",
             f"国服 {BUILD} · 导出器 {ADDON} · {report['at']}", ""]
    if "skills" not in report:
        return "\n".join(lines + ["本次未能验证客户端、插件、清单或存档，已暂停采用机制证据，下次退出后重试。",""])
    lines.extend([levels.capture_text(report), "",
                  f"通过结构校验的存档记录 {report['accepted']} 条，隔离 {report['rejected']} 条或批。"
                  "同一条件重复出现只列一次。只有说明或提示中的显示值，未验证实战、未回填网站。", ""])
    if report["status"] == "blocked":
        lines.extend(["**存在冲突或异常记录，须先复核，不可直接采用。**",""])
    lines.extend(["A 组 27 条先核说明，B 组 24 条需条件对照，C 组 33 条仍需独立依据。",
                  "105 个待核分支中，105174 是 1250273 的可见别名，仅记录后者，合计 104 个独立采集目标。"
                  "已查专精未见读数可能是未学、未点选、被替换或接口不可读。", ""])
    for key,name in (("counts","技能 84"),("branchCounts","专精分支 105")):
        lines.append("- " + name + "　" + "　".join(f"{label} {report[key][k]}" for k,label in RESULT.items()))
    lines.extend(["", "已学仅表示法术书认识对应编号，不能证明正受增益。属性按玩家当时状态记录。"
                  "两个说明来源可能使用相同数据，重复或吻合不等于独立验证。", "",
                  "| 组别 | 技能 | 缺口 | 分支与结果 | 还需核对 |", "|---|---|---|---|---|"])
    details = []
    for r in sorted(report["skills"],key=lambda t:(t["group"],t["classId"],t["id"])):
        title = f"{CLASSES[r['classId']]} · {r['name']} {r['id']}"
        branch_text = []
        for branch in r["branches"]:
            label = SPECS[branch["specId"]]
            status = RESULT[branch["status"]]
            if r["id"] == 105174:
                status = "可见别名，见 1250273"
            elif branch["specChecked"] and branch["status"] == "waiting":
                status = "已查专精未见读数"
            branch_text.append(f"{label} · {status}")
            if not branch["observations"]:
                continue
            details.extend(["", f"### {title} · {label} · {status}", ""])
            for pos, sample in enumerate(branch["observations"],1):
                values = "，".join(map(number_text,sample["readings"])) or "没有匹配到目标语句及有效单位"
                details.append(f"- 样本 {pos}　{context_text(sample['context'])}。{values}。")
                if sample.get("conflicts"):
                    details.append("  - 同一条件下读数冲突，已隔离 " + "、".join(sample["conflicts"]))
                if sample.get("invalid"):
                    details.append("  - 零值、反序或超出范围，保留待核 " + "、".join(sample["invalid"]))
                if sample.get("durationCheck"):
                    d = sample["durationCheck"]
                    details.append(f"  - 按精通和已学项试算 {d['expectedSeconds']} 秒，"
                                   f"显示值减试算值为 {d['differenceSeconds']} 秒，仍需排除舍入和临时修正。")
            for pair in branch["comparisons"]:
                a,b = pair["observations"]
                axis = pair["axis"]
                which = STATS.get(axis, {"playerLevel":"等级","rank":"天赋等级"}.get(axis, "已学项 " + axis))
                details.append(f"- 样本 {a+1} 与 {b+1} 可按{which}对照，仅比较已记录条件。")
        lines.append(f"| {r['group']} {GROUPS[r['group']]} | {title} | {r['gap']} | "
                     + "、".join(branch_text) + f" | {r['needs']} |")
    if details:
        lines.extend(["","## 逐项说明读数",*details])
    return "\n".join(lines) + "\n"


def fingerprint(retail):
    key, files = levels.fingerprint(retail)
    digest = sha256(key.encode())
    for p in (TARGETS, Path(__file__), Path(fields.__file__), Path(levels.__file__)):
        digest.update(sha256(p.read_bytes()).digest())
    return digest.hexdigest(), files


def run(retail, root, replace):
    state, page = root/"mechanics-latest.json", root/"mechanics-latest.md"
    try:
        key, files = fingerprint(retail)
        if state.exists() and page.exists():
            try:
                old = json.loads(state.read_bytes())
                if (isinstance(old,dict) and old.get("input")==key and
                        old.get("status") in ("waiting","review","blocked") and
                        old.get("pageHash") == sha256(page.read_bytes()).hexdigest()):
                    return 2 if old["status"] == "blocked" else 0
            except ValueError:
                pass
        if any(time.time()-p.stat().st_mtime < 2 for p in files):
            return 0
        pre = preflight(retail,loot_only=True)
        if not (pre["verified"] and pre["client"] == BUILD and pre["addon"] == ADDON):
            raise ValueError("client mismatch")
        tables = [converter.parse_saved_tables(p) for p in files]
        report = compare(tables)
        report["capture"] = levels.capture_status(tables,"mechanics")
        if fingerprint(retail)[0] != key:
            return 0
        report["input"] = key
    except Exception:
        # Never relay private paths, errors or SV content to the report.
        report = {"status":"error"}
    report.update(HEADER, targets=TARGET_HASH, at=datetime.now().astimezone().isoformat(timespec="seconds"))
    text = markdown(report)
    replace(page,text)
    report["pageHash"] = sha256(page.read_bytes()).hexdigest()
    replace(state,json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    return {"blocked":2,"error":1}.get(report["status"],0)
