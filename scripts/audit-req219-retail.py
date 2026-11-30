"""Rebuild the zhCN player spell-source ledger and exercise the planner against all specializations."""
import argparse
import csv
import hashlib
import io
import json
import subprocess
from collections import defaultdict
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

BUILD = "12.1.5.70961"
ROOT = Path(__file__).resolve().parents[1]
TABLES = ("ChrClasses", "ChrSpecialization", "SkillLine", "SkillLineAbility", "SpecializationSpells",
          "SkillLineXTraitTree", "TraitNode", "TraitNodeXTraitNodeEntry", "TraitNodeEntry", "TraitDefinition", "SpellName")
AXES = ("伤前保护", "伤后治疗", "法力支援", "外部减伤", "打断", "群控")
# The routine PvE interrupt benchmark is independent of the web catalog. Specialization restrictions and
# pet variants were checked against the build in MANIFEST. Keep auxiliary, triggered and encounter-specific
# interrupts out of this benchmark's denominator; the larger spell-source ledger still keeps their rows.
KICKS = {
    6552: (71, 72, 73), 96231: (66, 70), 147362: (253, 254), 187707: (255,),
    1766: (259, 260, 261), 15487: (258,), 47528: (250, 251, 252), 57994: (262, 263, 264),
    2139: (62, 63, 64), 19647: (265, 266, 267), 89766: (266,), 116705: (268, 269),
    78675: (102,), 106839: (103, 104), 183752: (577, 581, 1480), 351338: (1467, 1473),
}
NO_ROUTINE_KICK = {65, 105, 256, 257, 270, 1468}
EVIDENCE = ROOT / "docs" / "evidence"
LEDGER = EVIDENCE / "REQ-219-正式服技能候选.tsv"
REPORT = ROOT / "docs" / "REQ-219-全专精排轴覆盖.md"
MANIFEST = EVIDENCE / "REQ-219-客户端表指纹.json"


def source_url(table):
    return f"https://wago.tools/db2/{table}/csv?build={BUILD}&locale=zhCN"


def fetch_source(table):
    for attempt in range(3):
        try:
            with urlopen(source_url(table), timeout=90) as response:
                data = response.read()
            header = data.partition(b"\n")[0].decode("utf-8-sig").strip()
            if "ID" not in header.split(","):
                raise ValueError(f"{table} 未返回客户端 CSV")
            return data
        except HTTPError as error:
            if attempt == 2 or error.code not in (429, 500, 502, 503, 504):
                raise
        except (URLError, TimeoutError):
            if attempt == 2:
                raise


def read_sources(cache, download, pinned):
    result, hashes = {}, {}
    for table in TABLES:
        path = cache / f"{table}.csv"
        data = path.read_bytes() if path.exists() else None
        expected = pinned.get(table)
        if download and (data is None or not expected or hashlib.sha256(data).hexdigest() != expected):
            data = fetch_source(table)
            if expected and hashlib.sha256(data).hexdigest() != expected:
                raise ValueError(f"{table} 下载内容与锁定版本不符")
            cache.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        if data is None:
            raise SystemExit(f"缺少 {path.name}，请使用 --download 获取固定版本")
        hashes[table] = hashlib.sha256(data).hexdigest()
        result[table] = list(csv.DictReader(io.StringIO(data.decode("utf-8-sig"), newline="")))
    return result, {"build": BUILD, "locale": "zhCN", "sha256": hashes}


def index_by_id(rows):
    return {int(row["ID"]): row for row in rows}


