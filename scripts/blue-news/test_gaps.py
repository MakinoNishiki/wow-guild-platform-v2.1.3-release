"""BUG-169. Synthetic source fixtures, no web access or service credentials."""
import json
import unittest
from unittest.mock import patch

import audit_cn
import audit_ptr
import pilot
import ptr


def article(number, title, stamp='2026-12-18'):
    url = f'{pilot.CN}/news/{number}.html'
    return f'<a href="{url}"><div class="list-title">{title}</div><time data-time="{stamp}"></time></a>'


class ChinaChecks(unittest.TestCase):
    def test_publisher_receives_both_pages_without_repeating_the_seasonal_article(self):
        import publish
        head = article('1/index', '冬幕节') + article('2/index', '奇闻之境奖励')
        tail = article('3/index', '奇闻之境开启', '2026-11-18')
        pages = {
            pilot.CN+'/news/': head + '<input id="next-page-url" value="index_2.html">',
            pilot.CN+'/news/index_2.html': tail + head,
            pilot.CN+'/classic/news/index.html': article('4/index', '怀旧服冬幕节'),
        }
        def fetch(url):
            return pages.get(url, '<div class="detail"><p>至暗之夜冬幕节</p><p>' +
                             '甲'*200 + '“无限”冬幕节</p></div>')
        with patch.object(pilot, 'fetch', side_effect=fetch):
            rows = list(publish.publication_rows(pilot.china()))
        self.assertEqual([row['title'] for row in rows], ['冬幕节', '奇闻之境奖励', '奇闻之境开启'])
        self.assertIn('“无限”', rows[0]['payload']['bodyHtml'])
        self.assertEqual({row['product'] for row in rows}, {'retail'})

    def test_broken_article_does_not_starve_following_rows_or_mask_failure(self):
        first, second = (pilot.CN+f'/news/{n}/index.html' for n in (1, 2))
        entries = [(url, '正式服', '', '2026-12-16') for url in (first, second)]
        with patch.object(pilot, 'cn_index', return_value=entries), patch.object(
                pilot, 'fetch', side_effect=['', '<div class="detail"><p>正文</p></div>']):
            articles = pilot.china()
            self.assertEqual(next(articles)['url'], second)
            with self.assertRaisesRegex(ValueError, 'unavailable'):
                next(articles)

    def test_rate_limit_stops_the_feed(self):
        from urllib.error import HTTPError
        entries = [(pilot.CN+f'/news/{n}/index.html', '正式服', '', '2026-12-16') for n in (1, 2)]
        limit = HTTPError(entries[0][0], 429, 'stop', {}, None)
        with patch.object(pilot, 'cn_index', return_value=entries), patch.object(
                pilot, 'fetch', side_effect=limit) as read, self.assertRaises(HTTPError):
            list(pilot.china())
        read.assert_called_once()

    def test_reviewed_product_requires_the_exact_official_edition(self):
        url = pilot.CN + '/news/9001/index.html'
        title, desc, day = '职业改动', '例行维护', '2026-12-22'
        body = '<p>伤害提高9%。</p>'
        def get(link=url, headline=title, summary=desc, date=day, content=body):
            with patch.object(pilot, 'fetch', return_value='<div class="detail">' + content + '</div>'):
                return pilot.cn_article(link, headline, summary, date)
        digest = pilot.cn_edition(title, desc, day, body)
        with patch.dict(pilot.CN_REVIEWED_PRODUCTS, {url: ('forever', digest)}):
            self.assertEqual(get()['product'], 'forever')
            self.assertIsNone(get(link=pilot.CN + '/news/9002/index.html'))
            self.assertIsNone(get(headline='职业改动更新'))
            self.assertIsNone(get(summary='维护结束'))
            self.assertIsNone(get(date='2026-12-23'))
            self.assertIsNone(get(content='<p>伤害降低9%。</p>'))
            self.assertIsNone(get(content=body + '<p>另见怀旧服。</p>'))
            self.assertIsNone(get(headline='正式服职业改动'))

    def test_neutral_event_titles_need_independent_product_evidence(self):
        for title, text, expected in [
            ('加入《魔兽世界》周年庆典', '甲'*240+'至暗之夜成就和战团共享货币。', 'retail'),
            ('夏日庆典', '至暗之夜的新成就。', None),
            ('夏日庆典', '战团共享货币。', None),
            ('夏日庆典', '仅限正式服角色。', 'retail'),
            ('夏日活动', '无限服角色可参加。', 'forever'),
            ('夏日活动', '《魔兽世界》：“无限”的玩家。', 'forever'),
            ('夏日活动', '欢迎魔兽世界的朋友，主题是“无限”。', None),
            ('夏日活动', '无限服和正式服均可参加。', None),
            ('节庆活动', '至暗之夜战团活动另见怀旧服公告。', None),
            ('时光服活动', '另见正式服。', None),
            ('开发团队致玩家的一封信', '至暗之夜与战团更新。', None),
        ]:
            with self.subTest(title=title, text=text), patch.object(
                    pilot, 'fetch', return_value=f'<div class="detail"><p>{text}</p></div>'):
                item = pilot.cn_article(pilot.CN+'/news/100/index.html', title, '', '2026-11-18')
                self.assertEqual(item and item['product'], expected)

    def test_neutral_headlines_require_product_evidence(self):
        for title, desc, text, expected in [
            ('冬幕节现已开启', '', '一起参与。《魔兽世界》：“至暗之夜”节日装饰' + '甲'*200 + '“无限”', 'retail'),
            ('临界蚀刻后续展望', '', '上个月全球开启“无限”。', 'retail'),
            ('临界蚀刻后续展望', '同时讨论无限服。', '', None),
            ('奇闻之境新奖励', '', '', 'retail'),
            ('冬幕节现已开启', '', '跨服活动，正式服和无限服。', None),
            ('冬幕节现已开启', '', '怀旧服冬幕节。', None),
            ('参加紊乱时间流', '', '甲'*200 + '至暗之夜可用', 'retail'),
            ('宏及编辑模式设置恢复', '由于奇闻之境的上线。', '今天修复。', 'retail'),
            ('《魔兽世界》在线修正', '', '甲'*200 + '至暗之夜', 'retail'),
            ('《魔兽世界》在线修正', '', '请更新客户端。', None),
            ('《魔兽世界》致玩家的一封信', '', '上个月全球开启“无限”。', None),
            ('时光服冬幕节', '', '另见正式服。', None),
        ]:
            with self.subTest(title=title, desc=desc, text=text):
                self.assertEqual(pilot.cn_product(title, desc, body=text), expected)

    def test_overflow_metadata_alias_and_offsite_links(self):
        cn = pilot.CN
        main = article('20261218/40565_120', '正式服通知')
        classic = article('20261218/43790_120', '正式服通知')
        other = article('24317867/index', '奇闻之境奖励', '2026-11-20')
        old = article('20260101/index', '正式服旧消息', '2026-01-01')
        pages = {
            cn+'/news/': main + '<input id="next-page-url" value="index_2.html" />',
            cn+'/news/index_2.html': main + other + old,
            cn+'/classic/news/index.html': classic + '<input id="next-page-url" value="https://invalid.example/">',
        }
        with patch.object(pilot, 'fetch', side_effect=lambda url: pages[url]):
            rows = list(pilot.cn_index())
        self.assertEqual([row[1] for row in rows], ['正式服通知', '奇闻之境奖励'])
        self.assertIn('40565_', rows[0][0])

    def test_dry_run_keeps_live_alias_and_skips_unclassified_articles(self):
        cn = pilot.CN+'/news/'
        known = [dict(slug='live', title='旧标题', url=cn+'20261218/40565_120.html',
                      published_at='2026-12-18', product='forever')]
        index = [(cn+'20261218/43790_120.html', '公告新标题', '', '2026-12-18'),
                 (cn+'1/index.html', '旧标题', '', '2026-12-18'),
                 (cn+'2/index.html', '跨产品联名信', '', '2026-12-18'),
                 (cn+'3/index.html', '在线修正', '', '2026-12-18')]
        with patch.object(pilot, 'fetch', return_value='<div class="detail"><p>至暗之夜修复</p></div>') as read:
            preview = []
            result = audit_cn.reconcile(known, index, preview)
        self.assertEqual([row['url'] for row in preview], [cn+'3/index.html'])
        self.assertIn('至暗之夜修复', preview[0]['payload']['bodyHtml'])
        read.assert_called_once_with(cn+'3/index.html')
        self.assertEqual(result['statuses'], dict(alias=1,title_review=1,unclassified=1,candidate=1))
        self.assertEqual(result['dryRunInserts'], [1,0])


