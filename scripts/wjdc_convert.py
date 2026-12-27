#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
任务书 #26 WP2：WoWButler 数据导出转换器（wjdc_convert.py）

输入：插件导出的 SavedVariables 文件（WJDCDump = {...}，纯 Lua 表，中文不转义）
输出（只产文件，不落库）：
  1. 核对表.md        —— 团本/大秘境分区 BOSS→装备行，异常行标黄（<mark>），统计行
  2. boss_loot_load.json / dungeon_loot_load.json —— 仅供复核的数据草稿
  3. 待匹配清单.md     —— 匹配不到 game_bosses / game_dungeons 的行单列，禁止自动创建字典条目
  4. 对账差异.md       —— 与数据中心现存数据对比：新增/变更/缺失（需 --existing）
  5. character.json    —— /wjdc me 产物，字段对齐用户中心「我的角色」

字典（--dict）与存量（--existing）均为 JSON 导出文件，格式见 scripts/wjdc/README.md。
转换使用 Python 3.8+ 标准库，全量核对还需要 Node.js。

BUG-160：按手册分档提取展示值，转换结果只用于对账。另产 loot-evidence.json 供全量检查。
入库 JSON 字段 = v2 字段（item_name/slot/item_type/official_item_id/note/effect/
primary_stats/secondary_stats + boss_id 或 dungeon_id+boss_id
+ primary_values/secondary_values（sql/19）+ primary_tiers/secondary_tiers（sql/20））
+ 四合一新增三字段（插件 1.0.9 起产出，旧格式导出照常转换、相应列留 null）：
  ① effect 补采源口径（REQ-088）：插件 1.0.9 修复特效行匹配——行首色码 |cffRRGGBB /
     图标码 |T..|t / 前导空白先剥离再锚定匹配，effect 非空率修复属采集端口径，
     转换器只透传不清洗；
  ② venomcurse（sql/26，text 或 null）：tooltip 绿字「毒咒」标签行，存「毒咒」，
     无毒咒/旧格式导出 → null；
  ③ icon_id（sql/29，int 或 null）：GetItemInfo 第 10 返回值 icon fileID 透传，
     旧格式导出 → null。
