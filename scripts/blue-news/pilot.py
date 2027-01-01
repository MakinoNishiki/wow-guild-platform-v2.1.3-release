"""Local one-week shadow collection. Run with --out DIRECTORY [--watch]."""
import argparse
from datetime import date, timedelta
import hashlib
import html
import json
import os
from pathlib import Path
import re
import sqlite3
import time
from urllib import error, parse, request, robotparser

from terms import local_name, read_names
from richtext import reviewed_catalog, sanitize_article
from translation import reviewed_translation
import ptr

FORUM = 'https://us.forums.blizzard.com/en/wow'
CN = 'https://wow.blizzard.cn'
AGENT = 'WoWButlerNews/0.1'
rules = {}
# Editorial links between specific official posts; a live release requires its
# own verified URL with coverageKind='release'. Similar titles are insufficient.
COVERAGE = {
    FORUM + f'/t/{ptr.SEASON_SETS}/1': {
        'coverageTopic': 'midnight-s3-sets', 'coverageKind': 'ptr', 'stage': 'ptr'},
    CN + '/news/24315285/index.html': {
        'coverageTopic': 'midnight-s3-sets', 'coverageKind': 'preview'},
}


def coverage_fields(url):
    return dict(COVERAGE.get(url, {}))


REVIEWED = {
    'https://wow.blizzard.cn/news/24303009/index.html': 'f0185cba0fa43e1c2947a96be903dc2a91f5fa1e5bbfdd38f6a768ec2b54cbde',
    'https://wow.blizzard.cn/news/24316984/index.html': '25fed1b7d9ae2830efbc8ee1ba27a60e4bbeaaa1996bade4e4f1659cf897e061',
    FORUM + '/t/2438971/1': '4e614c6ed4474e7076f8ae6911ccfbcc464eb47174fb09ea94a6d099e85183be',
    FORUM + '/t/2437078/1': 'd157d282019128e46bcb3d98f40977c97800fe3a2b333ab0efa18ae41d080aa5',
}


def fetch(url):
    host = parse.urlsplit(url).netloc
    if host not in ('us.forums.blizzard.com', 'wow.blizzard.cn'):
        raise ValueError('unexpected source')
    if host not in rules:
        parser = robotparser.RobotFileParser()
        with request.urlopen('https://' + host + '/robots.txt', timeout=12) as stream:
            parser.parse(stream.read().decode().splitlines())
        rules[host] = parser
    if not rules[host].can_fetch(AGENT, url):
        raise ValueError('source excludes this route')
    with request.urlopen(request.Request(url, headers={'User-Agent': AGENT}), timeout=15) as response:
        return response.read(4_000_000).decode('utf8')


def plain(markup):
    return ' '.join(html.unescape(re.sub('<[^>]+>', ' ', markup)).split())


def article(url, product, title, source, date, summary, original, author='魔兽世界运营团队'):
    return dict(url=url, product=product, title=title, source=source, date=date, summary=summary,
                author=author, digest=hashlib.sha256(original.encode()).hexdigest(), **coverage_fields(url))


CN_CLASSIC = re.compile(r'怀旧|泰坦重铸|时光服|周年纪念版')
CN_DETAIL = re.compile(r'内容更新说明|在线修正|热修|冬幕节|情人节|春节|复活节|仲夏火焰节|美酒节|万圣节|儿童周|紊乱时间流|时空漫游|按键绑定|编辑模式|CVar', re.I)
CN_EVENT = re.compile(r'庆典|节庆|活动|盛典|狂欢')
CN_RETAIL_FEATURE = re.compile(r'临界蚀刻|奇闻之境')


