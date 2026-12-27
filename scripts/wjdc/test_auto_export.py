"""在隔离 Lua 5.1 中运行真实插件。无人操作客户端，不读写玩家文件。"""
from pathlib import Path
import unittest

try:
    from lupa.lua51 import LuaRuntime, lua_type
except ImportError:
    LuaRuntime = None

ADDON = Path(__file__).resolve().parents[2] / "addon" / "WoWButlerExporter"
TOC = (ADDON / "WoWButlerExporter.toc").read_text(encoding="utf-8-sig").splitlines()
MOCK = Path(__file__).with_suffix(".lua").read_text(encoding="utf-8")
SAVED = next(line for line in TOC if line.startswith("## SavedVariables:"))
SAVED_NAMES = {name.strip() for name in SAVED.split(":", 1)[1].split(",")}


@unittest.skipUnless(LuaRuntime, "需要 lupa.lua51")
class AutoExport(unittest.TestCase):
    def setUp(self):
        self.load_plugin()

    def load_plugin(self):
        self.lua = LuaRuntime()
        self.lua.execute(MOCK)
        self.env = self.lua.globals()
        self.game = self.env.GameSim
        for line in TOC:
            if line.endswith(".lua"):
                self.lua.execute((ADDON / line).read_text(encoding="utf-8-sig"), "WoWButlerExporter")
        self.filters = self.game.filters()

    def relog(self, *, hours=0, build=None):
        """重建 Lua 环境，只把 TOC 声明的存档字段带到下一次登录。"""
        def snapshot(table):
            if lua_type(table) == "table":
                return {key: snapshot(value) for key, value in table.items()}
            return table

        self.game.fire("PLAYER_LOGOUT")
        saved = {key: snapshot(self.env[key]) for key in SAVED_NAMES}
        epoch = self.env.GetServerTime() + int(hours * 3600)
        build = build or self.game.build
        self.load_plugin()
        for key, value in saved.items():
            self.env[key] = self.lua.table_from(value, recursive=True) if value is not None else None
        self.game.epoch, self.game.build = epoch, build
        self.game.login()

    def complete(self):
        self.game.advance(180)
        self.assertEqual(self.env.WJDCAutoState.status, "done")
        dump = self.env.WJDCAutoDump
        self.assertTrue(dump.meta.automatic)
        self.assertEqual(dump.meta.type, "all")
        self.assertIn("## Version: " + dump.meta.addon, TOC)
        self.assertFalse(dump.meta.partial or dump.meta.abnormal or dump.me)
        self.assertEqual(dump.meta.loot_scan, "tier-union-v1")
        self.assertEqual((len(dump.raids), len(dump.dungeons)), (4, 8))
        self.assertEqual(dump.raids[1].bosses[1].loot[1].ilvl_tiers.mythic, 316)
        self.assertEqual(dump.dungeons[8].bosses[1].loot[2].ilvl_tiers.mythic, 323)
        self.assertEqual(self.game.sampledTier, 12)
        self.assertEqual(self.game.filters(), self.filters)
        return dump.meta.run_id

    def test_login_without_journal_or_chat_command(self):
        self.assertTrue({"WJDCAutoState", "WJDCAutoDump"}.issubset(SAVED_NAMES))
        self.game.login()
        self.game.advance(59)
        self.assertEqual(self.game.activity(), (0, 0, 0))
        self.complete()
        self.assertEqual(self.game.loads, 1)
        self.assertEqual(self.game.characterReads, 0)
        self.assertGreater(self.game.maxTips, 0)
        self.assertLessEqual(self.game.maxTips, 2, "分档扫描同帧读取过多")
        self.assertIsNone(self.env.WJDCDump)
        self.assertEqual(len(self.game.chats), 0, "自动导出不应刷聊天框")

    def test_fresh_journal_with_no_selected_expansion(self):
        self.game.tier = None
        # 没有原资料片可恢复，保留本次选中的最新资料片，其他手册设置不变。
        self.filters = (*self.filters[:-1], 12)
        self.game.login()
        self.complete()
        self.assertEqual(self.game.tier, 12)
        self.assertEqual(len(self.game.chats), 0)

    def test_character_export_and_manual_all_are_separate(self):
        self.env.WJDCLastCounts = self.lua.table_from({"团本/模拟副本101": 7})
        self.game.command("me")
        self.assertEqual(self.env.WJDCDump.me.name, "模拟角色")
        self.game.login()
        run = self.complete()
        self.assertEqual(self.env.WJDCDump.me.name, "模拟角色")
        self.assertEqual(self.env.WJDCLastCounts["团本/模拟副本101"], 7)
        self.game.command("all")
        self.game.advance(120)
        self.assertEqual(len(self.env.WJDCDump.dungeons), 8)
        self.assertFalse(self.env.WJDCDump.meta.automatic or self.env.WJDCDump.meta.partial)
        self.assertEqual(self.env.WJDCLastCounts["团本/模拟副本101"], self.game.perBoss)
        self.assertEqual(self.env.WJDCAutoDump.meta.run_id, run)
        self.assertTrue(len(self.game.chats) > 0)

    def test_guards_block_before_loading_journal(self):
        for key, value in (("group", True), ("raid", True), ("instance", True),
                           ("fighting", True), ("combat", True), ("boss", True),
                           ("journal", True), ("loading", True), ("resting", False),
                           ("dead", True), ("taxi", True), ("vehicle", True),
                           ("moving", True), ("locale", "enUS")):
            with self.subTest(player=key):
                self.load_plugin()
                self.game[key] = value
                self.game.login()
                self.game.advance(300)
                self.assertEqual(self.game.activity(), (0, 0, 0))
                self.assertIsNone(self.env.WJDCAutoDump)
                self.assertEqual(len(self.game.chats), 0)

    def test_wait_for_safe_window(self):
        self.game.group = True
        self.game.login()
        self.game.advance(120)
        self.game.group = False
        self.game.instance = True
        self.game.fire("GROUP_ROSTER_UPDATE")
        self.game.advance(120)
        self.assertEqual(self.game.activity(), (0, 0, 0))
        self.game.instance = False
        self.game.fire("PLAYER_ENTERING_WORLD", False, False)
        self.complete()

    def test_only_retail_project(self):
        self.env.WOW_PROJECT_ID = 2
        self.game.login()
        self.game.advance(300)
        self.assertEqual(self.game.activity(), (0, 0, 0))
        self.assertIsNone(self.env.WJDCAutoDump)

    def test_interrupt_freezes_even_late_callbacks(self):
        for key, event in (("combat", "PLAYER_REGEN_DISABLED"),
                           ("group", "GROUP_ROSTER_UPDATE"),
                           ("instance", "PLAYER_ENTERING_WORLD"),
                           ("journal", None), ("fighting", None)):
            with self.subTest(player=key):
                self.load_plugin()
                self.game.login()
                self.game.waitCold()
                self.assertEqual(self.env.WJDCAutoState.status, "running")
                self.game[key] = True
                before = self.game.activity()
                if event:
                    self.game.fire(event)
                self.game.pending()
                self.game.advance(90)
                self.assertEqual(self.game.activity(), before)
                self.assertIsNone(self.env.WJDCAutoDump)
                self.assertIsNone(self.env.WJDCDump)
                self.assertEqual(len(self.game.chats), 0)

    def test_old_cache_response_cannot_change_current_export(self):
        self.game.login()
        self.game.waitCold()
        old = self.game.pending
        self.game.group = True
        self.game.fire("GROUP_ROSTER_UPDATE")
        self.game.advance(60)
        self.game.pending = None
        self.game.group = False
        self.game.fire("GROUP_ROSTER_UPDATE")
        self.game.waitCold()
        before = self.game.activity()
        old()
        old()
        self.assertEqual(self.game.activity(), before)
        self.assertEqual(self.env.WJDCAutoState.status, "running")
        self.game.pending()
        self.complete()

    def test_mid_slice_interrupt_no_partial_publish_or_combat_writes(self):
        for phase in ("tips", "seenDungeon"):
            with self.subTest(phase=phase):
                self.load_plugin()
                self.game.login()
                self.game.waitPhase(phase)
                self.assertIsNone(self.env.WJDCAutoDump)
                self.assertIsNone(self.env.WJDCDump)
                before = self.game.activity()
                self.game.combat = True
                self.game.fire("PLAYER_REGEN_DISABLED")
                self.game.advance(150)
                self.assertEqual(self.game.activity(), before)
                self.assertIsNone(self.env.WJDCAutoDump)
                self.assertIsNone(self.env.WJDCDump)
                self.game.combat = False
                self.game.fire("PLAYER_REGEN_ENABLED")
                self.complete()

    def test_user_journal_filter_wins_over_background_restore(self):
        self.game.login()
        self.game.waitPhase("tips")
        self.game.journal = True
        self.game["class"], self.game.spec, self.game.slot, self.game.diff = 2, 70, 7, 16
        self.filters = self.game.filters()
        self.game.advance(60)
        self.assertEqual(self.game.filters(), self.filters)
        self.game.journal = False
        self.complete()

    def test_zoning_into_instance_defers_restoring_filters(self):
        self.game.login()
        self.game.waitPhase("tips")
        self.assertNotEqual(self.game.filters(), self.filters)
        before = self.game.activity()
        self.game.fire("PLAYER_LEAVING_WORLD")
        self.game.instance = True
        self.game.fire("PLAYER_ENTERING_WORLD", False, False)
        self.game.advance(180)
        self.assertEqual(self.game.activity(), before)
        self.assertIsNone(self.env.WJDCAutoDump)
        self.game.fire("PLAYER_LEAVING_WORLD")
        self.game.instance = False
        self.game.fire("PLAYER_ENTERING_WORLD", False, False)
        self.complete()

    def test_timeout_cancels_callback_and_waits_before_retry(self):
        self.game.login()
        self.game.waitCold()
        self.game.advance(301)
        self.assertEqual(self.env.WJDCAutoState.reason, "timeout")
        self.assertEqual(self.game.filters(), self.filters)
        before = self.game.activity()
        self.game.pending()
        self.game.advance(1700)
        self.assertEqual(self.game.activity(), before)
        self.assertIsNone(self.env.WJDCAutoDump)
        self.complete()

    def test_unavailable_journal_releases_lock(self):
        self.env.EJ_SetDifficulty = None
        self.game.login()
        self.game.advance(180)
        self.assertIsNone(self.env.WJDCAutoDump)
        self.assertEqual(self.env.WJDCAutoState.status, "failed")
        self.assertFalse(self.env.WJDCShared.busy())
        self.assertEqual(len(self.game.chats), 0)

    def test_new_build_does_not_inherit_a_failed_build_retry_window(self):
        self.env.EJ_SetDifficulty = None
        self.game.login()
        self.game.advance(120)
        self.assertEqual(self.env.WJDCAutoState.status, "failed")
        self.relog(build="71587")
        self.complete()
        self.assertEqual(self.env.WJDCAutoDump.meta.build, "71587")

    def test_manual_command_preempts_auto(self):
        self.game.login()
        self.game.waitCold()
        self.game.command("all")
        self.game.pending()
        self.game.advance(20)
        dump = self.env.WJDCDump
        self.assertTrue(dump and dump.meta.type == "all")
        self.assertFalse(dump.meta.automatic or dump.meta.abnormal or dump.meta.partial)
        self.assertEqual(len(dump.raids), 4)
        self.assertEqual(self.game.filters(), self.filters)

    def test_repeated_logins_and_client_updates(self):
        self.game.login()
        run = self.complete()
        self.relog(hours=20)
        self.game.advance(120)
        self.assertEqual(self.game.activity(), (0, 0, 0))
        self.assertEqual(self.env.WJDCAutoDump.meta.run_id, run)
        self.relog(hours=5)
        self.assertNotEqual(self.complete(), run)
        self.relog(build="71587")
        self.complete()
        self.assertEqual(self.env.WJDCAutoDump.meta.build, "71587")

    def test_incomplete_run_keeps_previous_good_export(self):
        self.game.login()
        first = self.complete()
        success = self.env.WJDCAutoState.success
        self.relog(hours=25)
        self.game.noLoot = True
        before = self.game.reads
        self.game.advance(180)
        self.assertGreater(self.game.reads, before)
        self.assertEqual(self.env.WJDCAutoDump.meta.run_id, first)
        self.assertEqual(self.env.WJDCAutoState.success, success)
        self.assertEqual(self.game.filters(), self.filters)

    def test_disable_during_cold_load_is_persistent(self):
        self.game.login()
        self.game.waitCold()
        self.game.command("auto off")
        self.game.pending()
        self.relog()
        self.game.advance(300)
        self.assertFalse(self.env.WJDCAutoState.enabled)
        self.assertIsNone(self.env.WJDCAutoDump)
        before = len(self.game.chats)
        self.game.command("auto status")
        self.assertGreater(len(self.game.chats), before)
        self.game.command("auto on")
        self.complete()


if __name__ == "__main__":
    unittest.main()
