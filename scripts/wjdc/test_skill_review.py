"""Isolated REQ-200 checks. No user directory, network or executing SavedVariables."""
from collections import Counter
import json
import os
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

import auto_review
import build_skill_targets
import run_when_idle
import skill_review as audit

SAVE = '''WJDCSkillEvidence = {
 schema=1, addon="1.0.32", build="12.1.7.71586", status="interrupted",
 checked={["8/62/1"]={at=1700000000,playerLevel=90,partial=true}},
 rows={["66/8/62/1"]={id=66,classId=8,specId=62,raceId=1,playerLevel=90,
     spellLevel=20,bookLevel=20,at=1700000000,private="private-character"}},
}
'''


def batch(status="done", key=None, **kwargs):
    sample = dict(id=66,classId=8,specId=62,raceId=1,playerLevel=90,spellLevel=20,
                  bookLevel=20,at=1700000000)
    sample.update(kwargs)
    context = "/".join(str(sample[k]) for k in ("id","classId","specId","raceId"))
    return {"WJDCSkillEvidence":dict(schema=1,build=audit.BUILD,addon=audit.ADDON,
                                    rows={key or context:sample},status=status)}


class SkillReview(unittest.TestCase):
    def test_manifest(self):
        rows = audit.targets()
        self.assertEqual(len(rows), 97)
        self.assertEqual(Counter(t["reason"] for t in rows.values()),dict(missing=42,zero=43,low=12))
        self.assertEqual(sum(len(a) for a in rows[1229376]["source"].values()), 40)
        self.assertEqual(rows[116645]["source"], {"10":[270]})
        addon = auto_review.ROOT/"addon"/audit.PLUGIN
        text = (addon/"SkillLevelTargets.lua").read_text(encoding="utf8")
        self.assertEqual(text, build_skill_targets.emit_lua(json.loads(audit.TARGETS.read_bytes())))

    def test_pending(self):
        for data in ([],[{}],[{"WJDCSkillEvidence":dict(schema=1,build=audit.BUILD,addon=audit.ADDON,
                                                       rows={},status="partial") }]):
            report = audit.compare(data)
            self.assertEqual(report["status"], "waiting")
            self.assertEqual(report["counts"]["waiting"], 97)

    def test_dedup_approved_fields_only(self):
        row = batch(status="interrupted",currentLevel=20,owner="private-character")
        report = audit.compare([row,row])
        self.assertEqual(report["counts"],dict(waiting=96,candidate=1,review=0,conflict=0))
        entry, = [r for r in report["skills"] if r["status"]=="candidate"]
        self.assertEqual(entry["observations"], [dict(classId=8,specId=62,raceId=1,
                                                      spellLevel=20,bookLevel=20,currentLevel=20)])
        text = json.dumps(report)
        for s in ("private","playerLevel","learnLevel","1700000000"):
            self.assertNotIn(s,text)

    def test_conflict_stays_blocked(self):
        for row in (batch(conflict=True),batch(spellLevel=21),batch(currentLevel=21),
                    batch(specId=63,spellLevel=21,bookLevel=21),batch(raceId=2,spellLevel=18,bookLevel=18)):
            report = audit.compare([row,batch()])
            self.assertEqual(report["status"], "blocked")
            self.assertEqual(report["counts"]["conflict"], 1)
            self.assertEqual(report["counts"]["candidate"], 0)

    def test_wrong_version_and_bad_values(self):
        for row in (batch(status="private"),batch(id=1),batch(id=True),batch(specId=71),batch(classId=2),
                    batch(key="66/8/62/4"),batch(bookLevel=0),batch(playerLevel=10),batch(raceId=0),
                    batch(spellLevel=3.5),batch(currentLevel=True),batch(conflict="false"),batch(at=9999999999),
                    batch(id=116645,classId=10,specId=269)):
            report = audit.compare([row])
            self.assertEqual((report["status"],report["rejected"],report["counts"]["waiting"]),
                             ("blocked",1,97))
        for key,value in (("addon","1.0.31"),("build","12.1.7.71587"),("schema",True),("rows",[])):
            row = batch()
            row["WJDCSkillEvidence"][key] = value
            self.assertEqual(audit.compare([row])["rejected"],1)

    def test_insufficient_context(self):
        # Shared/mixed sources and anomalously low spec levels need manual review.
        for target in audit.targets().values():
            cls,specs = next(iter(target["source"].items()))
            row = batch(id=target["id"],classId=int(cls),specId=specs[0],spellLevel=5,bookLevel=5)
            report = audit.compare([row])
            mark = "review" if target["kind"]=="spec" or target["flags"] else "candidate"
            self.assertEqual(report["counts"][mark],1)


