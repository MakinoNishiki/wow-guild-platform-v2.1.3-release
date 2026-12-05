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
    def test_penalty_notices_require_a_product(self):
        cases = [
            ('12月4日“至暗之夜”第二赛季PvE处罚公告', '', 'retail'),
            ('《魔兽世界》：“无限”违规插件及其它处罚公告', '', 'forever'),
            ('本周风纪名单', '本次公布正式服账号处罚名单。', 'retail'),
            ('本周风纪名单', '本次公布无限服账号处罚名单。', 'forever'),
            ('本周风纪名单', '本次涉及正式服与无限服。', None),
            ('经典怀旧服违规处罚公告', '详见正式服对照说明。', None),
            ('违规处罚公告', '', None),
        ]
        for title, description, expected in cases:
            with self.subTest(title=title, description=description):
                self.assertEqual(pilot.cn_product(title, description), expected)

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

    def test_translation_requires_matching_product_and_revision(self):
        entries = json.loads(Path(pilot.__file__).with_name('translations.zh-CN.json').read_text(encoding='utf8'))
        url, entry = next(iter(entries.items()))
        row = dict(url=url, product=entry['product'], title='Original', date='2026-12-05',
                   summary='', digest=entry['digest'], bodyHtml='<p>Original</p>')
        with tempfile.TemporaryDirectory() as name, sqlite3.connect(':memory:') as db:
            out = Path(name)
            db.execute('CREATE TABLE revisions(url,seq,seen_at,payload)')
            for product, digest, expected in [
                    (entry['product'], entry['digest'], True),
                    (entry['product'], 'changed', False),
                    ('different-product', entry['digest'], False)]:
                row.update(product=product, digest=digest)
                db.execute('DELETE FROM revisions')
                db.execute('INSERT INTO revisions VALUES(?,1,0,?)', (url, json.dumps(row)))
                pilot.publish_snapshot(db, {}, out)
                page = (out/'官方蓝帖.html').read_text(encoding='utf8')
                self.assertEqual(page, (out/'蓝帖资讯.html').read_text(encoding='utf8'))
                self.assertEqual(entry['translation']['title'] in page, expected)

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