另含 ilvl、ilvl_tiers 和 effect_tiers。固定槽由客户端与奖励树核验，不直接采纳观察到的空槽。
"""
import argparse
import json
import subprocess
from collections import Counter
import os
import re
import sys

# ============================================================
# 一、迷你 Lua 表解析器（仅支持 SavedVariables 写盘语法子集）
# ============================================================

class LuaParseError(Exception):
    pass

_TOKEN_RE = re.compile(r"""
      (?P<ws>\s+)
    | (?P<comment>--[^\n]*)
    | (?P<string>"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')
    | (?P<number>-?\d+(?:\.\d+)?)
    | (?P<ident>[A-Za-z_][A-Za-z0-9_]*)
    | (?P<sym>[{}\[\]=,])
""", re.VERBOSE)


def _tokenize(text):
    tokens = []
    pos = 0
    while pos < len(text):
        m = _TOKEN_RE.match(text, pos)
        if not m:
            raise LuaParseError("无法识别的字符 @%d: %r" % (pos, text[pos:pos + 20]))
        pos = m.end()
        kind = m.lastgroup
        if kind in ("ws", "comment"):
            continue
        tokens.append((kind, m.group()))
    return tokens


def _unescape(s):
    body = s[1:-1]
    def decode(match):
        code = match.group(1)
        if code.isdigit():
            return chr(int(code))
        return {"n": "\n", "t": "\t", "r": "\r"}.get(code, code)
    return re.sub(r"\\([0-9]{1,3}|[\s\S])", decode, body)


class _Parser:
    def __init__(self, tokens):
        self.toks = tokens
        self.i = 0

    def peek(self):
        return self.toks[self.i] if self.i < len(self.toks) else (None, None)

    def next(self):
        t = self.peek()
        self.i += 1
        return t

    def expect(self, sym):
        kind, val = self.next()
        if val != sym:
            raise LuaParseError("期望 %r 得到 %r" % (sym, val))

    def parse_value(self):
        kind, val = self.next()
        if kind == "string":
            return _unescape(val)
        if kind == "number":
            return float(val) if "." in val else int(val)
        if kind == "ident":
            if val == "true":
                return True
            if val == "false":
                return False
            if val == "nil":
                return None
            raise LuaParseError("意外的标识符 %r" % val)
        if val == "{":
            return self.parse_table()
        raise LuaParseError("意外的记号 %r" % val)

    def parse_table(self):
        entries = []  # (key, value)；key=None 表示数组项
        while True:
            kind, val = self.peek()
            if val == "}":
                self.next()
                break
            if val == "[":
                self.next()
                kkind, kval = self.next()
                if kkind == "string":
                    key = _unescape(kval)
                elif kkind == "number":
                    key = int(float(kval))
                else:
                    raise LuaParseError("不支持的表键 %r" % kval)
                self.expect("]")
                self.expect("=")
                entries.append((key, self.parse_value()))
            elif kind == "ident" and self.i + 1 < len(self.toks) and self.toks[self.i + 1][1] == "=":
                key = self.next()[1]
                self.expect("=")
                entries.append((key, self.parse_value()))
            else:
                entries.append((None, self.parse_value()))
            kind, val = self.peek()
            if val == ",":
                self.next()
            elif val != "}":
                raise LuaParseError("表项后期望 , 或 } 得到 %r" % val)
        # 全为 1..n 连续整数键 → list，否则 dict
        if entries and all(k is None for k, _ in entries):
            return [v for _, v in entries]
        d = {}
        arr = []
        for k, v in entries:
            if k is None:
                arr.append(v)
            else:
                if k in d:
                    raise LuaParseError("导出表键重复")
                d[k] = v
        if arr and not d:
            return arr
        if arr:
            for idx, v in enumerate(arr, 1):
                if idx in d:
                    raise LuaParseError("导出表数组下标重复")
                d[idx] = v
        return d


def parse_saved_tables(path):
    """只解析写盘数据，绝不执行 Lua。WJDCItemEvidence 与两张手册表按顶层键分开。"""
    with open(path, "r", encoding="utf-8") as f:
        text = f.read()
    # 兼容极端情况：UTF-8 BOM
    text = text.lstrip("﻿")
    tokens = _tokenize(text)
    p = _Parser(tokens)
    data = {}
    while p.peek()[0] is not None:
        kind, name = p.next()
        if kind != "ident":
            raise LuaParseError("顶层期望变量名，得到 %r" % name)
        if name in data:
            raise LuaParseError("顶层变量重复")
        p.expect("=")
        data[name] = p.parse_value()
    return data


def parse_saved_variables(path):
    data = parse_saved_tables(path)
    # 指定单文件时沿用手动导出语义，避免影响 /wjdc me。定时对账单独按扫描编号选择。
    for key in ("WJDCDump", "WJDCAutoDump"):
        if data.get(key) is not None:
            return data[key]
    raise LuaParseError("文件中找不到掉落导出表——请确认传的是 WoWButlerExporter 的 SavedVariables")


# ============================================================
# 二、数据规整
# ============================================================

def s(v):
    return v if isinstance(v, str) else ("" if v is None else str(v))


def str_list(v):
    if isinstance(v, list):
        return [s(x) for x in v if s(x)]
    if isinstance(v, dict):  # 解析器 dict 形态的数组兜底
        return [s(v[k]) for k in sorted(v.keys(), key=lambda x: (isinstance(x, str), x)) if s(v[k])]
    return []


def stat_map(v):
    """属性数值表（属性名→数值）规整（任务书 #28 WP1）；缺字段/空表 → None（数值列留空）"""
    if not isinstance(v, dict):
        return None
    out = {}
    for k, val in v.items():
        if not s(k) or type(val) not in (int, float) or val <= 0:
            continue
        out[s(k)] = int(val) if float(val).is_integer() else val
    return out or None


TIER_KEYS = ("lfr", "normal", "heroic", "mythic")


def tier_map(v):
    """四难度档数值表规整（任务书 #29 WP1）：{lfr/normal/heroic/mythic: {属性名: 数值}}；
    档位 key 固定英文枚举、只记存在的档；缺字段/空表/非法档位 → None（tiers 列留空）。
    地下城的 mythic 指手册档，钥石与宝库的结算装等另算。"""
    if not isinstance(v, dict):
        return None
    out = {}
    for tier in TIER_KEYS:
        m = stat_map(v.get(tier))
        if m:
            out[tier] = m
    return out or None


def stat_cell(names, values, tiers=None):
    """核对表属性列：有数值时带值渲染（爆击(300)、急速(100)），无数值保持原名表（向后兼容）；
    四难度档（任务书 #29 WP1）有采集时尾部标档数〔N档〕（N=lfr/normal/heroic/mythic 中存在的档数）"""
    if not names:
        return "—"
    suffix = ""
    if tiers:
        suffix = "〔%d档〕" % len(tiers)
    if values:
        return "、".join("%s(%s)" % (n, values[n]) if n in values else n for n in names) + suffix
    return "、".join(names) + suffix


def tier_scalars(raw, *, text=False, allow_zero=False):
    if not isinstance(raw, dict):
        return None
    out = {}
    for key in TIER_KEYS:
        value = raw.get(key)
        if (isinstance(value, str) if text else type(value) is int and value >= (0 if allow_zero else 1)):
            out[key] = value
    return out or None


def select_mythic(row):
    """基础模板、普通和英雄档都不能填充史诗展示字段，缺档进入对账。"""
    row["ilvl"] = (row["ilvl_tiers"] or {}).get("mythic")
    for family in ("primary", "secondary"):
        values = (row[family + "_tiers"] or {}).get("mythic") if row["ilvl"] else None
        row[family + "_values"] = values
        if values:
            row[family] = sorted(values)
    if row["effect_tiers"] is not None:
        row["effect"] = row["effect_tiers"].get("mythic", "") if row["ilvl"] else ""
    return row


def norm_items(dump, section):
    """把 raids/dungeons 段拍平成统一行：instance/boss/item 字段"""
    rows = []
    version = s((dump.get("meta") or {}).get("addon"))
    modern = tuple(int(x) for x in re.findall(r"\d+", version)[:3]) >= (1, 0, 29)
    for inst in dump.get(section) or []:
        iname = s(inst.get("instance"))
        for boss in inst.get("bosses") or []:
            bname = s(boss.get("boss"))
            for it in boss.get("loot") or []:
                rows.append(select_mythic({
                    "instance": iname,
                    "boss": bname,
                    "id": it.get("id"),
                    "name": s(it.get("name")),
                    "slot": s(it.get("slot")),
                    "type": s(it.get("type")),
                    "ilvl_tiers": tier_scalars(it.get("ilvl_tiers")),
                    "effect_tiers": tier_scalars(it.get("effect_tiers"), text=True),
                    "stamina_tiers": tier_scalars(it.get("stamina_tiers")),
                    "socket_tiers": tier_scalars(it.get("socket_tiers"), allow_zero=True),
                    "primary": str_list(it.get("primary")),
                    "secondary": str_list(it.get("secondary")),
                    "primary_tiers": tier_map(it.get("primary_tiers")),
                    "secondary_tiers": tier_map(it.get("secondary_tiers")),
                    "effect": "" if modern else s(it.get("effect")).strip(),
                    # 任务书 #46：毒咒标签（REQ-110③）与 icon fileID（REQ-092）透传，旧格式导出 → ""/None
                    "venomcurse": s(it.get("venomcurse")),
                    "iconID": it.get("iconID"),
                }))
    return rows


def timewalking_evidence(dump):
    """时空漫游有自己的装等和空槽规则，只保存该档原始观察，不能混入大秘境奖励。"""
    result = []
    fields = ("ilvl_tiers", "primary_tiers", "secondary_tiers", "effect_tiers",
              "stamina_tiers", "socket_tiers")
    for inst in dump.get("dungeons") or []:
        for boss in inst.get("bosses") or []:
            for it in boss.get("loot") or []:
                observed = {k: it[k]["timewalking"] for k in fields
                            if isinstance(it.get(k), dict) and "timewalking" in it[k]}
                if observed:
                    result.append({"instance": s(inst.get("instance")), "boss": s(boss.get("boss")),
                                   "id": it.get("id"), "name": s(it.get("name")), "observed": observed})
    return result


def row_issues(r):
    issues = []
    if not r["slot"]:
        issues.append("缺部位")
    if not r["type"]:
        issues.append("缺类型")
    if r["slot"] == "饰品" and not r["effect"]:
        issues.append("特效为空")
    return issues


# ============================================================
# 三、字典匹配（只报告不创建）
# ============================================================

class Dict:
    def __init__(self, dict_path):
        with open(dict_path, "r", encoding="utf-8") as f:
            d = json.load(f)
        def index(rows, key):
            out = {}
            for row in rows:
                k = key(row)
                if k in out and out[k] != row:
                    raise ValueError("同名副本或首领不唯一，请先按赛季核对字典 %s" % (k,))
                out[k] = row
            return out

        self.raids = index(d.get("raids", []), lambda x: s(x.get("name")))
        self.dungeons = index(d.get("dungeons", []), lambda x: s(x.get("name")))
        bosses = d.get("bosses", [])
        self.boss_by_raid = index((b for b in bosses if b.get("raid_name")),
                                  lambda b: (s(b["raid_name"]), s(b.get("name"))))
        self.boss_by_dungeon = index((b for b in bosses if b.get("dungeon_name")),
                                     lambda b: (s(b["dungeon_name"]), s(b.get("name"))))

    def raid_type(self, inst):
        """R13（WP3-v4）：字典 game_raids.type 透传——raid/lair/world；旧形状 dict.json 无 type 字段时返回 ''（不标注，行为同旧版）"""
        return s((self.raids.get(inst) or {}).get("type"))

    def match_raid_boss(self, inst, boss):
        if inst not in self.raids:
            return None, "未知团本「%s」" % inst
        b = self.boss_by_raid.get((inst, boss))
        if not b:
            return None, "未知 BOSS「%s」（团本「%s」）" % (boss, inst)
        return b, None

    def match_dungeon_boss(self, inst, boss):
        if inst not in self.dungeons:
            return None, "未知副本「%s」" % inst
        b = self.boss_by_dungeon.get((inst, boss))
        if not b:
            return None, "未知 BOSS「%s」（副本「%s」）" % (boss, inst)
        return b, None


# ============================================================
# 四、产物生成
# ============================================================

def mark(v):
    return "<mark>%s</mark>" % (v or "缺失")


def cell(v, bad):
    return mark(s(v)) if bad else (s(v) or "—")


def write_checklist(path, dump, raid_rows, dungeon_rows, dictionary=None):
    L = []
    meta = dump.get("meta") or {}
    L.append("# WJDC 导出核对表")
    L.append("")
    L.append("- 导出时间：%s ｜ 客户端：%s（build %s）｜ 类型：%s" % (
        s(meta.get("time")), s(meta.get("client")), s(meta.get("build")), s(meta.get("type"))))
    L.append("- <mark>黄色高亮</mark> 表示缺部位、缺类型或饰品缺特效。数据仅供复核，不自动入库。")
    L.append("")

    # R13（WP3-v4 / BUG-062）： raids 段实例按字典 game_raids.type 分类标注——
    # 世界BOSS（world）仅在原始导出中核对；巢穴（lair）归团本口径。
    # dict.json 旧形状（无 type 字段）时 inst_note 恒空，行为与旧版一致。
    def inst_note(inst):
        t = dictionary.raid_type(inst) if dictionary else ""
        if t == "world":
            return "世界BOSS（仅核对原始导出）"
        if t == "lair":
            return "巢穴（归团本口径）"
        return ""

    def section(title, rows, inst_label, note_of=None):
        L.append("## %s" % title)
        L.append("")
        insts = []
        for r in rows:
            if r["instance"] not in insts:
                insts.append(r["instance"])
        bosses = {(r["instance"], r["boss"]) for r in rows}
        stat = "**统计：%d %s / %d BOSS / %d 件**" % (len(insts), inst_label, len(bosses), len(rows))
        if note_of:  # R13：分型小计（世界BOSS / 巢穴）
            w = [i for i in insts if note_of(i).startswith("世界BOSS")]
            lair = [i for i in insts if note_of(i).startswith("巢穴")]
            parts = []
            if lair:
                parts.append("巢穴 %d 实例（归团本口径）" % len(lair))
            if w:
                parts.append("世界BOSS %d 实例 / %d 件（仅核对原始导出）" % (
                    len(w), sum(1 for r in rows if r["instance"] in w)))
            if parts:
                stat += "——" + "；".join(parts)
        L.append(stat)
        L.append("")
        cur = (None, None)
        for r in rows:
            key = (r["instance"], r["boss"])
            if key != cur:
                if cur != (None, None):
                    L.append("")
                cur = key
                head = "### %s · %s" % (r["instance"], r["boss"])
                note = note_of(r["instance"]) if note_of else ""
                if note:
                    head += " ｜ " + note
                L.append(head)
                L.append("")
                L.append("| 装备 | 部位 | 类型 | 装等 | 主属性 | 副属性 | 特效 |")
                L.append("|---|---|---|---|---|---|---|")
            iss = row_issues(r)
            L.append("| %s | %s | %s | %s | %s | %s | %s |" % (
                r["name"],
                cell(r["slot"], "缺部位" in iss),
                cell(r["type"], "缺类型" in iss),
                s(r["ilvl"]) or "—",
                stat_cell(r["primary"], r["primary_values"], r["primary_tiers"]),
                stat_cell(r["secondary"], r["secondary_values"], r["secondary_tiers"]),
                cell(r["effect"].replace("\n", "<br>"), "特效为空" in iss),
            ))
        L.append("")

    section("团本掉落", raid_rows, "团本", inst_note)
    section("大秘境掉落", dungeon_rows, "副本")

    # 套装段（附审）
    tier = dump.get("tier")
    if tier:
        L.append("## 套装效果")
        L.append("")
        n_failed = 0
        L.append("| 职业 | 专精 | 套装 | 2 件 | 4 件 |")
        L.append("|---|---|---|---|---|")
        for c in tier:
            for sp in c.get("specs") or []:
                if sp.get("status") == "failed":
                    n_failed += 1
                    L.append("| %s | %s | %s | — | — |" % (s(c.get("class")), s(sp.get("spec")), mark("提取失败 failed")))
                else:
                    L.append("| %s | %s | %s | %s | %s |" % (
                        s(c.get("class")), s(sp.get("spec")), s(sp.get("set")) or "—",
                        s(sp.get("bonus2")) or "—", s(sp.get("bonus4")) or "—"))
        L.append("")
        L.append("**套装统计：%d 职业，%d 个专精提取失败（failed）**" % (len(tier), n_failed))
        L.append("")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(L))


