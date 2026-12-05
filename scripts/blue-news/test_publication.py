import hashlib
import json
from pathlib import Path
import unittest

from publish import publication_rows, ROOT


class PublicationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        seed = (ROOT / 'design-plans/req226-portal/news-snapshot.js').read_text(encoding='utf8')
        cls.items = json.loads(seed.split(' = ', 1)[1].strip().rstrip(';'))['items']

    def test_release_seed_has_stable_routes_and_translations(self):
        rows = list(publication_rows(self.items))
        self.assertEqual(27, len(rows))
        self.assertEqual(4, sum(bool(row['payload'].get('translation')) for row in rows))
        for row in rows:
            self.assertEqual(row['slug'], hashlib.sha256(row['url'].encode()).hexdigest()[:32])
            self.assertIn(row['source'], ('美服蓝帖', '国服公告'))
            self.assertIn(row['product'], ('forever', 'retail'))

    def test_only_official_urls_and_clean_markup_are_publishable(self):
        item = dict(self.items[0], url='https://example.com/post')
        with self.assertRaises(ValueError):
            list(publication_rows([item]))
        item = dict(self.items[0], bodyHtml='<p>第一行</p><script>example()</script>')
        self.assertEqual('<p>第一行</p>', next(publication_rows([item]))['payload']['bodyHtml'])

    def test_source_merge_does_not_reset_visibility(self):
        self.assertNotIn('published', next(publication_rows(self.items)))