def cn_product(title, description, lead='', body=''):
    """Require product evidence, never infer retail just from the listing page."""
    def matches(text):
        products = set()
        if re.search(r'至暗之夜|正式服', text):
            products.add('retail')
        if re.search(r'[“「《"]无限[”」》"]|无限服|魔兽世界[》：: ]+无限', text):
            products.add('forever')
        return products

    products = matches(title)
    if not products and re.search(r'风纪|处罚|违规|封禁', title):
        if CN_CLASSIC.search(title + description):
            return None
        products = matches(description)
    elif not products and '内容更新说明' in title:
        evidence = ' '.join((title, description, lead))
        if not CN_CLASSIC.search(evidence):
            products = matches(evidence)
    elif not products and not CN_CLASSIC.search(title + description):
        # A named feature in the headline is stronger evidence than incidental
        # mentions in a letter. For seasonal roundups only use the first
        # explicitly labelled section. Keep the entire announcement in one post.
        if CN_RETAIL_FEATURE.search(title):
            products = matches(description) | {'retail'}
        elif CN_DETAIL.search(title) and body:
            evidence = description + ' ' + body[:160]
            if CN_CLASSIC.search(evidence):
                return None
            products = matches(evidence)
            if CN_RETAIL_FEATURE.search(evidence):
                products.add('retail')
            if not products and re.search(r'紊乱时间流|时空漫游|在线修正|热修', title):
                # A cumulative fixes page or a calendar can identify the
                # expansion below the fold. Don't guess for mixed bulletins.
                if not CN_CLASSIC.search(body):
                    products = matches(body)
        elif CN_EVENT.search(title) and body:
            # A neutral event may identify its realm only in the reward rules.
            # An incidental expansion mention or a cross-product comparison is insufficient.
            evidence = description + ' ' + body
            if not CN_CLASSIC.search(evidence):
                products = matches(evidence)
                if products == {'retail'} and '正式服' not in evidence and '战团' not in evidence:
                    return None
                if products == {'forever'} and not re.search(
                        r'无限服|魔兽世界[》：: ]+[“「《"]?无限', evidence):
                    return None
    return next(iter(products)) if len(products) == 1 else None


def cn_identity(url):
    """Parallel retail/classic paths can carry the same NetEase article ID."""
    shared = re.fullmatch(re.escape(CN) + r'/news/(\d{8})/\d+_(\d+)\.html', url, re.ASCII)
    return shared.groups() if shared else url


def cn_index():
    """Cover the first page of both feeds and any recent overflow on page 2."""
    fetched = set()
    for path in ['/news/', '/classic/news/index.html']:
        first = CN + path
        second = parse.urljoin(first, 'index_2.html')
        dates = []
        for listing in [first, second]:
            page = fetch(listing)
            titles = 0
            for url, content in re.findall(r'<a\b[^>]*href="(https://wow\.blizzard\.cn/news/[\w./-]+\.html)"[^>]*>(.*?)</a>', page, re.S):
                title = re.search(r'class="list-title">(.*?)</div>', content, re.S)
                if not title:
                    continue
                titles += 1
                posted = re.search(r'data-time="([0-9-]+)"', content)
                stamp = posted[1] if posted else ''
                if stamp:
                    day = date.fromisoformat(stamp)
                    if listing == first:
                        dates.append(day)
                    elif dates and day < max(dates) - timedelta(days=35):
                        continue
                key = cn_identity(url)
                if key in fetched:
                    continue
                fetched.add(key)
                detail = re.search(r'class="list-desc">(.*?)</div>', content, re.S)
                yield url, plain(title[1]), plain(detail[1]) if detail else '', stamp
            if not titles:
                raise ValueError('news list layout changed')
            more = re.search(r'id="next-page-url"\s+value="([^"]+)"', page)
            if not more or parse.urljoin(first, more[1]) != second:
                break


# Editorial evidence for neutral CN announcements. Only an exact reviewed
# edition can use the attribution. Never classify on a shared numeric ID alone.
CN_REVIEWED_PRODUCTS = {
    # WoW Forever /t/2457893/1: seven matching spells, deltas and directions.
    CN + '/news/2457893/index.html': ('forever', 'c3613a960a7699ffccf501e3bbbf7071ac22c59e633fa68fa1528259447fb75e'),
}


def cn_edition(title, desc, stamp, markup):
    return hashlib.sha256('\n'.join((title, desc, stamp, markup)).encode()).hexdigest()


