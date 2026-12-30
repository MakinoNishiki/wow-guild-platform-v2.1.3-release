"""Run with python -B -m unittest discover -s scripts/blue-news."""
from pathlib import Path
import json
import sqlite3
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

import pilot
import ptr
from report import summarize
from terms import local_name


class PilotChecks(unittest.TestCase):
    def test_forever_reads_subforum_hotfix_once_even_outside_recent_eight(self):
        recent = [dict(id=i, title='Discussion') for i in range(1, 10)]
        pin = dict(id=9, category_id=352, pinned=True, title='Forever Hotfixes - December 10')
        subforum = [pin, dict(pin, id=1), dict(pin, id=10, pinned=False),
                    dict(pin, id=11, title='Forum Guidelines'), dict(pin, id=12, category_id=347)]
        responses = {pilot.FORUM+'/c/wow-forever/346/l/latest.json': recent,
                     pilot.FORUM+'/c/352/l/latest.json': subforum,
                     pilot.FORUM+'/c/347/l/latest.json': [],pilot.FORUM+'/c/348/l/latest.json': []}
        with patch.object(pilot, 'fetch', side_effect=lambda url: json.dumps({'topic_list': {'topics': responses[url]}})):
            self.assertEqual(list(pilot.forum_topics('forever')), recent[:8]+[pin])

    def test_pinned_forever_child_posts_outside_parent_and_empty_parent(self):
        podcast = dict(id=2395799, category_id=347, pinned=True, title='The Forever Podcast')
        old = dict(podcast, id=2347170, title='Revealed at BlizzCon')
        rows = [podcast, old, dict(old,id=4,pinned=False),
                dict(old,id=5,title='Welcome to the General Discussion Forum. Please read this--'),
                dict(old,id=6,title='Forum Guidelines'),dict(old,id=7,category_id=171)]
        for parent in ([],[podcast]):
            def fetch(url):
                data = rows if '/c/347/' in url else parent if '/346/' in url else []
                return json.dumps({'topic_list': {'topics':data}})
            with patch.object(pilot,'fetch',side_effect=fetch):
                self.assertEqual(list(pilot.forum_topics('forever')), [podcast,old])

    def test_video_with_explicit_start_requires_matching_offset_and_roundtrip(self):
        from richtext import sanitize_article
        source=pilot.FORUM+'/t/2347170/13'
        raw=('<div class="youtube-onebox" data-video-id="Y5zzSMSVhRo" data-video-title="Q&amp;A" '
             'data-video-start-time="3538"><a href="https://www.youtube.com/watch?v=Y5zzSMSVhRo&amp;t=3538"></a></div>')
        result=sanitize_article(raw,source)
        self.assertIn('Y5zzSMSVhRo&amp;t=3538"',result)
        self.assertEqual(sanitize_article(result,source),result)
        for fake in (raw.replace('t=3538','t=3178'),raw.replace('t=3538','t=3538&amp;x=1'),
                     raw.replace('3538','-1'),raw.replace('3538','9'*50),raw.replace('youtube.com','youtube.com.invalid')):
            self.assertEqual(sanitize_article(fake,source),'')

    def test_reviewed_video_timeline_bound_to_original_and_clock(self):
        from richtext import reviewed_video,video_link
        original = video_link('BVyhnixdPQg','Movie')
        link = video_link('BVyhnixdPQg','节目')
        article = (link + '<p>魔兽管家整理</p><h2><a href="https://www.youtube.com/watch?v=BVyhnixdPQg&amp;t=1053s" '
                  'target="_blank" rel="noopener noreferrer">17:33</a> 分层</h2><p>玩家进入区域。</p>')
        self.assertEqual(reviewed_video(original,article),article)
        for bad in [article.replace('1053s','1054s'),article.replace('17:33','16:93'),
                    article.replace('BVyhnixdPQg','abcdefghijk'),article.replace('www.youtube.com','example.org'),
                    article+'<img src="x">',article+'<script>1</script>',article.replace('玩家','<a>玩家'),
                    article.replace('17:33','1:17:33'),article.replace('分层','<b>测试</b>')]:
            self.assertIsNone(reviewed_video(original,bad))
        self.assertIsNone(reviewed_video('<p>Other</p>',article))

    def test_forever_keeps_known_issues_outside_the_parent_feed(self):
        recent = [dict(id=i, category_id=347, title='Discussion') for i in range(1, 9)]
        issues = dict(id=2402363, category_id=352, pinned=True,
                      title='Known Issues - WoW Forever - Updated Nov. 5')
        subforum = [issues, dict(issues, id=1), dict(issues, id=10, pinned=False),
                    dict(issues, id=11, title='WoW Forever Bug Report Forum Guidelines'),
                    dict(issues, id=12, category_id=347)]
        def fetch(url):
            rows = subforum if '/c/352/' in url else recent
            return json.dumps({'topic_list': {'topics': rows}})
        with patch.object(pilot, 'fetch', side_effect=fetch):
            self.assertEqual(list(pilot.forum_topics('forever')), recent + [issues])

    def test_reviewed_floor_rechecked_without_topic_activity_and_preserves_newer_official_raw(self):
        url = pilot.FORUM + '/t/42/8'
        post = dict(topic_id=42, post_number=8, staff=True, post_type=1, primary_group_name='blizzard',
                    cooked='<p>Newer official notes</p>', created_at='2026-12-08', username='Linxy')
        topic = dict(id=42, category_id=ptr.CATEGORY, title='Development Notes', post_stream={'posts':[post]})
        catalog = {url:dict(product='retail', digest='unseen-reviewed-revision')}
        with sqlite3.connect(':memory:') as db, patch.object(pilot, 'fetch', side_effect=[TimeoutError(),json.dumps(topic)]) as get:
            db.execute('CREATE TABLE revisions(url,digest,payload)')
            db.execute('INSERT INTO revisions VALUES (?,?,?)',(url, 'old', '{"stage":"ptr"}'))
            with self.assertRaises(TimeoutError):
                list(pilot.refresh_reviewed_ptr(db,catalog))
            row, = pilot.refresh_reviewed_ptr(db,catalog)
            self.assertEqual((url,'ptr',post['cooked']), (row['url'],row['stage'],row['bodyHtml']))
            self.assertNotEqual(catalog[url]['digest'],row['digest'])
            self.assertEqual([],list(pilot.refresh_reviewed_ptr(db,catalog)))
            self.assertEqual([url+'.json',url+'.json'], [call.args[0] for call in get.call_args_list])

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

    def test_patch_notes_can_use_the_official_lead(self):
        url = pilot.CN + '/news/24317868/index.html'
        title = '“世界之核的回响”内容更新说明'
        listing = f'<a href="{url}"><div class="list-title">{title}</div></a>'
        for lead, expected in [('这一切尽在至暗之夜：世界之核的回响。', ['retail']),
                               ('正式服与无限服的更新。', []), ('怀旧服与正式服。', []), ('本周调整。', [])]:
            detail = f'<div class="detail"><p>{lead}</p><p>另见至暗之夜。</p></div>'
            with self.subTest(lead=lead), patch.object(pilot, 'fetch', side_effect=lambda target: detail if target == url else listing):
                self.assertEqual([row['product'] for row in pilot.china()], expected)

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
            posts.append(dict(id=number, topic_id=42, post_number=number, staff=staff, primary_group_name=group,
                              username='same-display-name', created_at='2026-12-05', cooked='<p>News</p>'))
        detail = {'id': 42, 'category_id': 347, 'title': 'Updated Forever title',
                  'post_stream': {'stream': [1, 2, 3], 'posts': posts}}
        with patch.object(pilot, 'fetch', side_effect=[json.dumps(topics), json.dumps(detail)] +
                          [json.dumps({'topic_list': {'topics': []}})]*3):
            rows = list(pilot.forum('forever'))
        self.assertEqual([row['url'] for row in rows], [pilot.FORUM + '/t/42/2'])
        self.assertEqual(rows[0]['originalTitle'], detail['title'])

    def test_ptr_walk_resumes_history_and_accepts_only_verified_floors(self):
        first = ptr.SEASON_SETS
        urls = []
        blocked = True

        def post(topic_id, number):
            return dict(id=number, topic_id=topic_id, post_number=number, staff=number in (1, 5, 8),
                        primary_group_name='developer', username='tester', created_at='2026-12-05',
                        cooked=f'<p>Testing {number}</p>', hidden=number == 8)

        def fetch(url):
            nonlocal blocked
            urls.append(url)
            path, query = urlsplit(url).path, parse_qs(urlsplit(url).query)
            if '/c/' in path:
                page = int(query.get('page', [0])[0])
                # No PTR/Midnight keywords; real category and staff IDs establish eligibility.
                ids = ([first], [101, 990, 100])[page]
                return json.dumps({'topic_list': {
                    'topics': [dict(id=t, category_id=ptr.CATEGORY, highest_post_number=8) for t in ids],
                    'more_topics_url': '/next' if page == 0 else None}})
            topic_id = int(path.split('/t/')[1].split('/')[0].split('.')[0])
            if path.endswith('/posts.json'):
                if blocked:
                    blocked = False
                    raise HTTPError(url, 429, 'rate limited', {'Retry-After': '900'}, None)
                numbers = [int(n) for n in query['post_ids[]']]
                return json.dumps(dict(id=topic_id, post_stream={'posts': [post(topic_id,n) for n in numbers]}))
            return json.dumps(dict(title='Class Set Feedback', id=topic_id,
                                   category_id=171 if topic_id == 990 else ptr.CATEGORY,
                                   post_stream=dict(stream=list(range(1,9)), posts=[post(topic_id,1)])))

        with sqlite3.connect(':memory:') as db, patch.object(pilot, 'fetch', side_effect=fetch), \
                patch.object(ptr, 'POSTS_PER_TOPIC', 3):
            with self.assertRaises(HTTPError):
                list(pilot.ptr_forum(db))
            self.assertEqual(db.execute('SELECT next_post FROM ptr_topics WHERE id=?', (first,)).fetchone()[0], 0)
            rows = []
            for tick in range(9):
                with patch.object(ptr.time, 'time', return_value=2_000_000_000 + 300 * tick):
                    rows.extend(pilot.ptr_forum(db))
            self.assertEqual({r['url'] for r in rows},
                             {f'{pilot.FORUM}/t/{t}/{n}' for t in (first,101,100) for n in (1,5)})
            self.assertEqual(len(rows), 6)
            self.assertTrue(all((r['product'],r['stage']) == ('retail','ptr') for r in rows))
            self.assertEqual(next(r for r in rows if r['url'].endswith(f'/{first}/1'))['coverageTopic'],
                             'midnight-s3-sets')
            self.assertTrue(any('page=1' in u for u in urls))
            self.assertTrue(all('page=2' not in u for u in urls))
            # No polling completed topics between scheduled revision checks.
            self.assertIn('/c/353/', urls[-1])

    def test_ptr_latest_eight_roll_over_without_deleting_or_starving_history(self):
        # 1 is pinned but inactive. 42 belongs to another forum. Initially 2 is
        # ninth and 3 eighth. Only a new bump lets 2 enter on the following run.
        topics = [dict(id=n, category_id=ptr.CATEGORY, pinned=n==1, highest_post_number=4,
                       bumped_at=f'2026-12-{n:02}T12:00:00.000Z') for n in range(1,11)]
        other = dict(topics[-1], id=42, category_id=346)
        recorded = []
        def fetch(url):
            if '/c/' in url:
                return json.dumps({'topic_list': {'topics': [topics[0],other,*topics[1:],topics[1]]}})
            topic_id = int(url.split('/t/')[1].split('/')[0].split('.')[0])
            recorded.append(topic_id)
            posts = [dict(id=n, topic_id=topic_id, post_number=n, staff=n==4, primary_group_name='blizzard',
                          cooked='<p>Follow-up</p>', username='staff', created_at='2026-12-05')
                     for n in range(1,5)]
            return json.dumps(dict(id=topic_id,category_id=ptr.CATEGORY,title='Encounter feedback',
                                   post_stream=dict(stream=[p['id'] for p in posts], posts=posts)))
        with sqlite3.connect(':memory:') as db, patch.object(pilot, 'fetch', side_effect=fetch), \
                patch.object(ptr, 'POSTS_PER_TOPIC', 2):
            self.assertEqual(list(pilot.ptr_forum(db)),[])
            self.assertEqual(set(recorded), {1, *range(3,11), ptr.SEASON_SETS})
            topics[1]['bumped_at'] = '2026-12-12T13:00:00.000Z'
            topics[0]['bumped_at'] = '2026-12-01T00:00:00.000Z'
            recorded.clear()
            rows = list(pilot.ptr_forum(db))
            # 3 fell out of eight while halfway through its replies. Finish it
            # alongside 2's first check and the older pinned topic.
            self.assertEqual(set(recorded), {*range(1,11), ptr.SEASON_SETS})
            self.assertIn(f'{pilot.FORUM}/t/3/4', [r['url'] for r in rows])
            recorded.clear()
            self.assertEqual([r['url'] for r in pilot.ptr_forum(db)], [f'{pilot.FORUM}/t/2/4'])
            self.assertEqual(recorded, [2])
            self.assertIsNotNone(db.execute('SELECT id FROM ptr_topics WHERE id=3').fetchone())

    def test_ptr_developer_reply_and_moderation_actions(self):
        post = dict(staff=True, primary_group_name='wow-developer', post_type=1)
        self.assertTrue(pilot.official_post(post))
        for changes in [dict(staff=False), dict(hidden=True), dict(deleted_at='2026-12-06'),
                        dict(post_type=3), dict(post_type=4), dict(primary_group_name='player')]:
            self.assertFalse(pilot.official_post(dict(post, **changes)), changes)

    def test_existing_snapshot_gets_editorial_links_without_altering_digest(self):
        with sqlite3.connect(':memory:') as db:
            db.execute('CREATE TABLE revisions(url,seq,seen_at,payload)')
            us = f'{pilot.FORUM}/t/{ptr.SEASON_SETS}/1'
            cn = pilot.CN + '/news/24315285/index.html'
            unrelated = f'{pilot.FORUM}/t/123/1'
            for url in (cn,us,unrelated):
                row = dict(url=url, product='retail', title='Season 3 sets', date='2026-12-05',
                           summary='', digest='existing-content-digest', bodyHtml='<p>Content</p>')
                db.execute('INSERT INTO revisions VALUES (?,1,0,?)', (url,json.dumps(row)))
            items = {r['url']:r for r in pilot.snapshot_data(db,{})['items']}
            self.assertEqual(items[us]['stage'],'ptr')
            self.assertEqual(items[cn]['coverageKind'],'preview')
            self.assertEqual(items[cn]['coverageTopic'], items[us]['coverageTopic'])
            self.assertNotIn('stage',items[cn])
            self.assertNotIn('coverageTopic',items[unrelated])
            self.assertEqual(items[us]['digest'],'existing-content-digest')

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

    @patch.object(pilot, 'ptr_forum', return_value=[])
    def test_collector_retries_and_keeps_revisions(self, _ptr):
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
