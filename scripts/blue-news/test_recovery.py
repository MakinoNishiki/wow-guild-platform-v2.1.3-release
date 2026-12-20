"""Offline regressions for reviewed posts missing from the normal sample."""
import json
import sqlite3
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import pilot
import publish
from richtext import sanitize_article


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.db.execute('CREATE TABLE revisions(url,seq,digest,seen_at,payload, PRIMARY KEY(url,seq))')
        self.catalog = {}
        self.topics = {}
        self.remote = self.enterContext(patch.object(publish, 'article_store', return_value=[]))
        self.fetch = self.enterContext(patch.object(pilot, 'fetch', side_effect=self.get))
        self.url = self.add(42, 254)

    def get(self, url):
        return json.dumps(self.topics[url[:-5]])

    def add(self, topic_id, number, product='forever', category=347):
        post = dict(staff=True, primary_group_name='community-manager', topic_id=topic_id,
                    post_number=number, username='CM', created_at='2026-11-10', cooked='<p>40% to 60%</p>')
        topic = dict(id=topic_id, title='Dungeon XP', category_id=category, post_stream={'posts':[post]})
        item = pilot.forum_item(product, topic, post)
        self.topics[item['url']] = topic
        self.catalog[item['url']] = dict(product=product, digest=item['digest'],
            translation=dict(title='调整', summary='经验调整', bodyHtml='<p>从40%提高到60%</p>'))
        return item['url']

    def run_check(self, **options):
        return publish.recover_reviewed(self.db, self.catalog, **options)

    def test_unseen_mid_thread_floor_is_durable_and_idempotent(self):
        self.assertEqual(len(self.run_check()['recovered']), 1)
        self.assertEqual(self.run_check(), dict(recovered=[], pending=[]))
        self.fetch.assert_called_once_with(self.url+'.json')
        with patch('pilot.Path.read_text', return_value=json.dumps(self.catalog)):
            row, = pilot.snapshot_data(self.db, {})['items']
        self.assertEqual((row['url'],row['revision']), (self.url,1))
        self.assertEqual(row['translation'], self.catalog[self.url]['translation'])

    def test_exact_board_and_ptr_stage(self):
        self.add(43, 1, 'retail', 171)
        self.add(44, 9, 'retail', 353)
        self.add(45, 1, 'forever', 353)
        self.assertEqual(self.run_check()['pending'][0]['reason'], 'wrong_topic_or_category')
        items = pilot.snapshot_data(self.db, {})['items']
        self.assertEqual(len(items), 3)
        self.assertEqual([i['url'] for i in items if i.get('stage')=='ptr'], [pilot.FORUM+'/t/44/9'])

    def test_hidden_deleted_wrong_floor_or_edited_post_cannot_enter_cache(self):
        for i, attrs in enumerate([dict(staff=False),dict(hidden=True),dict(deleted_at='today'),
                                    dict(post_number=99),dict(topic_id=1),dict(cooked='New content')]):
            u = self.add(100+i,1)
            self.topics[u]['post_stream']['posts'][0].update(attrs)
        result = self.run_check(limit=10)
        self.assertEqual([r['url'] for r in result['recovered']], [self.url])
        self.assertEqual(len(result['pending']),6)
        self.assertEqual(self.remote.call_count,1)

    def test_no_downgrade_to_historical_edition(self):
        for seq, digest in enumerate([self.catalog[self.url]['digest'],'newer'],1):
            self.db.execute("INSERT INTO revisions VALUES (?,?,?,0,'{}')",(self.url,seq,digest))
        self.assertFalse(self.run_check()['recovered'])
        self.fetch.assert_not_called()

    def test_withdrawn_and_unknown_remote_revisions_are_not_imported(self):
        u = self.add(43,1)
        self.remote.side_effect = [[dict(published=False)],
                                   [dict(published=True,url=self.url,product='forever',digest='different')]]
        result = self.run_check()
        self.assertEqual([r['reason'] for r in result['pending']], ['withdrawn','unknown_public_revision'])
        self.assertEqual([r['url'] for r in result['pending']], [u,self.url])
        self.assertEqual(self.db.execute('SELECT count(*) FROM revisions').fetchone()[0],0)

    def test_network_failure_is_retried_without_starving_the_next_floor(self):
        self.add(43,1)
        self.fetch.side_effect = [TimeoutError(),json.dumps(self.topics[self.url])]
        with patch('publish.time.time',return_value=100):
            self.assertEqual(self.run_check(limit=1)['pending'][1]['reason'],'next_round')
            self.assertEqual(self.run_check()['recovered'][0]['url'],self.url)
        self.fetch.side_effect = self.get
        with patch('publish.time.time',return_value=1001):
            self.assertEqual(len(self.run_check()['recovered']),1)

    def test_rate_limit_persists_between_runs(self):
        self.add(43,1)
        self.fetch.side_effect = HTTPError(self.url,429,'Busy',{'Retry-After':'3600'},None)
        with patch('publish.time.time',return_value=100):
            self.assertEqual(len(self.run_check()['pending']),2)
        with patch('publish.time.time',return_value=1100):
            self.assertFalse(self.run_check()['recovered'])
        self.fetch.assert_called_once()

    def test_only_matching_video_link_survives_and_title_is_escaped(self):
        raw = ('<div class="youtube-onebox" data-video-id="abc12345_X-" '
               'data-video-title="Show &lt;script&gt;">'
               '<a href="https://www.youtube.com/watch?v=abc12345_X-"><img src="https://img.youtube.com/a.jpg"></a></div>')
        safe = sanitize_article(raw,self.url)
        self.assertIn('Show &lt;script&gt;',safe)
        self.assertNotIn('<img',safe)
        self.assertEqual(sanitize_article(safe,self.url),safe)
        for other in ['example.com','www.youtube.com.evil','www.youtube.com@evil']:
            self.assertFalse(sanitize_article(raw.replace('www.youtube.com',other),self.url))
        self.assertFalse(sanitize_article(raw.replace('watch?v=a','watch?v=b'),self.url))
        self.assertFalse(sanitize_article(raw, 'https://wow.blizzard.cn/news/1'))
