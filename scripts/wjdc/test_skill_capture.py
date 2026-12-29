"""真实 TOC 与独立 Lua 5.1 时钟。仅合成技能证据，测试不接触游戏进程或真实存档。"""
from pathlib import Path
import json
import unittest
import test_auto_export as journal

HERE = Path(__file__).resolve()
MOCK = HERE.with_suffix(".lua").read_text(encoding="utf-8")
TARGETS = json.loads((HERE.parent / "skill-level-targets.json").read_bytes())["targets"]
KEY = "260708/1/71/1"


@unittest.skipUnless(journal.LuaRuntime, "需要 lupa.lua51")
class SkillCapture(unittest.TestCase):
    relog = journal.AutoExport.relog

    def setUp(self):
        self.load_plugin()

    def load_plugin(self):
        journal.AutoExport.load_plugin(self)
        self.lua.execute(MOCK)
        self.s = self.game.skills
        self.s.skipJournal()

    def tearDown(self):
        self.assertEqual((self.s.unsafe, self.s.wrong), (0, 0))

    def test_timing_evidence_and_manual_status(self):
        self.assertIn("WJDCSkillEvidence", journal.SAVED_NAMES)
        self.game.login()
        self.game.advance(89.99)
        self.assertFalse(len(self.s.ids))
        self.game.advance(1)
        self.assertEqual(list(self.s.ids.values()), [260708, 1229376])
        self.assertGreaterEqual(self.s.times[2]-self.s.times[1], 0.25)
        data = self.env.WJDCSkillEvidence
        self.assertEqual((data.schema, data.addon, data.build, data.status), (1, "1.0.34", "12.1.7.71586", "done"))
        self.assertEqual(dict(data.rows[KEY]), dict(id=260708, classId=1, specId=71, raceId=1, playerLevel=90,
                                                    at=self.game.epoch+90, spellLevel=13, bookLevel=13, currentLevel=13))
        self.assertEqual((self.game.characterReads, len(self.game.chats)), (0, 0))
        self.game.command("auto status")
        self.assertIn("技能等级已检查", self.game.chats[1])

    def test_all_97_ids_by_context(self):
        by_spec = {}
        for row in TARGETS:
            for cls, specs in row["source"].items():
                for spec in specs:
                    by_spec.setdefault((int(cls), spec), set()).add(row["id"])
        self.assertEqual((len(by_spec), len(TARGETS)), (40, 97))
        self.game.login()
        for (cls, spec), wanted in by_spec.items():
            self.s["class"], self.s.spec = cls, spec
            start = len(self.s.ids)
            self.game.fire("ACTIVE_PLAYER_SPECIALIZATION_CHANGED")
            self.game.advance(120)
            actual = set(list(self.s.ids.values())[start:])
            self.assertEqual(actual, wanted)
            self.assertEqual(len(self.s.ids)-start, len(wanted))
        self.assertEqual({v.id for v in self.env.WJDCSkillEvidence.rows.values()}, {v["id"] for v in TARGETS})
        times = list(self.s.times.values())
        self.assertTrue(all(b-a >= 0.25 for a, b in zip(times, times[1:])))

    def test_combat_group_instance_escape(self):
        for field, event, end in [
                ("combat", "PLAYER_REGEN_DISABLED", "PLAYER_REGEN_ENABLED"),
                ("boss", "ENCOUNTER_START", "ENCOUNTER_END"),
                ("group", "GROUP_ROSTER_UPDATE", "GROUP_ROSTER_UPDATE"),
                ("raid", "GROUP_ROSTER_UPDATE", "GROUP_ROSTER_UPDATE"),
                ("instance", "ZONE_CHANGED_NEW_AREA", "ZONE_CHANGED_NEW_AREA"),
                ("loading", "PLAYER_LEAVING_WORLD", "PLAYER_ENTERING_WORLD")]:
            with self.subTest(field=field):
                self.load_plugin()
                self.game.login()
                self.game.advance(90.1)
                self.assertEqual(self.s.reads, 1)
                self.game[field] = True
                self.game.fire(event)
                self.game.advance(240)
                self.assertEqual(len(self.s.ids), 1)
                self.assertEqual(self.env.WJDCSkillEvidence.status, "interrupted")
                self.assertIsNone(self.env.WJDCSkillEvidence.lastScan)
                self.game[field] = False
                self.game.fire(end)
                self.game.advance(100)
                self.assertEqual(self.env.WJDCSkillEvidence.status, "done")
                self.assertEqual(len(list(self.env.WJDCSkillEvidence.rows)), 2)
                self.assertEqual(self.s.unsafe, 0)

    def test_paladin_exact_race_slot_and_status_does_not_start_or_resume(self):
        self.s["class"], self.s.spec, self.s.race = 2, 66, 1
        self.s.slots = self.lua.table_from({13819: True})
        self.game.instance = True
        self.game.login()
        self.game.command("auto status")
        self.game.command("auto on")
        self.game.advance(200)
        self.assertEqual(len(self.s.ids), 0)
        self.assertIsNone(self.env.WJDCSkillEvidence)
        self.game.instance = False
        self.game.fire("ZONE_CHANGED_NEW_AREA")
        self.game.advance(120)
        ids = set(self.s.ids.values())
        self.assertTrue({13819, 34769, 317907}.issubset(ids))
        self.assertEqual(list(self.env.WJDCSkillEvidence.rows), ["13819/2/66/1"])
        self.s.race = 10
        self.s.slots = self.lua.table_from({34769: True})
        self.game.fire("PLAYER_ENTERING_WORLD")
        self.game.advance(120)
        self.assertEqual(set(self.env.WJDCSkillEvidence.rows), {"13819/2/66/1", "34769/2/66/10"})
        self.game.instance = True
        self.game.fire("ZONE_CHANGED_NEW_AREA")
        n = len(self.s.ids)
        self.game.command("auto status")
        self.game.advance(250)
        self.assertEqual(len(self.s.ids), n)

    def test_idle_checks_each_slice_no_event(self):
        for flag in ["moving", "dead", "vehicle", "taxi", "journal", "fighting",
                     "channel", "casting", "effective", "resting", "group", "instance"]:
            with self.subTest(flag=flag):
                self.load_plugin()
                self.game.login()
                self.game.advance(90.1)
                target = self.s if flag in ("channel", "casting", "effective") else self.game
                target[flag] = 70 if flag == "effective" else flag != "resting"
                self.game.advance(40)
                self.assertEqual((len(self.s.ids), self.s.unsafe), (1, 0))
                self.assertIsNone(self.env.WJDCSkillEvidence.lastScan)

    def test_skip_bad_evidence(self):
        for field, value in [
                ("unknown", True), ("future", True), ("pet", True), ("off", True), ("base", 1),
                ("locked", True), ("override", 1), ("unlearned", True), ("secretInfo", True),
                ("secretId", True), ("secretSlot", True), ("secretSpell", True), ("secretBook", True),
                ("spell", 0), ("book", 0), ("spell", 2.5), ("spell", 91), ("broken", True)]:
            with self.subTest(field=field):
                self.load_plugin()
                self.s[field] = value
                self.game.login()
                self.game.advance(130)
                self.assertEqual(list(self.env.WJDCSkillEvidence.rows), [])
                self.assertEqual(len(self.game.chats), 0)
                self.assertEqual(len(self.s.ids), 2)

    def test_transient_failure_retries_once_after_30_minutes_with_safety_checks(self):
        self.s.broken = True
        self.game.login()
        self.game.advance(1800)
        self.assertEqual(self.s.reads, 2)
        self.assertEqual(self.env.WJDCSkillEvidence.status, "partial")
        self.game.group = True
        self.game.fire("GROUP_ROSTER_UPDATE")
        self.s.broken = False
        self.game.advance(1800)
        self.assertEqual(self.s.reads, 2)
        self.game.group = False
        self.game.fire("GROUP_ROSTER_UPDATE")
        self.game.advance(120)
        self.assertEqual(self.s.reads, 4)
        self.assertEqual(self.env.WJDCSkillEvidence.status, "done")
        self.assertEqual(len(list(self.env.WJDCSkillEvidence.rows)), 2)
        self.game.advance(7200)
        self.assertEqual(self.s.reads, 4)

    def test_partial_retry_is_bounded_across_logins(self):
        self.s.secretSpell = True
        self.game.login()
        self.game.advance(120)
        self.relog(hours=1)
        self.s.secretSpell = True
        self.game.advance(7200)
        self.assertEqual(self.s.reads, 2)
        self.assertEqual(list(self.env.WJDCSkillEvidence.rows), [])
        self.relog(hours=1)
        self.game.advance(120)
        self.assertEqual(self.s.reads, 0)

    def test_diagnostic_states_do_not_force_scans_or_capture_private_errors(self):
        for setup, reason in (("GameSim.group = true", "group"), ("GameSim.skills.casting=true", "rest"),
                              ("C_SpecializationInfo=nil", "api"), ("C_LevelLink=nil", "api"),
                              ("GameSim.skills.unknown=true", "empty"), ("GameSim.build='71587'", "unsupported"),
                              ("GameSim.skills.broken=true", "partial")):
            with self.subTest(reason=reason):
                self.load_plugin()
                self.lua.execute(setup)
                self.game.login()
                self.game.advance(200)
                self.game.fire("PLAYER_LOGOUT")
                self.assertEqual(self.env.WJDCAutoState.capture.skills, reason)
                self.assertEqual(self.s.reads, 2 if reason == "partial" else 0)
                self.assertEqual(len(self.game.chats), 0)

    def test_previous_skill_schema_keeps_verified_rows(self):
        self.game.login()
        self.game.advance(120)
        self.env.WJDCSkillEvidence.addon = "1.0.32"
        self.relog(hours=26)
        self.s.unknown = True
        self.game.advance(120)
        self.assertEqual(self.env.WJDCSkillEvidence.rows[KEY].spellLevel,13)
        self.assertEqual(self.env.WJDCSkillEvidence.addon, "1.0.34")

    def test_daily_cache_level_spec_relog_and_conflicts(self):
        self.game.login()
        self.game.advance(120)
        self.relog(hours=1)
        self.game.advance(130)
        self.assertEqual(self.s.reads, 0)
        self.s.spec = 72
        self.game.fire("ACTIVE_PLAYER_SPECIALIZATION_CHANGED")
        self.game.advance(20)
        self.assertEqual(self.s.reads, 2)
        self.s.spec, self.s.level, self.s.spell, self.s.book = 71, 89, 17, 17
        self.game.fire("PLAYER_LEVEL_UP")
        self.game.advance(20)
        first = self.env.WJDCSkillEvidence.rows[KEY]
        self.assertEqual(first.spellLevel, 13)
        self.assertTrue(first.conflict)
        self.s.race, self.s.book = 9, 16
        self.game.fire("PLAYER_ENTERING_WORLD")
        self.game.advance(120)
        self.assertTrue(self.env.WJDCSkillEvidence.rows["260708/1/71/9"].conflict)
        self.relog(hours=25)
        self.game.advance(200)
        self.assertTrue(self.env.WJDCSkillEvidence.rows[KEY].conflict)
        self.assertEqual(self.s.reads, 2)

    def test_disabled_and_unsupported(self):
        self.game.login()
        self.game.advance(90.1)
        self.game.command("auto off")
        self.game.advance(125)
        self.assertEqual(self.s.reads, 1)
        self.relog()
        self.game.advance(200)
        self.assertEqual(self.s.reads, 0)
        self.game.command("auto on")
        self.game.advance(25)
        self.assertEqual(self.s.reads, 2)
        self.relog(hours=25, build="71587")
        self.game.advance(200)
        self.assertEqual(self.s.reads, 0)
        self.assertEqual(self.env.WJDCSkillEvidence.build, "12.1.7.71586")

    def test_journal_and_item_capture_continue(self):
        self.env.WJDCAutoDump, self.env.WJDCAutoState = None, None
        self.lua.execute((HERE.parent / "test_item_evidence.lua").read_text(encoding="utf-8"))
        self.lua.execute('WJDCItemEvidence={schema=1,addon="1.0.31",build="12.1.7.71586",rows={["159618/305"]={id=159618,ilvl=305,effect="原有实物"}}}')
        self.s.listError = True
        self.game.login()
        self.game.advance(240)
        self.assertEqual(self.env.WJDCAutoState.status, "done")
        self.assertEqual(self.env.WJDCItemEvidence.rows["159618/305"].effect, "原有实物")
        self.assertEqual(self.env.WJDCItemEvidence.status, "done")
        self.assertIsNone(self.env.WJDCSkillEvidence.rows[KEY].currentLevel)
        self.assertEqual(self.s.reads, 2)
        self.assertEqual(self.game.characterReads, 0)
        self.assertEqual(len(self.game.chats), 0)


if __name__ == "__main__":
    unittest.main()