def cn_article(url, title, desc, stamp):
    product = cn_product(title, desc)
    markup = None
    event = CN_EVENT.search(title) and not CN_CLASSIC.search(title + desc)
    reviewed = CN_REVIEWED_PRODUCTS.get(url)
    if reviewed:
        markup = sanitize_article(fetch(url), url, detail_only=True)
        if not markup:
            raise ValueError('official article body unavailable: ' + url)
        if cn_edition(title, desc, stamp, markup) != reviewed[1]:
            return None  # Recheck any changed edition before reusing its product.
        product = reviewed[0]
    elif not product and (CN_DETAIL.search(title) or event):
        markup = sanitize_article(fetch(url), url, detail_only=True)
        paragraphs = re.findall(r'<p\b[^>]*>(.*?)</p>', markup, re.S)
        lead = next((plain(p) for p in paragraphs if plain(p)), '')
        product = cn_product(title, desc, lead, plain(markup))
    if not product:
        return None
    summary = ''
    if '24303009/' in url and all(word in desc for word in ['深穴','海加尔峰','奥妮克希亚']):
        summary = '12 月 10 日开放三处团队副本：深穴、海加尔峰和奥妮克希亚的巢穴。官方公告列出了建议人数和入场要求。'
    if '24316984/' in url and '奖励' in desc:
        summary = '开发团队回顾第 2 赛季奖励系统，并介绍下次大型内容更新的调整方向。'
    item = article(url, product, title, '国服公告', stamp, summary, title + '\n' + desc)
    if markup is None:
        markup = sanitize_article(fetch(url), url, detail_only=True)
    if not markup:
        raise ValueError('official article body unavailable: ' + url)
    return with_content(item, markup)


def china():
    # A malformed or withdrawn page must not starve every newer or older sibling.
    # Report the error after recording healthy rows so the normal retry still runs.
    problem = None
    for row in cn_index():
        try:
            item = cn_article(*row)
        except (ValueError, error.HTTPError) as exc:
            if isinstance(exc, error.HTTPError) and exc.code not in (404, 410):
                raise
            problem = problem or exc
            continue
        if item:
            yield item
    if problem:
        raise problem


FORUM_CATEGORIES = {'forever': (346, 347, 348, 352), 'retail': (171,)}


def forum_listing(category, allowed, fetcher=None):
    """Discourse prepends pins. Count eight unique non-pins, keep all pins too."""
    seen = set()
    recent = 0
    page = 0
    while True:
        address = f'{FORUM}/c/{category}/l/latest.json'
        data = json.loads((fetcher or fetch)(address + (f'?page={page}' if page else '')))['topic_list']
        before = len(seen)
        for topic in data['topics']:
            if topic['id'] in seen or topic.get('category_id', allowed[0]) not in allowed:
                continue
            seen.add(topic['id'])
            if not topic.get('pinned'):
                if recent >= ptr.RECENT_TOPICS:
                    continue
                recent += 1
            yield topic
        if recent >= ptr.RECENT_TOPICS or not data.get('more_topics_url'):
            break
        if len(seen) == before:
            raise ValueError('forum category pagination made no progress')
        page += 1


def forever_issue_pin(topic):
    # The tracker can be absent on quiet, pinned announcements. Staff and
    # visibility are verified on the actual floor before publication.
    return (topic.get('category_id') == 352 and topic.get('pinned')
            and bool(re.search(r'\b(?:hotfixes|known\s+issues)\b', topic.get('title') or '', re.I)))


def forever_child_pin(topic):
    """The parent activity feed can omit every pinned post of a child board."""
    if topic.get('category_id') not in (347, 348) or not topic.get('pinned'):
        return False
    title = (topic.get('title') or '').strip()
    return bool(title) and not re.search(
        r'^(?:welcome to .*?(?:forum|community connections)\b|welcome!|please read\b)|'
        r'\bforum (?:rules|guidelines|code of conduct)\b', title, re.I)


def forever_child_pins(fetcher):
    for board in (347, 348):
        for topic in forum_listing(str(board), (board,), fetcher):
            if forever_child_pin(topic):
                yield topic


def forum_topics(product):
    category = 'wow-forever/346' if product == 'forever' else 'community/general-discussion/171'
    seen = set()
    for topic in forum_listing(category, FORUM_CATEGORIES[product]):
        seen.add(topic['id'])
        yield topic
    if product == 'forever':
        for topic in forever_child_pins(fetch):
            if topic['id'] not in seen:
                seen.add(topic['id'])
                yield topic
        # The parent feed does not carry every pin from the Bug Report forum.
        for topic in forum_listing('352', (352,)):
            if topic['id'] not in seen and forever_issue_pin(topic):
                seen.add(topic['id'])
                yield topic


