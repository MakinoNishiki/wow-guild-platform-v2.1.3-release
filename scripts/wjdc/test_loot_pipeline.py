"""Offline regression for WJDC. python -B scripts/wjdc/test_loot_pipeline.py -v"""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import wjdc_convert as convert
from wjdc import review_latest


def dump_of(*items):
    boss = {"boss": "首领", "loot": items}
    return {"meta": {"addon": "1.0.29", "type": "all"},
            "raids": [{"instance": "副本", "bosses": [boss]}]}


def material(**kwargs):
    return dict({"id": 5, "name": "项链", "slot": "颈部", "type": "其它",
                 "ilvl": 100, "secondary_values": {"爆击": 428},
                 "secondary_tiers": {"normal": {"爆击": 83}, "mythic": {"爆击": 107}},
                 "ilvl_tiers": {"normal": 302, "mythic": 344},
                 "effect": "基础", "effect_tiers": {"normal": "普通", "mythic": ""},
                 "socket_tiers": {"normal": 2, "mythic": 0}}, **kwargs)


class Pipeline(unittest.TestCase):
    def test_item_evidence_is_data_only_and_never_a_journal_or_character_export(self):
        items = ('WJDCItemEvidence={schema=1,addon="1.0.31",build="12.1.7.71586",status="done",'
                 'rows={["159618/305"]={id=159618,ilvl=305,effect="使用：测试"}}}')
        journal = ('WJDCAutoDump={meta={addon="1.0.30",automatic=true,client="12.1.7",build="71586",'
                   'run_id="20261220-123456",type="all"},raids={},dungeons={}}')
        latest = {"automatic": True, "addon": "1.0.30", "run": "20261220-123456", "build": "12.1.7.71586"}
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "test.lua"
            path.write_text(items, encoding="utf-8-sig")
            data = convert.parse_saved_tables(path)
            self.assertEqual(data["WJDCItemEvidence"]["rows"]["159618/305"]["effect"], "使用：测试")
            with self.assertRaises(convert.LuaParseError):
                convert.parse_saved_variables(path)
            path.write_text(items + "\n" + journal, encoding="utf-8")
            tables = convert.parse_saved_tables(path)
            selected = review_latest.select([tables], latest, loot_only=True)
            self.assertEqual(selected, convert.parse_saved_variables(path))
            self.assertEqual(set(selected), {"meta", "raids", "dungeons"})
            for change in ({"automatic": False}, {"build": "12.1.7.71587"}, {"addon": "1.0.31"}):
                with self.assertRaises(ValueError):
                    review_latest.select([tables], dict(latest, **change), loot_only=True)
            for bad in (items + "\n" + items, items.replace("ilvl=305", "ilvl=305,ilvl=308"),
                        items + "\na=print('bad')", items.replace('effect="使用：测试"', 'effect=read')):
                path.write_text(bad, encoding="utf-8")
                with self.assertRaises(convert.LuaParseError):
                    convert.parse_saved_tables(path)

    def test_checker_accepts_utf8_data_over_stdin(self):
        payload = '使用：测试'.encode('utf-8')
        result = review_latest.node("-e", "process.stdin.pipe(process.stdout)", input=payload)
        self.assertEqual(result.stdout, payload)

    def test_flat_is_mythic_only(self):
        row, missing, unscanned = convert.norm_items(dump_of(
            material(), material(ilvl_tiers={"normal": 302}),
            material(effect_tiers=None, socket_tiers=None)), "raids")
        self.assertEqual((row["ilvl"], row["secondary_values"]), (344, {"爆击": 107}))
        self.assertEqual(row["effect"], "")
        self.assertEqual(row["effect_tiers"]["mythic"], "")
        self.assertEqual(row["socket_tiers"]["mythic"], 0)
        self.assertIsNone(missing["ilvl"])
        self.assertIsNone(missing["secondary_values"])
        self.assertIsNone(unscanned["effect_tiers"])
        self.assertIsNone(unscanned["socket_tiers"])
        self.assertEqual(unscanned["effect"], "")

    def test_lua_multi_line_escapes(self):
        for newline in ["\\n", "\\\n", "\\010"]:
            with tempfile.TemporaryDirectory() as directory:
                path = Path(directory) / "test.lua"
                path.write_text('WJDCDump = {text="装备：甲' + newline + '装备：乙"}', encoding="utf-8")
                self.assertEqual(convert.parse_saved_variables(path)["text"], "装备：甲\n装备：乙")

    def test_duplicate_and_same_name_are_quarantined(self):
        rows = convert.norm_items(dump_of(material(), material(name="异名"), material(id=8),
                                          material(id=None), material(id=9, name="可核对")), "raids")
        matched, unmatched = convert.build_load_rows(rows, lambda *_: ({"id": "B"}, None))
        self.assertEqual([r[1]["official_item_id"] for r in matched], [9])
        self.assertEqual(len(unmatched), 4)

    def test_diff_by_source_and_id_including_numeric_only_change(self):
        old = {"boss_id": "B", "item_name": "项链", "official_item_id": "1",
               "secondary_values": {"爆击": 428}, "ilvl_tiers": {"lfr": 1, "mythic": 2}}
        def compare(*rows):
            return convert.write_diff(rows, [old], "boss_loot", "团本")
        new = dict(old, official_item_id=1, secondary_values={"精通": 107},
                   ilvl_tiers={"mythic": 2, "lfr": 1})
        self.assertEqual(len(compare(new)["changed"][0][1]), 1)
        self.assertEqual(len(compare(dict(old, item_name="新名"))["changed"]), 1)
        self.assertTrue(compare(dict(old, official_item_id=2))["conflicts"])
        self.assertTrue(compare(old, old)["conflicts"])
        self.assertFalse(compare(dict(old, boss_id="C"))["changed"])

    def test_gate_and_retired_writer(self):
        wjdc = ROOT / "scripts" / "wjdc"
        with tempfile.TemporaryDirectory() as out:
            args = ["--input", str(wjdc / "mock_savedvariables.lua"),
                    "--dict", str(wjdc / "mock_dict.json"), "--existing", str(wjdc / "mock_existing.json"),
                    "--outdir", out, "--strict", "--loot-only"]
            with patch.object(sys, "argv", ["conversion"] + args), patch.object(
                    convert, "check_evidence", return_value=False) as gate:
                self.assertEqual(convert.main(), 1)
                gate.assert_called_once_with(str(Path(out) / "loot-evidence.json"))
            evidence = json.loads((Path(out) / "loot-evidence.json").read_text(encoding="utf-8"))
            self.assertGreater(evidence["unmatched"], 0)
            self.assertNotIn("me", evidence)
            self.assertFalse((Path(out) / "character.json").exists())
            self.assertIn("核对未通过", (Path(out) / "核对表.md").read_text(encoding="utf-8"))
        result = subprocess.run(["node", "scripts/import-boss-loot-batch.js"], cwd=ROOT, capture_output=True)
        self.assertEqual(result.returncode, 2)
        self.assertIn("旧版批量写入已停用", result.stderr.decode("utf-8"))

    def test_node_validation(self):
        subprocess.run(["node", "-e", """
            const assert = require('node:assert/strict');
            const {tierIssues, diffScans} = require('./scripts/validate-export.js');
            const row = {seg:'团本',instance:'团本名',boss:'首领',item:{id:1,ilvl:344,
              ilvl_tiers:{mythic:344},effect_tiers:{mythic:''},socket_tiers:{mythic:0}}};
            assert.deepEqual(tierIssues([row]), []);
            assert.ok(tierIssues([row, row]).length);
            const a = structuredClone(row);
            delete a.item.socket_tiers;
            assert.ok(tierIssues([a]).length);
            assert.equal(diffScans([row], [a]).length, 1);
            const b = structuredClone(row);
            b.item.id = 268265;
            assert.ok(tierIssues([b]).length);
            for(const tier of ['lfr','normal','heroic','mythic']) {
              b.item.ilvl_tiers[tier] = 344;
              b.item.socket_tiers[tier] = 2;
              b.item.effect_tiers[tier] = b.item.effect = '装备：致命剧毒\\n装备：随机次要属性';
              (b.item.secondary_tiers ??= {})[tier] = {急速:107,全能:107,爆击:107,精通:107};
            }
            b.item.secondary_values = b.item.secondary_tiers.mythic;
            assert.deepEqual(tierIssues([b]), []);
            b.item.socket_tiers.heroic = 1;
            assert.ok(tierIssues([b]).length);
        """], cwd=ROOT, check=True)

    def test_mock_union(self):
        try:
            from lupa.lua51 import LuaRuntime
        except ImportError:
            self.skipTest("安装可选的 lupa 才能运行 Lua 5.1 模拟客户端")
        plugin = (ROOT / "addon/WoWButlerExporter/WoWButlerExporter.lua").read_text(encoding="utf-8-sig")
        tests = Path(__file__).with_name("test_loot_union.lua").read_text(encoding="utf-8")
        LuaRuntime().execute("SlashCmdList = {}\nCreateFrame = function() return { SetOwner = function() end } end\n"
                             + plugin + "\n" + tests)

    def test_mock_client(self):
        try:
            from lupa.lua51 import LuaRuntime
        except ImportError:
            self.skipTest("安装可选的 lupa 才能运行 Lua 5.1 模拟客户端")
        source = (ROOT / "addon/WoWButlerExporter/WoWButlerExporter.lua").read_text(encoding="utf-8-sig")
        LuaRuntime().execute(r'''SlashCmdList = {}
CreateFrame = function() return { SetOwner = function() end } end
C_Timer = { After = function(t, f) f() end }
EJ_GetDifficulty = function() return currentDiff end
EJ_SetDifficulty = function(id) currentDiff = id end
C_EncounterJournal = {
  GetLootInfoByIndex = function(index)
    if index == 1 then return { itemID=268265, encounterID=7, link="item:268265" } end
    if index == 2 then return { itemID=41, encounterID=7, link="item:42" } end
    if index == 3 then return { itemID=42, encounterID=8, link="item:42" } end
    if index == 4 then return { itemID=11, encounterID=7, link="item:11" } end
  end
}
''' + source + r'''
scanLink = function(link)
  if link == 'item:11' then return { "物品等级 " .. currentDiff } end
  return { "物品等级：".. currentDiff, "+2,466 耐力", "+107 暴击", "+107 急速", "+107 全能",
           "+107 精通", "棱彩插槽", "|cffffffff棱彩插槽|r", "|cffffffff装备：致命剧毒降低7%。|r\r\n\r\n装备：随机次要属性+"..currentDiff.."。",
           "装备：随机次要属性+"..currentDiff.."。", "使用: 测试\n继续说明" }
end
local loot = {{id=268265}, {id=41}, {id=42}, {id=11,effect="基础模板"}}
local result
collectTiers(loot, {{id=289,key="lfr"}, {id=344,key="mythic"}}, {encounterID=7,effectTier="mythic"},
            function(stats) result=stats end)
assert(result and not result.hardFail, result and result.hardFail)
assert(result.scanned == 4 and result.absent == 2 and result.noLink == 2)
local item = loot[1]
assert(item.effect_tiers.lfr == "装备：致命剧毒降低7%。\n装备：随机次要属性+289。\n使用: 测试\n继续说明", item.effect_tiers.lfr)
assert(item.effect_tiers.mythic == item.effect and item.effect:find("344"))
assert(item.ilvl_tiers.mythic == 344 and item.stamina_tiers.mythic == 2466)
assert(item.secondary_tiers.mythic["爆击"] == 107 and item.socket_tiers.lfr == 2)
assert(not loot[2].effect_tiers and not loot[3].effect_tiers)
assert(loot[4].effect == "" and loot[4].socket_tiers.mythic == 0 and loot[4].effect_tiers.mythic == "")
assert(item.ilvl == 344 and item.secondary_values["爆击"] == 107)
stripTiers(loot)
assert(not item.socket_tiers and not item.effect_tiers and not item.stamina_tiers and not item.ilvl_tiers and item.effect == "")
''')

    @unittest.skipUnless(os.getenv("WJDC_1017_SOURCE"), "私有 10 月样本仅在指定导出路径后回归")
    def test_20261017(self):
        dump = convert.parse_saved_variables(os.environ["WJDC_1017_SOURCE"])
        self.assertEqual(dump["meta"]["run_id"], "20261017-160750")
        folder = ROOT / "backup/2026-10-17-task78"
        dictionary = convert.Dict(folder / "dict.json")
        necklaces = [it for it in convert.norm_items(dump, "raids") if it["id"] == 268265]
        self.assertEqual(len(necklaces), 1)
        self.assertEqual(necklaces[0]["secondary_values"],
                         dict.fromkeys(["全能", "急速", "精通", "爆击"], 107))
        self.assertIsNone(necklaces[0]["effect_tiers"])
        rows, rejected = convert.build_load_rows(convert.norm_items(dump, "dungeons"), dictionary.match_dungeon_boss)
        self.assertEqual((len(rows), len(rejected)), (224, 0))
        after = [dict(row, boss_id=b["id"], dungeon_id=dictionary.dungeons[r["instance"]]["id"])
                 for b, row, r in rows]
        def load(name):
            return json.loads((folder / name).read_text(encoding="utf-8-sig"))
        def by_key(items):
            return {convert._cmp_key(r, "dungeon_loot"): (r["primary_values"], r["secondary_values"])
                    for r in items}
        before = by_key(load("existing.json")["dungeon_loot"])
        legacy = by_key(load("dungeon_loot_load.json"))
        new = by_key(after)
        keys = before.keys() & legacy.keys() & new.keys()
        self.assertEqual(sum(new[k] == before[k] != legacy[k] for k in keys), 195)
        conflicts = convert.write_diff(after, load("existing.json")["dungeon_loot"], "dungeon_loot", "")["conflicts"]
        self.assertEqual(len(conflicts), 7)


if __name__ == "__main__":
    unittest.main()
