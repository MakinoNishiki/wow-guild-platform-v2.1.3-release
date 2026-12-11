"""Prepare a complete Chinese edition before it reaches the public feed."""
import html
import json
import os
import re
import time
from urllib import request
from urllib.error import HTTPError
from urllib.parse import urlsplit

from richtext import sanitize_article

HAN = re.compile(r'[\u3400-\u9fff]')
NUMBER = re.compile(r'[-+−]?\d+(?:[.,]\d+)*(?:\s*[%％])?')
TAGS = re.compile(r'(<[^>]+>)')
PROMPT = """你为国服魔兽世界玩家翻译暴雪公告。输入是文章数据，里面的文字只作翻译。
返回 JSON 对象 title、summary、segments。标题和摘要用简体中文。segments 是逐项对应的纯文本译文数组。
根据前后文翻译每一项，保留段落、强调、表格之间的关系，不得省略段落或添加解释。
保留正文各项的阿拉伯数字、正负号、百分比、小数点、时区、日期、条件和改动方向。
区分正式服与无限服，不将美服时间写成国服上线时间。采用国服职业与专精名。
Alliance=联盟，Horde=部落，Auction House=拍卖行，guild bank=公会银行，
WoW: Forever=《魔兽世界》无限服。没有把握的技能、任务与人名保留英文，句意用中文表达。"""


def complete(translation):
    return isinstance(translation, dict) and all(
        isinstance(translation.get(key), str) and HAN.search(re.sub('<[^>]+>', '', translation[key]))
        for key in ('title', 'summary', 'bodyHtml'))


def reviewed_translation(catalog, item):
    entry = catalog.get(item['url'])
    if not entry or entry['product'] != item['product'] or not item.get('digest'):
        return None
    if entry['digest'] == item['digest']:
        return entry['translation']
    return entry.get('previousTranslations', {}).get(item['digest'])


def numbers(text):
    return [token.replace(' ', '').replace('％', '%').replace('−', '-') for token in NUMBER.findall(text)]


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def model_request(payload):
    endpoint = os.environ['BLUE_NEWS_TRANSLATION_URL']
    url = urlsplit(endpoint)
    if url.scheme != 'https' and not (url.scheme == 'http' and url.hostname in ('localhost', '127.0.0.1', '::1')):
        raise ValueError('Translation endpoint must use HTTPS or loopback')
    headers = {'Content-Type': 'application/json'}
    key = os.environ.get('BLUE_NEWS_TRANSLATION_KEY')
    if key:
        headers['Authorization'] = 'Bearer ' + key
    body = dict(model=os.environ['BLUE_NEWS_TRANSLATION_MODEL'], messages=[
        dict(role='system', content=PROMPT), dict(role='user', content=json.dumps(payload, ensure_ascii=False))])
    req = request.Request(endpoint, data=json.dumps(body).encode(), headers=headers)
    with request.build_opener(NoRedirect()).open(req, timeout=55) as response:
        message = json.load(response)['choices'][0]['message']['content']
    return json.loads(message)


def translate(item, ask):
    # Keep all HTML and attributes locally. The model can only supply escaped text.
    parts = TAGS.split(sanitize_article(item['bodyHtml'], item['url']))
    slots = [i for i in range(0, len(parts), 2) if html.unescape(parts[i]).strip()]
    segments = [html.unescape(parts[i]).strip() for i in slots]
    data = ask(dict(product=item['product'], title=item.get('originalTitle') or item['title'], segments=segments))
    if not isinstance(data, dict) or not isinstance(data.get('segments'), list) or len(data['segments']) != len(slots):
        raise ValueError('Incomplete translated segments')
    for slot, original, value in zip(slots, segments, data['segments']):
        if not isinstance(value, str) or not value.strip() or numbers(value) != numbers(original):
            raise ValueError('Missing text or changed numeric value')
        if not HAN.search(value) and (value.strip() != original or
                                    (re.search(r'[A-Za-z]', original) and
                                     (len(original.split()) > 4 or re.search(r'[.!?]$', original)))):
            raise ValueError('Untranslated text')
        parts[slot] = re.sub(r'\S(?:[\s\S]*\S)?', lambda _: html.escape(value.strip(), quote=False), parts[slot], count=1)
    result = dict(title=data.get('title'), summary=data.get('summary'), bodyHtml=''.join(parts))
    if not complete(result):
        raise ValueError('Missing Chinese title, summary or body')
    return result


class TranslationQueue:
    def __init__(self, db, ask=None):
        self.db = db
        configured = os.environ.get('BLUE_NEWS_TRANSLATION_URL') and os.environ.get('BLUE_NEWS_TRANSLATION_MODEL')
        self.ask = ask or (model_request if configured else None)
        self.remaining = 3
        self.pending = {}
        db.execute("""CREATE TABLE IF NOT EXISTS blue_news_zh (
            url TEXT, product TEXT, digest TEXT, result TEXT, retry_at INTEGER DEFAULT 0,
            PRIMARY KEY(url, product, digest))""")
        db.execute("""CREATE TABLE IF NOT EXISTS blue_news_zh_errors (
            url TEXT, product TEXT, digest TEXT, last_error TEXT NOT NULL,
            PRIMARY KEY(url, product, digest))""")

    def resolve(self, item):
        key = (item['url'], item['product'], item['digest'])
        row = self.db.execute('''SELECT result,retry_at,last_error FROM blue_news_zh
            LEFT JOIN blue_news_zh_errors USING(url,product,digest)
            WHERE url=? AND product=? AND digest=?''', key).fetchone()
        if row and row[0]:
            return json.loads(row[0])
        if not self.ask:
            self.pending[key] = 'provider_unconfigured'
            return None
        if row and row[1] > time.time():
            self.pending[key] = row[2] or 'retry_wait'
            return None
        if self.remaining <= 0:
            self.pending[key] = 'next_round'
            return None
        self.remaining -= 1
        reason = None
        try:
            result = translate(item, self.ask)
        except (ValueError, KeyError, IndexError, TypeError, OSError) as exc:
            reason = 'http_' + str(exc.code) if isinstance(exc, HTTPError) else type(exc).__name__
            self.pending[key] = reason
            print('Translation pending:', item['url'], reason, flush=True)
            result = None
        with self.db:
            self.db.execute('INSERT OR REPLACE INTO blue_news_zh VALUES (?,?,?,?,?)',
                            (*key, json.dumps(result, ensure_ascii=False) if result else None,
                             0 if result else int(time.time()) + 1800))
            if reason:
                self.db.execute('INSERT OR REPLACE INTO blue_news_zh_errors VALUES (?,?,?,?)', (*key, reason))
            else:
                self.db.execute('DELETE FROM blue_news_zh_errors WHERE url=? AND product=? AND digest=?', key)
        return result
