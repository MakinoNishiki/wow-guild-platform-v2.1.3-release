"""REQ-260 · independent checks for the compact index and expansion edge cases."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import runpy
import unittest


HERE = Path(__file__).resolve().parent
JS = HERE.parent.parent / 'js'
expand = runpy.run_path(str(HERE / 'build-recipes.py'))['expand']


class Expansion(unittest.TestCase):
    def test_aggregate_before_rounding(self):
        # B is both an ingredient and made for A/C. Require 5 + 1 + 3 = 9, not
        # three separate batches of five. Two batches consume 14 units of X.
        routes = {'A': (1, 1, [('B', 1)]), 'C': (2, 1, [('B', 3)]), 'B': (3, 5, [('X', 7)])}
        for direct in [[('B', 5), ('A', 1), ('C', 1)], [('A', 1), ('C', 1), ('B', 5)]]:
            base, steps = expand(direct, lambda key: routes.get(key, ''))
            self.assertEqual(base, [['X', 14, '']])
            self.assertIn(['B', 9, 2, 5, 3], steps)

    def test_ambiguity_and_cycle(self):
        routes = {'A': (1, 1, [('B', 1)]), 'B': (2, 1, [('A', 1)]), 'C': 'choice',
                  'D': 'variable', 'E': 'unresolved', 'F': 'convert'}
        base, steps = expand([(key, 1) for key in routes], routes.get)
        self.assertEqual(steps, [])
        self.assertEqual([r[2] for r in base], ['cycle','cycle','choice','variable','unresolved','convert'])

    def test_bad_count(self):
        for qty in (0, -1):
            with self.assertRaises(ValueError):
                expand([(1, qty)], lambda _: '')
            with self.assertRaises(ValueError):
                expand([(1, 4)], lambda _: (1, qty, [(2, 3)]) if _ == 1 else '')

    def test_index(self):
        data = (JS / 'decorRecipes.json').read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        self.assertIn("recipeDigest = '" + digest + "'", (JS / 'decorData.js').read_text('utf8'))
        book = json.loads(data)
        recipes = book['recipes']
        self.assertEqual(book['build'], '12.1.7.71586')
        self.assertEqual(len(recipes), 353)
        self.assertEqual(len({r[0] for r in recipes.values()}), len(recipes))
        self.assertEqual(len(book['materials']), 636)
        self.assertEqual(sum(len(r[3]) for r in recipes.values()), 1459)
        self.assertEqual(sum(bool(r[5]) for r in recipes.values()), 243)
        self.assertEqual(Counter(book['jobs'][str(r[2])] for r in recipes.values()), {
            '铭文':81, '裁缝':39, '附魔':39, '工程学':37, '制皮':36, '锻造':36,
            '珠宝加工':35, '炼金术':33, '烹饪':11, '垃圾场匠技':6})
        self.assertEqual(recipes['19231'][:2], [268039, 1281348])
        self.assertEqual(recipes['14624'][3], [[251665, 3], [256963, 6], [239702, 4]])
        self.assertEqual(recipes['14624'][4], [[251665, 51, ''], [256963, 6, ''], [236963, 8, '']])
        for item, spell, job, direct, base, steps in recipes.values():
            self.assertTrue(item > 0 and spell > 0 and job > 0 and direct and base)
            for lines in (direct, base, steps):
                self.assertEqual(len(lines), len({r[0] for r in lines}))
                for key, qty, *_ in lines:
                    self.assertTrue(book['materials'][str(key)] and isinstance(qty, int) and qty > 0)
            for key, qty, cause in base:
                self.assertIn(cause, ['', 'cycle', 'choice', 'variable', 'unresolved', 'convert'])
            for key, qty, runs, produced, recipe in steps:
                self.assertLess((runs - 1) * produced, qty)
                self.assertGreaterEqual(runs * produced, qty)
                self.assertGreater(recipe, 0)


if __name__ == '__main__':
    unittest.main()