def forum(product, db=None):
    """Refresh head and tail immediately. Resume one missing middle batch per topic."""
    pending = {}
    if db is not None:
        db.execute('''CREATE TABLE IF NOT EXISTS forum_pending(
            product TEXT, topic INTEGER, next_offset INTEGER, last_turn INTEGER,
            PRIMARY KEY(product,topic))''')
        if 'read_ids' not in {col[1] for col in db.execute('PRAGMA table_info(forum_pending)')}:
            # Legacy offsets cannot be mapped back to IDs after a visibility change.
            db.execute("ALTER TABLE forum_pending ADD COLUMN read_ids TEXT NOT NULL DEFAULT '[]'")
        pending = dict(db.execute('''SELECT topic,read_ids FROM forum_pending
            WHERE product=? ORDER BY last_turn,topic''', (product,)))

    def work():
        seen = set()
        for row in forum_topics(product):
            if row['id'] in seen:
                continue
            seen.add(row['id'])
            if row['id'] in pending or product != 'retail' or re.search(r'\bMidnight\b', row['title'], re.I):
                if db is not None:
                    db.execute('''INSERT OR IGNORE INTO forum_pending(product,topic,next_offset,last_turn)
                                  VALUES (?,?,0,0)''', (product, row['id']))
                yield row
        # One previously sampled discussion may have since left the window.
        older = next((key for key in pending if key not in seen), None)
        if older:
            yield {'id': older}

    # Queue the window before fetching details. A timeout on the first
    # discussion must not lose the others if they slide off the listing.
    topics = list(work()) if db is not None else work()
    for topic in topics:
        key = topic['id']
        address = f'{FORUM}/t/{key}'
        if db is not None:
            db.execute('UPDATE forum_pending SET last_turn=? WHERE product=? AND topic=?',
                       (int(time.time()), product, key))
        try:
            detail = json.loads(fetch(address + '.json'))
            if detail.get('id') != key or not detail.get('category_id'):
                raise ValueError('missing or mismatched forum topic')
            data = {**topic, **detail}
        except error.HTTPError as exc:
            if exc.code not in (404, 410):
                raise
            data = None
        if (not data or data.get('category_id') not in FORUM_CATEGORIES[product]
                or product == 'retail' and not re.search(r'\bMidnight\b', data['title'], re.I)):
            if db is not None:
                db.execute('DELETE FROM forum_pending WHERE product=? AND topic=?', (product, key))
            continue
        stream = data['post_stream']
        posts = {p['id']: p for p in stream['posts'] if p.get('topic_id') == key}
        if data['highest_post_number'] > max((p['post_number'] for p in posts.values()), default=0):
            tail = json.loads(fetch(f"{address}/{data['highest_post_number']}.json"))
            if tail['id'] != key:
                raise ValueError('forum tail belongs to another topic')
            posts.update((p['id'], p) for p in tail['post_stream']['posts'] if p.get('topic_id') == key)
        # Refresh both ends every round. Only additional middle reads use the budget.
        batch, progress = ptr.unread_batch(stream, pending.get(key, '[]'), posts)
        for post in posts.values():
            item = forum_item(product, data, post)
            if item:
                yield item
        for post in ptr.read_batch(fetch, address, key, batch, posts):
            item = forum_item(product, data, post)
            if item:
                yield item
        if db is not None:
            if progress:
                db.execute('UPDATE forum_pending SET read_ids=?,next_offset=0 WHERE product=? AND topic=?',
                           (progress, product, key))
            else:
                db.execute('DELETE FROM forum_pending WHERE product=? AND topic=?', (product, key))


def official_post(post):
    return (post.get('staff') is True and not post.get('hidden') and not post.get('deleted_at')
            and post.get('post_type', 1) in (1, 2)
            and post.get('primary_group_name') in ('community-manager', 'blizzard', 'developer', 'wow-developer'))


