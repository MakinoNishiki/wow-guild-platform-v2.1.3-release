"""Offline checks for the 118-entry spell review. See docs/REQ-200-二批技能证据.md."""
from collections import Counter
from hashlib import sha256
import json
import os
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import unittest

from spell_review import GRANTS, PREVIOUS, SpellReview, matches_family, pinned


def read(root,name):
    return json.loads((root/(name+'.json')).read_bytes())


def indexed(rows):
    return {int(k):r for k,r in rows.items()}


class Isolation(unittest.TestCase):
    def test_family_requires_the_same_class_and_intersecting_bits(self):
        families={1:{'SpellClassSet':2},2:{'SpellClassSet':2,'SpellClassMask':[0,8,0,0]}}
        effect={'SpellID':1,'EffectSpellClassMask':[0,8,1,0]}
        self.assertTrue(matches_family(families,effect,2))
        families[2]['SpellClassSet']=3
        self.assertFalse(matches_family(families,effect,2))
        families[2]['SpellClassSet']=2
        families[2]['SpellClassMask']=[0,4,0,0]
        self.assertFalse(matches_family(families,effect,2))

    def test_stale_slot_rejected(self):
        review=SpellReview.__new__(SpellReview)
        review.fx={(1,1):{'ID':305,'Effect':6,'EffectAura':107}}
        with self.assertRaises(RuntimeError):
            review.field(1,1,306,6,107)
        with self.assertRaises(RuntimeError):
            review.field(1,1,305,6,108)

    def test_no_unpinned_inputs(self):
        with TemporaryDirectory() as tmp:
            path=Path(tmp)/'data.json'
            path.write_bytes(b'{}')
            self.assertEqual(pinned(path,sha256(b'{}').hexdigest()),{})
            with self.assertRaises(RuntimeError):
                pinned(path,PREVIOUS)

    def test_no_cross_spec_grants(self):
        review=SpellReview.__new__(SpellReview)
        for k,(spec,slot,uid,kind,scale,src,i,rid,old) in GRANTS.items():
            with self.subTest(k=k):
                self.assertEqual(review.grant(k,0,'无资源分支'),'无资源分支')
                with self.assertRaises(RuntimeError):
                    review.grant(k,0,old if scale==1 else '${'+old+'/'+str(scale)+'}')


