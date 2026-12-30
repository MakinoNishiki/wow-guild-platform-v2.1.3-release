"""BUG-171: persistent catch-up for the unattended collector, independent of the editor."""
import json
import re
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.error import HTTPError
from urllib.parse import urlencode

import pilot

DAY = 86400
CHANNELS = {171: 'community/general-discussion/171', 346: 'wow-forever/346', 352: '352', 353: '353'}
BOARDS = {171: (171,), 346: (346, 347, 348, 352), 352: (352,), 353: (353,)}
BATCH = 40


def setup(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS bn_scan(
        channel INTEGER, lane TEXT, page INTEGER DEFAULT 0, started INTEGER DEFAULT 0,
        cutoff INTEGER DEFAULT 0, completed INTEGER DEFAULT 0, retry INTEGER DEFAULT 0,
        fault TEXT DEFAULT '', PRIMARY KEY(channel,lane));
    CREATE TABLE IF NOT EXISTS bn_topics(
        id INTEGER PRIMARY KEY, board INTEGER NOT NULL, activity TEXT NOT NULL,
        scanned TEXT DEFAULT '', pending TEXT DEFAULT '[]', high INTEGER DEFAULT 0,
        turn INTEGER DEFAULT 0, deep INTEGER DEFAULT 0, retry INTEGER DEFAULT 0, fault TEXT DEFAULT '');
    CREATE TABLE IF NOT EXISTS bn_alerts(
        topic INTEGER, post INTEGER, fault TEXT, PRIMARY KEY(topic,post));
    CREATE TABLE IF NOT EXISTS bn_recheck(url TEXT PRIMARY KEY, due INTEGER, fault TEXT);
    CREATE TABLE IF NOT EXISTS bn_limits(id INTEGER PRIMARY KEY, until_at INTEGER);
    """)
    with db:
        if 'visible_ids' not in {col[1] for col in db.execute('PRAGMA table_info(bn_topics)')}:
            # A high-water mark alone cannot distinguish a newly visible older reply.
            db.execute("ALTER TABLE bn_topics ADD COLUMN visible_ids TEXT NOT NULL DEFAULT '[]'")
        for channel in CHANNELS:
            for lane in ('head', 'audit'):
                db.execute('INSERT OR IGNORE INTO bn_scan(channel,lane) VALUES (?,?)', (channel, lane))


def pause(db):
    return db.execute('SELECT coalesce(max(until_at),0) FROM bn_limits').fetchone()[0]


def failure(db, exc, now):
    retry = now + 900
    code = type(exc).__name__
    if isinstance(exc, HTTPError):
        code = 'http_' + str(exc.code)
        if exc.code == 429:
            delay = (exc.headers or {}).get('Retry-After', '')
            try:
                retry = max(retry, now + int(delay) if delay.isdigit() else int(parsedate_to_datetime(delay).timestamp()))
            except (TypeError, ValueError, OverflowError):
                pass
            db.execute('INSERT OR REPLACE INTO bn_limits VALUES (1,?)', (retry,))
    elif isinstance(exc, ValueError) and str(exc) in ('wrong_board','wrong_batch','partial_response','bad_listing'):
        code = str(exc)
    return retry, code


def page_step(db, channel, lane, now, fetch):
    page, start, cutoff, done, retry = db.execute(
        'SELECT page,started,cutoff,completed,retry FROM bn_scan WHERE channel=? AND lane=?',
        (channel, lane)).fetchone()
    if retry > now or (not start and lane == 'audit' and done > now - DAY):
        return False
    if not start:
        start = now
        window = (10 if channel == 352 else 4) * DAY
        # The head catches short bursts while a longer audit is still in progress.
        cutoff = min(now-window, done-3600) if done and lane == 'audit' else now-window
        if lane == 'head':
            cutoff = (done or now) - 3600
    path = f'{pilot.FORUM}/c/{CHANNELS[channel]}/l/latest.json?order=activity'
    listing = json.loads(fetch(path + (f'&page={page}' if page else '')))['topic_list']
    entries = listing['topics']
    if not isinstance(entries,list) or (not entries and (not page or listing.get('more_topics_url'))):
        raise ValueError('bad_listing')
    boundary = datetime.fromtimestamp(cutoff, timezone.utc).isoformat()[:19]
    more = False
    # Pins from child boards can be absent from every parent page. Keep the
    # parent pagination boundary independent of the extra pin candidates.
    extra = list(pilot.forever_child_pins(fetch)) if channel == 346 and page == 0 else []
    for row in entries + extra:
        stamp = row.get('bumped_at') or row.get('last_posted_at')
        if not stamp or type(row.get('id')) is not int or row['id'] <= 0:
            raise ValueError('bad_listing')
        if not row.get('pinned') and stamp >= boundary:
            more = True
        board = row.get('category_id')
        if board not in BOARDS[channel]:
            continue
        # A community MVP can precede a staff reply. Never trust the badge as author proof.
        hint = row.get('first_tracked_post')
        pin = row.get('pinned') and (board == 353 or 'hotfix' in (row.get('title') or '').lower()
                                     or pilot.forever_issue_pin(row) or pilot.forever_child_pin(row))
        # Also take a visible staff badge in the poster list if the tracker field disappears.
        staff = any(p.get('primary_group_name') in ('blizzard','community-manager','wow-developer','developer')
                    for p in row.get('posters') or [])
        if not pin and (stamp < boundary or (not hint and not staff and board != 353)):
            continue
        activity = json.dumps([stamp, row.get('highest_post_number'), hint], sort_keys=True)
        db.execute("""INSERT INTO bn_topics(id,board,activity) VALUES (?,?,?)
            ON CONFLICT(id) DO UPDATE SET board=excluded.board,activity=excluded.activity""",
                   (row['id'], board, activity))
    # Only a completed traversal advances the watermark. A restart resumes the exact page.
    again = listing.get('more_topics_url') and (more or all(r.get('pinned') for r in entries))
    if again and page >= 2000:
        raise ValueError('bad_listing')
    db.execute("""UPDATE bn_scan SET page=?,started=?,cutoff=?,completed=?,retry=0,fault=''
        WHERE channel=? AND lane=?""",
        (page+1 if again else 0, start if again else 0, cutoff, done if again else start, channel, lane))
    return bool(again)


def topic_step(db, row, now, fetch):
    tid, board, activity, todo, previous, deep = row
    base = f'{pilot.FORUM}/t/{tid}'
    topic = json.loads(fetch(base + '.json'))
    if topic['id'] != tid or topic.get('category_id') != board:
        raise ValueError('wrong_board')
    stream = topic['post_stream']
    ids = stream['stream']
    if not isinstance(ids, list) or not ids or not all(type(i) is int and i > 0 for i in ids):
        raise ValueError('partial_response')
    ids = list(dict.fromkeys(ids))
    visible = set(ids)
    for (pid,) in db.execute('SELECT post FROM bn_alerts WHERE topic=?',(tid,)).fetchall():
        if pid not in visible:
            db.execute('DELETE FROM bn_alerts WHERE topic=? AND post=?',(tid,pid))
    pending = list(dict.fromkeys(i for i in json.loads(todo) if i in visible))
    # Scan newest first on initial discovery, keep the unfinished middle even when bumped.
    if not pending and (not deep or deep <= now-DAY):
        pending = ids[::-1]
        deep = now
    else:
        known = set(json.loads(previous))
        # Preserve old queued IDs on migration. Recheck other visible IDs once,
        # as the previous maximum does not prove they were ever read.
        fresh = [i for i in reversed(ids) if i not in known]
        pending = list(dict.fromkeys(pending + fresh))
        if len(pending) > BATCH and known:
            # Leave at least half of a busy batch for older work.
            pending = list(dict.fromkeys(fresh[:BATCH//2] + pending))
    posts = {p['id']:p for p in stream['posts'] if p.get('topic_id') == tid}
    batch = pending[:BATCH]
    missing = [pid for pid in batch if pid not in posts]
    if missing:
        query = urlencode({'post_ids[]': missing}, doseq=True)
        extra = json.loads(fetch(base+'/posts.json?'+query))
        if extra['id'] != tid:
            raise ValueError('wrong_batch')
        for post in extra['post_stream']['posts']:
            if post.get('topic_id') != tid:
                raise ValueError('wrong_batch')
            posts[post['id']] = post
    product = 'retail' if board in (171, 353) else 'forever'
    unread = []
    for pid in batch:
        post = posts.get(pid)
        if not post:
            unread.append(pid)
            continue
        db.execute('DELETE FROM bn_alerts WHERE topic=? AND post=?', (tid,pid))
        if not pilot.official_post(post):
            continue
        item = pilot.forum_item(product, topic, post)
        if not item:
            db.execute("INSERT INTO bn_alerts VALUES (?,?,'empty_staff')", (tid,pid))
            continue
        if board == 353:
            item['stage'] = 'ptr'
        pilot.record(db, item, now)
    remaining = pending[BATCH:] + unread
    db.execute("""UPDATE bn_topics SET scanned=?,pending=?,high=?,visible_ids=?,turn=?,deep=?,retry=?,fault=? WHERE id=?""",
        (activity, json.dumps(remaining), max(ids), json.dumps(ids), now, deep,
         now+900 if unread and len(remaining)==len(unread) else 0,
         'partial_response' if unread else '', tid))


def refresh_floor(db, url, product, stage, now, fetch):
    """Check silent edits even after a topic drops out of both listing windows."""
    tid, number = map(int, url.split('/')[-2:])
    topic = json.loads(fetch(url+'.json'))
    board = 353 if stage == 'ptr' else 171 if product == 'retail' else 346
    general_forever = (board == 346 and topic.get('category_id') == 171
                       and pilot.forum_product('retail', topic) == 'forever')
    if topic.get('id') != tid or (topic.get('category_id') not in BOARDS[board] and not general_forever):
        raise ValueError('wrong_board')
    p = next((p for p in topic['post_stream']['posts'] if p.get('topic_id')==tid
              and p.get('post_number')==number), None)
    item = p and pilot.forum_item(product,topic,p)
    if not item:
        raise ValueError('partial_response')
    if board == 353:
        item['stage'] = 'ptr'
    pilot.record(db,item,now)
    db.execute("INSERT OR REPLACE INTO bn_recheck VALUES (?,?,'')", (url,now+DAY))


def sweep(db, now=None, fetch=None, budget=90, pages=3, topics=8):
    setup(db)
    now = int(time.time()) if now is None else now
    fetch = fetch or pilot.fetch
    began = time.monotonic()
    end = began + budget
    def available():
        return time.monotonic() < end and pause(db) <= now
    # Interleave boards. At most one bounded unit of work per transaction.
    for lane, count in [('head', 2), ('audit', pages)]:
        active = [c for (c,) in db.execute('SELECT channel FROM bn_scan WHERE lane=? ORDER BY completed,channel', (lane,))]
        for _ in range(count):
            for c in active.copy():
                if not available() or time.monotonic() >= began + budget*0.48:
                    break
                try:
                    with db:
                        if not page_step(db,c,lane,now,fetch):
                            active.remove(c)
                except (ValueError, KeyError, TypeError, AttributeError, OSError) as exc:
                    with db:
                        db.execute('UPDATE bn_scan SET retry=?,fault=? WHERE channel=? AND lane=?',
                                   (*failure(db,exc,now),c,lane))
                    active.remove(c)
    stale = db.execute("""SELECT r.url,json_extract(payload,'$.product'),json_extract(payload,'$.stage')
        FROM revisions r JOIN (SELECT url,max(seq) seq FROM revisions GROUP BY url) USING(url,seq)
        LEFT JOIN bn_recheck c USING(url) WHERE coalesce(c.due,0)<=? AND r.url LIKE ?
        ORDER BY coalesce(c.due,0), r.url LIMIT 3""", (now,pilot.FORUM+'/t/%')).fetchall()
    for url, product, stage in stale:
        if not available() or time.monotonic() >= began + budget*0.64:
            break
        if not re.fullmatch(re.escape(pilot.FORUM)+r'/t/[1-9]\d*/[1-9]\d*',url):
            continue
        try:
            with db:
                refresh_floor(db,url,product,stage,now,fetch)
        except (ValueError, KeyError, TypeError, AttributeError, OSError) as exc:
            with db:
                db.execute("INSERT OR REPLACE INTO bn_recheck VALUES (?,?,?)",(url,*failure(db,exc,now)))
    jobs = db.execute("""SELECT id,board,activity,pending,visible_ids,deep FROM bn_topics
        WHERE retry<=? AND (activity!=scanned OR pending!='[]' OR deep<=?)
        ORDER BY turn,id LIMIT ?""", (now,now-DAY,topics)).fetchall()
    # Use only spare slots for very long threads. Each active topic gets its
    # first turn before any second turn. Never exceed the request/time budget.
    queue = list(jobs)
    for slot in range(topics):
        if slot >= len(queue) or not available():
            break
        job = queue[slot]
        try:
            with db:
                topic_step(db,job,now,fetch)
            if len(queue) < topics:
                more = db.execute("""SELECT id,board,activity,pending,visible_ids,deep FROM bn_topics
                    WHERE id=? AND retry<=? AND fault='' AND json_array_length(pending)>=?""",
                    (job[0],now,2*BATCH if slot < len(jobs) else 1)).fetchone()
                if more:
                    queue.append(more)
        except (ValueError, KeyError, TypeError, AttributeError, OSError) as exc:
            with db:
                db.execute('UPDATE bn_topics SET retry=?,fault=?,turn=? WHERE id=?',
                           (*failure(db,exc,now),now,job[0]))