class ForumChecks(unittest.TestCase):
    def test_recent_is_independent_of_pins_for_all_forums(self):
        for category in [171, 347, ptr.CATEGORY]:
            def get(url):
                if any('/c/'+str(i)+'/' in url for i in (347,348,352)):
                    return '{"topic_list":{"topics":[]}}'
                following = 'page=1' in url
                numbers = range(9,19) if following else range(1,11)
                topics = [dict(id=i, title='Midnight', pinned=i<10, category_id=category,
                               bumped_at=f'2026-12-{20-i:02d}') for i in numbers]
                return json.dumps(dict(topic_list=dict(topics=topics, more_topics_url='/next' if not following else None)))
            with self.subTest(category=category), patch.object(pilot,'fetch',side_effect=get):
                expected = list(range(1,18))
                if category == ptr.CATEGORY:
                    rows = ptr.watched_topics(pilot.fetch,pilot.FORUM)
                    checked = audit_ptr.source_topics()
                    self.assertEqual(sorted(t['id'] for t,_ in checked),expected)
                    self.assertEqual(sum(recent for _,recent in checked),8)
                else:
                    rows = list(pilot.forum_topics('retail' if category==171 else 'forever'))
                self.assertEqual(sorted(t['id'] for t in rows),expected)

    def test_duplicate_page_does_not_loop_forever(self):
        raw = '{"topic_list":{"topics":[{"id":1,"category_id":171,"pinned":true}],"more_topics_url":"/next"}}'
        with patch.object(pilot, 'fetch', return_value=raw) as read, self.assertRaises(ValueError):
            list(pilot.forum_topics('retail'))
        self.assertEqual(read.call_count,2)
