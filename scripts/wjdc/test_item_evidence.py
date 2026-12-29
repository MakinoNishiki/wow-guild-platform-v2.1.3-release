"""按实际 TOC 和游戏定时器模拟，实物用合成提示，绝不访问真实存档。"""
from pathlib import Path
import unittest
import test_auto_export as journal

MOCK = Path(__file__).with_suffix(".lua").read_text(encoding="utf-8")
BANDAGE = "使用： 用仪式的绷带包裹自己，可在6秒内吸收180,271点伤害。 （1分钟冷却）"
SWORD = "装备： 你的近战攻击有一定几率使敌人流血，在12秒内造成46,445点物理伤害。若有一名敌人在带有盖蒂伊库的流血效果时死亡的话，你会回复17,071点生命值。"


@unittest.skipUnless(journal.LuaRuntime, "需要 lupa.lua51")
class PhysicalItems(unittest.TestCase):
    relog = journal.AutoExport.relog

    def load_plugin(self):
        journal.AutoExport.load_plugin(self)
        self.lua.execute(MOCK)
        self.items = self.game["items"]

    def setUp(self):
        self.load_plugin()

    def tearDown(self):
        self.assertEqual(self.items.unsafe, 0)
        self.assertEqual(self.items.wrong, 0)

    def evidence(self):
        self.assertIn("WJDCItemEvidence", journal.SAVED_NAMES)
        return self.env.WJDCItemEvidence

    def test_only_targets_from_first_and_last_bag_and_equipped(self):
        self.items.add(0, 1, 123456, 305, BANDAGE)
        self.items.add(0, 2, 159618, 305, "|cff00ff00" + BANDAGE + "|r")
        self.items.add(4, 32, 159618, 295, BANDAGE)
        self.items.add(-1, 16, 159644, 305, SWORD)
        self.items.add(-1, 13, 159618, 292, BANDAGE)
        self.game.login()
        self.game.advance(59)
        self.assertEqual(self.items.reads, 0)
        self.game.advance(160)
        e = self.evidence()
        self.assertEqual((e.build, e.addon, e.schema, e.status), ("12.1.7.71586", "1.0.34", 1, "done"))
        self.assertEqual(set(e.rows), {"159618/305", "159618/295", "159644/305"})
        self.assertEqual(dict(e.rows["159618/305"]), dict(id=159618, ilvl=305, effect=BANDAGE))
        self.assertEqual(e.rows["159644/305"].effect, SWORD)
        self.assertEqual(self.items.tips, 4)
        self.assertEqual(len(set(self.items.tipTimes.values())), 4)
        self.assertEqual(len(self.game.chats), 0)
        self.assertEqual(self.game.characterReads, 0)
        self.assertEqual(self.env.WJDCAutoState.status, "done")
        before = self.items.reads
        self.game.advance(3600)
        self.assertEqual(self.items.reads, before)

    def test_coalesce_upgrade_relog_conflict_and_client_update(self):
        self.items.add(-1, 14, 159618, 305, BANDAGE)
        self.game.login()
        self.game.advance(200)
        self.items.add(-1, 14, 159618, 308, BANDAGE)
        for _ in range(25):
            self.game.fire("BAG_UPDATE_DELAYED")
            self.game.fire("PLAYER_EQUIPMENT_CHANGED")
        self.game.advance(50)
        self.assertEqual(self.items.tips, 2)
        self.assertEqual(set(self.evidence().rows), {"159618/305", "159618/308"})
        self.relog(hours=1)
        self.items.add(1, 1, 159618, 305, BANDAGE.replace("180,271", "180271"))
        self.game.advance(130)
        self.assertEqual(self.game.activity(), (0, 0, 0))
        self.assertFalse(self.evidence().rows["159618/305"].conflict)
        self.items.add(1, 2, 159618, 305, BANDAGE.replace("180,271", "999"))
        self.game.fire("BAG_UPDATE_DELAYED")
        self.game.advance(60)
        self.assertTrue(self.evidence().rows["159618/305"].conflict)
        self.relog(build="71587")
        self.game.advance(180)
        self.assertEqual(self.items.reads, 0)
        self.assertEqual(self.evidence().status, "unsupported")

    def test_group_combat_instance_and_rest(self):
        for field in ("group", "combat", "instance", "raid", "boss", "moving", "journal", "taxi", "dead", "vehicle", "resting"):
            with self.subTest(field=field):
                self.load_plugin()
                self.game[field] = field != "resting"
                self.game.login()
                for _ in range(20):
                    self.game.fire("BAG_UPDATE_DELAYED")
                self.game.advance(240)
                self.assertEqual(self.items.reads, 0)
                self.game[field] = field == "resting"
                self.game.fire("GROUP_ROSTER_UPDATE")
                self.game.advance(200)
                self.assertEqual(self.evidence().status, "done")
                self.assertEqual(len(self.evidence().rows), 0)
                self.assertGreater(self.items.reads, 0)
                self.assertEqual(self.items.unsafe, 0)

    def test_all_five_targets_and_known_levels_only(self):
        ids = {158367: "使用", 158374: "装备", 159618: "使用", 159644: "装备", 250255: "使用"}
        levels = [295,298,302,305,308,311,315,318,321,324,328,331,334,341]
        wanted = set()
        for item, prefix in ids.items():
            for level in levels:
                index = len(wanted)
                self.items.add([0, 1, 4][index // 32], 1 + index % 32, item, level, prefix + "：模拟效果 100。")
                wanted.add(f"{item}/{level}")
        self.game.login()
        self.game.advance(220)
        self.assertEqual(set(self.evidence().rows), wanted)
        self.assertEqual(self.items.tips, 70)
        self.assertEqual(self.evidence().status, "done")

    def test_pause_without_event_and_no_late_callbacks(self):
        self.game.login()
        self.game.advance(200)
        self.items.add(4, 32, 159618, 305, BANDAGE)
        start = self.items.reads
        self.game.fire("BAG_UPDATE_DELAYED")
        self.game.advance(60, self.lua.eval("function() return GameSim.items.reads > " + str(start) + " end"))
        self.game.moving = True
        self.game.advance(45)
        self.assertEqual(self.evidence().status, "interrupted")
        self.assertEqual(self.items.tips, 0)
        self.game.moving = False
        self.game.fire("PLAYER_LEAVING_WORLD")
        self.game.advance(120)
        self.assertEqual(self.items.tips, 0)
        self.game.fire("PLAYER_ENTERING_WORLD")
        self.game.advance(100)
        self.assertEqual(self.evidence().rows["159618/305"].effect, BANDAGE)

    def test_immediate_interrupt_and_switch(self):
        self.game.login()
        self.game.advance(200)
        self.items.add(4, 32, 159618, 305, BANDAGE)
        before = self.items.reads
        self.game.fire("BAG_UPDATE_DELAYED")
        self.game.advance(60, self.lua.eval("function() return GameSim.items.reads > " + str(before) + " end"))
        start = self.items.reads
        self.assertGreater(start, before)
        self.game.combat = True
        self.game.fire("PLAYER_REGEN_DISABLED")
        self.game.advance(180)
        self.assertEqual(start, self.items.reads)
        self.assertEqual(self.evidence().status, "interrupted")
        self.game.combat = False
        self.game.fire("PLAYER_REGEN_ENABLED")
        self.game.advance(60)
        self.assertEqual(self.evidence().rows["159618/305"].effect, BANDAGE)
        self.game.command("auto off")
        self.relog()
        self.game.fire("BAG_UPDATE_DELAYED")
        self.game.advance(240)
        self.assertEqual(self.items.reads, 0)
        self.assertEqual(self.evidence().status, "disabled")
        self.game.command("auto on")
        self.game.advance(100)
        self.assertEqual(self.evidence().status, "done")
        self.game.command("auto status")
        self.assertIn("实物", self.game.chats[len(self.game.chats)])

    def test_spellcasting_defers_item_and_journal_reads_and_distinguishes_empty(self):
        self.env.UnitCastingInfo = self.lua.eval("function() return GameSim.cast end")
        self.game.cast = True
        self.game.login()
        self.game.advance(200)
        self.assertEqual((self.items.reads, self.game.activity()), (0, (0, 0, 0)))
        self.assertEqual(self.env.WJDCAutoState.capture["items"], "rest")
        self.game.cast = None
        self.game.advance(200)
        self.assertEqual(self.env.WJDCAutoState.capture["items"], "empty")
        self.assertEqual(self.evidence().status, "done")

    def test_api_data_faults_retry_bounded(self):
        self.items.add(-1, 14, 159618, 305, BANDAGE).cold = 1
        self.items.add(-1, 16, 159644, 305, SWORD).apiLevel = 292
        self.items.add(0, 2, 250255, 305, "保密")
        self.items.add(0, 3, 158374, 305, "装备：").broken = True
        self.items.add(1, 1, 158367, 305, BANDAGE).swap = True
        self.game.login()
        self.game.advance(600)
        e = self.evidence()
        self.assertEqual(set(e.rows), {"159618/305"})
        self.assertEqual((e.status, e.pending), ("partial", 4))
        self.assertLessEqual(self.items.tips, 15)
        before = self.items.reads
        self.game.advance(1800)
        self.assertEqual(before, self.items.reads)


if __name__ == "__main__":
    unittest.main()