def forum_product(product, topic):
    """US General Discussion also carries explicitly branded Forever announcements."""
    if topic.get('category_id') != 171:
        return product
    title = topic.get('title') or ''
    if (re.search(r'\b(?:World of Warcraft|WoW)[®™]?\s*:\s*Forever\b', title, re.I)
            and not re.search(r'\b(?:Midnight|Classic|Retail)\b', title, re.I)):
        return 'forever'
    return 'retail'


def forum_item(product, topic, post):
    if not official_post(post):
        return None
    product = forum_product(product, topic)
    topic_id = topic['id']
    url = f"{FORUM}/t/{topic_id}/{post['post_number']}"
    markup = sanitize_article(post['cooked'], url, raw_forum=True)
    body = plain(markup)
    if not body and '<img ' not in markup:
        return None
    title = topic['title']
    summary = ''
    if topic_id == 2438971 and post['post_number'] == 1 and 'Damage on all ranks of Arcane Shot reduced by approximately 30%' in body:
        title = '无限服职业调整分两批生效'
        summary = '美服蓝帖列出两批热修（当地 12 月 4 日、7 日）。猎人各等级 Arcane Shot 伤害约降低 30%。该技能的本构建国服译名待核。'
    if topic_id == 2437078 and post['post_number'] == 1 and 'prevented Death Knights from being able to Runeforge' in body:
        title = '正式服热修：死亡骑士恢复符文熔铸'
        summary = '美服 12 月 2 日热修修复了死亡骑士无法进行符文熔铸的问题。国服生效时间以国服公告为准。'
    item = article(url, product, title, '美服蓝帖', post['created_at'], summary, topic['title'] + '\n' + body, post['username'])
    item['originalTitle'] = topic['title']
    return with_content(item, markup)


def reviewed_floor(url, edition):
    """Rebuild only the exact official post. Never take article text from a translation."""
    match = re.fullmatch(re.escape(FORUM) + r'/t/([1-9]\d*)/([1-9]\d*)', url, re.ASCII)
    if not match:
        raise ValueError('invalid_floor_url')
    topic_id, number = map(int, match.groups())
    topic = json.loads(fetch(url + '.json'))
    category = topic.get('category_id')
    product = edition['product']
    boards = {'forever': (346, 347, 348, 352, 171), 'retail': (171, ptr.CATEGORY)}
    if (topic.get('id') != topic_id or category not in boards.get(product, ())
            or forum_product(product, topic) != product):
        raise ValueError('wrong_topic_or_category')
    post = next((p for p in topic['post_stream']['posts']
                 if p.get('topic_id') == topic_id and p.get('post_number') == number), None)
    item = forum_item(product, topic, post) if post else None
    if not item or item['url'] != url:
        raise ValueError('no_visible_staff_post')
    if category == ptr.CATEGORY:
        item['stage'] = 'ptr'
    if item['digest'] != edition['digest']:
        raise ValueError('official_revision_changed')
    return item


def ptr_forum(db):
    return ptr.collect(db, fetch, FORUM, forum_item)


def refresh_reviewed_ptr(db, catalog):
    """Re-read a known PTR floor when a reviewed edition references an unseen revision."""
    db.execute('''CREATE TABLE IF NOT EXISTS ptr_review_checks (
        url TEXT, digest TEXT, PRIMARY KEY(url,digest))''')
    known_topics = {url.rsplit('/', 1)[0] for (url,) in db.execute(
        """SELECT DISTINCT url FROM revisions WHERE json_extract(payload,'$.stage')='ptr'""")}
    checked = 0
    for url, edition in catalog.items():
        topic_url = url.rsplit('/', 1)[0]
        match = re.fullmatch(re.escape(FORUM) + r'/t/(\d+)/(\d+)', url)
        if topic_url not in known_topics or not match or edition['product'] != 'retail':
            continue
        key = (url, edition['digest'])
        if db.execute('SELECT 1 FROM revisions WHERE url=? AND digest=? LIMIT 1', key).fetchone():
            continue
        if db.execute('SELECT 1 FROM ptr_review_checks WHERE url=? AND digest=?', key).fetchone():
            continue
        try:
            topic = json.loads(fetch(url + '.json'))
        except error.HTTPError as exc:
            if exc.code not in (404, 410):
                raise
            topic = {}
        if topic.get('id') == int(match[1]) and topic.get('category_id') == ptr.CATEGORY:
            post = next((p for p in topic['post_stream']['posts']
                         if p.get('topic_id') == topic['id'] and p.get('post_number') == int(match[2])), None)
            if post:
                item = forum_item('retail', topic, post)
                if item:
                    item['stage'] = 'ptr'
                    yield item
        db.execute('INSERT OR IGNORE INTO ptr_review_checks VALUES (?,?)', key)
        checked += 1
        if checked == 3:
            break


