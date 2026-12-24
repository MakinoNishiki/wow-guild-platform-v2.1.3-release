"""Deliver minimal private references, never source text, to the on-device editor."""
import hashlib
import hmac
import json
import os
import re
from urllib import request

from discovery import DAY, pause
from translation import NoRedirect

URL = 'https://wow.ddctl.com/api/blue-news/editor-snapshot'
PREFIX = b'wowbutler:blue-news:report:v1\n'


def summary(db, now, held, failed=False):
    # Latest source per official floor. SQLite remains authoritative across web restarts.
    urls = {r['url'] for r in held}
    tasks = []
    for url, digest, first, product, stage in db.execute("""
        SELECT url,digest,seen_at,json_extract(payload,'$.product'),json_extract(payload,'$.stage')
        FROM revisions JOIN (SELECT url,max(seq) seq FROM revisions GROUP BY url) USING(url,seq)
        ORDER BY seen_at,url"""):
        if url not in urls:
            continue
        match = re.fullmatch(r'https://us\.forums\.blizzard\.com/en/wow/t/([1-9]\d*)/([1-9]\d*)', url)
        if match and product in ('retail','forever') and re.fullmatch('[a-f0-9]{64}', digest):
            tasks.append([*map(int,match.groups()),'ptr' if stage == 'ptr' else product,digest,first])
    checks = db.execute("""SELECT count(*) FROM checks c WHERE result!='ok'
        AND rowid=(SELECT max(rowid) FROM checks WHERE source=c.source)""").fetchone()[0]
    boards = list(db.execute("""SELECT channel, lane, page, completed, cast(fault!='' AS INTEGER)
        FROM bn_scan ORDER BY channel,lane"""))
    errors = sum(b[-1] for b in boards) + checks + db.execute(
        "SELECT count(*) FROM bn_topics WHERE fault!=''").fetchone()[0]
    errors += db.execute("SELECT count(*) FROM bn_recheck WHERE fault!=''").fetchone()[0]
    # Same count as before. Give the editor the first outstanding topic IDs,
    # unread batch sizes and last attempts so a long scan is distinguishable
    # from a stalled queue. Do not relay player IDs, posts or arbitrary text.
    pending = list(db.execute('''SELECT id,board,json_array_length(pending),turn FROM bn_topics
        WHERE pending!='[]' OR activity!=scanned OR deep<=? ORDER BY turn,id''',(now-DAY,)))
    return dict(at=now, boards=boards, errors=errors, remaining=len(pending),
                pendingTopics=[list(row) for row in pending[:100]],
                unsupported=db.execute('SELECT count(*) FROM bn_alerts').fetchone()[0],
                blockedUntil=pause(db), failed=int(failed), held=len(urls), tasks=tasks[:3000])


def send(status):
    key = os.environ.get('COZE_SUPABASE_SERVICE_ROLE_KEY') or os.environ.get('SUPABASE_SERVICE_ROLE_KEY')
    if not key:
        raise ValueError('server_signing_key_unavailable')
    body = json.dumps(status, separators=(',',':')).encode()
    mac = hmac.new(key.encode(), PREFIX+body, hashlib.sha256).hexdigest()
    req = request.Request(URL, data=body, headers={'Content-Type':'application/json','X-WB-Report':mac})
    with request.build_opener(NoRedirect()).open(req, timeout=12) as response:
        if response.status != 204:
            raise ValueError('report_not_acknowledged')
