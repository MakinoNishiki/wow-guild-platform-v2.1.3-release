"""Offline regression for BUG-185. Public post IDs are not floor numbers."""
import json
import sqlite3
import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

import pilot
import ptr


class ResumeChecks(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.topic = dict(id=50, title='Midnight', category_id=171, highest_post_number=6)
        self.listed = [self.topic]
        self.ids = [101, 203, 305, 407, 509, 611]
        self.visible = self.ids.copy()
        self.batches = []
        self.fault = ''
        for target, name, value in [(pilot, 'fetch', self.fetch), (ptr, 'POSTS_PER_TOPIC', 2),
                                    (pilot, 'forum_topics', lambda product: self.listed),
                                    (ptr, 'watched_topics', lambda *args: self.listed)]:
            mock = patch.object(target, name, value)
            mock.start()
            self.addCleanup(mock.stop)

    def post(self, pid):
        return dict(id=pid, topic_id=50, post_number=self.ids.index(pid)+1, staff=True,
                    primary_group_name='blizzard', username='staff', created_at='2026-12-18',
                    cooked='<p>Official reply</p>')

    def fetch(self, url):
        if url.endswith(f'/t/{ptr.SEASON_SETS}.json'):
            return json.dumps(dict(id=ptr.SEASON_SETS, category_id=171))
        if url.endswith('/50.json'):
            stream = dict(posts=[self.post(101)], stream=self.visible)
            if self.fault == 'no-stream':
                del stream['stream']
        elif url.endswith(f"/50/{self.topic['highest_post_number']}.json"):
            stream = dict(posts=[self.post(self.ids[self.topic['highest_post_number']-1])])
        else:
            batch = list(map(int, parse_qs(urlsplit(url).query)['post_ids[]']))
            self.assertLessEqual(len(batch), ptr.POSTS_PER_TOPIC)
            self.batches.append(batch)
            posts = [self.post(pid) for pid in batch]
            if self.fault == 'wrong':
                posts[0]['topic_id'] = 999
            if self.fault == 'short':
                posts.pop()
            stream = dict(posts=posts)
        if self.fault == 'no-board':
            return json.dumps(dict(id=50, post_stream=stream))
        return json.dumps(dict(self.topic, post_stream=stream))

    def floors(self, product='retail'):
        rows = pilot.ptr_forum(self.db) if product == 'ptr' else pilot.forum(product, self.db)
        return [int(row['url'].split('/')[-1]) for row in rows]

    def test_hidden_read_floor_after_rollover(self):
        self.assertEqual(self.floors(), [1, 6, 2, 3])
        self.visible.remove(203)
        self.listed.clear()
        self.assertEqual(self.floors(), [1, 6, 4, 5])
        self.assertEqual(self.floors(), [])
        self.assertEqual(self.batches, [[203, 305], [407, 509]])

    def test_full_batches_and_duplicate_ids(self):
        self.ids.extend(range(700, 780))
        self.topic['highest_post_number'] = 86
        self.visible = self.ids + [778]
        with patch.object(ptr, 'POSTS_PER_TOPIC', 40):
            rows = self.floors()
            self.listed.clear()
            self.visible.remove(203)
            rows.extend(self.floors())
            rows.extend(self.floors())
            self.assertEqual(self.floors(), [])
        self.assertEqual(list(map(len, self.batches)), [40, 40, 4])
        self.assertCountEqual([r for r in rows if r not in (1, 86)], range(2, 86))

    def test_reorder_removed_anchor_and_new_post_before_read_prefix(self):
        self.topic['category_id'] = 347
        self.floors('forever')
        self.listed.clear()
        self.ids.append(812)
        self.visible = [101, 812, 509, 203, 407, 611]
        self.assertEqual(self.floors('forever'), [1, 6, 7, 5])
        self.assertEqual(self.floors('forever'), [1, 6, 4])
        self.assertEqual(self.floors('forever'), [])

    def test_interrupted_batch_retries_without_advancing(self):
        self.floors()
        self.listed.clear()
        self.visible.remove(305)
        for self.fault in ['wrong', 'short', 'no-stream', 'no-board']:
            with self.assertRaises(ValueError):
                self.floors()
        self.fault = ''
        self.assertEqual(self.floors(), [1, 6, 4, 5])
        self.assertEqual(self.floors(), [])

    def test_failed_first_detail_preserves_other_sampled_topics(self):
        self.listed.insert(0, dict(self.topic, id=49))
        with patch.object(pilot, 'fetch', side_effect=TimeoutError):
            with self.assertRaises(TimeoutError):
                self.floors()
        self.listed.clear()
        queued = dict(self.db.execute("SELECT topic, read_ids FROM forum_pending WHERE product='retail'"))
        self.assertEqual(queued, {49: '[]', 50: '[]'})

    def test_daily_ptr_recheck_survives_error_and_window_rollover(self):
        self.topic['category_id'] = ptr.CATEGORY
        self.assertEqual(self.floors('ptr') + self.floors('ptr') + self.floors('ptr'), [1,2,3,4,5,6])
        self.db.execute('UPDATE ptr_topics SET last_scan=0 WHERE id=50')
        self.fault = 'short'
        with self.assertRaises(ValueError):
            self.floors('ptr')
        self.listed.clear()
        self.fault = ''
        self.assertEqual(self.floors('ptr'), [1,2])

    def test_legacy_offset_cannot_skip_a_visible_reply(self):
        self.db.execute('CREATE TABLE forum_pending(product TEXT,topic INTEGER,next_offset INTEGER,'
                        'last_turn INTEGER,PRIMARY KEY(product,topic))')
        self.db.execute("INSERT INTO forum_pending VALUES ('retail',50,3,1)")
        self.listed.clear()
        self.visible.remove(203)
        rows = self.floors()+self.floors()
        self.assertIn(4, rows)
        self.assertEqual(self.floors(), [])

    def test_restart_after_partial_first_response_and_repeated_ends(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            def poll(stamp, expected='ok'):
                with patch.object(pilot, 'china', return_value=[]), \
                     patch.object(pilot, 'collect_ptr', return_value=[]), \
                     patch.object(pilot, 'read_names', return_value={}), \
                     patch.object(pilot, 'publish_snapshot'), patch.object(pilot, 'enrich_history'), \
                     patch.object(pilot.time, 'time', return_value=stamp), patch('builtins.print'):
                    pilot.run(out, out, False)
                db = sqlite3.connect(out / 'pilot.sqlite3')
                try:
                    status = db.execute('SELECT result FROM checks WHERE checked_at=? AND source=?',
                                        (stamp, '正式服论坛')).fetchone()
                    self.assertIn(expected, status[0])
                    return [r[0].split('/')[-1] for r in db.execute('SELECT url FROM revisions')]
                finally:
                    db.close()
            self.fault = 'short'
            self.assertCountEqual(poll(1, 'incomplete'), ['1', '6'])
            self.listed.clear()
            self.fault = ''
            self.assertCountEqual(poll(901), ['1', '6', '2', '3'])
            self.visible.remove(203)
            self.assertCountEqual(poll(1801), list('123456'))
            self.assertCountEqual(poll(2701), list('123456'))

    def test_legacy_ptr_rescan_with_unchanged_activity(self):
        self.db.execute('CREATE TABLE ptr_topics(id INTEGER PRIMARY KEY,activity TEXT DEFAULT "",'
                        'scanned_activity TEXT,next_post INTEGER DEFAULT 0,last_turn INTEGER DEFAULT 0,'
                        'last_scan INTEGER DEFAULT 0)')
        self.db.execute("INSERT INTO ptr_topics VALUES(50,'a','a',3,1,4102444800)")
        self.topic['category_id'] = ptr.CATEGORY
        self.visible.remove(203)
        self.listed.clear()
        self.assertEqual(self.floors('ptr')+self.floors('ptr')+self.floors('ptr'), [1, 3, 4, 5, 6])
        self.assertEqual(self.floors('ptr'), [])

    def test_ptr_pending_ids_survive_hidden_floor(self):
        self.topic['category_id'] = ptr.CATEGORY
        self.assertEqual(self.floors('ptr'), [1, 2])
        self.visible.remove(203)
        self.listed.clear()
        self.assertEqual(self.floors('ptr'), [3, 4])
        self.assertEqual(self.floors('ptr'), [5, 6])
        self.assertEqual(self.floors('ptr'), [])