def split_temple_variants(rows, dictionary):
    """SQL 29 逐件核过的同名返场物品。只分开两套实测记录，不重写编号或挪用数值。"""
    temple, avatar = "塞塔里斯神庙", "塞塔里斯的化身"
    dungeon = dictionary.dungeons.get(temple) or {}
    boss, error = dictionary.match_dungeon_boss(temple, avatar)
    if (error or not boss or boss.get("id") != "e48ae43f-3e92-4e4b-8129-dc3d1b40317d"
            or dungeon.get("id") != "cb60903d-0f61-467b-948c-affa720baea3"
            or dungeon.get("season_id") != "370c4590-5fa0-47ba-a97a-d8a4436cbeea"):
        return rows, []
    pairs = {159254: 239031, 159257: 239032, 159318: 239033, 159370: 239034,
             159374: 239035, 159424: 239036, 159439: 239037}
    source = [r for r in rows if r["instance"] == temple and r["boss"] == avatar]
    ids = Counter(r["id"] for r in source)
    names = Counter(r["name"] for r in source)
    by_id = {r["id"]: r for r in source if ids[r["id"]] == 1 and type(r["id"]) is int}
    legacy = []
    for old_id, current_id in pairs.items():
        old, current = by_id.get(old_id), by_id.get(current_id)
        if (not old or not current or not old["name"] or old["name"] != current["name"]
                or names[old["name"]] != 2 or old["ilvl_tiers"] != {"normal": 63}
                or current["ilvl_tiers"] not in ({"mythic": 292}, {"heroic": 276, "mythic": 292})):
            continue
        # Do not hide incomplete scans or unexpected tiers behind an old ID.
        if any(set(r[key] or {}) != set(r["ilvl_tiers"]) for r in (old, current)
               for key in ("effect_tiers", "socket_tiers")):
            continue
        if any(set(r[key] or {}) - set(r["ilvl_tiers"]) for r in (old, current)
               for key in ("primary_tiers", "secondary_tiers", "stamina_tiers")):
            continue
        legacy.append(old)
    return [r for r in rows if r not in legacy], legacy