def collect_ptr(db):
    yield from ptr_forum(db)
    catalog = reviewed_catalog()
    yield from refresh_reviewed_ptr(db, catalog)


def with_content(item, markup):
    item['bodyHtml'] = markup
    item['preview'] = plain(markup)[:80]
    item['textDigest'] = item['digest']
    item['digest'] = hashlib.sha256((item['textDigest'] + markup).encode()).hexdigest()
    return item


# Editions already outside the listing when the CN file links were restored.
# A changed, absent or previously repaired edition must not be overwritten.
CN_ARCHIVED_LISTS = {
    CN + '/news/20261120/40565_1320226.html': '1fbecaa8ddd7317f7aef451758a457d2e4aad92c062c73729b7cbf85171f0e62',
    CN + '/news/20261113/40565_1319583.html': (
        '372eb61da0aeb5b5945bea4dff8fa731c7a3b730edf0fe7e46b90c9c7e9892c2',
        '152bccb8624423ae919ead6640e000adab38ea01b62abe8904c0ba9914d4c197'),
    CN + '/news/20261109/40565_1319107.html': (
        '41838d45b175b827426b0a3fe0af42386646fa95bc678a4391a06e06e81e8949',
        '0a8b67c3a896b3a5a3dd97e607fabb599581aa1de4f5fcbbf854151288c8decc'),
    CN + '/news/20261016/43790_1316821.html': (
        'dd3721b14b763d58be0d4e361245ed542fc2e3408e8d6b699313dc448167b18e',
        '37151ac65df15260477110fe39e877cfbcff78e831bd6f21afa44f39468f5bdc'),
    CN + '/news/20261015/43790_1316742.html': (
        '021ae4cf9c6abb2feab912b3a347ad77719e477288f1a5dae349d42a47770fb8',
        'd8b127c56247e49a5753adb794671146e6432187db33cf39e9f823965d0421bc'),
}


def matches_cn_archive(actual, expected):
    # The original seed and the later feed may carry different description text.
    return actual in expected if isinstance(expected, tuple) else actual == expected


def recover_cn_lists(db):
    problem = None
    for url, digest in CN_ARCHIVED_LISTS.items():
        try:
            recover_cn_list(db, url, digest)
        except (ValueError, error.HTTPError) as exc:
            if isinstance(exc, error.HTTPError) and exc.code not in (404, 410):
                raise
            problem = problem or exc
    if problem:
        raise problem


def recover_cn_list(db, url, digest):
    row = db.execute('SELECT digest,payload FROM revisions WHERE url=? ORDER BY seq DESC LIMIT 1',
                     (url,)).fetchone()
    if not row or not matches_cn_archive(row[0], digest):
        return
    item = json.loads(row[1])
    record(db, linked_cn_list(url, item), int(time.time()))


def linked_cn_list(url, item):
    page = fetch(url)
    body = sanitize_article(page, url, detail_only=True)
    if (item['url'] != url or item['source'] != '国服公告' or item['title'] not in html.unescape(page)
            or body.count('<a ') != 1 or re.sub(r'<a [^>]+>|</a>', '', body) != item['bodyHtml']):
        raise ValueError('CN list edition changed: ' + url)
    return with_content(dict(item, digest=item['textDigest']), body)