def collect(tables, planner):
    classes = {key: row["Name_lang"] for key, row in index_by_id(tables["ChrClasses"]).items() if 1 <= key <= 13}
    specs = {key: row for key, row in index_by_id(tables["ChrSpecialization"]).items()
             if int(row["ClassID"]) in classes and int(row["OrderIndex"]) < 4 and row["Name_lang"] != "初始"}
    client_to_site = {"萨满祭司": "萨满", "潜行者": "盗贼"}
    site_specs = {}
    for spec, row in specs.items():
        cls = classes[int(row["ClassID"])]
        site_specs[spec] = client_to_site.get(cls, cls) + "·" + ("刺杀" if spec == 259 else row["Name_lang"])
    if len(site_specs) != len(planner) or set(site_specs.values()) != set(planner):
        raise ValueError("客户端与产品专精名册未能一一对应，请核对新增专精或名称")

    spell_names = {int(row["ID"]): row["Name_lang"] for row in tables["SpellName"]}
    line_class = {int(row["ID"]): cls for cls, name in classes.items() for row in tables["SkillLine"]
                  if row["DisplayName_lang"] == name and row["CategoryID"] == "7"}
    tree_class = {int(row["TraitTreeID"]): line_class[int(row["SkillLineID"])] for row in tables["SkillLineXTraitTree"]
                  if int(row["SkillLineID"]) in line_class and row["Variant"] == "0"}
    if len(tree_class) != 13 or len(line_class) != 13 or set(tree_class.values()) != set(classes):
        raise ValueError("13 个可玩职业应分别关联一条职业技能线和一棵活动树")
    # One record per class and spell. Keep all source-row keys, including replacement relations.
    records = defaultdict(lambda: defaultdict(set))
    for row in tables["SkillLineAbility"]:
        line, spell = int(row["SkillLine"]), int(row["Spell"])
        if line in line_class and spell:
            records[line_class[line], spell]["line"].add(f'{line}:{row["ID"]}:{row["AcquireMethod"]}:{row["SupercedesSpell"]}')
    for row in tables["SpecializationSpells"]:
        spec, spell = int(row["SpecID"]), int(row["SpellID"])
        if spec in specs and spell:
            records[int(specs[spec]["ClassID"]), spell]["spec"].add(f'{spec}:{row["ID"]}:{row["OverridesSpellID"]}')
    nodes = index_by_id(tables["TraitNode"])
    entries = index_by_id(tables["TraitNodeEntry"])
    defs = index_by_id(tables["TraitDefinition"])
    for link in tables["TraitNodeXTraitNodeEntry"]:
        node = nodes.get(int(link["TraitNodeID"]))
        if not node or int(node["TraitTreeID"]) not in tree_class:
            continue
        tree = int(node["TraitTreeID"])
        entry = entries[int(link["TraitNodeEntryID"])]
        definition = defs.get(int(entry["TraitDefinitionID"]))
        if definition and int(definition["SpellID"]):
            key = (tree_class[tree], int(definition["SpellID"]))
            records[key]["tree"].add(":".join([str(tree), node["ID"], node["TraitSubTreeID"], entry["ID"],
                                                definition["ID"], definition["OverridesSpellID"], definition["VisibleSpellID"]]))
    buf = io.StringIO()
    writer = csv.writer(buf, delimiter="\t", lineterminator="\n")
    writer.writerow(["ClassID", "客户端职业", "SpellID", "客户端名称", "职业技能线:记录:习得方式:替代",
                     "SpecID:记录:替代", "树:节点:子树:条目:定义:替代:显示法术", "规划器已收录的SpecID"])
    known = {(spec, a["id"]) for spec, display in site_specs.items() for a in planner[display]}
    for (cls, spell), evidence in sorted(records.items()):
        in_catalog = sorted(spec for spec, row in specs.items() if int(row["ClassID"]) == cls and (spec, spell) in known)
        writer.writerow([cls, classes[cls], spell, spell_names.get(spell, ""), *[
            "|".join(sorted(evidence[k])) for k in ("line", "spec", "tree")], "|".join(map(str, in_catalog))])
    return buf.getvalue(), records, site_specs, specs, spell_names


def interrupt_report(records, site_specs, specs, spell_names, planner):
    eligible = {spec for group in KICKS.values() for spec in group}
    if eligible | NO_ROUTINE_KICK != set(specs) or eligible & NO_ROUTINE_KICK:
        raise ValueError("常规打断逐专精复核缺失或冲突")
    lines = ["", "## 第一项逐人核对：国服 PvE 常规打断", "",
             "本项核对可安排在敌方可打断读条上的常规技能，包含日光术和宠物指令。"
             "对具体首领有效的沉默、选择性触发、其他技能附带的打断还需按目标核查。"
             "表中的可用专精须满足对应天赋、距离、形态、宠物和目标条件。"
             "职业技能线、职业树和英雄树都不能单独证明这名团员已经学会。"
             " [技能和宠物的逐条依据](REQ-219-正式服战术技能数据源.md)", "",
             "|专精|该项核对的客户端技能|当前 M8 打断轴能排|缺口或限制|", "|---|---|---|---|"]
    enabled = set()
    for spec, name in sorted(site_specs.items(), key=lambda item: (int(specs[item[0]]["ClassID"]), item[0])):
        expected = [spell for spell, group in KICKS.items() if spec in group]
        for spell in expected:
            # Pet actions are indirect and require Command Demon plus the summoned pet.
            sid = 119898 if spell in (19647, 89766) else spell
            if not spell_names.get(spell) or (int(specs[spec]["ClassID"]), sid) not in records:
                raise ValueError(f"{spec}/{spell} 缺少同版职业、宠物指令或名称证据")
        actual = {a["id"] for a in planner[name] if "打断" in a["axes"]}
        present = [spell for spell in expected if spell in actual]
        if present:
            enabled.add(spec)
        missing = [spell_names[s] for s in expected if s not in actual]
        note = "待接入：" + "、".join(missing) if missing else "可排"
        if not expected:
            note = "本次核对没有常规打断"
        if spec in KICKS[19647]:
            note += "；须确认在场宠物，指令与宠物实际施法共用一次机会"
        if spec == 264:
            note += "；本专精风剪基础冷却 30 秒"
        if actual - set(expected):
            note += "；另有规划器条目待核：" + "、".join(str(s) for s in sorted(actual - set(expected)))
        lines.append(f"|{name}|" + "、".join(f"{spell_names[s]} ({s})" for s in expected or []) +
                     "|" + ("、".join(spell_names[s] for s in present) or "—") + "|" + note + "|")
    lines.extend(["", f"这组常规打断覆盖 {len(eligible)} 个专精（含需要指定宠物的术士）。当前排轴已匹配 {len(enabled)} 个，"
                  f"有 {len(eligible - enabled)} 个仍缺对应技能。其余 {len(NO_ROUTINE_KICK)} 个专精在本次核查范围内没有常规打断。"])
    return lines