# 国服 71586 手册中确认的五件无部位、无档位物品。不能按“其它”或空部位
# 一刀切，套装兑换物和新增装备也会用到这些分类。
NON_EQUIPMENT_S2 = {
    275658: ("raid", "烈毒之渊", "乌拉特克", "始源天翔飞蛇", "坐骑", 7703890,
             "3bf7e5ed-79b2-41c1-b8bd-e7f9d8614239", "b9b78e39-bc74-48e4-9206-367bb7a59836"),
    276804: ("dungeon", "毒牙祭坛", "祖尔加", "扭缠群嗣", "坐骑", 7551432,
             "cd8ed84e-637b-403e-a2f6-360eafc00cdf", "30a9d35c-bd13-43ac-ae38-84c23c744eff"),
    159921: ("dungeon", "诸王之眠", "始皇达萨", "迅猛龙枯骨", "坐骑", 1908013,
             "e3bd8f1f-7611-40d0-a3cb-4b0e0ea6ee9c", "bf420896-fbb0-4a44-bd12-4a7db89ba658"),
    268728: ("dungeon", "夺目谷", "兹欧凯特", "迅叶龙药膏", "其它", 1014025,
             "382ea60c-0354-405d-bb2a-c7699f68f815", "4d5376de-d6e8-40c1-8ac1-9d17f4f332d7"),
    160832: ("dungeon", "塞塔里斯神庙", "米利克萨", "完好的眼镜蛇蛋", "其它", 236999,
             "cb60903d-0f61-467b-948c-affa720baea3", "7d5eecf5-61ad-4e53-a3b6-04d79160c7e0"),
}


