"""隔离验证维护机定时任务。不读取玩家目录，不执行 Lua，不依赖网络。"""
import json
import os
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

import auto_review as task


AUTO = '''WJDCAutoDump = {
  meta={automatic=true,type="all",run_id="20261220-123456",addon="1.0.30",
        client="12.1.7",build="71586",loot_scan="tier-union-v1",
        tier_channel="ej-link",dungeon_tier_channel="ej-link"},
  raids={{instance="raid",bosses={{boss="boss",loot={{id=11,ilvl=344,
    ilvl_tiers={mythic=344},effect_tiers={mythic=""},socket_tiers={mythic=0}}}}}}},
  dungeons={{instance="dungeon",bosses={{boss="boss",loot={{id=12,ilvl=292,
    ilvl_tiers={mythic=292},effect_tiers={mythic=""},socket_tiers={mythic=2}}}}}}}
}'''
ME = 'WJDCDump = {meta={type="me",run_id="20261220-170000"},me={name="private-character"}}\n'
STATE = 'WJDCAutoState = {status="done",reason="ready",attempt=50,success=100}\n'
ITEMS = '''WJDCItemEvidence = {
  schema=1, addon="1.0.31", build="12.1.7.71586", status="done", lastScan=100,
  rows={["159618/305"]={id=159618, ilvl=305, effect="6 为 180271", name="private-gear"}},
  account="private-account"
}\n'''


def effects_fixture(path):
    # 仅用于隔离测试。短文案模拟完整核准链和时空漫游，绝不写入本机审核材料。
    season = json.loads((task.ROOT/"data/loot-checks-s2.json").read_bytes())["scope"]["current"]
    rows, tw = [], []
    for item, heroic, mythic, walking in [
            (158367, "2.4 与 0.8 为 5393", "2.4 与 0.8 为 6896", "2.4 与 0.8 为 4601"),
            (158374, "12 为 21975", "12 为 28099", "12 为 18749"),
            (159618, "6 为 116193", "6 为 148573", "6 为 99135"),
            (159644, "12 为 29935 与 11003", "12 为 38278 与 14069", "12 为 25541 与 9388"),
            (250255, "10603 及 10 为 360808", "13558 及 10 为 461359", "")]:
        rows.append(dict(source="dungeon", season_id=season, official_item_id=item, boss_id=item, boss=item,
                         instance_id="demo", instance="demo", dungeon_id="demo", ilvl_tiers=dict(heroic=276,mythic=292),
                         effect_tiers=dict(heroic=heroic,mythic=mythic)))
        if walking:
            tw.append(dict(id=item, boss=item, instance="demo", observed=dict(ilvl_tiers=266,effect_tiers=walking)))
    (path/"reviewed-B.json").write_text(json.dumps(rows))
    return dict(meta=dict(client="12.1.7", build="71586", type="all", dungeon_tier_channel="ej-link"),
                rows=rows, timewalking=tw, unmatched=0)


