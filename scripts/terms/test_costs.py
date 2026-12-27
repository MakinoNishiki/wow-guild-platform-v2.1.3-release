"""Run after extract-costs.py. Checks the emitted file independently of the renderer."""
import json
from pathlib import Path
import unittest

import os
root=Path(os.environ['WB_COST_STUDY'])
def read(name):
    return json.loads((root/(name+'.json')).read_bytes())
data={int(k):row for k,row in read('costs').items()}
report=read('costs-audit')
power=read('12.1.7.71586/zhCN-SpellPower')['rows']
def fields(k):
    return {x['label']:x['value'] for x in data[k]['rows']}

class Costs(unittest.TestCase):
    def test_payload(self):
        self.assertEqual(len(data),434)
        self.assertEqual(len(report['classes']),13)
        self.assertEqual(set(report['excluded']),{'2096','47528'})
        self.assertEqual(sum(len(r['rows']) for r in data.values()),479)
        for k,v in data.items():
            self.assertEqual(set(v),{'rows','notes'})
            self.assertTrue(v['rows'])
            self.assertTrue(all(isinstance(n,str) and n for n in v['notes']))
            for r in v['rows']:
                self.assertLessEqual(set(r),{'value','label','note'})
                self.assertTrue(r['label'] and r['value'])
                self.assertFalse(any(z in str(r) for z in ('$','?','-','undefined','2900000')))
    def test_execute(self):
        self.assertEqual(fields(163201),{'武器、防护':'20–40 怒气'})
        self.assertEqual(fields(5308),{'狂怒':'20–40 怒气','强化斩杀':'不消耗怒气'})
        self.assertIn('产生 20 怒气',str(data[5308]))
        self.assertIn('返还本次消耗的 10%',str(data[163201]))
    def test_windwalker(self):
        self.assertEqual(fields(100784),{'踏风':'1 真气','酒仙、织雾':'不消耗真气'})
        self.assertNotIn(261916,data)
        self.assertIn('17 级前为 3 真气',str(data[100784]))
        self.assertEqual(fields(100780),{'踏风':'60 能量','酒仙':'25 能量','织雾':'不消耗能量'})
    def test_no_runic_inversion(self):
        gains=[x for x in power if x['ManaCost']<0 and x['SpellID'] in data]
        self.assertEqual(len(gains),15)
        for x in gains:
            rows=data[x['SpellID']]['rows']
            self.assertTrue(all('符文能量' not in r['value'] for r in rows))
            self.assertTrue(any(f"产生 {-x['ManaCost']//10} 符文能量" in r.get('note','') for r in rows))
    def test_pps(self):
        self.assertEqual(fields(115175),{'酒仙、踏风':'每秒 15 能量','织雾':'每秒 0.4% 基础法力值'})
        self.assertEqual(fields(117952),{'酒仙、踏风':'20 能量，每秒 20 能量'})
    def test_special_resources(self):
        self.assertEqual(fields(774),{'平衡、野性、守护':'5% 基础法力值','恢复':'1.89% 基础法力值'})
        self.assertEqual(fields(107428),{'踏风':'2 真气','织雾':'2.5% 基础法力值'})
        self.assertEqual(fields(20484),{'基础':'2% 基础法力值','熊形态':'30 怒气'})
        self.assertIn('全部剩余法力值',str(data[365350]))
        self.assertIn('45 能量 + 1–5 连击点数',str(data[51690]))
        self.assertEqual(fields(355913),{
            '湮灭':'15% 基础法力值','恩护':'2 精华 + 3.53% 基础法力值',
            '增辉（未点）':'15% 基础法力值','增辉（春晖梦晓）':'3 精华 + 9% 基础法力值'})
        self.assertIn('推算',data[355913]['rows'][3]['note'])
        self.assertEqual(fields(49184),{'冰霜':'1 符文'})

if __name__=='__main__': unittest.main()