def report(records, site_specs, specs, planner, spell_names):
    ids = {a["id"] for abilities in planner.values() for a in abilities}
    mods = {a["id"] for abilities in planner.values() for a in abilities if a["modifiers"]}
    lines = [
        "# 国服正式服专精技能与排轴覆盖", "",
        f"2026-11-30 核对国服 `wow` 产品版本 **{BUILD}**。网站规划器原有部分词条和强化资料取自 `wowt` 测试服 12.1.7.71087，需要按正式服逐项复核。本表分别列出客户端来源和当前规划器的实际分配结果。"
        " [暴雪产品版本](https://us.version.battle.net/v2/products/wow/versions) · [来源核对](REQ-219-正式服战术技能数据源.md)", "",
        f"客户端扫描 13 个职业、{len(specs)} 个专精，共 {len(records):,} 对职业与法术，跨职业去重为 "
        f"{len({spell for _, spell in records}):,} 个法术 ID。规划器收录 {len(ids)} 个不同技能，其中 {len(mods)} 个附有强化试算资料。"
        "客户端记录包含被动、替代、普通输出、英雄天赋及辅助效果，这两个数量不能相除来计算战术技能完成率。", "",
        "## 各专精在现有规划器中能排什么", "",
        "每个单元格计不同法术。对每个专精逐项确认一项技能，使用正式页面的实际分配函数锁定执行者，再检查返回的施放记录。"
        "伤前保护使用自然伤害、集合站位、连续 4 秒的窗口，并确认虔诚光环；抬血测试在末次受击后；回蓝提供友方治疗目标；"
        "打断用 M8 恶意，群控用 M7 心控的第一轮演练。不同窗口可以产生不同结果。0 表示本组合在这个测试中没有可排技能。", "",
        "“自身”统计资料库内以自身为目标的友方技能，包括治疗；该列未模拟各坦克在具体首领下的承伤。"
        "“默认”统计仅凭出战专精就会获得的技能。其余均按已确认天赋或配置测试。", "",
        "|客户端专精 ID|产品专精|已收录|默认|" + "|".join(AXES) + "|自身|",
        "|---:|---|" + "---:|" * (len(AXES) + 3),
    ]
    for spec in sorted(site_specs, key=lambda i: (int(specs[i]["ClassID"]), i)):
        name = site_specs[spec]
        abilities = planner[name]
        counts = [len(abilities), sum(a["innate"] for a in abilities), *[
            sum(axis in a["axes"] for a in abilities) for axis in AXES], sum(a["self"] for a in abilities)]
        lines.append(f"|{spec}|{name}|" + "|".join(map(str, counts)) + "|")
    reach = [sum(any(axis in a["axes"] for a in abilities) for abilities in planner.values()) for axis in AXES]
    lines.extend(["", "在上述样例中至少能提供一项对应技能的专精数为 " +
                  "、".join(f"{axis} {count}" for axis, count in zip(AXES, reach)) + "。各项分母均为 40。"])
    lines.extend(interrupt_report(records, site_specs, specs, spell_names, planner))
    lines.extend(["",
                  "## 排轴还缺哪些依据", "",
                  "六种坦克中，当前资料库没有自身防护与自疗条目的专精为 " +
                  "、".join(site_specs[i] for i in (73, 66, 250, 268, 104, 581)
                            if not any(a["self"] for a in planner[site_specs[i]])) + "。"
                  "例如团里有防骑时，当前可以安排他给别人的外减，但仅凭这份库给他制定自身减伤轮次会漏项。", "",
                  "技能卡的天赋与套装试算按专精保存于当前页面的内存；出战名单则按角色保存各自确认的冷却和充能。"
                  "同专精两人的实际配装需要各自核实，不能把一个人卡片里的试算用在两人身上。"
                  "目前打断与控制、团队保护、坦克分析各有施放记录。后续要让不同职责能查同一人的已用技能、被占用的共享冷却及生效窗口。"
                  " [技能试算](../design-plans/req219-tactics/skill-modifiers.js) · [团队保护](../design-plans/req219-tactics/assignment.js) · "
                  "[打断与控制](../design-plans/req219-tactics/duty-planner.js) · [坦克分析](../design-plans/req219-tactics/tank-evidence.js)", "",
                  "## 如何追到某个遗漏", "",
                  "打开[客户端候选底账](evidence/REQ-219-正式服技能候选.tsv)，按职业、中文名或 SpellID 查找。"
                  "例如查 187707 可找到生存猎「压制」，查 106839 可找到德鲁伊「迎头痛击」。"
                  "末列空白表示当前规划器未给该职业收录这个 ID。一个技能有多条来源时在同一行保留全部关系。", "",
                  "职业技能线、专精直接法术、活动职业树构成三个独立入口。天赋树列保留了英雄子树、节点、条目、替代和显示 ID；"
                  "职业树名只确定职业范围，精确专精条件、英雄路线、是否已点和宠物形态仍须核对。装备、种族、宠物技能书和触发子法术需另行关联。", "",
                  "## 接下来的交付顺序", "",
                  "|顺序|团长能得到什么|验收场景|", "|---|---|---|",
                  "|暂缓 · 扩充自动打断排轴|按全部职业核对等级默认、天赋、英雄路线、宠物替代，以及确实无可用打断的专精。记录距离、冷却、充能、封锁时长及变体。|同团有生存猎、射击猎、术士时，各自只出现可用版本。切宠、换天赋或首轮漏断，下一轮的主备和可用时间随之重算。|",
                  "|2 · 团队与坦克保护|逐职业核查伤前减伤、概率规避、血上限、吸收、外减、个人减伤、伤后回血、法力支援。给六种坦克分别核对承伤窗口与技能取舍。|同一窗口分散时区域减伤失效，回血不能填平伤前空缺。熊坦保留生存本能时能看到替代外减，以及证据来自哪次受击。证据不足须标明。|",
                  "|3 · 控制与处置|按机制允许的效果筛选昏迷、瘫痪、恐惧、定身、变形、牵引、击退、沉默和驱散。记录目标数、免疫、递减和破控条件。|心控用主控与备控，点名、免疫或冷却未转好时说明谁能接。没有控制需求的首领不生成控制作业。|",
                  "|4 · 跨轴与版本回归|同一角色的真实施放、共享冷却、充能和配置占用可跨阶段复核。天赋、英雄天赋、套装分别记录基础值、条件与修正结果。|改变天赋或方案时检查所有受影响轮次，保留手动锁定并提示冲突；旧方案保留原版本。每次客户端更新对三类来源做增删、替代和数值差异复核。|",
                  "", "每批均沿用现有技能卡、共享标签、出战名单、冷却校验和方案读写。从名单导入、配置确认、自动排轴、手动覆盖到刷新回读一起验收。"
                  "普通输出循环可在底账查证；技能成为排轴候选前须具备可验证的战术用途、习得条件和机制窗口。", "",
                  "## 复核方式", "",
                  "运行 `node scripts/audit-req219-axes.cjs` 可离线复测现有排轴。"
                  "运行 `python scripts/audit-req219-retail.py --cache <目录> --download --check` 会抓取固定 build 的 zhCN 原表，校验[输入指纹](evidence/REQ-219-客户端表指纹.json)、候选底账和本页。"
                  "已有原表时可省略 `--download`。", ""])
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--download", action="store_true", help="download pinned DB2 exports")
    output = parser.add_mutually_exclusive_group(required=True)
    output.add_argument("--write", action="store_true")
    output.add_argument("--check", action="store_true")
    args = parser.parse_args()
    pinned = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else None
    tables, hashes = read_sources(args.cache, args.download, pinned["sha256"] if pinned else {})
    if pinned and pinned != hashes:
        differences = [t for t in TABLES if hashes["sha256"][t] != pinned["sha256"].get(t)]
        raise SystemExit("原始表与锁定版本不符，请检查 build、语言和导出内容：" + "、".join(differences))
    raw = subprocess.check_output(["node", "scripts/audit-req219-axes.cjs", "--json"], cwd=ROOT)
    planner = {r["spec"]: r["abilities"] for r in json.loads(raw)}
    ledger, records, names, specs, spell_names = collect(tables, planner)
    files = {LEDGER: ledger, REPORT: report(records, names, specs, planner, spell_names),
             MANIFEST: json.dumps(hashes, indent=2, ensure_ascii=False) + "\n"}
    for path, data in files.items():
        if args.check:
            if path.read_text(encoding="utf-8") != data:
                raise SystemExit(f"核对失败: {path.name}")
        else:
            path.write_bytes(data.encode("utf-8"))
    print(f"{BUILD} / {len(specs)} specs / {len(records)} class-spell pairs")


if __name__ == "__main__":
    main()
