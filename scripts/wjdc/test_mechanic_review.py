"""Synthetic zhCN mechanics. Use temporary directories and non-executing parsing only."""
import json
import os
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

import auto_review
import mechanic_review as audit
import run_when_idle
import test_mechanic_capture as capture

TARGETS = audit.targets()
# Deliberately invented values. Adjacent numbers are decoys.
CASES = {
    105805: "受到的伤害降低11%，躲闪几率提高12%，并使你的攻击被招架几率降低3%。",
    157047: "吸收量最多提高当前生命值的11%。",
    358934: "受到的伤害额外降低11%。",
    375576: "立即对30码范围内最多5个目标施放11%效果的神圣震击。",
    405278: "审判触发精通：大领主的审判的几率提高11%。",
    1263782: "在复仇之怒期间，圣光灌注的触发频率提高11%。",
    1223323: "在户外时，你的宠物造成的伤害提高15%，受到的伤害降低11%。",
    1253599: "消耗利矛之刃有11%的几率召唤一只警戒猫头鹰。",
    451234: "最多对满血的敌人造成50%的额外伤害。\n虚空幽灵每次攻击产生11%的法力值。",
    197147: "并产生3点符文能量。\n在一个目标身上最多可叠加11次。",
    1264405: "每激活一把符文刃舞，你造成的伤害提高11%，受到的伤害降低12%。",
    192106: "有100%的几率受到55点自然伤害，并有11%的几率产生5点漩涡值。",
    445034: "治疗之潮图腾在召唤时会施放一次无消耗且瞬发的治疗链，产生11%的效果。",
    1262843: "施放炎爆术有11%的几率也会施放冰川尖刺，造成511点冰霜伤害。",
    1271171: "火焰冲击对附近最多11名敌人造成额外111点火焰伤害。",
    1280868: "生成11块灵魂裂片。",
    128595: "如果在目标背后使用幻灭踢，你会在11秒内额外造成20%的伤害。持续10秒。",
    399226: "作茧缚命效果结束时释放出一股迷雾，为附近的11名盟友恢复100点生命值。",
    1265138: "获得一个空酒桶会重置醉酿投的冷却时间，并使其下次施放消耗的能量降低11%。",
    426784: "获得德鲁伊长者之唤，持续11秒，每1分钟只能触发一次。持续45秒。",
    1263658: "每消耗一个连击点数触发无形攻击，便会使你的伤害提高11%，持续1秒。",
    370965: "对路径上最多11名敌人造成77点混沌伤害。",
    1246167: "对路径上最多11名敌人造成77点宇宙伤害。",
    1272832: "灵魂献祭在其持续时间内额外产生11点恶魔之怒。",
    396043: "不在团队中时，黑檀之力和亘古吐息的效果提高11%。",
    203555: "你的自动攻击额外造成910点暗影伤害，并产生11-12点恶魔之怒。",
    390808: "献祭光环的爆击几率提高10%，并在爆击时产生11-12点恶魔之怒。",
    162243: "产生11到12点恶魔之怒。",
    344859: "产生11到12点恶魔之怒。",
    267316: "造成的神圣伤害提高20%。审判有11%的几率用圣光冲击目标。",
    384376: "使你造成的伤害和治疗效果提高11%，持续20秒。",
    394088: "十字军打击和审判的冷却速度提高11%。如果学会了复仇之怒，则还会使审判、十字军打击和自动攻击的伤害提高12%。",
    30884: "生命值降低到35%以下时，立即为你恢复11%的最大生命值。",
    185314: "你的急速属性的150%。\n当前额外持续时间：11秒。",
    42650: "次级食尸鬼与你一同攻击，对目标造成11点暗影伤害。\n次级食尸鬼爆裂出内脏，对附近敌人造成12点暗影伤害。",
    288848: "内脏会发生爆炸，对附近的敌人造成11点暗影伤害。",
    1241705: "使用畸形的利爪扫击一名敌人，对目标造成11点暗影伤害，并对附近敌人造成12点暗影伤害。",
    390378: "超凡之盟会轰击目标区域里的所有敌人，造成11点星界伤害。",
    394046: "戈德林之魂，立即对目标造成11点星界伤害。",
    424113: "明月普照会使精通额外提高11%，伤害提高30%，持续时间增加3秒。",
    433831: "在目标身上产生爆炸，对附近的敌人造成11点自然伤害。",
    206416: "刃舞对击中的第一个目标造成11点混乱伤害。",
    358267: "飞悬而起，移动速度提高30%，持续11秒。",
    431874: "额外50%的属性。对于黑檀之力，此增幅持续11秒。",
    415091: "使神圣震击的冷却时间缩短2秒，恢复11点法力值。",
    52127: "每5秒获得11点法力值。重获2%的法力值。",
    381930: "你施放的熔岩爆裂会为你和你40码范围内最近的4名盟友恢复11点法力值。",
    462454: "刷新水之护盾时，每层缺少的水之护盾为你恢复11点法力值。",
    115869: "每消耗250点法力值。每0.5秒消耗一层法力茶，恢复11点法力值。",
    289237: "愤怒、星火术和星涌术额外造成30%的伤害，并恢复11点法力值。铁鬃额外获得30%的护甲并恢复12点法力值。在使用5点连击点数施放技能时恢复13点法力值。",
    372233: "裂解额外造成35%的伤害，并在持续时间内产生11点法力值。",
    43265: "在10秒内对该区域内的所有目标造成11点暗影伤害。",
    190356: "目标区域骤然落下寒冰碎片，在12秒内造成11点冰霜伤害。",
    1248829: "目标区域骤然落下寒冰碎片，在12秒内造成11点冰霜伤害。",
    105174: "所有敌人造成最多11点暗影烈焰伤害。",
    1250273: "所有敌人造成最多11点暗影烈焰伤害。",
    194153: "对10码范围内的所有其他敌人造成11点奥术伤害。",
    197628: "对5码范围内的所有其他敌人造成11点奥术伤害。",
    1226140: "施放滋养，治疗11点生命值。",
    85673: "召唤圣光，使一个友方目标恢复11点生命值。",
    231644: "审判将目标判定为失格者，抵挡其接下来造成的11点伤害。",
    378285: "每击中一个目标，就会对5码内的所有敌人造成11点神圣伤害。",
    76806: "30%的几率触发一次副手攻击，造成11点物理伤害。",
    231682: "惩击会抵挡敌人接下来造成的11点伤害。",
    27243: "爆炸造成988点伤害，或从你的法术中受到11点伤害，则会提前引爆。",
    117907: "立即为主要目标恢复11点生命值。",
    325197: "踢出3道迷雾之风，为最多2名盟友恢复11点生命值。",
    446260: "旭日东升踢还会踢出迷雾之风，为40码内的2名盟友恢复11点生命值。神鹤引项踢和幻灭踢有几率踢出迷雾之风，为40码内的1名盟友恢复12点生命值。",
    360827: "引爆一枚龙鳞，对附近的敌人造成11点熔岩伤害。",
    410261: "法术有很高的几率额外造成11点火焰伤害。",
    434300: "触发一次连环轰炸，造成11点熔火伤害，由附近的所有敌人均摊。",
    196976: "激活暗影之舞后，将在3秒内获得11点能量。",
    73920: "用治疗之雨覆盖目标区域，为最多6个盟友恢复11点生命值，持续18秒。",
    1253799: "重置痛击的冷却时间，使其在12秒内可额外叠加11次。",
    390152: "造成伤害会使你回复最多11点生命值。",
    473728: "需要100点恶魔之怒。3秒后或恶魔之怒达到11点时，效果结束。",
}
for spell in (2098, 22568, 32645, 196819, 280719, 315341, 319175, 441583):
    CASES[spell] = "1点：11点伤害，弧形范围内12点伤害\n2点：13点伤害"