def split_non_equipment(matched, source, instances):
    """仅完全匹配已核对来源且无装备证据的记录留档。其余送入常规差异核对。"""
    pool, separate = [], []
    for row in matched:
        boss, payload, raw = row
        instance = instances[raw["instance"]]
        actual = (source, raw["instance"], raw["boss"], raw["name"], raw["type"], raw["iconID"],
                  instance.get("id"), boss.get("id"))
        if (instance.get("season_id") == "370c4590-5fa0-47ba-a97a-d8a4436cbeea"
                and actual == NON_EQUIPMENT_S2.get(raw["id"])
                and not any(value for field, value in raw.items()
                            if field.endswith("_tiers") or field in
                            ("slot", "primary", "secondary", "effect", "venomcurse", "ilvl"))):
            separate.append(dict(raw, source=source, instance_id=instance["id"],
                                 boss_id=boss["id"], season_id=instance["season_id"]))
        else:
            pool.append(row)
    return pool, separate


def build_load_rows(rows, matcher):
    """返回 (matched_rows, unmatched_rows)。matched 带 boss_id / dungeon_id。"""
    matched, unmatched = [], []
    ids = Counter((r["instance"], r["boss"], r["id"]) for r in rows)
    names = Counter((r["instance"], r["boss"], r["name"]) for r in rows)
    for r in rows:
        entry, reason = matcher(r["instance"], r["boss"])
        if not entry or not entry.get("id"):
            reason = reason or "缺首领编号"
        elif type(r["id"]) is not int or r["id"] <= 0 or not r["name"]:
            reason = "缺有效物品编号或名称"
        elif ids[r["instance"], r["boss"], r["id"]] > 1:
            reason = "同首领同物品编号重复，已隔离整组"
        elif names[r["instance"], r["boss"], r["name"]] > 1:
            reason = "同首领同名物品编号冲突，已隔离整组"
        if reason:
            unmatched.append({**r, "reason": reason})
            continue
        base = {
            "item_name": r["name"],
            "slot": r["slot"] or None,
            "item_type": r["type"] or None,
            "official_item_id": r["id"],
            "note": None,
            "effect": r["effect"] or None,
            "primary_stats": r["primary"] or None,
            "secondary_stats": r["secondary"] or None,
            "ilvl": r["ilvl"],
            "ilvl_tiers": r["ilvl_tiers"],
            "effect_tiers": r["effect_tiers"],
            "primary_values": r["primary_values"],
            "secondary_values": r["secondary_values"],
            "primary_tiers": r["primary_tiers"],
            "secondary_tiers": r["secondary_tiers"],
            # 任务书 #46：毒咒标签透传（text 列，sql/26）；旧格式导出/无毒咒 → None 留空
            "venomcurse": r["venomcurse"] or None,
            # 任务书 #46（REQ-092）：图标 fileID 透传（int 列，sql/29）；旧格式导出 → None 留空
            "icon_id": (int(r["iconID"]) if isinstance(r["iconID"], (int, float))
                        and not isinstance(r["iconID"], bool) and float(r["iconID"]).is_integer() else None),
        }
        matched.append((entry, base, r))
    return matched, unmatched


