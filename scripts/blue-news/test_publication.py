import hashlib
import json
import sqlite3
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
import unittest
from unittest.mock import Mock, patch

from publish import backfill, publication_rows, ROOT
from translation import TranslationQueue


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

    def test_staff_replies_share_topic_title_but_keep_distinct_floor_links(self):
        item = dict(next(x for x in self.items if x['source'] == '美服蓝帖'), stage='ptr')
        next_reply = dict(item, url=item['url'].rsplit('/', 1)[0] + '/999')
        queue = Mock()
        queue.resolve.return_value = item['translation']
        rows = list(publication_rows([item, next_reply, next_reply], queue))
        self.assertEqual([item['url'], next_reply['url']], [row['url'] for row in rows])
        self.assertNotEqual(rows[0]['slug'], rows[1]['slug'])

    def test_us_without_current_full_translation_held_across_seed_and_collection(self):
        item = next(x for x in self.items if x['source'] == '美服蓝帖')
        stale = dict(item, digest='edited', translation=item['translation'])
        self.assertEqual([], list(publication_rows([stale])))
        self.assertEqual([], list(publication_rows([dict(item, product='other')])))
        row = next(publication_rows([stale, item]))
        self.assertEqual(item['digest'], row['payload']['digest'])

    def test_automatic_translation_is_revision_bound_and_retries_after_failure(self):
        item = dict(next(x for x in self.items if x['source'] == '美服蓝帖'),
                    digest='updated', bodyHtml='<p>Damage increased from 10% to 20%.</p>')
        good = dict(title='伤害调整', summary='伤害已提高。', segments=['伤害从 10% 提高至 20%。'])
        ask = Mock(side_effect=[dict(good, segments=['伤害从 20% 提高至 10%。']), good, TimeoutError()])
        with sqlite3.connect(':memory:') as db:
            queue = TranslationQueue(db, ask=ask)
            self.assertEqual([], list(publication_rows([item], queue)))
            self.assertEqual([], list(publication_rows([item], queue)))
            self.assertEqual(1, ask.call_count)
            db.execute('UPDATE blue_news_zh SET retry_at=0')
            row = next(publication_rows([item], queue))
            self.assertEqual('<p>'+good['segments'][0]+'</p>', row['payload']['translation']['bodyHtml'])
            self.assertEqual(item['bodyHtml'], row['payload']['bodyHtml'])
            self.assertEqual(row, next(publication_rows([item], TranslationQueue(db, ask))))
            self.assertEqual([], list(publication_rows([dict(item,digest='newer')], queue)))
            self.assertEqual(3, ask.call_count)

    def test_legacy_repair_targets_only_matching_published_untranslated_revision(self):
        item = dict(next(x for x in self.items if x['source'] == '美服蓝帖'))
        item.pop('translation', None)
        slug = hashlib.sha256(item['url'].encode()).hexdigest()[:32]
        with patch('publish.article_store', side_effect=[[dict(slug=slug,payload=item)], [dict(slug=slug)], []]) as store:
            backfill()
        match, method, values, _ = store.call_args_list[1].args
        self.assertEqual('PATCH', method)
        self.assertEqual(('eq.'+slug, 'eq.'+item['digest'], 'is.true', 'is.null'),
                         (match['slug'], match['payload->>digest'], match['published'], match['payload->translation']))
        self.assertEqual({'title','summary','payload'}, set(values))

    def test_configured_translation_endpoint_preserves_inline_structure(self):
        calls = []
        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                calls.append(json.loads(body['messages'][1]['content']))
                result = dict(title='阵营调整', summary='双方人数会更接近。',
                              segments=['优先调整', '部落', '的人数比例。'])
                response = json.dumps({'choices':[{'message':{'content':json.dumps(result)}}]}).encode()
                self.send_response(200)
                self.end_headers()
                self.wfile.write(response)

            def log_message(self, *args):
                pass

        item = dict(next(x for x in self.items if x['source'] == '美服蓝帖'),
                    digest='updated', bodyHtml='<p>Adjust <strong>Horde</strong> numbers.</p>')
        with HTTPServer(('127.0.0.1', 0), Handler) as server, sqlite3.connect(':memory:') as db:
            worker = Thread(target=server.handle_request, daemon=True)
            worker.start()
            with patch.dict('os.environ', {'BLUE_NEWS_TRANSLATION_URL':f'http://127.0.0.1:{server.server_port}/chat/completions',
                                           'BLUE_NEWS_TRANSLATION_MODEL':'fixture', 'BLUE_NEWS_TRANSLATION_KEY':''}):
                row = next(publication_rows([item], TranslationQueue(db)))
            worker.join(2)
        self.assertEqual(['Adjust','Horde','numbers.'], calls[0]['segments'])
        self.assertIn('<strong>部落</strong>', row['payload']['translation']['bodyHtml'])