def example(i,spec=None,**kwargs):
    t = TARGETS[i]
    src = t["source"][0]
    s = spec or src["specIds"][0]
    text = CASES[i]
    if i == 381930:
        text = text.replace("熔岩爆裂",{262:"熔岩爆裂",263:"风暴打击",264:"熔岩爆裂和激流"}[s])
    r = dict(id=i,classId=src["classId"],specId=s,at=1700000000,name=t["name"],source="book",
             displayId=i,baseId=i,overrideId=i,known=True,playerLevel=90,effectiveLevel=90,
             description=text,modifiers={str(m):0 for m in t["modifiers"]})
    if t["traitLinks"]:
        link = t["traitLinks"][0]
        r.update(entryId=link["entry"],nodeId=link["node"],definitionId=link["definition"],
                 rank=1,displayId=link["visible"] or i,source="trait")
    if "heroId" in src:
        r.update(heroId=src["heroId"])
    return dict(r,**kwargs)


def batch(*rows):
    return {"WJDCMechanicEvidence":dict(audit.HEADER,status="done",
        rows={"/".join(str(r[k]) for k in ("id","classId","specId","at")):r for r in rows})}


def branch(*rows):
    data = audit.compare([batch(r) for r in rows])
    return next(t for t in data["skills"] if t["id"] == rows[0]["id"])["branches"][0]


