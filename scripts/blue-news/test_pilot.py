"""Run with python -B -m unittest discover -s scripts/blue-news."""
from pathlib import Path
import json
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

import pilot
from report import summarize
from terms import local_name


class PilotChecks(unittest.TestCase):
    def test_structured_body_and_preview(self):
        url = 'https://wow.blizzard.cn/news/sample'
        raw = ('<aside>其他区域</aside><div class="detail"><h2>猎人</h2><blockquote>开发说明</blockquote>'
               '<ol><li><strong>数值</strong></li></ol><table><thead><tr><th colspan="2">调整</th>'
               '</tr></thead><tbody><tr><td>100</td><td>110</td></tr></tbody></table>'
               '<img src="/images/a.png" alt="效果" style="width:4px"><p>' + '甲'*90 + '</p></div>')
        markup = pilot.sanitize_article(raw, url, detail_only=True)
        self.assertIn('<blockquote>开发说明</blockquote>', markup)
        self.assertIn('<th colspan="2">调整</th>', markup)
        self.assertIn('src="https://wow.blizzard.cn/images/a.png"', markup)
        self.assertNotIn('其他区域', markup)
        self.assertNotIn('style=', markup)
        self.assertEqual(len(pilot.with_content({'digest':'v1'}, markup)['preview']), 80)

    def test_versioned_lookup(self):
        catalog = {
            'forever': {'build': 71139, 'type': 'npc', 'names': {'4968': '吉安娜·普罗德摩尔'}},
            'retail': {'build': 71263, 'type': 'npc', 'names': {'244643': '吉安娜·普罗德摩尔'}},
        }
        self.assertEqual(local_name(catalog, 'retail', 71263, 'npc', 244643), '吉安娜·普罗德摩尔')
        self.assertIsNone(local_name(catalog, 'forever', 71139, 'npc', 244643))
        self.assertIsNone(local_name(catalog, 'forever', 71263, 'npc', 4968))
        self.assertIsNone(local_name(catalog, 'forever', 71139, 'spell', 4968))

    def test_forum_identity_and_reply(self):
        topics = {'topic_list': {'topics': [{'id': 42, 'title': 'Forever', 'highest_post_number': 3}]}}
        posts = []
        for number, staff, group in [(1, False, None), (2, True, 'community-manager'), (3, True, None)]:
            posts.append(dict(id=number, post_number=number, staff=staff, primary_group_name=group,
                              username='same-display-name', created_at='2026-12-05', cooked='<p>News</p>'))
        with patch.object(pilot, 'fetch', side_effect=[json.dumps(topics), json.dumps({'post_stream': {'posts': posts}})]):
            rows = list(pilot.forum('forever'))
        self.assertEqual([row['url'] for row in rows], [pilot.FORUM + '/t/42/2'])

    def test_collector_retries_and_keeps_revisions(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            item = pilot.article('https://wow.blizzard.cn/news/sample', 'forever', '测试', '国服公告', '2026-12-01', '', 'v1')
            pilot.with_content(item, '<p>测试</p>')
            def collect():
                pilot.run(out, out / 'absent-game', False)
            with patch.object(pilot, 'china', return_value=[item]), patch.object(pilot, 'forum', return_value=[]):
                collect()
                collect()
                item['digest'] = 'v2'
                collect()
            with patch.object(pilot, 'china', side_effect=OSError('offline')), patch.object(pilot, 'forum', return_value=[]):
                collect()
            with sqlite3.connect(out/'pilot.sqlite3') as db:
                self.assertEqual(db.execute('SELECT seq FROM revisions ORDER BY seq').fetchall(), [(1,), (2,)])
                self.assertGreater(db.execute('SELECT max(retry_at-checked_at) FROM checks').fetchone()[0], 0)
            db.close()
            result = summarize(out)
            self.assertEqual(result['products'], {'forever': 1})
            self.assertEqual(result['revisions'], 1)
            self.assertIsNone(result['discoveryP95Seconds'])