def write_unmatched(path, unmatched):
    L = ["# 待匹配清单（禁止自动创建字典条目，需人工核对后由超管录入）", ""]
    if not unmatched:
        L.append("无待匹配行——全部命中 game_bosses / game_dungeons。")
    else:
        L.append("| 所属实例 | BOSS | 装备 | 部位 | 类型 | 原因 |")
        L.append("|---|---|---|---|---|---|")
        for r in unmatched:
            L.append("| %s | %s | %s | %s | %s | %s |" % (
                r["instance"], r["boss"], r["name"], r["slot"] or "—", r["type"] or "—", r["reason"]))
    L.append("")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(L))


def _cmp_key(r, kind):
    key = (r.get("boss_id"), s(r.get("official_item_id")))
    return key if kind == "boss_loot" else (r.get("dungeon_id"),) + key


_CMP_FIELDS = ["item_name", "slot", "item_type", "effect", "primary_stats", "secondary_stats",
               "official_item_id", "venomcurse", "icon_id", "primary_values", "secondary_values",
               "primary_tiers", "secondary_tiers", "ilvl", "ilvl_tiers", "effect_tiers"]


def _norm_field(v):
    if isinstance(v, list):
        return sorted(s(x) for x in v)
    if isinstance(v, dict):
        return json.dumps(v, ensure_ascii=False, sort_keys=True)
    return s(v) if v is not None else None


def write_diff(new_rows, existing_rows, kind, label):
    conflicts = []

    def index(rows, phase):
        counts = Counter(_cmp_key(r, kind) for r in rows)
        out = {}
        for r in rows:
            key = _cmp_key(r, kind)
            if (not all(key[:-1]) or not re.fullmatch("[1-9][0-9]*", key[-1]) or counts[key] != 1):
                conflicts.append("%s %s（%s）缺少编号或同一来源重复" % (phase, r.get("item_name"), key[-1]))
            else:
                out[key] = r
        return out

    old_by_key = index(existing_rows, "库内")
    new_by_key = index(new_rows, "导出")
    existing_names = {}
    for key, row in old_by_key.items():
        existing_names.setdefault((key[:-1], row.get("item_name")), set()).add(key[-1])
    for key, row in new_by_key.items():
        same_name = existing_names.get((key[:-1], row["item_name"]))
        if same_name and same_name != {key[-1]}:
            conflicts.append("%s 同一来源同名异号（库内 %s，导出 %s），需查验来源及替代关系" %
                             (row["item_name"], "、".join(sorted(same_name)), key[-1]))
    added = [new_by_key[k] for k in new_by_key if k not in old_by_key]
    removed = [old_by_key[k] for k in old_by_key if k not in new_by_key]
    changed = []
    for k in new_by_key:
        if k in old_by_key:
            diffs = []
            for f in _CMP_FIELDS:
                if _norm_field(new_by_key[k].get(f)) != _norm_field(old_by_key[k].get(f)):
                    fmt = lambda v: ("（空）" if v is None else ("、" .join(v) if isinstance(v, list) else v))
                    diffs.append("%s: %s → %s" % (f, fmt(_norm_field(old_by_key[k].get(f))), fmt(_norm_field(new_by_key[k].get(f)))))
            if diffs:
                changed.append((new_by_key[k], diffs))
    return {"label": label, "added": added, "changed": changed, "removed": removed, "conflicts": conflicts}


def write_diff_report(path, reports):
    L = ["# 对账差异报告（导出数据 vs 数据中心现存）", ""]
    for rep in reports:
        L.append("## %s" % rep["label"])
        L.append("")
        L.append("- 新增：%d 条 ｜ 变更：%d 条 ｜ 缺失：%d 条" % (len(rep["added"]), len(rep["changed"]), len(rep["removed"])))
        L.append("")
        if rep["conflicts"]:
            L.append("### 编号有歧义，禁止按名称覆盖")
            L.extend("- " + line for line in rep["conflicts"])
            L.append("")
        if rep["added"]:
            L.append("### 新增（导出里有、库里没有）")
            for r in rep["added"]:
                L.append("- %s（%s / %s）" % (s(r.get("item_name")), s(r.get("slot")) or "无部位", s(r.get("item_type")) or "无类型"))
            L.append("")
        if rep["changed"]:
            L.append("### 变更（同一首领、同一物品编号）")
            for r, diffs in rep["changed"]:
                L.append("- %s（%s）" % (s(r.get("item_name")), s(r.get("official_item_id"))))
                for d in diffs:
                    L.append("  - %s" % d)
            L.append("")
        if rep["removed"]:
            L.append("### 缺失（库里有、本次导出没有——可能已移出掉落池，需人工确认）")
            for r in rep["removed"]:
                L.append("- %s" % s(r.get("item_name")))
            L.append("")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(L))