class Package(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        directory=Path(os.environ['WB_REVIEW_OUT'])
        baseline=Path(os.environ['WB_REVIEW_BASE'])
        cls.data=read(directory,'mechanics')
        cls.rows=indexed(cls.data['rows'])
        cls.old=indexed(pinned(baseline/'mechanics.json',PREVIOUS)['rows'])
        cls.audit=indexed(read(directory,'unresolved'))
        cls.notes=indexed(read(directory,'reasons'))
        cls.catalog=read(baseline,'classes')['spells']
        cls.ids={k for k,r in cls.old.items() if r['partial']}

    def text(self,k,spec=None):
        return ' '.join(p['text'] for p in self.rows[k]['parts'] if spec is None or spec in p['specs'])

    def test_all_ids_counts_and_disclosures(self):
        self.assertEqual(set(self.old),set(self.rows))
        self.assertEqual((len(self.rows),len(self.ids),len(self.audit)),(3834,118,84))
        self.assertEqual(set(self.notes),self.ids)
        self.assertEqual(set(self.audit),{k for k,v in self.rows.items() if v['partial']})
        self.assertEqual(Counter((p['partial'],p['changed']) for p in self.notes.values()),
                         {(False,True):34,(True,True):39,(True,False):45})
        def numbers(row):
            return Counter(n for p in row['parts'] for n in re.findall(r'\d+(?:\.\d+)?%?',p['text']))
        wording={k for k,r in self.notes.items() if r['changed'] and not
                 (numbers(self.rows[k])-numbers(self.old[k]))}
        self.assertEqual(wording,{390152,445034})
        for k,note in self.notes.items():
            with self.subTest(k=k):
                self.assertTrue(note['group'] and note['reason'])
                self.assertEqual(note['partial'],k in self.audit)
                self.assertEqual(note['changed'],self.rows[k]['parts']!=self.old[k]['parts'])
                if k in self.audit:
                    self.assertNotIn('fallback',str(self.audit[k]))
                    self.assertEqual(note['reason'],self.rows[k]['pendingReason'])
                    self.assertNotRegex(note['reason'],r'\d{4,}|[<>$|{}]|待补充|[A-Za-z]{3,}')
                else:
                    self.assertNotIn('pendingReason',self.rows[k])

    def test_no_unrelated_changes(self):
        reverse={}
        for k,row in self.rows.items():
            old=self.old[k]
            self.assertEqual(row.get('facts'),old.get('facts'))
            if k in self.ids or old==row:
                continue
            self.assertEqual({p:v for p,v in row.items() if p!='mentions'},
                             {p:v for p,v in old.items() if p!='mentions'})
            reverse[k]=set(row.get('mentions',[]))^set(old.get('mentions',[]))
        self.assertEqual(reverse,{13877:{271877},107428:{128595},115175:{1268807},
                                  213764:{1263657},388023:{1268807}})

    def test_every_spec_and_formula_path(self):
        proofs=0
        for spell in self.catalog:
            k=spell['id']
            specs={s for src in spell['sources'] for s in src['specIds']}
            parts=self.rows[k]['parts']
            self.assertEqual(sorted(specs),sorted(s for p in parts for s in p['specs']),k)
            for p in parts:
                self.assertNotRegex(p['text'],r'[{}$|<>¤\ue000\ue001]')
                results=re.findall('〔[^〕]+〕',p['text'])
                if not results:
                    self.assertNotIn('calculations',p)
                    continue
                self.assertEqual(sorted(p['specs']),sorted(s for g in p['calculations'] for s in g['specs']))
                for group in p['calculations']:
                    self.assertEqual(results,[i['result'] for i in group['items']])
                    if '未计随机浮动' in p['text'] and k in (105174,1250273,315341):
                        for item in group['items']:
                            self.assertTrue(any('仅推导基础系数' in x for x in item['sources']),k)
                    proofs+=len(results)
        self.assertEqual(proofs,1129)

    def test_resource_variants(self):
        for k,spec,amount in [(8092,258,'6点狂乱值'),(450405,258,'6点狂乱值'),(32379,258,'4点狂乱值'),
                              (8921,102,'6点星界能量'),(93402,102,'6点星界能量'),(190984,102,'6点星界能量'),
                              (100780,269,'2点真气')]:
            for part in self.rows[k]['parts']:
                self.assertEqual(amount in part['text'],spec in part['specs'],k)
        for k,expected in ((155580,'消耗30点能量'),(1263657,'能量值为50点'),(115869,'基础法力值10%'),
                           (473728,'需要100点恶魔之怒'),(473728,'消耗5点恶魔之怒')):
            self.assertIn(expected,self.text(k))

    def test_linked_effects_and_control_levels(self):
        for k,words in {
            1098:['你当前等级加1','10分钟'],111673:['你当前等级加1','5分钟'],
            190427:['最多4层','60%','100%','8%','90%'],24858:['15%的几率'],
            271877:['超过8个目标','863.19%'],320639:['5625%'],320962:['每1秒','32.2%'],
            321067:['额外产生1枚'],342245:['10秒'],373280:['2点狂乱值','6点狂乱值'],
            405355:['额外攻击敌人2次','227.17%'],1254857:['提高75%'],
            1268807:['20%的效果','5名敌人'],1273128:['提高20%'],1270847:['延长20秒'],
            1248749:['提高10%'],185358:['攻击强度 × 375.8%'],1265802:['法术强度 × 191%'],
        }.items():
            for word in words:
                self.assertIn(word,self.text(k),k)
        self.assertIn('持续25秒',self.text(455630,263))
        self.assertIn('持续25秒',self.text(455630,264))
        self.assertNotIn('震颤',self.text(455630,264))
        self.assertNotIn('5625%',self.text(390152))

    def test_mastery_and_unverified_values(self):
        for k,word in ((117014,'5.625个百分点'),(377226,'共20点'),(393822,'2点'),(204066,'提高14点'),
                       (452412,'提高8点'),(455088,'5点精通')):
            self.assertIn(word,self.text(k))
        for k in (76806,117907,325197,446260):
            self.assertTrue(self.rows[k]['masteryScaling'] and self.rows[k]['partial'])
            self.assertNotIn('0.1%〕',self.text(k))
        self.assertIn('攻击强度 × 393%',self.text(433831,102))
        self.assertIn('法术强度 × 146.4%',self.text(433831,105))
        self.assertNotIn('自然伤害的精通',self.text(433831,105))
        self.assertNotIn('1至5',self.text(390808))
        self.assertNotIn('weaponPower',self.rows[315341])
        self.assertIn('折算攻击强度 × 375.5%',self.text(315341))
        self.assertIn('每点精通延长0.5%',self.text(358267,1473))
        self.assertNotIn('每点精通',self.text(358267,1467))


if __name__=='__main__':
    unittest.main()