def enrich_history(db, source):
    """Hydrate older snapshot rows that have left the current index."""
    candidates = db.execute('''SELECT r.url,r.seq,r.payload FROM revisions r
        JOIN (SELECT url,max(seq) seq FROM revisions GROUP BY url) s USING(url,seq)
        WHERE json_extract(r.payload,'$.bodyHtml') IS NULL''').fetchall()
    for url, seq, payload in candidates:
        item = json.loads(payload)
        label = '国服官网' if item['source'] == '国服公告' else (
            '无限服论坛' if item['product'] == 'forever' else
            '正式服 PTR 论坛' if item.get('stage') == 'ptr' else '正式服论坛')
        if source != label:
            continue
        if source == '国服官网':
            markup = sanitize_article(fetch(url), url, detail_only=True)
        else:
            match = re.fullmatch(re.escape(FORUM) + r'/t/(\d+)/(\d+)', url)
            if not match:
                continue
            topic = json.loads(fetch(url + '.json'))
            post = next((p for p in topic['post_stream']['posts']
                         if p['post_number'] == int(match[2]) and official_post(p)), None)
            if not post:
                continue
            markup = sanitize_article(post['cooked'], url, raw_forum=True)
        if markup:
            with_content(item, markup)
            db.execute('UPDATE revisions SET digest=?,payload=? WHERE url=? AND seq=?',
                       (item['digest'], json.dumps(item, ensure_ascii=False), url, seq))


def atomic(path, content):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(content, encoding='utf8')
    os.replace(tmp, path)


def snapshot_data(db, catalog):
    items = []
    translations = reviewed_catalog()
    for url, seq, payload in db.execute('SELECT r.url,r.seq,r.payload FROM revisions r JOIN (SELECT url,max(seq) seq FROM revisions GROUP BY url) s USING(url,seq)'):
        row = json.loads(payload)
        row.update(coverage_fields(url))
        if REVIEWED.get(url) != row.get('textDigest', row['digest']):
            row['summary'] = ''
            row['title'] = row.get('originalTitle', row['title'])
        if url == FORUM + '/t/2437078/1' and row['summary']:
            npc = local_name(catalog, 'retail', 71263, 'npc', 244643)
            if npc:
                row['termNote'] = f'原文涉及 Jaina。人物全名 Lady Jaina Proudmoore 在本机正式服为「{npc}」（NPC 244643，构建 71263）。'
        row['revision'] = seq
        local = reviewed_translation(translations, row)
        if local:
            row['translation'] = local
        row['history'] = [dict(time=time.strftime('%Y-%m-%d %H:%M',time.localtime(t)), title=json.loads(v)['title']) for t,v in db.execute('SELECT seen_at,payload FROM revisions WHERE url=? ORDER BY seq DESC',(url,))]
        items.append(row)
    items.sort(key=lambda x:x['date'], reverse=True)
    return dict(items=items, terms={k:dict(build=v['build'], count=len(v['names'])) for k,v in catalog.items()})


def publish_snapshot(db, catalog, out):
    snapshot = snapshot_data(db, catalog)
    template = (Path(__file__).resolve().parents[2] / 'design-plans/req225-blue-news/index.html').read_text(encoding='utf8')
    page = template.replace('/*DATA*/null',json.dumps(snapshot,ensure_ascii=False).replace('<','\\u003c'))
    # Keep exported news pages self-contained and use the site's class palette.
    icon_map = (Path(__file__).resolve().parents[2] / 'js/iconMap.js').read_text(encoding='utf8')
    page = page.replace('<script src="../../js/iconMap.js"></script>', '<script>' + icon_map + '</script>', 1)
    reader_assets = Path(__file__).resolve().parents[2] / 'design-plans/req225-blue-news'
    activity_js = (reader_assets / 'activity.js').read_text(encoding='utf8')
    activity_css = (reader_assets / 'activity.css').read_text(encoding='utf8')
    page = page.replace('<script src="activity.js"></script>', '<script>' + activity_js + '</script>', 1)
    page = page.replace('<link rel="stylesheet" href="activity.css">', '<style>' + activity_css + '</style>', 1)
    atomic(out/'官方蓝帖.html', page)
    # Keep the old offline entry usable for readers who bookmarked it.
    atomic(out/'蓝帖资讯.html', page)


