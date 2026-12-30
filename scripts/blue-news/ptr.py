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


def unread_batch(stream, previous, refreshed=()):
    """Build a checkpoint by stable post ID, committed only after the caller consumes the batch."""
    ids = stream.get('stream')
    if not isinstance(ids, list) or not ids or not all(type(i) is int and i > 0 for i in ids):
        raise ValueError('incomplete forum post stream')
    seen = set(json.loads(previous))
    seen.update(refreshed)
    unread = [pid for pid in dict.fromkeys(ids) if pid not in seen]
    batch = unread[:POSTS_PER_TOPIC]
    if len(batch) == len(unread):
        return batch, None
    seen.update(batch)
    return batch, json.dumps(sorted(seen.intersection(ids)))


def read_batch(fetch, url, topic_id, batch, posts):
    missing = [pid for pid in batch if pid not in posts]
    if missing:
        fields = urlencode({'post_ids[]': missing}, doseq=True)
        extra = json.loads(fetch(f'{url}/posts.json?{fields}'))
        if extra['id'] != topic_id:
            raise ValueError('forum replies belong to another topic')
        posts.update((p['id'], p) for p in extra['post_stream']['posts'])
    if any(pid not in posts or posts[pid].get('topic_id') != topic_id for pid in batch):
        raise ValueError(f'incomplete forum replies for topic {topic_id}')
    return [posts[pid] for pid in batch]


def collect(db, fetch, forum_url, make_item):
    now = int(time.time())
    db.execute('''CREATE TABLE IF NOT EXISTS ptr_topics (
        id INTEGER PRIMARY KEY, activity TEXT NOT NULL DEFAULT '',
        scanned_activity TEXT, next_post INTEGER NOT NULL DEFAULT 0,
        last_turn INTEGER NOT NULL DEFAULT 0, last_scan INTEGER NOT NULL DEFAULT 0)''')
    if 'read_ids' not in {col[1] for col in db.execute('PRAGMA table_info(ptr_topics)')}:
        db.execute("ALTER TABLE ptr_topics ADD COLUMN read_ids TEXT NOT NULL DEFAULT '[]'")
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
    topics = db.execute('''SELECT id,activity,read_ids FROM ptr_topics
        WHERE (scanned_activity IS NOT activity OR next_post > 0 OR last_scan <= ?)
        AND id IN (''' + slots + ''') ORDER BY last_turn,id != ?,id''',
        (now - RESCAN_SECONDS, *selected, SEASON_SETS)).fetchall()
    for topic_id, activity, previous in topics:
        url = f'{forum_url}/t/{topic_id}'
        # Keep even a failed scheduled rescan queued if the discussion drops
        # out of the listing before the retry.
        db.execute('UPDATE ptr_topics SET scanned_activity=NULL,last_turn=? WHERE id=?', (now, topic_id))
        try:
            topic = json.loads(fetch(url + '.json'))
            if topic.get('id') != topic_id or not topic.get('category_id'):
                raise ValueError('missing or mismatched PTR topic')
        except HTTPError as exc:
            if exc.code not in (404, 410):
                raise
            topic = {}
        progress = None
        if topic.get('category_id') == CATEGORY:
            stream = topic['post_stream']
            batch, progress = unread_batch(stream, previous)
            posts = {p['id']: p for p in stream['posts']}
            for post in read_batch(fetch, url, topic_id, batch, posts):
                item = make_item('retail', topic, post)
                if item:
                    item['stage'] = 'ptr'
                    yield item
        if progress is None:
            db.execute('''UPDATE ptr_topics SET next_post=0,read_ids='[]',scanned_activity=?,
                last_scan=? WHERE id=?''', (activity, now, topic_id))
        else:
            # Preserve the existing pending flag. Never use it as an array offset.
            db.execute('UPDATE ptr_topics SET next_post=1,read_ids=? WHERE id=?', (progress, topic_id))
