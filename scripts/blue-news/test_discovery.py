"""BUG-171. Offline release gates using real SQLite transactions and the collector entrypoint."""
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import urlsplit, parse_qs

import discovery
import handoff
import pilot
import publish
import receive

NOW = 1797866911


class CatchUp(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.dir = Path(root.name)
        self.db = sqlite3.connect(self.dir/'pilot.sqlite3')
        self.addCleanup(lambda:self.db.close())
        self.db.executescript("""CREATE TABLE revisions(url,seq,digest,seen_at,payload,PRIMARY KEY(url,seq));
            CREATE TABLE checks(source,checked_at,result,retry_at);""")
        (self.dir/'npc-zhCN.json').write_text('{}')
        self.topic = dict(id=88, title='Rewards arriving', category_id=171,
                          bumped_at='2026-12-19T00:00:00Z',first_tracked_post={'group':'cs-mvp'})
        self.posts = {i:dict(id=i,topic_id=88,post_number=i,staff=i in (24,49),
                 primary_group_name='community-manager',username='CM',created_at='2026-12-17',
                 cooked='<p>Original</p>') for i in range(1,83)}
        self.calls = []
        self.fetch_fault = ''
        self.missing = set()

    def fetch(self, url):
        self.calls.append(url)
        path = urlsplit(url).path
        q = parse_qs(urlsplit(url).query)
        if '/c/' in path:
            channel = int(path.split('/')[-3])
            p = int(q.get('page',[0])[0])
            if self.fetch_fault=='page' and channel==171 and p==1:
                raise TimeoutError()
            if self.fetch_fault=='rate':
                raise HTTPError(url,429,'limit',{'Retry-After':'7200'},None)
            # No title keyword, outside the first 8. Other channels have no matches.
            filler = dict(id=11,bumped_at='2026-12-21T15:20:00Z',category_id=171)
            rows = [filler]*10 if not p else [self.topic]
            return json.dumps(dict(topic_list=dict(topics=rows,more_topics_url=channel==171 and not p)))
        if self.fetch_fault=='topic':
            raise OSError()
        if path.endswith('posts.json'):
            posts = [self.posts[int(k)] for k in q['post_ids[]'] if int(k) not in self.missing]
            return json.dumps(dict(id=88,post_stream=dict(posts=posts)))
        posts = list(self.posts.values())
        if '/88/' not in path:
            posts = posts[:10]
        return json.dumps(dict(self.topic, post_stream=dict(posts=posts,stream=list(self.posts))))

    def sweep(self, add=0):
        discovery.sweep(self.db,now=NOW+add,fetch=self.fetch)

    def urls(self):
        return [u.rsplit('/',1)[1] for u, in self.db.execute('SELECT url FROM revisions ORDER BY url')]

    def restart(self):
        self.db.close()
        self.db = sqlite3.connect(self.dir/'pilot.sqlite3')

    def test_general_board_forever_edition_is_consistent_on_every_pass(self):
        self.topic['title'] = '[Updated 9/24] Pre-Purchase the World of Warcraft®: Forever Collector’s Edition'
        self.sweep()
        self.sweep(300)
        rows = pilot.snapshot_data(self.db, {})['items']
        self.assertEqual(len(rows), 2)
        self.assertEqual({r['product'] for r in rows}, {'forever'})
        for row in rows:
            with patch.object(pilot, 'fetch', self.fetch):
                self.assertEqual(pilot.reviewed_floor(row['url'], row)['product'], 'forever')
                with self.assertRaisesRegex(ValueError, 'wrong_topic_or_category'):
                    pilot.reviewed_floor(row['url'], dict(row, product='retail'))
            discovery.refresh_floor(self.db, row['url'], 'forever', 'standard', NOW + 310, self.fetch)
        self.assertTrue(all(r['revision'] == 1 for r in pilot.snapshot_data(self.db, {})['items']))
        self.posts[49]['cooked'] = '<p>Updated</p>'
        discovery.refresh_floor(self.db, pilot.FORUM+'/t/88/49', 'forever', 'standard', NOW + 320, self.fetch)
        self.assertEqual(sorted((x['product'], x['revision']) for x in pilot.snapshot_data(self.db, {})['items']),
                         [('forever', 1), ('forever', 2)])

    def test_old_general_label_can_be_corrected_without_fabricating_an_edit(self):
        self.topic['title'] = 'WoW: Forever launch'
        current = pilot.forum_item('retail', self.topic, self.posts[49])
        pilot.record(self.db, dict(current, product='retail'), NOW)
        discovery.setup(self.db)
        discovery.refresh_floor(self.db, current['url'], 'retail', 'standard', NOW + 20, self.fetch)
        row, = pilot.snapshot_data(self.db, {})['items']
        self.assertEqual((row['product'], row['revision'], row['digest']), ('forever', 1, current['digest']))

    def test_forever_title_needs_an_explicit_product_on_general_discussion(self):
        for title, board, expected in [
                ('WoW: Forever Collector’s Edition', 171, 'forever'),
                ('World of Warcraft: Forever launch', 171, 'forever'),
                ('WoW: Forever and Midnight', 171, 'retail'),
                ('Classic vs WoW: Forever', 171, 'retail'),
                ('Waiting forever for rewards', 171, 'retail'),
                ('WoW: Forever', 353, 'retail')]:
            with self.subTest(title=title, board=board):
                topic = dict(self.topic, title=title, category_id=board)
                self.assertEqual(pilot.forum_item('retail', topic, self.posts[49])['product'], expected)

    def test_old_child_pin_needs_no_new_reply_or_parent_hint(self):
        self.topic = dict(id=88,category_id=347,bumped_at='2026-10-29T16:17:57Z',
                          title='The Forever Podcast',pinned=True)
        def fetch(url):
            if '/c/' not in url:
                self.assertIn('/t/88',url)
                return self.fetch(url)
            rows = ([self.topic,dict(self.topic,id=99,title='Forum Guidelines'),
                     dict(self.topic,id=100,pinned=False)] if '/c/347/' in url else
                    [dict(id=11,category_id=346,bumped_at='2026-12-20T12:00:00Z')])
            return json.dumps(dict(topic_list=dict(topics=rows)))
        for offset in (0,300,600):
            discovery.sweep(self.db,now=NOW+offset,fetch=fetch)
        self.assertEqual(self.urls(), ['24','49'])
        self.assertEqual(self.db.execute('SELECT id FROM bn_topics').fetchall(),[(88,)])

    def test_large_backlog_uses_idle_slots_and_does_not_starve_other_topics(self):
        for i in range(83,484):
            self.posts[i] = dict(self.posts[3],id=i,post_number=i)
        discovery.sweep(self.db,now=NOW,fetch=self.fetch,topics=4)
        todo = self.db.execute('SELECT pending FROM bn_topics WHERE id=88').fetchone()[0]
        self.assertEqual(len(json.loads(todo)),483-4*discovery.BATCH)
        self.restart()
        for offset in (300,600,900):
            discovery.sweep(self.db,now=NOW+offset,fetch=self.fetch,topics=4)
        self.assertEqual(self.urls(),['24','49'])
        self.assertEqual(self.db.execute('SELECT pending FROM bn_topics WHERE id=88').fetchone()[0],'[]')

    def test_pending_snapshot_distinguishes_read_progress_from_held_floors(self):
        self.sweep()
        state = handoff.summary(self.db,NOW,[])
        self.assertEqual(state['remaining'],1)
        self.assertEqual(state['pendingTopics'],[[88,171,42,NOW]])
        self.assertEqual(state['held'],0)
        self.sweep(300)
        self.sweep(600)
        self.assertEqual(handoff.summary(self.db,NOW+600,[])['pendingTopics'],[])

    def test_quiet_forever_issue_pin_is_checked_for_middle_staff_posts(self):
        self.topic = dict(id=88, category_id=352, bumped_at='2026-11-05T15:42:52Z',
                          pinned=True, title='WoW Forever - Known Issues')
        def fetch(url):
            if '/c/' in url:
                rows = [self.topic, dict(self.topic, id=90, title='Forum Guidelines'),
                        dict(self.topic, id=91, pinned=False)] if '/c/352/' in url else []
                return json.dumps(dict(topic_list=dict(topics=rows)))
            self.assertIn('/t/88', url)
            return self.fetch(url)
        for offset in (0, 300, 600, 900):
            discovery.sweep(self.db, now=NOW+offset, fetch=fetch)
        self.assertEqual(self.urls(), ['24','49'])
        self.assertEqual(self.db.execute('SELECT id FROM bn_topics').fetchall(), [(88,)])

    def test_sleep_stream_resume_old_middle_and_no_duplicates(self):
        self.sweep()
        self.assertEqual(self.urls(), ['49'])
        self.restart()
        self.sweep(300)
        self.assertEqual(self.urls(), ['24','49'])
        self.sweep(600)
        self.sweep(900)
        self.assertEqual(self.urls(), ['24','49'])

    def test_restored_low_ids_are_not_skipped_while_resuming_or_after_completion(self):
        # The post ID can be smaller than the last observed maximum if a
        # previously invisible moderator reply becomes public.
        old = self.posts.pop(24)
        self.posts.pop(22)
        self.sweep()
        self.assertEqual(self.urls(), ['49'])
        self.restart()
        self.posts[24] = old
        for elapsed in (300, 600):
            self.sweep(elapsed)
        self.assertEqual(self.urls(), ['24','49'])
        # Simulate a newly restored reply with an ID smaller than 82.
        self.posts[22] = dict(old, id=22, post_number=22)
        self.topic['highest_post_number'] = 90
        self.topic['bumped_at'] = '2026-12-21T16:00:00Z'
        self.sweep(900)
        self.assertEqual(self.urls(), ['22','24','49'])

    def test_duplicate_stream_ids_consume_one_slot_each(self):
        self.posts[43] = dict(self.posts[49], id=43, post_number=43)
        def duplicate(url):
            result = json.loads(self.fetch(url))
            if url.endswith('/88.json'):
                result['post_stream']['stream'].extend([82] * discovery.BATCH)
            return json.dumps(result)
        discovery.sweep(self.db, now=NOW, fetch=duplicate, topics=1)
        self.assertEqual(self.urls(), ['43','49'])
        self.assertEqual(len(json.loads(self.db.execute('SELECT pending FROM bn_topics').fetchone()[0])),42)

    def test_legacy_high_watermark_does_not_claim_unread_post_ids(self):
        self.db.execute("""CREATE TABLE bn_topics(
            id INTEGER PRIMARY KEY, board INTEGER NOT NULL, activity TEXT NOT NULL,
            scanned TEXT DEFAULT '', pending TEXT DEFAULT '[]', high INTEGER DEFAULT 0,
            turn INTEGER DEFAULT 0, deep INTEGER DEFAULT 0, retry INTEGER DEFAULT 0, fault TEXT DEFAULT '')""")
        self.db.execute("""INSERT INTO bn_topics(id,board,activity,pending,high,deep)
            VALUES (88,171,'old','[24]',82,?)""", (NOW,))
        self.db.commit()
        self.restart()
        for offset in (0,300,600):
            self.sweep(offset)
        self.assertEqual(self.urls(), ['24','49'])
        pending, snapshot = self.db.execute('SELECT pending,visible_ids FROM bn_topics').fetchone()
        self.assertEqual(pending, '[]')
        self.assertEqual(json.loads(snapshot), list(self.posts))

    def test_paging_failure_keeps_watermark_and_restarts_same_page(self):
        self.fetch_fault = 'page'
        self.sweep()
        self.assertEqual(self.db.execute("SELECT page,completed FROM bn_scan WHERE channel=171 AND lane='audit'").fetchone(),(1,0))
        self.restart()
        self.fetch_fault = ''
        self.sweep(1200)
        self.assertEqual(self.urls(), ['49'])
        self.assertEqual(self.db.execute("SELECT page,completed FROM bn_scan WHERE channel=171 AND lane='audit'").fetchone(),(0,NOW))

    def test_limits_survive_restart(self):
        self.fetch_fault='rate'
        self.sweep()
        self.restart()
        self.fetch_fault=''
        self.sweep(4000)
        self.assertEqual(len(self.calls),1)
        self.sweep(7201)
        self.assertTrue(self.urls())

    def test_missing_middle_is_not_skipped_or_blocking(self):
        self.missing={49}
        self.sweep()
        self.sweep(300)
        self.assertEqual(self.urls(),['24'])
        self.restart()
        self.missing.clear()
        self.sweep(601)
        self.assertEqual(self.urls(),['24','49'])

    def test_deleted_and_hidden_staff_and_unverified_are_excluded(self):
        self.posts[49]['deleted_at']='yesterday'
        self.posts[24]['hidden']=True
        self.posts[81]['staff']=True
        self.posts[81]['primary_group_name']='cs-mvp'
        self.sweep()
        self.sweep(300)
        self.assertEqual(self.urls(),[])

    def test_daily_silent_edit(self):
        self.sweep()
        self.sweep(300)
        self.sweep(600)
        self.posts[49]['cooked']='<p>Revised</p>'
        self.sweep(87001)
        self.assertEqual(self.urls(),['24','49','49'])

    def test_gap_longer_than_four_days_uses_last_success(self):
        discovery.setup(self.db)
        self.db.execute("UPDATE bn_scan SET completed=? WHERE channel=171",(NOW-12*86400,))
        self.db.commit()
        self.topic['bumped_at']='2026-12-11T00:00:00Z'
        self.sweep()
        self.assertEqual(self.urls(),['49'])

    def test_publication_failure_retains_raw_and_pending_until_relay_recovers(self):
        reports=[]
        with patch.object(pilot,'fetch',self.fetch),patch('time.time',return_value=NOW),patch.object(publish,'publish',side_effect=OSError()):
            with self.assertRaises(OSError):
                publish.collect_and_publish(self.db,self.dir,{},reports.append)
        self.assertEqual(reports[0]['failed'],1)
        self.restart()
        self.assertEqual(self.urls(),['49'])
        with patch.object(pilot,'fetch',self.fetch),patch('time.time',return_value=NOW+300),patch.object(publish,'article_store') as store:
            r=publish.collect_and_publish(self.db,self.dir,{},reports.append)
            store.assert_not_called()
        self.assertEqual(len(r['held']),2)
        self.assertEqual(len(reports[-1]['tasks']),2)
        self.assertNotIn('Original',json.dumps(reports))
        self.assertNotIn('CM',json.dumps(reports))
        self.assertEqual(receive.check(reports[-1],NOW+300),[])
        self.assertIn('stale',receive.check(reports[-1],NOW+5000))

    def test_ledger_spool_crash_repeat_and_new_revision(self):
        receive.atomic(self.dir/'待办.json',{'pendingPublications':[]})
        receive.atomic(self.dir/'进度索引.json',[])
        self.sweep()
        status=handoff.summary(self.db,NOW,[dict(url=pilot.FORUM+'/t/88/49')])
        for expected in (1,0,1):
            if expected==1 and (self.dir/'seen-batch-1.json').exists():
                status['tasks'][0][3]='c'*64
            receive.atomic(self.dir/'batch-1.json',status)
            self.assertEqual(receive.merge(self.dir,self.dir,{}),expected)
        self.assertEqual(len(receive.read(self.dir/'待办.json')['pendingPublications']),2)


    def test_single_rejection_does_not_hold_neighbor_or_retry_outage(self):
        rows = [dict(url=str(i),payload=dict(digest='d')) for i in range(5)]
        accepted=[]
        def write(q,m,batch,p):
            if rows[1] in batch:
                raise HTTPError('',422,'rejected',{},None)
            accepted.extend(batch)
        with patch.object(publish,'publication_rows',return_value=rows),patch.object(publish,'article_store',write):
            result=publish.publish([],False)
        self.assertEqual(result['synchronized'],4)
        self.assertEqual(accepted,[rows[0]]+rows[2:])
        self.assertEqual(result['held'][0]['url'],'1')
        with patch.object(publish,'publication_rows',return_value=rows),patch.object(publish,'article_store',
                side_effect=HTTPError('',503,'offline',{},None)) as remote:
            with self.assertRaises(HTTPError):
                publish.publish([],False)
            remote.assert_called_once()

    def test_ptr_stage_and_unrelated_topic_guard(self):
        self.topic['category_id']=353
        discovery.setup(self.db)
        job=(88,353,'stamp','[]','[]',0)
        with self.db:
            discovery.topic_step(self.db,job,NOW,self.fetch)
        self.assertEqual(json.loads(self.db.execute('SELECT payload FROM revisions').fetchone()[0])['stage'],'ptr')
        with self.assertRaisesRegex(ValueError,'wrong_board'):
            discovery.topic_step(self.db,(88,171,*job[2:]),NOW,self.fetch)

    def test_long_topic_gives_new_reply_a_turn_and_finishes_old_work(self):
        self.sweep()
        self.posts[90]=dict(self.posts[24],id=90,post_number=90)
        self.sweep(300)
        self.assertEqual(self.urls(),['24','49','90'])
        self.sweep(600)
        self.assertEqual(self.db.execute('select pending from bn_topics where id=88').fetchone()[0],'[]')