def record(db, item, now):
    previous = db.execute('SELECT seq,digest,payload FROM revisions WHERE url=? ORDER BY seq DESC LIMIT 1', (item['url'],)).fetchone()
    if previous and previous[1] == item.get('textDigest') and 'bodyHtml' not in json.loads(previous[2]):
        db.execute('UPDATE revisions SET digest=?,payload=? WHERE url=? AND seq=?',
                   (item['digest'], json.dumps(item, ensure_ascii=False), item['url'], previous[0]))
        return
    if not previous or previous[1] != item['digest']:
        db.execute('INSERT INTO revisions VALUES (?,?,?,?,?)', (item['url'], previous[0]+1 if previous else 1, item['digest'], now, json.dumps(item, ensure_ascii=False)))
    else:
        # A verified correction to classification is not a new text revision.
        old = json.loads(previous[2])
        reclassified = (item.get('source') == '美服蓝帖' and item['product'] == 'forever'
                        and old.get('product') == 'retail')
        if old.get('stage') != 'ptr' and (item.get('stage') == 'ptr' or reclassified):
            db.execute('UPDATE revisions SET payload=? WHERE url=? AND seq=?',
                       (json.dumps(item, ensure_ascii=False), item['url'], previous[0]))


def run(out, game, watch, *, unattended=False):
    out.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(out / 'pilot.sqlite3')
    db.executescript('''
    CREATE TABLE IF NOT EXISTS revisions(url TEXT, seq INTEGER, digest TEXT, seen_at INTEGER, payload TEXT, PRIMARY KEY(url,seq));
    CREATE TABLE IF NOT EXISTS checks(source TEXT, checked_at INTEGER, result TEXT, retry_at INTEGER);
    ''')
    if unattended:
        import discovery
        discovery.setup(db)
        if db.execute("SELECT 1 FROM sqlite_master WHERE name='review_retry'").fetchone():
            until = db.execute("SELECT max(retry_at) FROM review_retry WHERE reason='http_429'").fetchone()[0]
            if until:
                db.execute('INSERT INTO bn_limits VALUES (1,?) ON CONFLICT(id) DO UPDATE SET until_at=max(until_at,excluded.until_at)', (until,))
    term_file = out / 'npc-zhCN.json'
    catalog = json.loads(term_file.read_text(encoding='utf8')) if term_file.exists() else {}
    try:
        catalog.update(read_names(game))
    except (OSError, ValueError) as exc:
        print('词表沿用上次导出:', exc, flush=True)
    atomic(term_file, json.dumps(catalog, ensure_ascii=False))
    first_check = db.execute('SELECT min(checked_at) FROM checks').fetchone()[0]
    end = (first_check or time.time()) + 7*86400
    while True:
        rules.clear()
        for label, collect in [('国服官网', china), ('无限服论坛', lambda: forum('forever', db)),
                               ('正式服论坛', lambda: forum('retail', db)), ('正式服 PTR 论坛', lambda: collect_ptr(db))]:
            now = int(time.time())
            retry = db.execute('SELECT max(retry_at) FROM checks WHERE source=?', (label,)).fetchone()[0]
            if unattended and label != '国服官网' and discovery.pause(db) > now:
                continue
            if retry and retry > now:
                continue
            count = 0
            status = 'ok'
            retry_at = 0
            try:
                for item in collect():
                    record(db, item, now)
                    count += 1
                enrich_history(db, label)
                if label == '国服官网':
                    recover_cn_lists(db)
            except (error.URLError, ValueError, KeyError, TimeoutError, OSError) as exc:
                if unattended and label != '国服官网' and isinstance(exc,error.HTTPError) and exc.code == 429:
                    discovery.failure(db,exc,now)
                status = str(exc)[:180]
                retry_at = now + 900
                if isinstance(exc, error.HTTPError):
                    delay = exc.headers.get('Retry-After','')
                    if delay.isdigit():
                        retry_at = max(retry_at, now + int(delay))
                    elif delay:
                        from email.utils import parsedate_to_datetime
                        retry_at = max(retry_at, int(parsedate_to_datetime(delay).timestamp()))
            db.execute('INSERT INTO checks VALUES (?,?,?,?)', (label, now, status, retry_at))
            db.commit()
            print(label, count, status, flush=True)
        publish_snapshot(db, catalog, out)
        if not watch or time.time()+300 >= end:
            break
        time.sleep(300)
    db.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True,type=Path)
    parser.add_argument('--game',type=Path,default='C:/Azeroth/World of Warcraft')
    parser.add_argument('--watch',action='store_true')
    args = parser.parse_args()
    run(args.out,args.game,args.watch)
