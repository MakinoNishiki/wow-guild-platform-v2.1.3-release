"""Check the minimal REQ-260 icon lookup without external client files."""
import hashlib
import json
import os
from pathlib import Path
import unittest


JS = Path(__file__).resolve().parents[2] / 'js'
ART = json.loads((JS / 'decorRecipeIcons.json').read_bytes())
ICONS = {item: icon for item, (icon, _) in ART.items()}
QUALITY = {item: q for item, (_, q) in ART.items()}
BOOK = json.loads((JS / 'decorRecipes.json').read_bytes())


class RecipeIconTests(unittest.TestCase):
    def test_all_materials(self):
        data = (JS / 'decorRecipeIcons.json').read_bytes()
        self.assertIn("recipeIconDigest = '" + hashlib.sha256(data).hexdigest() + "'",
                      (JS / 'decorData.js').read_text('utf8'))
        self.assertEqual(set(ICONS), set(BOOK['materials']))
        self.assertEqual(len(ICONS), 636)
        self.assertEqual(len(set(ICONS.values())), 622)
        self.assertTrue(all(type(v) is int and v > 0 for v in ICONS.values()))

    def test_quality_from_cn_client(self):
        qualities = json.dumps(QUALITY, separators=(',', ':')).encode('ascii')
        self.assertEqual(hashlib.sha256(qualities).hexdigest(),
                         '5802f78f4787f74fdc972e5344f684fac1fb93257365c45467bfc770174d3534')
        self.assertTrue(all(type(v) is int and 0 <= v <= 7 for v in QUALITY.values()))
        for a, b in [('69237', '223977'), ('175788', '222618')]:
            self.assertEqual(ICONS[a], ICONS[b])
            self.assertNotEqual(QUALITY[a], QUALITY[b])
        self.assertEqual([QUALITY[str(row[0])] for row in BOOK['recipes']['2460'][3]], [2, 3, 4, 1])

    def test_silvermoon_curtains(self):
        ids = [251665, 256963, 239702, 236963, 239700]
        self.assertEqual([QUALITY[str(k)] for k in ids], [1, 2, 3, 2, 2])
        self.assertEqual([ICONS[str(k)] for k in ids],
                         [7549368, 7467222, 7549248, 7549247, 7549249])

    if os.getenv('WB_RECIPE_ICON_ROOT'):
        def test_external_media(self):
            root = Path(os.environ['WB_RECIPE_ICON_ROOT'])
            data = (root / 'manifest.json').read_bytes()
            self.assertEqual(hashlib.sha256(data).hexdigest(),
                             'ee336bd8add96c794e332337b9fcfe28eedcd738fb3d8b2effcc0d538be5159f')
            bundle = json.loads(data)
            self.assertEqual(bundle['build'], BOOK['build'])
            self.assertEqual({str(row['item_id']): row['icon_file_id'] for row in bundle['rows']}, ICONS)
            self.assertEqual({row['path'] for row in bundle['files']},
                             {f'assets/decor-icons/{v}.png' for v in ICONS.values()})
            for row in bundle['files']:
                image = (root / row['path']).read_bytes()
                self.assertEqual(image[:8], b'\x89PNG\r\n\x1a\n')
                self.assertEqual(image[16:24], b'\x00\x00\x00\x40' * 2)
                self.assertEqual(len(image), row['bytes'])
                self.assertEqual(hashlib.sha256(image).hexdigest(), row['sha256'])


if __name__ == '__main__':
    unittest.main()
