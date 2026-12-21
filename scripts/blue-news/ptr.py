"""Incremental traversal of the official Eclipse PTR Discourse category."""
import json
import time
from urllib.error import HTTPError
from urllib.parse import urlencode


CATEGORY = 353
SEASON_SETS = 2437755
RECENT_TOPICS = 8
POSTS_PER_TOPIC = 40
RESCAN_SECONDS = 86400


def watched_topics(fetch, forum_url):
    # Pinned threads lead the anonymous listing, even when their activity is old.
    topics = {}
    seen_ids = set()
    page = 0
    while True:
        url = f'{forum_url}/c/{CATEGORY}/l/latest.json?order=activity'
        if page:
            url += f'&page={page}'
        data = json.loads(fetch(url))['topic_list']
        page_ids = {topic['id'] for topic in data['topics']}
        for topic in data['topics']:
            if topic.get('category_id') == CATEGORY:
                topics[topic['id']] = topic
        if sum(not topic.get('pinned') for topic in topics.values()) >= RECENT_TOPICS or not data.get('more_topics_url'):
            break
        if not page_ids - seen_ids:
            raise ValueError('PTR category pagination made no progress')
        seen_ids.update(page_ids)
        page += 1
    def activity(topic):
        return (topic.get('bumped_at') or topic.get('last_posted_at') or topic.get('created_at') or '', topic['id'])
    ranked = sorted(topics.values(), key=activity, reverse=True)
    recent = [t for t in ranked if not t.get('pinned')][:RECENT_TOPICS]
    return recent + [t for t in ranked if t.get('pinned')]


def collect(db, fetch, forum_url, make_item):
    now = int(time.time())
    db.execute('''CREATE TABLE IF NOT EXISTS ptr_topics (
        id INTEGER PRIMARY KEY, activity TEXT NOT NULL DEFAULT '',
        scanned_activity TEXT, next_post INTEGER NOT NULL DEFAULT 0,
        last_turn INTEGER NOT NULL DEFAULT 0, last_scan INTEGER NOT NULL DEFAULT 0)''')
    selected = {SEASON_SETS}
    db.execute('INSERT OR IGNORE INTO ptr_topics(id) VALUES (?)', (SEASON_SETS,))
    for topic in watched_topics(fetch, forum_url):
        selected.add(topic['id'])
        activity = json.dumps([topic.get('bumped_at') or topic.get('last_posted_at'), topic.get('highest_post_number')])
        db.execute('''INSERT INTO ptr_topics(id,activity) VALUES (?,?)
            ON CONFLICT(id) DO UPDATE SET activity=excluded.activity''', (topic['id'], activity))

    # Include active and pinned discussions plus one older unfinished topic per run.
    pending = db.execute('''SELECT id FROM ptr_topics WHERE scanned_activity IS NOT activity OR next_post > 0
        ORDER BY last_turn,id''')
    older = next((topic_id for (topic_id,) in pending if topic_id not in selected), None)
    if older is not None:
        selected.add(older)
    slots = ','.join('?' for _ in selected)
    topics = db.execute('''SELECT id,activity,next_post FROM ptr_topics
        WHERE (scanned_activity IS NOT activity OR last_scan <= ?)
        AND id IN (''' + slots + ''') ORDER BY last_turn,id != ?,id''',
        (now - RESCAN_SECONDS, *selected, SEASON_SETS)).fetchall()
    for topic_id, activity, start in topics:
        url = f'{forum_url}/t/{topic_id}'
        try:
            topic = json.loads(fetch(url + '.json'))
        except HTTPError as exc:
            if exc.code not in (404, 410):
                raise
            topic = {}
        stop = 0
        count = 0
        if topic.get('category_id') == CATEGORY and topic.get('id') == topic_id:
            stream = topic['post_stream']
            post_ids = stream['stream']
            count = len(post_ids)
            stop = min(start + POSTS_PER_TOPIC, count)
            batch = post_ids[start:stop]
            posts = {p['id']: p for p in stream['posts']}
            missing = [pid for pid in batch if pid not in posts]
            if missing:
                fields = urlencode({'post_ids[]': missing}, doseq=True)
                extra = json.loads(fetch(f'{url}/posts.json?{fields}'))
                if extra['id'] != topic_id:
                    raise ValueError('PTR reply batch belongs to a different topic')
                posts.update((p['id'], p) for p in extra['post_stream']['posts'])
            for post_id in batch:
                post = posts.get(post_id)
                if not post or post.get('topic_id') != topic_id:
                    raise ValueError(f'incomplete PTR replies for topic {topic_id}')
                item = make_item('retail', topic, post)
                if item:
                    item['stage'] = 'ptr'
                    yield item
        if stop >= count:
            db.execute('''UPDATE ptr_topics SET next_post=0,scanned_activity=?,
                last_scan=?,last_turn=? WHERE id=?''', (activity, now, now, topic_id))
        else:
            db.execute('UPDATE ptr_topics SET next_post=?,last_turn=? WHERE id=?',
                       (stop, now, topic_id))