class OfflineTask(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        base = Path(folder.name)
        self.retail = base/"game/_retail_"
        self.save = self.retail/"WTF/Account/private-account/SavedVariables/WoWButlerExporter.lua"
        self.save.parent.mkdir(parents=True)
        self.addon = self.retail/"Interface/AddOns"/audit.PLUGIN
        shutil.copytree(auto_review.ROOT/"addon"/audit.PLUGIN, self.addon)
        (self.retail.parent/".build.info").write_text(
            "Version!STRING:0|Product!STRING:0|Branch!STRING:0|Active!DEC:1\n12.1.7.71586|wow|cn|1\n")
        source = base/"approved"
        source.mkdir()
        (source/"raw.json").write_text("{}")
        (source/"reviewed-B.json").write_text("[]")
        self.out = base/"checks"
        self.out.mkdir()
        self.summary = self.out/"skills-latest.json"
        env = patch.dict(os.environ, WOW_RETAIL_DIR=str(self.retail), WJDC_REFERENCE_DIR=str(source),
                         WJDC_REVIEW_DIR=str(self.out), LOCALAPPDATA=str(base))
        env.start()
        self.addCleanup(env.stop)

    def write(self, text):
        self.save.write_text(text, encoding="utf8")
        os.utime(self.save,(1,1))

    def test_integrated(self):
        self.write(SAVE)
        with patch.object(run_when_idle,"game_open",return_value=False):
            self.assertEqual(auto_review.main(),0)
            self.assertEqual(json.loads((self.out/"latest.json").read_bytes())["status"], "waiting")
            report = json.loads(self.summary.read_bytes())
            self.assertEqual(report["counts"]["candidate"],1)
            self.assertEqual(report["states"],["interrupted"])
            files = [f for f in self.out.iterdir() if f.suffix in (".json",".md")]
            self.assertEqual(len(files),6)
            mechanics = json.loads((self.out/"mechanics-latest.json").read_bytes())
            self.assertEqual(mechanics["counts"]["waiting"],84)
            first = [(f.read_bytes(),f.stat().st_mtime_ns) for f in files]
            for data,_ in first:
                self.assertNotIn(b"private",data)
            self.assertEqual(auto_review.main(),0)
            self.assertEqual(first,[(f.read_bytes(),f.stat().st_mtime_ns) for f in files])
            self.assertEqual(self.save.read_text(),SAVE)

    def test_missing_legacy_and_current_capture_diagnostics_are_distinct(self):
        with patch.object(run_when_idle,"game_open",return_value=False):
            for data, skill, item in [
                    ("", "missing", "missing"),
                    ('WJDCDump = {meta={type="me",run_id="20261220-170000"}}', "legacy", "legacy"),
                    ('WJDCAutoState = {capture={addon="1.0.34",build="12.1.7.71586",skills="group",items="empty"}}', "group", "empty"),
                    ('WJDCAutoState = {capture={addon="1.0.34",build="12.1.7.71586",skills="private-data",items={}}}', "unknown", "unknown")]:
                if data:
                    self.write(data)
                self.assertEqual(auto_review.main(),0)
                for name, reason in (("skills-latest",skill),("latest",item)):
                    result = json.loads((self.out/(name + ".json")).read_bytes())
                    self.assertEqual(result["capture"], [reason])
                    text = (self.out/(name + ".md")).read_text(encoding="utf8")
                    self.assertIn(audit.CAPTURE[reason],text)
                    self.assertNotIn("private-",text + json.dumps(result))

    def test_stop_for_game(self):
        with patch.object(run_when_idle,"game_open",return_value=True):
            self.assertEqual(run_when_idle.main("node", self.retail),0)
            self.assertFalse(list(self.out.iterdir()))

    def test_incomplete_write_and_parse_errors(self):
        self.save.write_text(SAVE)
        self.assertEqual(audit.run(self.retail,self.out,auto_review.replace),0)
        self.assertFalse(self.summary.exists())
        for data in (SAVE + SAVE, SAVE + 'private("private-content")'):
            self.write(data)
            self.assertEqual(audit.run(self.retail,self.out,auto_review.replace),1)
            self.assertEqual(json.loads(self.summary.read_bytes())["status"], "error")
            self.assertNotIn(b"private",self.summary.read_bytes())

    def test_plugin_drift_invalidates_result(self):
        self.write(SAVE)
        self.assertEqual(audit.run(self.retail,self.out,auto_review.replace),0)
        (self.addon/"SkillLevelTargets.lua").write_text("-- changed")
        self.assertEqual(audit.run(self.retail,self.out,auto_review.replace),1)
        self.assertEqual(json.loads(self.summary.read_bytes())["status"],"error")


if __name__ == "__main__":
    unittest.main()
