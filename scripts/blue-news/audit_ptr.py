"""Compare public PTR staff floors with the published site without writing to either."""
import argparse
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
import html
import json
from pathlib import Path
import re
import sqlite3
from urllib.parse import urlencode
from urllib.request import urlopen

import pilot


SITE = 'https://wow.ddctl.com'
CATEGORY = 353


def source_topics():
    topics = {}
    page = 0
    while True:
        query = urlencode(dict(order='activity', page=page))
        data = json.loads(pilot.fetch(f'{pilot.FORUM}/c/{CATEGORY}/l/latest.json?{query}'))['topic_list']
        before = len(topics)
        for row in data['topics']:
            if row['category_id'] == CATEGORY:
                topics[row['id']] = row
        if sum(not t.get('pinned') for t in topics.values()) >= 8 or not data.get('more_topics_url'):
            break
        if before == len(topics):
            raise ValueError('Incomplete official category listing')
        page += 1
    ranked = sorted(topics.values(), key=lambda t: (
        t.get('bumped_at') or t.get('last_posted_at') or t['created_at'], t['id']), reverse=True)
    recent = [(t, True) for t in ranked if not t.get('pinned')][:8]
    return recent + [(t, False) for t in ranked if t.get('pinned')]


def scan_topic(topic, recent):
    topic_id = topic['id']
    url = f'{pilot.FORUM}/t/{topic_id}'
    data = json.loads(pilot.fetch(url + '.json'))
    if data['id'] != topic_id or data['category_id'] != CATEGORY:
        raise ValueError(f'Unexpected topic at {url}')
    stream = data['post_stream']
    visible_ids = set(stream['stream'])
    posts = {p['id']: p for p in stream['posts']}
    missing = sorted(visible_ids - posts.keys())
    for offset in range(0, len(missing), 40):
        query = urlencode({'post_ids[]': missing[offset:offset+40]}, doseq=True)
        extra = json.loads(pilot.fetch(f'{url}/posts.json?{query}'))
        if extra['id'] != topic_id:
            raise ValueError(f'Unexpected replies at {url}')
        posts.update((p['id'], p) for p in extra['post_stream']['posts'])
    unread = visible_ids - posts.keys()
    staff = []
    for pid in sorted(visible_ids - unread):
        post = posts[pid]
        if post['topic_id'] != topic_id:
            raise ValueError(f'Unexpected floor at {url}')
        # Compare against the forum's staff flag independently of our group allowlist.
        if (post.get('staff') is not True or post.get('hidden') or post.get('deleted_at')
                or post['post_type'] not in (1, 2)):
            continue
        if not pilot.plain(post['cooked']) and '<img' not in post['cooked']:
            continue
        original = f"{url}/{post['post_number']}"
        expected = pilot.sanitize_article(post['cooked'], original)
        staff.append(dict(number=post['post_number'], author=post['username'], group=post.get('primary_group_name'),
                          source=original, created=post['created_at'], textHash=text_hash(expected),
                          updated=post.get('updated_at'), sourceHash=sha256(post['cooked'].encode()).hexdigest()))
    return dict(id=topic_id, title=data['title'], recent=recent, pinned=bool(topic.get('pinned')),
                floors=len(visible_ids), unreadIds=sorted(unread), staff=staff)


def site_html(path):
    with urlopen(SITE + path, timeout=20) as response:
        return response.read().decode()


def text_hash(markup):
    return sha256(pilot.plain(markup).encode()).hexdigest()


def has_chinese_edition(markup):
    title = re.search(r'<h1>(.*?)</h1>', markup, re.S)
    body = re.search(r'<div class="bn-text">(.*?)<details class="bn-original">', markup, re.S)
    return all(part and re.search(r'[\u3400-\u9fff]', pilot.plain(part[1])) for part in (title, body))


def finish_report(result):
    counts = Counter(p['status'] for t in result['topics'] for p in t['staff'])
    result['unreadFloors'] = sum(len(t['unreadIds']) for t in result['topics'])
    result['sourceComplete'] = bool(result['topics']) and result['unreadFloors'] == 0
    result['statuses'] = dict(counts)
    result['complete'] = (result['sourceComplete'] and not result['publicDuplicates']
                          and bool(counts) and set(counts) == {'published'})
    return result


def public_rows():
    rows = {}
    occurrences = Counter()
    page = 1
    while True:
        markup = site_html(f'/blue-news/?page={page}')
        if 'class="bn-filters"' not in markup:
            raise ValueError('Unrecognized public list')
        cards = re.findall(r'<article data-item="([a-f0-9]{32})" data-product="([^"]+)">(.*?)</article>', markup, re.S)
        if not cards and '当前筛选下还没有已发布蓝帖' not in markup:
            raise ValueError('Missing public cards')
        previous = len(rows)
        for slug, product, card in cards:
            occurrences[slug] += 1
            rows[slug] = (product, 'bn-edition ptr' in card, '美服蓝帖' in card)
        if '>下一页</a>' not in markup:
            break
        if len(rows) == previous:
            raise ValueError('Public pagination made no progress')
        page += 1
    return rows, [slug for slug, count in occurrences.items() if count > 1]


def audit(collected_db=None):
    start = datetime.now(timezone.utc).isoformat()
    topics = [scan_topic(t, recent) for t, recent in source_topics()]
    published, duplicates = public_rows()
    local = {}
    if collected_db:
        with sqlite3.connect(collected_db.resolve().as_uri() + '?mode=ro', uri=True) as db:
            local = dict(db.execute('SELECT url,min(seen_at) FROM revisions GROUP BY url'))
    for topic in topics:
        for post in topic['staff']:
            if collected_db:
                post['localFirstSeen'] = local.get(post['source'])
            slug = sha256(post['source'].encode()).hexdigest()[:32]
            if slug not in published:
                post['status'] = 'not_public'
                continue
            page = f'/blue-news/post/{slug}/'
            markup = site_html(page)
            original = re.search(r'<a class="bn-source"[^>]* href="([^"]+)"', markup)
            english = re.search(r'<details class="bn-original">.*?<div lang="en">(.*?)</div></details>', markup, re.S)
            post['page'] = SITE + page
            if not original or html.unescape(original[1]) != post['source']:
                post['status'] = 'source_mismatch'
            elif published[slug] != ('retail', True, True):
                post['status'] = 'classification_mismatch'
            elif not english or text_hash(english[1]) != post['textHash']:
                post['status'] = 'original_needs_review'
            elif not has_chinese_edition(markup):
                post['status'] = 'chinese_edition_missing'
            else:
                post['status'] = 'published'
    return dict(started=start, finished=datetime.now(timezone.utc).isoformat(), topics=topics,
                publicDuplicates=duplicates, publicArticles=len(published))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True, type=Path, help='Private directory for dated observations')
    parser.add_argument('--collected-db', type=Path, help='Optional read-only local shadow pilot.sqlite3')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    path = args.out / (stamp + '.json')
    try:
        result = audit(args.collected_db)
    except (OSError, ValueError, KeyError, sqlite3.Error) as exc:
        failure = dict(finished=datetime.now(timezone.utc).isoformat(), complete=False, error=str(exc))
        pilot.atomic(path, json.dumps(failure, ensure_ascii=False, indent=2))
        raise
    finish_report(result)
    pilot.atomic(path, json.dumps(result, indent=2, ensure_ascii=False))
    print(path, 'topics', len(result['topics']), 'statuses', result['statuses'], 'unread', result['unreadFloors'], flush=True)
    raise SystemExit(0 if result['complete'] else 2)
