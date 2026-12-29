"""Simulated game clock, reviewed TOC, and synthetic API responses only."""
import json
import unittest
from pathlib import Path

import build_mechanic_targets as manifest
import test_skill_capture as skill
import test_auto_export as journal

HERE=Path(__file__).resolve().parent
MOCK=(HERE/'test_mechanic_capture.lua').read_text(encoding='utf8')
TARGETS=json.loads(manifest.JSON.read_bytes())


class TargetList(unittest.TestCase):
    def test_manifest(self):
        self.assertEqual(manifest.LUA.read_text(encoding='utf8'),manifest.emit_lua(TARGETS))
        self.assertIn('WJDCMechanicEvidence',journal.SAVED_NAMES)
        self.assertEqual(len({(t['id'],s) for t in TARGETS['targets']
                              for x in t['source'] for s in x['specIds']}),105)


@unittest.skipUnless(journal.LuaRuntime, '需要 lupa.lua51')
class MechanicCapture(unittest.TestCase):
    def setUp(self):
        self.load()

    def load(self,cls=13,spec=1473,hero=38):
        self.sim=skill.SkillCapture()
        self.sim.setUp()
        self.lua=self.sim.lua
        self.lua.execute(MOCK)
        self.env=self.sim.env
        self.game=self.sim.game
        self.m=self.game.mechanic
        self.m.select(cls,spec,hero)
        self.s=self.game.skills

    def tearDown(self):
        self.assertEqual(self.m.unsafe,0)
        self.sim.tearDown()

    @property
    def batch(self):
        return self.env.WJDCMechanicEvidence

    def go(self,seconds=125):
        self.game.login()
        self.game.advance(seconds)

    def rows(self):
        return list(self.batch.rows.values()) if self.batch else []

    def one(self,i):
        return next(x for x in self.rows() if x.id==i)

    def test_all_reviewable_combinations_and_visible_alias(self):
        contexts={}
        wanted=set()
        for t in TARGETS['targets']:
            for s in t['source']:
                for sid in s['specIds']:
                    contexts.setdefault((s['classId'],sid),set()).add(s.get('heroId'))
                    if t['id']!=105174: wanted.add((t['id'],sid))
        self.game.login()
        for (cls,spec),heroes in sorted(contexts.items()):
            for hero in sorted(heroes-{None}) or [None]:
                self.m.select(cls,spec,hero)
                self.game.fire('ACTIVE_PLAYER_SPECIALIZATION_CHANGED')
                self.game.advance(170)
        # Two choices share this node. Only one can be active at a time.
        self.assertNotIn(190356,{r.id for r in self.rows()})
        self.m.select(8,64,None)
        self.m.active[108864].activeEntry.entryID=134421
        self.game.fire('TRAIT_CONFIG_UPDATED')
        self.game.advance(1900)
        self.assertEqual((len(wanted),len(contexts)),(104,33))
        self.assertEqual({(x.id,x.specId) for x in self.rows()},wanted)
        self.assertEqual((self.one(1250273).displayId,self.one(1250273).definitionId),(105174,130665))
        self.assertEqual(self.one(394088).displayId,216331)
        for k in self.batch.rows:
            r=self.batch.rows[k]
            self.assertEqual(k,f'{r.id}/{r.classId}/{r.specId}/{r.at}')
            self.assertEqual((r.known,r.effectiveLevel,r.playerLevel),(True,90,90))

    def active_journal(self):
        # Do not use the warm-handbook shortcut. The live client returned no
        # spell observations while waiting for a missing item-cache callback.
        self.env.WJDCAutoState = None
        self.env.WJDCAutoDump = None
        self.game.cold = True
        self.lua.execute((HERE/'test_item_evidence.lua').read_text(encoding='utf8'))
        self.lua.execute(MOCK)
        self.m=self.game.mechanic
        self.m.select(13,1473,38)

    def test_cold_journal_does_not_starve_spell_evidence(self):
        self.active_journal()
        self.go(126)
        self.assertEqual(self.env.WJDCAutoState.capture['items'],'empty')
        self.assertTrue(self.env.WJDCAutoState.capture.skills in ('empty','done','partial'))
        self.assertEqual(len(self.rows()),5)
        self.assertEqual(self.env.WJDCAutoState.capture.mechanics,'done')
        self.assertIsNotNone(self.game.pending)
        self.game.advance(340)
        self.assertEqual(self.env.WJDCAutoState.reason,'timeout')
        self.assertEqual(len(self.rows()),5)
        self.assertEqual(self.game['items'].unsafe,0)

    def test_group_exit_before_cold_journal(self):
        self.active_journal()
        self.game.group=True
        self.go(280)
        self.assertEqual(self.m.access,0)
        self.assertIsNone(self.game.pending)
        self.game.group=False
        self.game.fire('GROUP_ROSTER_UPDATE')
        self.game.advance(90)
        self.assertEqual(len(self.rows()),5)
        self.assertIsNotNone(self.game.pending)

    def test_clock_status_and_stat_precision(self):
        self.m.examples[358267]='|cffff0000移动速度提高30%，持续6秒。|r'
        self.go(94.9)
        self.assertEqual(self.m.access,0)
        self.game.advance(25)
        self.assertEqual((self.batch.batch,self.batch.status),('req200-84-v1','done'))
        self.assertEqual((len(self.rows()),self.m.unsafe,self.game.characterReads,len(self.game.chats)),(5,0,0,0))
        calls=[r.at for r in self.m.calls.values()]
        self.assertTrue(all(b-a>=0.5 for a,b in zip(calls,calls[1:])))
        r=self.one(358267)
        self.assertEqual(r.description,'移动速度提高30%，持续6秒。')
        self.assertEqual(r.tooltip,r.description)
        self.assertEqual((r.stats.ap,r.stats.haste,r.stats.sp,r.stats.intellect,r.stats.masteryCoeff),(2377,13.123,1107,1104,.5))
        self.assertEqual(r.modifiers['375517'],1)
        self.assertNotIn(434300,{x.id for x in self.rows()})
        self.assertEqual(self.one(431874).heroId,38)
        self.game.command('auto status')
        self.assertIn('技能数值已检查',self.game.chats[1])
        before=self.m.access
        self.game.advance(3600)
        self.assertEqual(self.m.access,before)

    def test_hard_stops_and_no_callbacks_during_combat(self):
        for flag,event in [('combat','PLAYER_REGEN_DISABLED'),('group','GROUP_ROSTER_UPDATE'),
                           ('raid','GROUP_ROSTER_UPDATE'),('instance','ZONE_CHANGED_NEW_AREA'),
                           ('boss','ENCOUNTER_START'),('loading','PLAYER_LEAVING_WORLD')]:
            with self.subTest(reason=flag):
                self.load()
                self.go(95.1)
                self.assertEqual(len(self.rows()),1)
                self.game[flag]=True
                self.game.fire(event)
                self.assertEqual(self.batch.status,'interrupted')
                n=self.m.access
                self.game.advance(3600)
                self.assertEqual((self.m.access,self.m.unsafe,len(self.rows())),(n,0,1))

    def test_each_slice_rechecks_all_blockers_even_without_event(self):
        for key in ['combat','fighting','group','raid','instance','boss','loading','moving','dead',
                    'taxi','vehicle','journal','casting','channel','resting']:
            with self.subTest(key=key):
                self.load()
                self.go(95.1)
                x=self.s if key in ['casting','channel'] else self.game
                x[key]=key!='resting'
                n=self.m.access
                self.game.advance(32)
                self.assertEqual((self.m.access,self.m.unsafe,len(self.rows())),(n,0,1))

    def test_initial_unsafe_then_resume_and_disable(self):
        self.game.group=True
        self.go()
        self.assertEqual((self.m.access,len(self.rows())),(0,0))
        self.game.group=False
        self.game.fire('GROUP_ROSTER_UPDATE')
        self.game.advance(40)  # existing level scan has priority on resume
        self.assertGreater(len(self.rows()),0)
        self.game.command('auto off')
        before=self.m.access
        self.game.advance(90000)
        self.assertEqual(self.m.access,before)

    def test_hidden_and_mismatched_nodes(self):
        for setup in ['n.activeRank=0','n.isVisible=false','n.activeEntry.entryID=1',
                      'n.subTreeActive=false','n.subTreeID=1','n.activeEntry.rank=2',
                      'm.entries[x[2]].definitionID=1','m.defs[x[3]].spellID=1']:
            with self.subTest(setup=setup):
                self.load()
                self.lua.execute('local m=GameSim.mechanic;local x=m.lookup[431874].links[1];local n=m.active[x[1]];'+setup)
                self.go()
                self.assertNotIn(431874,{r.id for r in self.rows()})
        self.load(9,266,None)
        self.m.base=1
        self.go()
        self.assertFalse(self.rows())

    def test_transient_config_and_hero_zero(self):
        self.m.config=0
        self.m.hero=0
        self.go()
        self.assertFalse(self.rows())
        self.m.config=42
        self.game.advance(60)
        self.assertEqual(len(self.rows()),4)
        self.assertTrue(all(r.heroId is None for r in self.rows()))
        self.load()
        self.m.staged=True
        self.go()
        self.assertEqual(self.env.WJDCAutoState.capture.mechanics,'busy')
        self.m.staged=False
        self.game.fire('TRAIT_CONFIG_UPDATED')
        self.game.advance(35)
        self.assertEqual(len(self.rows()),5)

    def test_warrior_exits_without_scanning(self):
        self.load(1,71,None)
        self.go()
        self.assertEqual(self.env.WJDCAutoState.capture.mechanics,'empty')
        self.assertIsNone(self.batch)
        before=self.m.access
        self.game.advance(3600)
        self.assertEqual((before,self.m.access,len(self.m.calls)),(1,1,0))
        self.assertGreater(len(list(self.env.WJDCSkillEvidence.rows)),0)

    def test_restrictions_never_persist(self):
        for flag in ['secretStat','secretTip','secretText','secretLine','restricted','blocked','wrongName',
                     'broken','blank']:
            with self.subTest(flag=flag):
                self.load()
                self.m[flag]=True
                self.go()
                if flag=='secretStat':
                    self.assertFalse(any(r.stats for r in self.rows()))
                else: self.assertFalse(self.rows())
                self.assertNotIn('private',str(self.env.WJDCAutoState.capture.mechanics))
        self.load()
        self.m.restricted=True
        self.go()
        self.m.restricted=False
        self.game.advance(60)
        self.assertTrue(self.rows())

    def test_cold_cache_and_retry_under_safety_gate(self):
        self.m.uncached=358267
        self.go(95.1)
        self.assertEqual(self.m.loads,1)
        self.assertFalse(self.rows())
        self.game.group=True
        self.game.fire('GROUP_ROSTER_UPDATE')
        self.m.uncached=None
        self.game.advance(3600)
        self.assertFalse(self.rows())
        self.game.group=False
        self.game.fire('GROUP_ROSTER_UPDATE')
        self.game.advance(30)
        self.assertEqual(self.one(358267).source,'book')
        self.assertEqual(self.m.loads,1)

    def test_legacy_rows_and_limited_retries(self):
        self.lua.execute('WJDCSkillEvidence={schema=1,addon="1.0.33",build="12.1.7.71586",'
                         'rows={old={id=123,spellLevel=17}},checked={}}')
        self.m.base=0
        self.go()
        self.assertEqual(self.env.WJDCSkillEvidence.rows.old.spellLevel,17)
        self.assertEqual(self.env.WJDCSkillEvidence.addon,'1.0.34')
        self.assertEqual(self.batch.status,'partial')
        self.m.base=None
        self.game.advance(1800)
        self.assertEqual(self.batch.status,'done')
        before=self.m.access
        self.game.advance(3600)
        self.assertEqual(self.m.access,before)

    def test_build_locale_level_drift_do_not_relabel_old_evidence(self):
        for obj,key,value in [('g','build','71587'),('g','locale','enUS'),('s','effective',80)]:
            self.load()
            (self.s if obj=='s' else self.game)[key]=value
            self.go()
            self.assertFalse(self.rows())
        self.load()
        self.lua.execute('WJDCMechanicEvidence={schema=1,batch="old",rows={older={id=1}}}')
        self.go()
        self.assertEqual(self.batch.rows.older.id,1)
        self.assertEqual(self.env.WJDCAutoState.capture.mechanics,'unsupported')


if __name__ == '__main__':
    unittest.main()