class MechanicReview(unittest.TestCase):
    @unittest.skipUnless(capture.journal.LuaRuntime,"需要 lupa.lua51")
    def test_lua_104_branches_to_non_executing_sv_parser(self):
        # Run the real TOC on the synthetic clock. Only the mechanism table
        # is serialised here, so this test has no fabricated journal claim.
        sim = capture.MechanicCapture()
        sim.setUp()
        self.addCleanup(sim.tearDown)
        contexts = {}
        for i,t in TARGETS.items():
            sim.m.examples[i] = CASES[i]
            for src in t["source"]:
                for s in src["specIds"]:
                    contexts.setdefault((src["classId"],s),set()).add(src.get("heroId"))
        sim.game.login()
        for (c,s), heroes in sorted(contexts.items()):
            for hero in sorted(heroes-{None}) or [None]:
                sim.m.select(c,s,hero)
                if s in (262,263,264):
                    sim.m.examples[381930] = example(381930,s)["description"]
                sim.game.fire("ACTIVE_PLAYER_SPECIALIZATION_CHANGED")
                sim.game.advance(170)
        sim.m.select(8,64,None)
        sim.m.active[108864].activeEntry.entryID = 134421
        sim.game.fire("TRAIT_CONFIG_UPDATED")
        sim.game.advance(1900)

        def dump(value):
            if capture.journal.lua_type(value) == "table":
                return "{" + ",".join(f"[{dump(k)}]={dump(v)}" for k,v in value.items()) + "}"
            return json.dumps(value,ensure_ascii=False)

        with tempfile.TemporaryDirectory() as folder:
            p = Path(folder)/"synthetic.lua"
            p.write_text("WJDCMechanicEvidence = "+dump(sim.batch),encoding="utf8")
            result = audit.compare([audit.converter.parse_saved_tables(p)])
        self.assertEqual(len(contexts),33)
        self.assertEqual(result["rejected"],0)
        self.assertEqual([result["branchCounts"][k] for k in ("waiting","display","condition","external")],
                         [1,29,31,44])
        self.assertEqual(sum(result["branchCounts"].values()),105)

    def test_all_semantic_fields_and_scopes(self):
        self.assertEqual(CASES.keys(),TARGETS.keys())
        rows = [example(i,s) for i,t in TARGETS.items() if i != 105174
                for src in t["source"] for s in src["specIds"]]
        data = audit.compare([batch(*rows)])
        self.assertEqual((data["accepted"],data["rejected"]),(104,0))
        self.assertEqual((sum(data["counts"].values()),sum(data["branchCounts"].values())),(84,105))
        self.assertEqual([data["counts"][s] for s in ("waiting","display","condition","external")],
                         [1,27,24,32])
        for skill in data["skills"]:
            for part in skill["branches"]:
                if skill["id"] == 105174:
                    self.assertEqual(part["status"],"waiting")
                    continue
                numbers = sorted(n for m in part["observations"][0]["readings"] for n in m["values"])
                self.assertTrue(numbers and numbers[0] == 11 and numbers[-1] <= 13,skill["id"])

    def test_batch_drift_and_row_identity(self):
        for field,value in (("schema",True),("build","12.1.7.71587"),("locale","enUS"),
                            ("addon","1.0.33"),("batch","wrong"),("status","bad"),("rows",[])):
            data = batch(example(105805))
            data["WJDCMechanicEvidence"][field] = value
            self.assertEqual(audit.compare([data])["rejected"],1)
        for bad in [dict(classId=True),dict(specId=65),dict(playerLevel=70),dict(known=1),dict(name="变更"),
                    dict(displayId=1),dict(baseId=2),dict(overrideId=3),dict(source="trait"),dict(rank=1),
                    dict(modifiers={"999":1}),dict(stats={"ap":float("nan")}),dict(stats={"ap":True}),
                    dict(at=9999999999),dict(description=" "*3),dict(description="字"*401)]:
            row = example(105805,**bad)
            self.assertEqual(audit.compare([batch(row)])["rejected"],1,bad)
        for i,bad in [(451234,dict(heroId=999)),(451234,dict(entryId=123)),(451234,dict(rank=False)),
                      (451234,dict(nodeId=1)),(451234,dict(definitionId=5)),(105174,{}),
                      (1250273,dict(baseId=100)),(394088,dict(displayId=394088))]:
            self.assertEqual(audit.compare([batch(example(i,**bad))])["rejected"],1)

    def test_zero_wrong_unit_or_wrong_condition(self):
        for i,text in [(390808,"爆击时产生1-1点恶魔之怒。"),(203555,"自动攻击额外造成12点伤害，并产生3点恶魔之怒。"),
                       (390808,"爆击时产生9-1点恶魔之怒。"),(390808,"爆击时产生0-5点恶魔之怒。"),
                       (52127,"每5秒获得-20点法力值。"),(52127,"每5秒获得6,50点法力值。"),
                       (1271171,"火焰冲击对附近最多1.5名敌人"),(192106,"并有111%的几率产生5点漩涡值。"),
                       (115869,"每消耗10点法力值，就获得一层。"),(370965,CASES[1246167]),
                       (196976,"3秒内每0.5秒获得5点能量。"),(473728,"需要100点恶魔之怒。"),
                       (381930,"你施放的风暴打击会为你和你40码范围内最近的4名盟友恢复22点法力值。")]:
            self.assertEqual(branch(example(i,description=text))["status"],"unreadable",i)
        self.assertEqual(branch(example(105805,description="受到的伤害降低10%。"))["status"],"partial")
        self.assertEqual(branch(example(105805,description="受到的伤害降低0%，躲闪几率提高5%。"))["status"],"partial")

    def test_valid_numbers_and_dedup(self):
        row = example(115869,description="每 0.5 秒消耗一层法力茶，恢复 6,480.5 点法力值。")
        x = branch(row,dict(row,tooltip=row["description"]))
        self.assertEqual(len(x["observations"]),1)
        self.assertEqual(x["observations"][0]["readings"][0]["values"],[6480.5])
        self.assertEqual(x["status"],"condition")

    def test_disagreements_are_quarantined(self):
        r = example(105805)
        other = r["description"].replace("11%","22%")
        for data in ([batch(dict(r,tooltip=other))],[batch(r),batch(dict(r,description=other))]):
            report = audit.compare(data)
            self.assertEqual((report["status"],report["counts"]["conflict"]),("blocked",1))
            self.assertEqual(report["counts"]["display"],0)

    def test_condition_pair_and_duration_prediction(self):
        a = example(358267,stats={"mastery":20},description="移动速度提高30%，持续6.6秒。")
        b = dict(a,modifiers={"375517":1,"406380":0},description="移动速度提高30%，持续10.6秒。")
        x = branch(a,b)
        self.assertEqual(x["status"],"contrast")
        self.assertEqual(x["comparisons"],[dict(axis="375517",observations=[0,1])])
        self.assertEqual([o["durationCheck"]["differenceSeconds"] for o in x["observations"]],[0,0])
        for c in (dict(b,stats={"mastery":22}),dict(b,modifiers={}),dict(b,stats={}),dict(b,heroId=2)):
            self.assertFalse(branch(a,c)["comparisons"])
        first = example(115869,stats={"maxMana":210000})
        second = dict(first,playerLevel=89,effectiveLevel=89,stats={"maxMana":180000})
        self.assertEqual(branch(first,second)["status"],"contrast")
        self.assertEqual(branch(first,dict(second,stats={}))["status"],"condition")

    def test_no_private_text_or_times(self):
        row = example(52127,description=CASES[52127]+"private-data",player="private-player")
        report = audit.compare([batch(row)])
        report.update(at="today",capture=["legacy"])
        body = audit.markdown(report)+json.dumps(report)
        self.assertNotIn("private",body)
        self.assertNotIn("1700000000",body)
        self.assertIn("每5秒(点) 11",body)