class AutoReview(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        base = Path(self.folder.name)
        self.retail = base/"game"/"_retail_"
        self.save = self.retail/"WTF/Account/private-account/SavedVariables/WoWButlerExporter.lua"
        self.save.parent.mkdir(parents=True)
        self.addon = self.retail/"Interface/AddOns"/task.PLUGIN
        shutil.copytree(task.ROOT/"addon"/task.PLUGIN, self.addon)
        (self.retail.parent/".build.info").write_text(
            "Version!STRING:0|Product!STRING:0|Branch!STRING:0|Active!DEC:1\n12.1.7.71586|wow|cn|1\n")
        self.source = base/"reviewed"
        self.source.mkdir()
        self.raw = self.source/"raw.json"
        self.raw.write_text("{}")
        (self.source/"reviewed-B.json").write_text("[]")
        self.out = base/"checks"
        self.out.mkdir()
        self.state = self.out/"latest.json"
        self.page = self.out/"latest.md"

    def write(self, data):
        self.save.write_text(data, encoding="utf8")
        os.utime(self.save, (1, 1))  # 同一写入时间可以对应不同内容

    def checked(self, code):
        self.assertEqual(task.run(self.retail, self.source, self.out), code)
        text = self.state.read_text(encoding="utf8")
        self.assertNotIn("private-", text + self.page.read_text(encoding="utf8"))
        self.assertEqual(sorted(f.name for f in self.out.iterdir()), ["latest.json", "latest.md"])
        return json.loads(text)

    def test_no_source_and_character_only_wait_then_incomplete_snapshot_blocks(self):
        self.assertEqual(self.checked(0)["status"], "waiting")
        self.write(ME)
        self.assertEqual(self.checked(0)["status"], "waiting")
        self.write(ME + STATE + AUTO)
        result = self.checked(2)
        self.assertEqual(result["source"], "auto")
        self.assertEqual(result["run"], "20261220-123456")
        self.assertIn("隔离快照", result["checks"][0])

    def test_changed_content_same_id_and_reference_recheck_but_status_rewrites_do_not(self):
        self.write(STATE + AUTO)
        with patch.object(task, "strict", return_value=2) as verify:
            self.checked(2)
            before = self.state.read_bytes()
            self.checked(2)
            self.assertEqual(before, self.state.read_bytes())
            self.write(ME + STATE.replace("done", "interrupted").replace("ready", "combat") + AUTO)
            result = self.checked(2)
            self.assertEqual(result["activity"]["status"], "interrupted")
            self.assertIn("战斗中", self.page.read_text(encoding="utf8"))
            self.assertEqual(verify.call_count, 1)
            self.write(AUTO.replace("id=11", "id=13"))
            self.checked(2)
            self.assertEqual(verify.call_count, 2)
            self.raw.write_text('{"changed": true}')
            self.checked(2)
            self.assertEqual(verify.call_count, 3)

    def test_capture_only_changes_refresh_report_without_rechecking_journal(self):
        captured = STATE.replace("attempt=50", 'capture={addon="1.0.33",build="12.1.7.71586",items="instance"},attempt=50')
        with patch.object(task, "strict", return_value=2) as verify:
            self.write(STATE + AUTO)
            self.assertEqual(self.checked(2)["capture"], ["legacy"])
            self.write(captured + AUTO)
            self.assertEqual(self.checked(2)["capture"], ["instance"])
            self.assertIn("副本内暂停",self.page.read_text(encoding="utf8"))
            self.assertEqual(verify.call_count,1)

    def test_transient_error_never_deduplicates_the_next_attempt(self):
        self.write(STATE + AUTO)
        stale = dict(status="error", input=task.fingerprint(self.retail,self.source,self.out)[0])
        self.state.write_text(json.dumps(stale))
        self.page.write_text("error")
        with patch.object(task,"strict",return_value=2) as verify:
            self.assertEqual(self.checked(2)["run"], "20261220-123456")
            verify.assert_called_once()

    def test_tie_broken_save_and_partial_never_fall_back(self):
        self.write(AUTO)
        other = self.retail/"WTF/Account/private-other/SavedVariables/WoWButlerExporter.lua"
        other.parent.mkdir(parents=True)
        other.write_bytes(self.save.read_bytes())
        os.utime(other,(1,1))
        self.assertIsNone(self.checked(2)["run"])
        other.unlink()
        self.write('WJDCAutoDump = {meta=bad_private_name')
        self.assertIsNone(self.checked(2)["run"])
        self.write(AUTO.replace("meta={","meta={partial=true,"))
        with patch.object(task,"strict") as verify:
            self.assertEqual(self.checked(2)["source"], "auto")
            verify.assert_not_called()
        self.write(STATE)
        self.assertEqual(self.checked(2)["status"],"blocked")
        self.write(ME)
        self.assertEqual(self.checked(0)["status"],"waiting")

    def test_effect_material_is_separate_optional_input_and_invalidates_cache(self):
        self.write(STATE + AUTO)
        materials = self.out/task.TOOLTIPS
        policy = task.fingerprint(self.retail,self.source,self.out)[2]
        pre = task.preflight(self.retail, loot_only=True)
        pre["reasons"] = []  # 小型夹具只测试专项调用和缓存，不测试 330 件的覆盖。
        with patch.object(task, "preflight", return_value=pre), \
             patch.object(task, "strict", return_value=0), patch.object(task, "node") as check:
            check.return_value.returncode = 0
            check.return_value.stdout = b'{"anchors":10,"timewalking":4,"items":[],"issues":[]}'
            result = self.checked(0)
            self.assertEqual(result["effects"]["items"], [])
            self.assertIn("实物提示相符 0 档", self.page.read_text(encoding="utf8"))
            self.assertEqual(len(check.call_args.args), 3)
            self.checked(0)
            self.assertEqual(check.call_count, 1)
            materials.write_text("private-malformed-input", encoding="utf8")
            self.assertNotEqual(task.fingerprint(self.retail,self.source,self.out)[2],policy)
            check.return_value.returncode = 2
            check.return_value.stdout = b'{"issues":["unreadable"]}'
            self.assertEqual(task.run(self.retail,self.source,self.out), 2)
            self.assertEqual(check.call_args.args[-1], materials)
            self.assertNotIn("private-",self.state.read_text(encoding="utf8"))
            materials.unlink()
            self.assertEqual(task.fingerprint(self.retail,self.source,self.out)[2],policy)

    def test_saved_items_only_wait_for_journal(self):
        self.write(ITEMS)
        self.assertEqual(self.checked(0)["status"],"waiting")
        self.assertIn("实物验证待处理",self.page.read_text(encoding="utf8"))

    def test_saved_items_across_accounts_and_legacy_manual_journal(self):
        manual = AUTO.replace("WJDCAutoDump","WJDCDump").replace("automatic=true,", "").replace("1.0.30","1.0.29")
        self.write(manual)
        other = self.retail/"WTF/Account/private-other/SavedVariables/WoWButlerExporter.lua"
        other.parent.mkdir(parents=True)
        other.write_text(ITEMS,encoding="utf8")
        os.utime(other,(1,1))
        pre = task.preflight(self.retail,loot_only=True)
        self.assertEqual(pre["unreadable"],0)
        self.assertEqual(pre["latest"]["addon"],"1.0.29")
        pre["reasons"] = []  # 小型手册夹具不模拟整季 330 件
        fx = effects_fixture(self.source)

        def verified(source, out, dump, messages):
            (out/"loot-evidence.json").write_text(json.dumps(fx))
            return 0

        with patch.object(task,"preflight",return_value=pre), \
             patch.object(task,"strict",side_effect=verified) as verify, \
             patch.object(task,"node",wraps=task.node) as check:
            # 首次实物来自无手册的第二个账号。标准输入仅使用实物必要字段。
            result = self.checked(0)
            self.assertEqual(result["source"],"manual")
            self.assertEqual(result["effects"]["items"],["159618/305"])
            self.assertEqual(result["effects"]["physical"]["status"],"partial")
            self.assertEqual(check.call_args.args[-1],"--saved")
            self.assertNotIn(b"private-",check.call_args.kwargs["input"])
            self.assertNotIn("180271",self.state.read_text(encoding="utf8")+self.page.read_text(encoding="utf8"))
            self.assertIn("未采到 69 档",self.page.read_text(encoding="utf8"))
            other.write_text(ITEMS.replace("lastScan=100","lastScan=200"),encoding="utf8")
            os.utime(other,(1,1))
            self.checked(0)
            self.assertEqual(verify.call_count,1)
            # 同一手册未改，实物增量、冲突、清空和中断状态仍须重新核查。
            self.write(manual+ITEMS.replace("305","308").replace("180271","188363"))
            self.assertEqual(self.checked(0)["effects"]["items"],["159618/305","159618/308"])
            self.write(manual+ITEMS.replace("180271","private-id"))
            result = self.checked(2)
            self.assertEqual(result["effects"]["items"],[])
            self.assertIn("冲突",result["reasons"][0])
            self.write(manual+ITEMS.replace('status="done"','status="interrupted",pending=1'))
            result = self.checked(0)
            self.assertEqual(result["effects"]["items"],["159618/305"])
            self.assertIn("本轮中断",self.page.read_text(encoding="utf8"))
            self.assertIn("1 份提示未取到",self.page.read_text(encoding="utf8"))
            other.unlink()
            self.write(manual+ITEMS.replace('status="done"','status="unsupported"'))
            self.assertEqual(self.checked(2)["effects"]["items"],[])
            self.write(manual+'WJDCItemEvidence = {schema=1,addon="1.0.31",build="12.1.7.71586",status="done",rows={}}')
            self.assertEqual(self.checked(0)["effects"]["physical"]["status"],"missing")

    def test_busy_files_and_transient_error_retry_without_losing_prior_result(self):
        self.write(AUTO)
        with patch.object(task,"review",return_value={"status":"matched","source":"auto","run":"20261220-123456",
                "addon":"1.0.30","build":"12.1.7.71586","counts":dict.fromkeys(
                    ["rows","levels","matched","required","matchedLevels"],1),"reasons":[]}):
            first = self.checked(0)
        self.write(AUTO.replace("123456","123457"))
        with patch.object(task, "fingerprint",side_effect=[("new",[self.save],"p"), ("changed",[self.save],"p")]), \
             patch.object(task, "review", return_value={}):
            self.assertEqual(self.checked(0), first)
        with patch.object(task, "review",side_effect=OSError("private-path")):
            failed = self.checked(1)
            self.assertEqual(failed["lastMatch"], first["run"])
        self.assertEqual(self.checked(2)["run"], "20261220-123457")

    def test_legacy_manual_stays_manual_and_version_changes_block(self):
        self.write(AUTO.replace("WJDCAutoDump","WJDCDump").replace("automatic=true,", "")
                   .replace("1.0.30","1.0.29").replace("raids=", 'me={name="private-character"},raids='))
        with patch.object(task,"strict", return_value=2) as verify:
            self.assertEqual(self.checked(2)["source"],"manual")
            self.assertNotIn("me",verify.call_args.args[2])
        self.write(AUTO.replace("71586","71589"))
        self.assertTrue(any("版本" in v for v in self.checked(2)["reasons"]))
        (self.addon/"WoWButlerExporter_Auto.lua").write_text("-- local edits")
        self.assertTrue(any("插件缺失" in v for v in self.checked(2)["reasons"]))


if __name__ == "__main__":
    unittest.main()
