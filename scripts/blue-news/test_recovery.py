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
    def test_mixed_references_require_review_and_catalogued_target(self):
        import richtext
        base = pilot.FORUM + '/t/'
        topic = base + 'series-%E2%80%AAname%E2%80%AC/12/'
        news = 'https://worldofwarcraft.blizzard.com/news/123'
        target = news.replace('.com/news/', '.com/en-us/news/') + '/'
        source = base + '18/1'
        entry = dict(product='forever', reviewedReferences=[topic, news])
        catalog = {source: entry, base+'12/1': dict(product='forever')}
        approved = richtext.reviewed_references(catalog)
        self.assertEqual(approved[source], {topic: topic, news: target, target: target})
        self.assertFalse(richtext.reviewed_references({source:entry}))
        self.assertFalse(richtext.reviewed_references({**catalog, base+'12/1':dict(product='retail')}))
        for bad in [news+'?x', topic+'?x', topic.replace('AA','00'), topic.replace('us.', 'bad.'),
                    news.replace('https:', 'http:'), news.replace('com/', 'com.bad/'), target, None]:
            with self.subTest(bad=bad):
                changed = dict(entry, reviewedReferences=[topic, news, bad])
                self.assertFalse(richtext.reviewed_references({**catalog,source:changed}))
        for key in ('reviewedTopicLink', 'reviewedTopicHttpSource', 'reviewedNewsLink', 'reviewedNewsLinks'):
            self.assertFalse(richtext.reviewed_references({**catalog, source:{**entry,key:topic}}))

    def test_cn_file_is_confined_to_dated_official_news_and_pdf_paths(self):
        url = pilot.CN + '/news/20261229/40565_1324401.html'
        for name in ['5f1ff722-2420-45f4-9c45-052ead7f151a.pdf', '1794563882507_036a7103ab.pdf']:
            pdf = 'https://wow.res.netease.com/images/20270101/' + name
            raw = '<div class="detail"><p><a href="{}" onclick="x">名单</a></p></div>'
            body = sanitize_article(raw.format(pdf),url,detail_only=True)
            self.assertEqual(body, f'<p><a href="{pdf}" target="_blank" rel="noopener noreferrer">名单</a></p>')
            self.assertEqual(sanitize_article(body,url),body)
            for source in (pilot.FORUM+'/t/1/1', url+'?next',url.replace('.cn/', '.cn.bad/')):
                self.assertNotIn('<a ',sanitize_article(body,source))
            for bad in (pdf+'#',pdf+'?dl=1',pdf+'.exe',pdf.replace('https:','http:'),
                        pdf.replace('images/','images/../'),pdf.replace('.com/', '.com.evil/')):
                self.assertNotIn('<a ',sanitize_article(raw.format(bad),url,detail_only=True))

    def test_beta_screenshots_and_links_are_bound_to_the_exact_floor(self):
        url = pilot.FORUM + '/t/2390466/1'
        body = publish.reviewed_catalog()[url]['translation']['bodyHtml']
        self.assertEqual(body.count('<a '),10)
        self.assertEqual(body.count('<img '),2)
        self.assertEqual(sanitize_article(body,url),body)
        wrong = sanitize_article(body,url[:-1]+'2')
        self.assertNotIn('<img ',wrong)
        self.assertNotIn('<a ',wrong)
        self.assertNotIn('<img ',sanitize_article(body.replace('.jpeg','.jpeg?next=x'),url))
        entry = publish.reviewed_catalog()[url]
        item = dict(url=url,source='美服蓝帖',date='2026-10-23',product='forever',
                    title='Beta',bodyHtml=body,digest=entry['digest'])
        self.assertEqual(len(list(publish.publication_rows([item]))),1)
        with patch('publish.reviewed_catalog',return_value={url:dict(entry,translation={
                **entry['translation'],'bodyHtml':body.replace('<img ', '<invalid ',1)})}):
            self.assertEqual(list(publish.publication_rows([item])),[])

    def test_stored_cn_announcement_rechecks_body_once_and_preserves_revisions(self):
        url = pilot.CN + '/news/20261120/40565_1320226.html'
        pdf = 'https://wow.res.netease.com/images/20261120/1795168541964_ec18abca48.pdf'
        raw = f'<title>公告</title><div class="detail"><p><a href="{pdf}">名单</a></p></div>'
        x = pilot.with_content(dict(source='国服公告',url=url,title='公告',digest='old'),'<p>名单</p>')
        pilot.record(self.db,x,1)
        with patch.dict(pilot.CN_ARCHIVED_LISTS,{url:x['digest']},clear=True):
            with patch('pilot.fetch',return_value=raw.replace('名单','改文')):
                with self.assertRaises(ValueError):
                    pilot.recover_cn_lists(self.db)
            with patch('pilot.fetch',return_value=raw) as fetch:
                pilot.recover_cn_lists(self.db)
                pilot.recover_cn_lists(self.db)
                fetch.assert_called_once_with(url)
        rows = [json.loads(p) for (p,) in self.db.execute('SELECT payload FROM revisions ORDER BY seq')]
        self.assertEqual(len(rows),2)
        self.assertEqual(rows[0],x)
        self.assertIn(pdf,rows[1]['bodyHtml'])
        self.assertEqual(rows[0]['textDigest'],rows[1]['textDigest'])

    def test_bad_list_does_not_block_another(self):
        with patch.dict(pilot.CN_ARCHIVED_LISTS, {'one':'a','two':'b'}, clear=True):
            with patch('pilot.recover_cn_list',side_effect=[ValueError('changed'),None]) as recover:
                with self.assertRaisesRegex(ValueError,'changed'):
                    pilot.recover_cn_lists(self.db)
                self.assertEqual(recover.call_count,2)

    def test_original_cn_seed_digest_survives_a_different_list_description(self):
        items = [r for r in publish.load_seed()['items'] if r['url'] in pilot.CN_ARCHIVED_LISTS]
        self.assertEqual(len(items),5)
        for item in items:
            pilot.record(self.db,item,1)
        with patch('pilot.fetch',side_effect=self.cn_seed_page) as fetch:
            pilot.recover_cn_lists(self.db)
            pilot.recover_cn_lists(self.db)
            self.assertEqual(fetch.call_count,5)
        self.assertEqual(self.db.execute('SELECT count(*) FROM revisions WHERE seq=2').fetchone()[0],5)

    @staticmethod
    def cn_seed_page(url):
        item = next(x for x in publish.load_seed()['items'] if x['url']==url)
        pdf = 'https://wow.res.netease.com/images/20261120/1795168541964_ec18abca48.pdf'
        body = item['bodyHtml'].replace('处罚名单',f'<a href="{pdf}">处罚名单</a>')
        return f'<title>{item["title"]}</title><div class="detail">{body}</div>'

    def test_cn_seed_recovery_checks_remote_visibility_and_revision(self):
        item = next(x for x in publish.load_seed()['items'] if '1319583.html' in x['url'])
        slug = publish.hashlib.sha256(item['url'].encode()).hexdigest()[:32]
        remote = dict(slug=slug, url=item['url'], published=True, source=item['source'],
                      product=item['product'], payload=item)
        with patch('publish.article_store') as store, patch('pilot.fetch',side_effect=self.cn_seed_page) as fetch:
            for change in [dict(published=False), dict(product='forever'), dict(slug='wrong'),
                           dict(payload=dict(item,digest='new')),dict(payload=dict(item,bodyHtml='<p>改文</p>'))]:
                store.return_value=[dict(remote,**change)]
                publish.recover_cn_seed(self.db)
            fetch.assert_not_called()
            self.assertEqual(self.db.execute('SELECT count(*) FROM revisions').fetchone()[0],0)
            store.return_value=[remote]
            with patch('pilot.fetch',return_value='<div class="detail">改文</div>'):
                with self.assertRaises(ValueError):
                    publish.recover_cn_seed(self.db)
            self.assertEqual(self.db.execute('SELECT count(*) FROM revisions').fetchone()[0],0)
            publish.recover_cn_seed(self.db)
            publish.recover_cn_seed(self.db)
            fetch.assert_called_once_with(item['url'])
        versions = [json.loads(p) for (p,) in self.db.execute('SELECT payload FROM revisions ORDER BY seq')]
        self.assertEqual(len(versions),2)
        self.assertEqual(versions[0]['digest'],item['digest'])
        self.assertIn('.pdf',versions[1]['bodyHtml'])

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

    def test_us_hotfix_article_links_are_scoped_to_reviewed_floors(self):
        origin = 'https://worldofwarcraft.blizzard.com/'
        for floor, path in [('1', 'news/24307310/'), ('56', 'en-us/news/24307310/')]:
            url = pilot.FORUM + '/t/2402937/' + floor
            href = origin + path
            raw = f'<p><a href="{href}" onclick="bad()">hotfixes</a></p>'
            safe = sanitize_article(raw, url)
            self.assertIn(f'href="{href}" target="_blank" rel="noopener noreferrer"', safe)
            self.assertNotIn('onclick', safe)
            self.assertEqual(safe, sanitize_article(safe, url))
            self.assertNotIn('<a ', sanitize_article(raw, self.url))
            for other in (href + '?campaign=x', href + '#other', href.replace('24307310', '24307311'),
                          href.replace('https:', 'http:'), href.replace('.com/', '.com.example/')):
                self.assertNotIn('<a ', sanitize_article(raw.replace(href, other), url))

    def test_news_review_metadata_rejects_wrong_hosts_routes_and_ambiguous_pairs(self):
        from richtext import reviewed_news_links
        href = 'https://worldofwarcraft.blizzard.com/news/123/'
        example = {'reviewedNewsLink': href}
        self.assertEqual(reviewed_news_links({self.url: example}), {self.url: href})
        self.assertEqual(reviewed_news_links({self.url + '?x=1': example}), {})
        self.assertEqual(reviewed_news_links({self.url: dict(example, reviewedTopicLink=href)}), {})
        for bad in (None, {}, href + 'more', href + '?x=1', href.replace('123', '0'),
                    href.replace('news', 'store'), href.replace('https:', 'http:'),
                    href.replace('.com/', '.com.example/'), href.replace('news/', 'news/%2e%2e/')):
            self.assertEqual(reviewed_news_links({self.url: {'reviewedNewsLink': bad}}), {})

    def test_two_reviewed_news_links_keep_distinct_destinations_and_reject_other_floors(self):
        import richtext
        links = ['https://worldofwarcraft.blizzard.com/news/123/',
                 'https://worldofwarcraft.blizzard.com/en-us/news/456/']
        entry = {'reviewedNewsLinks': links}
        canonical = links[0].replace('.com/news/', '.com/en-us/news/')
        raw = ''.join(f'<p><a href="{link}" onclick="no()">News</a></p>' for link in links)
        with patch.dict(richtext.REVIEWED_LINKS, richtext.reviewed_news_links({self.url: entry})):
            safe = sanitize_article(raw, self.url)
            self.assertEqual(safe, raw.replace(links[0], canonical).replace(' onclick="no()"', ' target="_blank" rel="noopener noreferrer"'))
            self.assertEqual(safe, sanitize_article(safe, self.url))
            self.assertNotIn('<a ', sanitize_article(raw, self.url + '1'))
            for suffix in ('?tracking=1', '#here', 'more'):
                self.assertNotIn('<a ', sanitize_article(raw.replace('/" onclick', '/' + suffix + '" onclick'), self.url))

    def test_news_links_pin_us_article_instead_of_broken_language_redirect(self):
        import richtext
        source = 'https://us.forums.blizzard.com/en/wow/t/2331696/1'
        links = ['https://worldofwarcraft.blizzard.com/news/24294370/',
                 'https://worldofwarcraft.blizzard.com/news/24295085/']
        approved = richtext.reviewed_news_links({source: {'reviewedNewsLinks': links}})
        with patch.dict(richtext.REVIEWED_LINKS, approved):
            for link in links:
                safe = sanitize_article(f'<a href="{link}">News</a>', source)
                self.assertIn(link.replace('.com/news/', '.com/en-us/news/'), safe)
                self.assertEqual(safe, sanitize_article(safe, source))
                for bad in (link.replace('/news/', '/zh-cn/news/'), link.replace('/24', '/14')):
                    self.assertNotIn('<a ', sanitize_article(f'<a href="{bad}">News</a>', source))

    def test_news_link_list_rejects_mixed_metadata_and_invalid_destinations(self):
        import richtext
        a = 'https://worldofwarcraft.blizzard.com/news/123/'
        b = a.replace('123', '456')
        for bad in ([], [a], [a, a], [a, a.replace('.com/news/', '.com/en-us/news/')], [a, None], [a, {}], [a, b+'?q'], [a, b.replace('.com/', '.com.example/')], a):
            self.assertEqual(richtext.reviewed_news_links({self.url: {'reviewedNewsLinks': bad}}), {})
        for key in ('reviewedNewsLink', 'reviewedTopicLink', 'reviewedTopicHttpSource'):
            entry = {'reviewedNewsLinks': [a, b], key: a}
            self.assertEqual(richtext.reviewed_news_links({self.url: entry}), {})
        self.assertEqual(richtext.reviewed_news_links({self.url+'?x': {'reviewedNewsLinks': [a, b]}}), {})

    def test_distinct_news_links_require_same_order_and_count_in_both_languages(self):
        import richtext
        a = 'https://worldofwarcraft.blizzard.com/news/123/'
        b = a.replace('123', '456')
        topic = self.topics[self.url]
        post = topic['post_stream']['posts'][0]
        def markup(links):
            return ''.join(f'<p><a href="{h}">公告</a></p>' for h in links)
        post['cooked'] = markup([a, b])
        approved = richtext.reviewed_news_links({self.url: {'reviewedNewsLinks': [a, b]}})
        with patch.dict(richtext.REVIEWED_LINKS, approved), patch.object(richtext, '_editions', self.catalog):
            item = pilot.forum_item('forever', topic, post)
            entry = self.catalog[self.url]
            entry['digest'] = item['digest']
            for targets in ([a], [b, a], [a, a], [a, b, b], [a, b]):
                entry['translation']['bodyHtml'] = markup(targets)
                held = []
                rows = list(publish.publication_rows([item], held=held))
                self.assertEqual(len(rows), int(targets == [a, b]))
                self.assertEqual(len(held), int(targets != [a, b]))

    def test_mid_collection_deploy_cannot_mix_new_editions_with_old_link_rules(self):
        # The worker imported the sanitizer before a deploy introduced a new reviewed link.
        from pathlib import Path
        href = pilot.FORUM + '/t/announcement/43'
        self.add(43, 1)
        topic = self.topics[self.url]
        post = topic['post_stream']['posts'][0]
        post['cooked'] = f'<p><a href="{href}">Next steps</a></p>'
        item = pilot.forum_item('forever', topic, post)
        self.assertNotIn('<a ', item['bodyHtml'])
        with patch.dict(publish.REVIEWED_LINKS, {self.url: href}):
            updated = pilot.forum_item('forever', topic, post)
        self.assertNotEqual(updated['digest'], item['digest'])
        entry = self.catalog[self.url]
        entry.update(reviewedTopicLink=href, digest=updated['digest'])
        entry['translation']['bodyHtml'] = f'<p><a href="{href}">后续说明</a></p>'
        pilot.record(self.db, updated, 10)
        with patch.object(Path, 'read_text', return_value=json.dumps(self.catalog)), \
                patch.object(pilot, 'ptr_forum', return_value=[]), \
                patch.object(pilot, 'refresh_reviewed_ptr', return_value=[]) as refresh:
            list(pilot.collect_ptr(self.db))
            editions = refresh.call_args.args[1]
            snapshot = pilot.snapshot_data(self.db, {})['items']
            published = list(publish.publication_rows(snapshot))
        # The old worker must neither create a spurious retry nor publish without the link.
        self.assertFalse(self.url in editions, 'new edition entered an old worker')
        self.assertNotIn('translation', snapshot[0])
        self.assertEqual(published, [])

    def test_legacy_topic_link_is_upgraded_only_for_the_reviewed_source(self):
        import richtext
        target = self.add(43, 1)
        href = pilot.FORUM + '/t/questions/43'
        legacy = href.replace('https:', 'http:')
        entry = self.catalog[self.url]
        entry.update(reviewedTopicLink=href, reviewedTopicHttpSource=legacy)
        raw = f'<p><a href="{legacy}" onclick="bad()">Submit a question</a></p>'
        with patch.object(richtext, '_editions', self.catalog), \
                patch.dict(richtext.REVIEWED_LINKS, richtext.reviewed_topic_links(self.catalog)):
            clean = sanitize_article(raw, self.url)
            self.assertEqual(clean, f'<p><a href="{href}" target="_blank" rel="noopener noreferrer">'
                                    'Submit a question</a></p>')
            self.assertEqual(clean, sanitize_article(clean, self.url))
            self.assertNotIn('<a ', sanitize_article(raw, target))
            for bad in (legacy + '/2', legacy + '?x=1', legacy + '#reply', legacy.replace('43', '44'),
                        legacy.replace('.com/', '.com.example/'), legacy.replace('questions', 'elsewhere')):
                self.assertNotIn('<a ', sanitize_article(raw.replace(legacy, bad), self.url))
            for bad in (None, True, href, legacy + '?x', legacy.replace('43', '44')):
                entry['reviewedTopicHttpSource'] = bad
                self.assertNotIn('<a ', sanitize_article(raw, self.url))

    def test_legacy_topic_link_does_not_approve_an_unknown_destination(self):
        import richtext
        target = self.add(43, 1)
        href = pilot.FORUM + '/t/example/43'
        legacy = href.replace('https:', 'http:')
        entry = self.catalog[self.url]
        raw = f'<p><a href="{legacy}">Click</a></p>'
        with patch.object(richtext, '_editions', self.catalog):
            for reviewed in (None, legacy, href + '/2', href + '?more', href.replace('.com/', '.com.example/')):
                entry.update(reviewedTopicLink=reviewed, reviewedTopicHttpSource=legacy)
                with patch.dict(richtext.REVIEWED_LINKS, richtext.reviewed_topic_links(self.catalog)):
                    self.assertEqual(sanitize_article(raw, self.url), '<p>Click</p>')
            del self.catalog[target]
            entry['reviewedTopicLink'] = href
            with patch.dict(richtext.REVIEWED_LINKS, richtext.reviewed_topic_links(self.catalog)):
                self.assertEqual(sanitize_article(raw, self.url), '<p>Click</p>')

    def test_bonus_roll_cross_references_keep_original_urls_and_link_text(self):
        links = {
            '/t/2296587/1': '/t/bonus-roll-bug-fix/2296109',
            '/t/2296109/196': '/t/bonus-rolls-%E2%80%93-what-happened-and-next-steps/2296587',
        }
        for floor, path in links.items():
            url, href = pilot.FORUM + floor, pilot.FORUM + path
            raw = f'<p><a href="{href}" class="extra">Follow-up post is here</a></p>'
            clean = sanitize_article(raw, url)
            self.assertEqual(clean, f'<p><a href="{href}" target="_blank" rel="noopener noreferrer">'
                                    'Follow-up post is here</a></p>')
            self.assertEqual(sanitize_article(clean, url), clean)
            self.assertNotIn('<a ', sanitize_article(raw, self.url))
            self.assertNotIn('<a ', sanitize_article(raw.replace(href, href + '?x=1'), url))
            self.assertNotIn('<a ', sanitize_article(raw.replace(href, href + '/2'), url))
            self.assertNotIn('<a ', sanitize_article(raw.replace('https:', 'http:'), url))

    def test_editorial_topic_references_require_an_exact_pair_and_catalogued_target(self):
        from richtext import reviewed_topic_links
        source = pilot.FORUM + '/t/12/3'
        target = pilot.FORUM + '/t/13/1'
        href = pilot.FORUM + '/t/example-article/13'
        edition = {'reviewedTopicLink': href}
        catalog = {source: edition, target: {}}
        self.assertEqual(reviewed_topic_links(catalog), {source: href})
        self.assertEqual(reviewed_topic_links({source: edition}), {})
        self.assertEqual(reviewed_topic_links({source + '?x=1': edition, target: {}}), {})
        for bad in (None, [], href + '#test', href + '?next=y', href.replace('https:', 'http:'),
                    href.replace('.com/', '.com.example/'), href.replace('example-', '%2f'),
                    href.replace('example-article', '..'), href.replace('13', '14')):
            catalog[source] = {'reviewedTopicLink': bad}
            self.assertEqual(reviewed_topic_links(catalog), {})

    def test_av_hotfix_reference_is_limited_to_the_reviewed_floor_and_destination(self):
        url = pilot.FORUM + '/t/2429074/567'
        href = pilot.FORUM + '/t/wow-forever-hotfixes-november-23-2026/2403040/'
        raw = f'<p>Read <a href="{href}" title="extra">today’s hotfixes update</a>.</p>'
        clean = sanitize_article(raw, url)
        self.assertEqual(clean, f'<p>Read <a href="{href}" target="_blank" rel="noopener noreferrer">'
                                'today’s hotfixes update</a>.</p>')
        self.assertEqual(sanitize_article(clean, url), clean)
        self.assertNotIn('<a ', sanitize_article(raw, pilot.FORUM + '/t/2429074/1'))
        for bad in [href + '?next=x', href.replace('.com/', '.com.example/'),
                    href.replace('2403040', '2403041'), href.replace('https:', 'http:')]:
            self.assertNotIn('<a ', sanitize_article(raw.replace(href, bad), url))
        item = dict(url=url, product='forever', date='2026-11-25', title='Alterac Valley',
                    source='美服蓝帖', digest='test', bodyHtml=clean)
        zh = clean.replace('Read ', '详见').replace('today’s hotfixes update', '当天的热修记录')
        tr = dict(title='奥特兰克山谷', summary='声望调整', bodyHtml=zh)
        for markup, count in [(zh, 1), ('<p>仅有文字</p>', 0), (zh + zh, 0)]:
            entry = dict(product='forever', digest='test', translation=dict(tr, bodyHtml=markup))
            with patch('publish.reviewed_catalog', return_value={url: entry}):
                self.assertEqual(len(list(publish.publication_rows([item]))), count)

    def test_forum_retracted_changes_keep_strike_but_discard_attributes(self):
        raw = '<p><s class="old" onclick="bad()">Cancelled</s></p><p>Still valid</p>'
        expected = '<p><s>Cancelled</s></p><p>Still valid</p>'
        self.assertEqual(sanitize_article(raw, self.url), expected)
        self.assertEqual(sanitize_article(expected, self.url), expected)
        self.assertNotIn('<s>', sanitize_article(raw, 'https://wow.blizzard.cn/24266320/index.html'))
        self.assertEqual(sanitize_article('<p><s>Part one</p><p>Part two</p>', self.url),
                         '<p><s>Part one</s></p><p>Part two</p>')

    def test_retraction_cannot_disappear_or_move_to_the_next_line_in_translation(self):
        body = '<ul><li><s>Removed</s></li><li>Current</li></ul>'
        item = dict(url=self.url, product='retail', date='2026-06-29', title='Tuning',
                    source='美服蓝帖', digest='test', bodyHtml=body)
        tr = dict(title='改动撤回', summary='撤回第一项', bodyHtml='<ul><li><s>撤回</s></li><li>保留</li></ul>')
        catalog = {self.url: dict(product='retail', digest='test', translation=tr)}
        with patch('publish.reviewed_catalog', return_value=catalog):
            row, = publish.publication_rows([item])
            self.assertEqual(row['payload']['translation']['bodyHtml'], tr['bodyHtml'])
            for bad in ['<ul><li>撤回</li><li>保留</li></ul>',
                        '<ul><li>撤回</li><li><s>保留</s></li></ul>',
                        '<ul><li><s></s>撤回</li><li>保留</li></ul>']:
                tr['bodyHtml'] = bad
                self.assertEqual(list(publish.publication_rows([item])), [])

    def test_report_reference_is_pinned_to_staff_reply_and_exact_comment(self):
        url = pilot.FORUM + '/t/2328972/61'
        target = 'https://www.reddit.com/r/wow/comments/1v2xfpr/comment/oyznmbe/'
        raw = f'<p><a href="{target}" style="color:red">Report</a></p>'
        clean = sanitize_article(raw, url)
        self.assertEqual(clean, f'<p><a href="{target}" target="_blank" rel="noopener noreferrer">Report</a></p>')
        self.assertEqual(sanitize_article(clean, url), clean)
        self.assertNotIn('<a ', sanitize_article(raw, url[:-2] + '60'))
        for other in [target.replace('oyznmbe', 'another'), target.replace('.com/', '.com.example/'),
                      target.replace('https:', 'http:'), target + '?redirect=x', target + '#extra']:
            self.assertNotIn('<a ', sanitize_article(raw.replace(target, other), url))

    def test_archived_beta_board_only_on_reviewed_forever_announcement(self):
        source = pilot.FORUM + '/t/2352595/1'
        board = pilot.FORUM + '/c/in-development/wow-forever-beta-discussion/349'
        raw = f'<p><a href="{board}" onclick="alert(1)">Forum</a></p>'
        clean = sanitize_article(raw, source)
        self.assertEqual(clean, f'<p><a href="{board}" target="_blank" rel="noopener noreferrer">Forum</a></p>')
        self.assertEqual(sanitize_article(clean, source), clean)
        for other in [source[:-1] + '2', pilot.FORUM + '/t/2333563/139']:
            self.assertEqual(sanitize_article(raw, other), '<p>Forum</p>')
        for other in [board.replace('https:', 'http:'), board.replace('.com/', '.com.example/'),
                      board[:-1] + '8', board + '?redirect=x', board + '#extra', board + '/']:
            self.assertEqual(sanitize_article(raw.replace(board, other), source), '<p>Forum</p>')
        self.assertEqual(sanitize_article('<p>Forum</p>', source), '<p>Forum</p>')

    def test_forever_launch_stream_is_pinned_to_original_floor_and_channel(self):
        url = pilot.FORUM + '/t/2400905/1'
        link = 'https://www.twitch.tv/warcraft'
        raw = f'<p><a href="{link}" onclick="alert(1)">Until then,</a></p>'
        clean = sanitize_article(raw, url)
        self.assertEqual(clean, f'<p><a href="{link}" target="_blank" rel="noopener noreferrer">Until then,</a></p>')
        self.assertEqual(sanitize_article(clean, url), clean)
        for other in [url[:-1] + '2', pilot.FORUM + '/t/2401646/1']:
            self.assertEqual(sanitize_article(raw, other), '<p>Until then,</p>')
        for other in ['http://www.twitch.tv/warcraft', 'https://www.twitch.tv.example/warcraft',
                      'https://www.twitch.tv/other', link + '?redirect=x', link + '#extra']:
            self.assertEqual(sanitize_article(raw.replace(link, other), url), '<p>Until then,</p>')

    def test_only_reviewed_gear_link_survives_cleaning_and_publication(self):
        url = pilot.FORUM + '/t/2347306/106'
        href = ('https://gear.blizzard.com/products/wowccl0012-world-of-warcraft-forever-collectors-edition'
                '?utm_source=partner&amp;utm_medium=blog&amp;utm_campaign=wowforever-ce-restock')
        raw = '<p><strong><a href="' + href + '">Pre-purchase now</a></strong></p>'
        clean = sanitize_article(raw, url)
        self.assertIn('href="' + href + '" target="_blank" rel="noopener noreferrer"', clean)
        self.assertEqual(sanitize_article(clean, url), clean)
        for bad in [raw.replace('https:', 'http:'), raw.replace('.com/', '.com.example/'),
                    raw.replace('restock', 'restock&amp;redirect=test'), raw.replace('gear.', 'user@gear.')]:
            self.assertNotIn('<a ', sanitize_article(bad, url))
        self.assertNotIn('<a ', sanitize_article(raw, self.url))
        item = dict(url=url, product='forever', date='2026-09-24', title='WoW: Forever',
                    source='美服蓝帖', digest='test', bodyHtml=clean)
        tr = dict(title='预购', summary='补货公告', bodyHtml=clean.replace('Pre-purchase now', '立即预购'))
        catalog = {url: dict(product='forever', digest='test', translation=tr)}
        with patch('publish.reviewed_catalog', return_value=catalog):
            row, = publish.publication_rows([item])
            self.assertEqual(row['payload']['translation']['bodyHtml'], tr['bodyHtml'])
            # Reviewed text alone cannot turn a link-free original into an outbound link.
            item['bodyHtml'] = '<p>Pre-purchase now</p>'
            self.assertEqual(list(publish.publication_rows([item])), [])

    def test_reviewed_edition_corrects_wrong_latest_product_without_waiting_for_rescan(self):
        topic = self.topics[self.url]
        topic.update(category_id=171, title='WoW: Forever launch')
        item = pilot.forum_item('retail', topic, topic['post_stream']['posts'][0])
        self.catalog[self.url].update(product='forever', digest=item['digest'])
        pilot.record(self.db, dict(item, product='retail'), 1234)
        self.assertEqual(len(self.run_check()['recovered']), 1)
        self.assertEqual(self.run_check(), dict(recovered=[], pending=[]))
        self.fetch.assert_called_once_with(self.url+'.json')
        row, = pilot.snapshot_data(self.db, {})['items']
        self.assertEqual((row['product'],row['revision']), ('forever',1))
        self.assertEqual(self.db.execute('SELECT seen_at FROM revisions').fetchone(), (1234,))

    def test_unseen_mid_thread_floor_is_durable_and_idempotent(self):
        self.assertEqual(len(self.run_check()['recovered']), 1)
        self.assertEqual(self.run_check(), dict(recovered=[], pending=[]))
        self.fetch.assert_called_once_with(self.url+'.json')
        with patch('pilot.reviewed_catalog', return_value=self.catalog):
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

    def test_video_cards_keep_their_place_among_forum_paragraphs(self):
        from richtext import video_link
        box = ('<div class="youtube-onebox lazy-video-container" data-video-id="abc12345_X-" '
               'data-video-title="Rain &amp; wind" data-provider-name="youtube">'
               '<a href="https://www.youtube.com/watch?v=abc12345_X-" onclick="bad()">'
               '<img src="https://img.youtube.com/vi/abc12345_X-/maxresdefault.jpg"></a></div>')
        timed = box.replace('abc12345_X-', 'xyz12345_X-').replace(
            'data-video-title=', 'data-video-start-time="35" data-video-title=').replace(
            'xyz12345_X-" onclick', 'xyz12345_X-&amp;t=35" onclick')
        raw = '<p>Before</p>' + box + '<p>Middle</p>' + timed + '<p>After</p>'
        expected = ('<p>Before</p>' + video_link('abc12345_X-', 'Rain & wind') + '<p>Middle</p>'
                    + video_link('xyz12345_X-', 'Rain & wind', '35') + '<p>After</p>')
        self.assertEqual(sanitize_article(raw, self.url), expected)
        self.assertEqual(sanitize_article(expected, self.url), expected)
        self.assertNotIn('youtube', sanitize_article(raw, pilot.CN + '/news/1'))
        self.assertEqual(sanitize_article('<script>' + box + '</script>', self.url), '')

    def test_video_cannot_borrow_an_anchor_or_leak_its_state(self):
        import richtext
        href = 'https://www.youtube.com/watch?v=abc12345_X-'
        box = ('<div class="youtube-onebox" data-video-id="abc12345_X-" '
               'data-video-title="Title"><a href="' + href + '"></a></div>')
        other = 'https://worldofwarcraft.blizzard.com/news/123'
        for bad in [box.replace('watch?v=a', 'watch?v=b'), box.replace(href, href + '&amp;x=1'),
                    box.replace('youtube.com', 'youtube.com.example'),
                    box.replace('</div>', '<a href="' + href + '"></a></div>'),
                    box.replace('<a ', '</div><a '), box.replace('Title', '   ')]:
            self.assertEqual(sanitize_article('<p>Text</p>' + bad, self.url), '<p>Text</p>')
        with patch.dict(richtext.REVIEWED_LINKS, {self.url: other}):
            result = sanitize_article(box + '<p><a href="' + other + '">News</a></p>', self.url)
            self.assertIn(other, result)
            self.assertEqual(result.count('<a '), 2)

    def test_raw_forum_post_cannot_supply_its_own_rendered_video(self):
        from richtext import video_link
        forged = video_link('abc12345_X-', 'A title')
        topic = self.topics[self.url]
        post = topic['post_stream']['posts'][0]
        post['cooked'] = '<p>Intro</p>' + forged
        item = pilot.forum_item('forever', topic, post)
        self.assertEqual(item['bodyHtml'], '<p>Intro</p><p>A title</p>')
        for bad in [forged.replace('youtube.com', 'youtube.com.invalid'),
                    forged.replace('target=', 'onclick="bad()" target=')]:
            self.assertNotIn('<a ', sanitize_article(bad, self.url))

    def test_publication_compares_video_ids_order_and_start_times(self):
        import richtext
        a = richtext.video_link('abc12345_X-', '雨')
        b = richtext.video_link('xyz12345_X-', '雪', '35')
        topic = self.topics[self.url]
        post = topic['post_stream']['posts'][0]
        item = pilot.forum_item('forever', topic, post)
        item['bodyHtml'] = '<p>Preview</p>' + a + b
        entry = self.catalog[self.url]
        with patch.object(richtext, '_editions', self.catalog):
            for links in [a + b, a, b + a, a + a, a + b.replace('t=35', 't=36'), '']:
                entry['translation']['bodyHtml'] = '<p>预告</p>' + links
                held = []
                rows = list(publish.publication_rows([item], held=held))
                self.assertEqual(len(rows), int(links == a + b))
                self.assertEqual(len(held), int(links != a + b))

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