def write_character(path, me):
    char = {
        "character_name": s(me.get("name")),
        "server_name": s(me.get("realm")),
        "server_region": s(me.get("region")),
        "faction": s(me.get("faction")),
        "race": s(me.get("race")),
        "class": s(me.get("class")),
        "spec": s(me.get("spec")),
        "level": me.get("level") or None,
        "item_level": me.get("ilvl") or None,
        "guild_name": s(me.get("guild")),
        "armory_url": "",
    }
    with open(path, "w", encoding="utf-8") as f:
        json.dump(char, f, ensure_ascii=False, indent=2)
    return char


# ============================================================
# 五、主流程
# ============================================================

def check_evidence(file, messages=None):
    checker = os.path.join(os.path.dirname(os.path.abspath(__file__)), "check-loot-release.cjs")
    if not os.path.isfile(checker):
        print("缺少全量核对脚本。", file=sys.stderr)
        return False
    try:
        result = subprocess.run([os.environ.get("WJDC_NODE") or "node", checker, "--evidence", file],
                                check=False, capture_output=messages is not None,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        if messages is not None:
            if result.returncode not in (0, 2):
                raise RuntimeError("全量核对程序不可用")
            messages.extend(result.stdout.decode("utf-8").splitlines())
        return result.returncode == 0
    except OSError:
        if messages is not None:
            raise
        print("全量核对程序不可用。", file=sys.stderr)
        return False


def main(argv=None, *, selected=None, messages=None):
    ap = argparse.ArgumentParser(description="WJDC 导出转换器（只产文件不落库）")
    ap.add_argument("--input", required=True, help="插件 SavedVariables 文件路径")
    ap.add_argument("--dict", required=True, help="字典导出 JSON（game_raids/game_bosses/game_dungeons）")
    ap.add_argument("--existing", help="数据中心现存 boss_loot/dungeon_loot 导出 JSON（启用对账）")
    ap.add_argument("--outdir", required=True, help="产物输出目录")
    ap.add_argument("--strict", action="store_true", help="全量核对未通过时返回非零状态")
    ap.add_argument("--loot-only", action="store_true", help="只导出掉落，不保存角色资料")
    args = ap.parse_args(argv)
    if args.strict and not args.existing:
        ap.error("--strict 需要 --existing 核对存量")

    dump = parse_saved_variables(args.input) if selected is None else selected
    dictionary = Dict(args.dict)
    os.makedirs(args.outdir, exist_ok=True)
    out = lambda name: os.path.join(args.outdir, name)

    raid_rows = norm_items(dump, "raids")
    dungeon_rows = norm_items(dump, "dungeons")

    write_checklist(out("核对表.md"), dump, raid_rows, dungeon_rows, dictionary)

    boss_matched, boss_unmatched = build_load_rows(raid_rows, dictionary.match_raid_boss)
    dungeon_pool, legacy = split_temple_variants(dungeon_rows, dictionary)
    dun_matched, dun_unmatched = build_load_rows(dungeon_pool, dictionary.match_dungeon_boss)
    boss_matched, raid_extras = split_non_equipment(boss_matched, "raid", dictionary.raids)
    dun_matched, dungeon_extras = split_non_equipment(dun_matched, "dungeon", dictionary.dungeons)
    non_equipment = raid_extras + dungeon_extras
    if non_equipment:
        with open(out("核对表.md"), "a", encoding="utf-8") as f:
            f.write("\n\n## 已核实的非装备掉落（保留原始记录，不进入装备池）\n\n")
            for r in non_equipment:
                f.write("- %s · %s · %s / %s\n" % (r["id"], r["name"], r["instance"], r["boss"]))
    if legacy:
        with open(out("核对表.md"), "a", encoding="utf-8") as f:
            f.write("\n\n## 塞塔里斯神庙的旧普通档（只留证，不进入大秘境池）\n\n")
            for r in legacy:
                f.write("- %s · %s · 普通 63\n" % (r["id"], r["name"]))

    boss_load = [dict(b, boss_id=e.get("id")) for e, b, _ in boss_matched]
    # dungeon_loot：dungeon_id 来自副本字典，boss_id 来自 BOSS 字典；official_item_id 该列为 text
    dun_load = []
    for e, b, r in dun_matched:
        dun = dictionary.dungeons.get(r["instance"])
        dun_load.append(dict(b,
                             dungeon_id=dun.get("id") if dun else None,
                             boss_id=e.get("id"),
                             official_item_id=s(b["official_item_id"]) if b["official_item_id"] is not None else None))

    with open(out("boss_loot_load.json"), "w", encoding="utf-8") as f:
        json.dump(boss_load, f, ensure_ascii=False, indent=2)
    with open(out("dungeon_loot_load.json"), "w", encoding="utf-8") as f:
        json.dump(dun_load, f, ensure_ascii=False, indent=2)

    meta = dump.get("meta") or {}
    evidence = {"meta": {k: meta[k] for k in ("addon", "client", "build", "run_id", "type", "automatic",
                                              "loot_scan", "tier_channel", "dungeon_tier_channel",
                                              "partial", "abnormal", "smoke") if k in meta},
                "rows": [], "legacy_normal": legacy, "non_equipment": non_equipment,
                "timewalking": timewalking_evidence(dump),
                "unmatched": len(boss_unmatched) + len(dun_unmatched)}
    for source, matched in (("raid", boss_matched), ("dungeon", dun_matched)):
        for entry, payload, raw in matched:
            instance = (dictionary.raids if source == "raid" else dictionary.dungeons)[raw["instance"]]
            evidence["rows"].append(dict(payload, source=source, instance=raw["instance"], boss=raw["boss"],
                                         boss_id=entry["id"], season_id=instance.get("season_id"),
                                         dungeon_id=instance.get("id") if source == "dungeon" else None,
                                         socket_tiers=raw["socket_tiers"], stamina_tiers=raw["stamina_tiers"]))
    evidence_path = out("loot-evidence.json")
    with open(evidence_path, "w", encoding="utf-8") as f:
        json.dump(evidence, f, ensure_ascii=False, indent=2)

    write_unmatched(out("待匹配清单.md"), boss_unmatched + dun_unmatched)

    me = dump.get("me")
    char_path = None
    if me and not args.loot_only:
        char_path = out("character.json")
        write_character(char_path, me)

    diff_path = None
    reports = []
    if args.existing:
        with open(args.existing, "r", encoding="utf-8") as f:
            existing = json.load(f)
        if not isinstance(existing, dict) or any(not isinstance(existing.get(k), list)
                                                 for k in ("boss_loot", "dungeon_loot")):
            ap.error("存量快照必须同时含 boss_loot、dungeon_loot 两个列表")
        reports = [
            write_diff(boss_load, existing.get("boss_loot", []), "boss_loot", "boss_loot（团本掉落池）"),
            write_diff(dun_load, existing.get("dungeon_loot", []), "dungeon_loot", "dungeon_loot（大秘境掉落池）"),
        ]
        diff_path = out("对账差异.md")
        write_diff_report(diff_path, reports)

    print("转换完成，产物目录：%s" % os.path.abspath(args.outdir))
    print("  核对表.md            ：%d 团本行 / %d 大秘境行" % (len(raid_rows), len(dungeon_rows)))
    print("  时空漫游独立观察记录：%d 档（不参与当前赛季装备比对）" % len(evidence["timewalking"]))
    print("  boss_loot_load.json  ：%d 行" % len(boss_load))
    print("  dungeon_loot_load.json：%d 行" % len(dun_load))
    boss_tiered = sum(1 for b in boss_load if b["primary_tiers"] or b["secondary_tiers"])
    dun_tiered = sum(1 for d in dun_load if d["primary_tiers"] or d["secondary_tiers"])
    print("  分档属性覆盖：团本 %d/%d 行，地城 %d/%d 行" % (
        boss_tiered, len(boss_load), dun_tiered, len(dun_load)))
    print("  待匹配清单.md        ：%d 行（只报告不创建）" % (len(boss_unmatched) + len(dun_unmatched)))
    if char_path:
        print("  character.json       ：已生成（/wjdc me 产物）")
    if diff_path:
        print("  对账差异.md          ：已生成")
    anomalies = sum(1 for r in raid_rows + dungeon_rows if row_issues(r))
    if anomalies:
        print("提示：%d 行存在缺字段异常（核对表内已标黄）" % anomalies)
    if raid_rows or dungeon_rows or args.strict:
        verified = check_evidence(evidence_path) if messages is None else check_evidence(evidence_path, messages)
        problems = []
        if not verified:
            problems.append("发布基准未通过")
        if evidence["unmatched"] or not evidence["rows"]:
            problems.append("空导出或有待匹配的记录")
        if meta.get("type") != "all" or any(meta.get(k) for k in ("partial", "abnormal", "smoke")):
            problems.append("缺少完整的全量导出")
        if any(b.get("failed") or b.get("selectFail") for section in ("raids", "dungeons")
               for i in dump.get(section) or [] for b in i.get("bosses") or []):
            problems.append("存在解析失败或首领选择失败的记录")
        if args.strict and (not existing["boss_loot"] or not existing["dungeon_loot"]):
            problems.append("团本或地下城存量为空，无法核对历史记录")
        if any(report["conflicts"] for report in reports):
            problems.append("存量与导出存在编号冲突")
        if any(set(r["ilvl_tiers"] or {}) != set(r[column] or {}) for r in evidence["rows"]
               for column in ("effect_tiers", "socket_tiers")):
            problems.append("装等、特效和插槽扫描档位不一致，旧版缺失的内容不能按其他档补齐")
        verdict = ("核对未通过，仅保留待审材料。未写数据库。%s" % "；".join(problems)
                   if problems else "通过本次文件核对。未写数据库。")
        with open(out("核对表.md"), "a", encoding="utf-8") as f:
            f.write("\n\n## 文件核对结果\n\n" + verdict + "\n")
        if problems:
            print(verdict, file=sys.stderr)
            if args.strict:
                return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