class LocalTask(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.retail = root/"game/_retail_"
        self.out = root/"temp"
        self.out.mkdir()
        self.save = self.retail/"WTF/Account/private-account/SavedVariables/WoWButlerExporter.lua"
        self.save.parent.mkdir(parents=True)
        self.plugin = self.retail/"Interface/AddOns"/audit.PLUGIN
        shutil.copytree(auto_review.ROOT/"addon"/audit.PLUGIN,self.plugin)
        (self.retail.parent/".build.info").write_text(
            "Version!STRING:0|Product!STRING:0|Branch!STRING:0|Active!DEC:1\n12.1.7.71586|wow|cn|1\n")
        self.file = self.out/"mechanics-latest.json"
        self.body = '''WJDCAutoState = {capture={addon="1.0.34",build="12.1.7.71586",mechanics="done"}}
WJDCMechanicEvidence = {schema=1,addon="1.0.34",build="12.1.7.71586",locale="zhCN",batch="req200-84-v1",
status="done",rows={["105805/2/66/1700000000"]={id=105805,classId=2,specId=66,name="庇护",known=true,
at=1700000000,displayId=105805,baseId=105805,overrideId=105805,source="book",playerLevel=90,effectiveLevel=90,
description="受到的伤害降低1%，躲闪几率提高2%。private-mark"}}}'''
        self.save.write_text(self.body,encoding="utf8")

    def execute(self):
        return audit.run(self.retail,self.out,auto_review.replace)

    def test_settling_and_recheck(self):
        self.assertEqual(self.execute(),0)
        self.assertFalse(self.file.exists())
        os.utime(self.save,(1,1))
        self.assertEqual(self.execute(),0)
        report = json.loads(self.file.read_bytes())
        self.assertEqual(report["counts"]["display"],1)
        self.assertEqual(report["capture"],["done"])
        self.assertNotIn(b"private",self.file.read_bytes())
        before = self.file.stat().st_mtime_ns
        self.assertEqual(self.execute(),0)
        self.assertEqual(self.file.stat().st_mtime_ns,before)
        page = self.file.with_suffix(".md")
        page.write_text("broken")
        self.assertEqual(self.execute(),0)
        self.assertNotIn("broken",page.read_text(encoding="utf8"))
        self.assertEqual(self.body,self.save.read_text(encoding="utf8"))
        (self.plugin/"MechanicTargets.lua").write_text("-- changed")
        self.assertEqual(self.execute(),1)
        self.assertEqual(json.loads(self.file.read_bytes())["status"],"error")

    def test_malformed_sv_no_leak(self):
        self.save.write_text('private("not Lua data")')
        os.utime(self.save,(1,1))
        self.assertEqual(self.execute(),1)
        self.assertNotIn(b"private",self.file.read_bytes())
        self.assertNotIn(b"private",self.file.with_suffix(".md").read_bytes())

    @unittest.skipUnless(os.name=="nt","Windows scheduled task")
    def test_game_restart_stops_before_mechanics(self):
        with patch.dict(os.environ,WJDC_REVIEW_DIR=str(self.out)), \
                patch.object(run_when_idle,"game_open",side_effect=[False,False,True]), \
                patch.object(auto_review,"run",return_value=0), \
                patch.object(audit.levels,"run",return_value=0), \
                patch.object(audit,"run") as review:
            self.assertEqual(auto_review.main(),0)
            review.assert_not_called()


if __name__ == "__main__":
    unittest.main()
