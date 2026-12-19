"""SQL 29 同名双编号只允许经过核验的来源与档位分流。"""
from copy import deepcopy
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from wjdc_convert import (norm_items, split_temple_variants, build_load_rows, timewalking_evidence,
                          NON_EQUIPMENT_S2, split_non_equipment)


class Temple(unittest.TestCase):
    def setUp(self):
        self.dictionary = SimpleNamespace(
            dungeons={"塞塔里斯神庙": {"id": "cb60903d-0f61-467b-948c-affa720baea3",
                                  "season_id": "370c4590-5fa0-47ba-a97a-d8a4436cbeea"}},
            match_dungeon_boss=lambda *_: ({"id": "e48ae43f-3e92-4e4b-8129-dc3d1b40317d"}, None))
        loot = []
        for i, old in enumerate((159254, 159257, 159318, 159370, 159374, 159424, 159439)):
            for number, key, level in ((old, "normal", 63), (239031+i, "mythic", 292)):
                loot.append(dict(id=number, name="装备%d" % i, ilvl_tiers={key: level},
                                 primary_tiers={key: {"智力": level}}, effect_tiers={key: ""},
                                 socket_tiers={key: 0}))
        dump = {"meta": {"addon": "1.0.29"}, "dungeons": [
            {"instance": "塞塔里斯神庙", "bosses": [{"boss": "塞塔里斯的化身", "loot": loot}]}]}
        self.rows = norm_items(dump, "dungeons")

    def test_seven_real_pairs_without_relabeling(self):
        copy = deepcopy(self.rows)
        pool, legacy = split_temple_variants(self.rows[::-1], self.dictionary)
        self.assertEqual(self.rows, copy)
        self.assertEqual(len(legacy), 7)
        matched, conflicts = build_load_rows(pool, self.dictionary.match_dungeon_boss)
        self.assertFalse(conflicts)
        self.assertEqual(sorted(x[1]["official_item_id"] for x in matched), list(range(239031, 239038)))
        self.assertTrue(all(x[1]["primary_values"] == {"智力": 292} for x in matched))
        self.assertTrue(all(x["primary_tiers"] == {"normal": {"智力": 63}} for x in legacy))

    def test_unapproved_pair_stays_in_review(self):
        for index, patch in [(1, {"id": 999}), (1, {"ilvl_tiers": {}}), (0, {"effect_tiers": {}}),
                             (0, {"socket_tiers": {}}), (0, {"ilvl_tiers": {"mythic": 292}}),
                             (0, {"primary_tiers": {"mythic": {"智力": 11}}})]:
            rows = deepcopy(self.rows[:2])
            rows[index].update(patch)
            pool, legacy = split_temple_variants(rows, self.dictionary)
            self.assertFalse(legacy)
            self.assertEqual(len(build_load_rows(pool, self.dictionary.match_dungeon_boss)[1]), 2)
        for rows in [self.rows[:1], self.rows[1:2], self.rows[:2]+self.rows[:1]]:
            self.assertEqual(split_temple_variants(rows, self.dictionary), (rows, []))
        self.dictionary.dungeons["塞塔里斯神庙"]["season_id"] = "OTHER"
        self.assertEqual(split_temple_variants(self.rows, self.dictionary), (self.rows, []))

    def test_exact_heroic_and_mythic_pair(self):
        rows = deepcopy(self.rows)
        for r in rows[1::2]:
            r["ilvl_tiers"]["heroic"] = 276
            r["primary_tiers"]["heroic"] = {"智力": 82}
            r["socket_tiers"]["heroic"] = 0
            r["effect_tiers"]["heroic"] = ""
        pool, legacy = split_temple_variants(rows, self.dictionary)
        self.assertEqual(legacy, rows[::2])
        self.assertEqual(pool, rows[1::2])
        for tiers in ({"mythic": 292, "heroic": 275}, {"heroic": 276},
                      {"normal": 63, "heroic": 276, "mythic": 292}):
            bad = deepcopy(rows[:2])
            bad[1].update(ilvl_tiers=tiers, effect_tiers=dict.fromkeys(tiers, ""),
                          socket_tiers=dict.fromkeys(tiers, 0))
            self.assertEqual(split_temple_variants(bad, self.dictionary), (bad, []))
        for k in ("socket_tiers", "effect_tiers"):
            bad = deepcopy(rows[:2])
            del bad[1][k]["heroic"]
            self.assertEqual(split_temple_variants(bad, self.dictionary), (bad, []))
        bad = deepcopy(rows[:2])
        bad[1]["stamina_tiers"] = {"normal": 999}
        self.assertEqual(split_temple_variants(bad, self.dictionary), (bad, []))

    def test_non_equipment_scope_and_evidence(self):
        self.assertEqual(set(NON_EQUIPMENT_S2), {275658, 276804, 159921, 268728, 160832})
        for item_id, fields in NON_EQUIPMENT_S2.items():
            source, instance, boss, name, kind, icon, iid, bid = fields
            inputs = {instance: {"id": iid, "season_id": "370c4590-5fa0-47ba-a97a-d8a4436cbeea"}}
            raw = dict(id=item_id, instance=instance, boss=boss, name=name, type=kind, iconID=icon)
            rows = [({"id": bid}, {}, raw)]
            pool, evidence = split_non_equipment(rows, source, inputs)
            self.assertEqual(pool, [])
            self.assertEqual(evidence[0]["id"], item_id)
            self.assertEqual(evidence[0]["instance_id"], iid)
            self.assertEqual(evidence[0]["boss_id"], bid)
            self.assertEqual(split_non_equipment(rows, "unknown", inputs), (rows, []))
            for patch in (dict(id=271681), dict(boss="别的首领"), dict(name="重名"),
                          dict(type="匕首"), dict(iconID=0), dict(slot="副手物品"),
                          dict(ilvl_tiers={"mythic": 292}), dict(effect_tiers={"heroic": ""}),
                          dict(socket_tiers={"mythic": 0}), dict(primary=["智力"])):
                changed = [({"id": bid}, {}, dict(raw, **patch))]
                self.assertEqual(split_non_equipment(changed, source, inputs), (changed, []))
            changed = [({"id": "other"}, {}, raw)]
            self.assertEqual(split_non_equipment(changed, source, inputs), (changed, []))
            for k in ("id", "season_id"):
                other = deepcopy(inputs)
                other[instance][k] = "other"
                self.assertEqual(split_non_equipment(rows, source, other), (rows, []))

    def test_timewalking_is_independent_from_mythic_sockets(self):
        item = dict(id=159459, name="仪式束缚者之戒",
                    ilvl_tiers={"heroic": 276, "mythic": 292, "timewalking": 266},
                    socket_tiers={"heroic": 1, "mythic": 1, "timewalking": 2},
                    effect_tiers={"heroic": "", "mythic": "", "timewalking": ""})
        dump = {"dungeons": [{"instance": "诸王之眠", "bosses": [{"boss": "首领", "loot": [item]}]}]}
        original = deepcopy(dump)
        observed = timewalking_evidence(dump)
        self.assertEqual(observed[0]["observed"], {"ilvl_tiers": 266, "socket_tiers": 2, "effect_tiers": ""})
        self.assertEqual(norm_items(dump, "dungeons")[0]["socket_tiers"], {"heroic": 1, "mythic": 1})
        self.assertEqual(dump, original)


if __name__ == "__main__":
    unittest.main()
