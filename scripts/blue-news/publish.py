"""Publish sanitized official material. Use --seed once and --collect via a timer."""
import argparse
import discovery
import handoff
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import time
from email.utils import parsedate_to_datetime
from urllib.error import HTTPError
from urllib import parse, request
from urllib.parse import urlsplit

from pilot import CN_ARCHIVED_LISTS, linked_cn_list, matches_cn_archive
from pilot import atomic, coverage_fields, record, reviewed_floor, run, snapshot_data
from richtext import BETA_RECAP, BETA_IMAGES, REVIEWED_LINKS, reviewed_catalog, reviewed_video, same_retractions, sanitize_article
from translation import TranslationQueue, complete, reviewed_translation

ROOT = Path(__file__).resolve().parents[2]
SOURCES = {'美服蓝帖': ('us.forums.blizzard.com', r'/en/wow/t/\d+/\d+'),
           '国服公告': ('wow.blizzard.cn', r'/news/[\w/.-]+\.html')}


def publication_rows(items, queue=None, held=None):
    seen = set()
    catalog = reviewed_catalog()
    for item in items:
        host, path = SOURCES[item['source']]
        url = item['url']
        parts = urlsplit(url)
        if parts.scheme != 'https' or parts.netloc != host or not re.fullmatch(path, parts.path) or parts.query or parts.fragment:
            raise ValueError('Unrecognized official source URL')
        if item.get('product') not in ('retail', 'forever') or not item.get('bodyHtml'):
            continue
        parsed = datetime.fromisoformat(item['date'].replace('Z', '+00:00'))
        date = (parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)).isoformat()
        # Several staff replies in one forum topic share a title and a date.
        # Each canonical floor URL identifies its own article and discussion.
        key = url if item['source'] == '美服蓝帖' else (
            item['product'], item['source'], date[:10], ' '.join(item['title'].split()))
        if key in seen:
            continue
        payload = dict(item)
        payload.update(coverage_fields(url))
        payload['bodyHtml'] = sanitize_article(item['bodyHtml'], url)
        translated = {}
        if item['source'] == '美服蓝帖':
            edition = reviewed_translation(catalog, item)
            if edition:
                translated = dict(edition)
            elif queue and item.get('digest'):
                translated = queue.resolve(item) or {}
            if translated:
                timed = reviewed_video(payload['bodyHtml'], translated['bodyHtml']) if edition else None
                translated['bodyHtml'] = timed or sanitize_article(translated['bodyHtml'], url)
                # Only a reviewed timeline may add time links to the original video.
                if not same_retractions(payload['bodyHtml'], translated['bodyHtml']):
                    translated = {}
                elif url in REVIEWED_LINKS or not timed:
                    source_links = re.findall(r'<a href="([^"]+)"', payload['bodyHtml'])
                    translated_links = re.findall(r'<a href="([^"]+)"', translated['bodyHtml'])
                    if url == BETA_RECAP and any(
                            tuple(re.findall(r'<img src="([^"]+)"', body)) != BETA_IMAGES
                            for body in (payload['bodyHtml'], translated['bodyHtml'])):
                        translated = {}
                    if translated_links != source_links:
                        translated = {}
            if not complete(translated):
                print('Held for Chinese edition:', url, flush=True)
                if held is not None:
                    key = (url, item['product'], item.get('digest'))
                    held.append(dict(url=url, digest=key[2], reason=queue.pending.get(key, 'no_matching_edition')
                                     if queue is not None else 'no_matching_edition'))
                continue
            payload['translation'] = translated
        seen.add(key)
        yield dict(slug=hashlib.sha256(url.encode()).hexdigest()[:32], url=url, product=item['product'],
                   source=item['source'], published_at=date, title=translated.get('title') or item['title'],
                   summary=translated.get('summary') or item.get('summary') or item.get('preview',''), payload=payload)


def article_store(query, method='GET', value=None, prefer=''):
    base = os.environ.get('COZE_SUPABASE_URL') or os.environ['SUPABASE_URL']
    secret = os.environ.get('COZE_SUPABASE_SERVICE_ROLE_KEY') or os.environ['SUPABASE_SERVICE_ROLE_KEY']
    if not base.startswith('https://') and urlsplit(base).hostname not in ('127.0.0.1', 'localhost', 'supabase-kong', 'kong'):
        raise ValueError('Set a protected Supabase URL')
    headers = {'apikey': secret, 'Authorization': 'Bearer '+secret, 'Content-Type': 'application/json'}
    if prefer:
        headers['Prefer'] = prefer
    req = request.Request(base.rstrip('/')+'/rest/v1/blue_news_articles?'+parse.urlencode(query),
                          data=json.dumps(value, ensure_ascii=False).encode() if value is not None else None,
                          method=method, headers=headers)
    with request.urlopen(req, timeout=30) as response:
        body = response.read()
        return json.loads(body) if body else None


def publish(items, seed, queue=None):
    held = []
    rows = list(publication_rows(items, queue, held))
    prefer = 'resolution=' + ('ignore-duplicates' if seed else 'merge-duplicates') + ',return=minimal'
    # Only split deterministic row rejections. Never fan out a rate limit or network outage.
    splits = 0
    def store(batch):
        nonlocal splits
        try:
            article_store({'on_conflict':'slug'}, 'POST', batch, prefer)
            return len(batch)
        except HTTPError as exc:
            if seed or exc.code not in (400,409,422):
                raise
            if len(batch)==1:
                row = batch[0]
                held.append(dict(url=row['url'], digest=row['payload'].get('digest'),
                                 reason='rejected_'+str(exc.code)))
                return 0
            if splits >= 12:
                raise
            splits += 1
            mid = len(batch)//2
            return store(batch[:mid]) + store(batch[mid:])
    count = sum(store(rows[start:start+50]) for start in range(0,len(rows),50))
    print(f'{count} official articles synchronized; {len(held)} held', flush=True)
    return dict(synchronized=count, held=held)


def recover_reviewed(db, catalog, limit=6):
    """Fill gaps in the private collector before taking the publication snapshot."""
    db.execute('''CREATE TABLE IF NOT EXISTS review_retry (
        url TEXT, digest TEXT, retry_at INTEGER, reason TEXT, PRIMARY KEY(url,digest))''')
    now = int(time.time())
    results = dict(recovered=[], pending=[])
    # Rate limits apply to the forum, including requests for other floors.
    pause = db.execute("SELECT max(retry_at) FROM review_retry WHERE reason='http_429'").fetchone()[0] or 0
    retries = {(url, digest): (retry, reason) for url, digest, retry, reason in db.execute(
        'SELECT url,digest,retry_at,reason FROM review_retry')}
    attempts = 0
    # Try unseen editions before retrying failed ones, then take the oldest failures first.
    def priority(url):
        return retries.get((url, catalog[url]['digest']), (0, ''))[0]
    for url in sorted(reversed(catalog), key=priority):
        edition = catalog[url]
        key = (url, edition['digest'])
        # An older reviewed version may still be in the history of a newer post.
        cached = db.execute('SELECT seq,payload FROM revisions WHERE url=? AND digest=? '
                            'ORDER BY seq DESC LIMIT 1', key).fetchone()
        if cached:
            # A pre-fix general-board item may have the right text under the wrong product.
            # Only recheck the latest one, under the same source and withdrawal gates as a gap.
            if edition.get('product') != 'forever':
                continue
            old = json.loads(cached[1])
            if (old.get('product') != 'retail' or old.get('stage') == 'ptr'
                    or db.execute('SELECT 1 FROM revisions WHERE url=? AND seq>?', (url, cached[0])).fetchone()):
                continue
        failed = retries.get(key)
        if failed and failed[0] > now:
            reason = failed[1]
        elif pause > now or attempts >= limit:
            reason = 'forum_backoff' if pause > now else 'next_round'
        else:
            attempts += 1
            retry = now + 900
            try:
                if not complete(edition.get('translation')):
                    raise ValueError('incomplete_translation')
                item = reviewed_floor(url, edition)
                slug = hashlib.sha256(url.encode()).hexdigest()[:32]
                # A rebuilt SQLite cache is not proof that the public article is absent.
                remote = article_store({'slug':'eq.'+slug, 'select':'url,product,published,payload->>digest'})
                if not isinstance(remote, list):
                    raise ValueError('invalid_public_response')
                if remote:
                    old, = remote
                    if old['published'] is not True:
                        raise ValueError('withdrawn')
                    if old['url'] != url or old['product'] != item['product']:
                        raise ValueError('public_identity_mismatch')
                    if old.get('digest') != item['digest'] and old.get('digest') not in edition.get('previousTranslations', {}):
                        raise ValueError('unknown_public_revision')
                record(db, item, now)
                db.execute('DELETE FROM review_retry WHERE url=?', (url,))
                results['recovered'].append(dict(url=url, digest=item['digest']))
                continue
            except HTTPError as exc:
                reason = 'http_' + str(exc.code)
                if exc.code == 429:
                    delay = exc.headers.get('Retry-After', '') if exc.headers else ''
                    try:
                        until = now + int(delay) if delay.isdigit() else int(parsedate_to_datetime(delay).timestamp())
                        retry = max(retry, until)
                    except (TypeError, ValueError, OverflowError):
                        pass
                    pause = retry
            except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
                reason = str(exc) if type(exc) is ValueError and re.fullmatch('[a-z_]+', str(exc)) else type(exc).__name__
            db.execute('INSERT OR REPLACE INTO review_retry VALUES (?,?,?,?)', (*key, retry, reason))
        results['pending'].append(dict(url=url, digest=key[1], reason=reason))
    return results


def backfill():
    # The publisher can run concurrently. Only update the exact still-untranslated revision.
    where = {'source':'eq.美服蓝帖', 'published':'is.true', 'payload->translation':'is.null'}
    cursor = ''
    updated = held = 0
    while True:
        query = dict(where, select='slug,payload', order='slug.asc', limit='50')
        if cursor:
            query['slug'] = 'gt.'+cursor
        batch = article_store(query)
        if not batch:
            break
        for current in batch:
            item = current['payload']
            row = next(publication_rows([item]), None)
            if not row:
                held += 1
                continue
            match = dict(where, slug='eq.'+current['slug'], select='slug')
            match['payload->>digest'] = 'eq.'+item['digest']
            result = article_store(match, 'PATCH', {k:row[k] for k in ('title','summary','payload')},
                                   'return=representation')
            updated += len(result)
        cursor = batch[-1]['slug']
    print(f'Backfill: {updated} Chinese editions updated, {held} awaiting translation', flush=True)


def load_seed():
    seed = (ROOT/'design-plans/req226-portal/news-snapshot.js').read_text(encoding='utf8')
    prefix = 'const blueNewsSnapshot = '
    if not seed.startswith(prefix): raise ValueError('Unrecognized snapshot')
    return json.loads(seed[len(prefix):].strip().rstrip(';'))


def recover_cn_seed(db):
    """A published seed can predate the local collector. Never insert an absent public post."""
    missing = {hashlib.sha256(url.encode()).hexdigest()[:32]:url for url in CN_ARCHIVED_LISTS
               if not db.execute('SELECT 1 FROM revisions WHERE url=? LIMIT 1', (url,)).fetchone()}
    if not missing:
        return
    rows = article_store({'slug':'in.(' + ','.join(missing) + ')', 'published':'is.true',
                          'source':'eq.国服公告', 'select':'slug,url,product,source,published,payload'})
    problem = None
    for row in rows:
        url = missing.pop(row.get('slug'), None)
        item = row.get('payload') or {}
        if (not url or row.get('published') is not True or row.get('source') != '国服公告'
                or row.get('url') != url or item.get('url') != url or item.get('source') != row['source']
                or row.get('product') != item.get('product') or item.get('revision',1) != 1
                or not matches_cn_archive(item.get('digest'), CN_ARCHIVED_LISTS[url])
                or hashlib.sha256((item['textDigest'] + item['bodyHtml']).encode()).hexdigest() != item['digest']):
            continue
        try:
            updated = linked_cn_list(url, item)
        except (ValueError, HTTPError) as exc:
            if isinstance(exc, HTTPError) and exc.code not in (404, 410):
                raise
            problem = problem or exc
            continue
        now = int(time.time())
        record(db, item, now)
        record(db, updated, now)
    if problem:
        raise problem


def collect_and_publish(db, out, catalog, relay=None):
    # The existing private state is also the queue. Discovery must commit before a
    # publication or network outage, and an audit failure cannot block other sources.
    discovery.setup(db)
    degraded = False
    try:
        discovery.sweep(db)
    except Exception as exc:
        db.rollback()
        degraded = True
        print('Discovery failed:', type(exc).__name__, flush=True)
    report = dict(synchronized=0, held=[])
    failed = True
    try:
        limit = 0 if discovery.pause(db) > time.time() else 6
        try:
            # Forum-only recovery must not contact the news store before CN intake.
            if db.execute("SELECT 1 FROM revisions WHERE url LIKE 'https://wow.blizzard.cn/news/%' LIMIT 1").fetchone():
                recover_cn_seed(db)
        except (OSError, ValueError, KeyError, TypeError) as exc:
            degraded = True
            print('CN seed recovery pending:', type(exc).__name__, flush=True)
        recovery = recover_reviewed(db, catalog, limit=limit)
        db.commit()
        data = snapshot_data(db, json.loads((out/'npc-zhCN.json').read_text(encoding='utf8')))
        blocked = {row['url'] for row in recovery['pending']}
        # Old translations are historical evidence, not approval to revert the public edition.
        for item in data['items']:
            entry = catalog.get(item['url'])
            if (entry and entry['digest'] != item['digest']
                    and item['digest'] in entry.get('previousTranslations', {})):
                blocked.add(item['url'])
                recovery['pending'].append(dict(url=item['url'],digest=item['digest'],reason='historical_revision'))
        queue = TranslationQueue(db)
        queue.ask = None  # Automatic collection has no independent translation API budget.
        report = publish([row for row in data['items'] if row['url'] not in blocked], False, queue)
        report['reviewed'] = recovery
        report['held'].extend(recovery['pending'])
        failed = any(str(x.get('reason')).startswith('rejected_') for x in report['held'])
    finally:
        report['finished'] = datetime.now(timezone.utc).isoformat()
        status = handoff.summary(db, int(time.time()), report['held'], failed or degraded)
        report['discovery'] = status
        if relay:
            try:
                relay(status)
                report['relay'] = 'ok'
            except (OSError, ValueError) as exc:
                report['relay'] = type(exc).__name__
                print('Editor report pending:', type(exc).__name__, flush=True)
        atomic(out/'publication-status.json', json.dumps(report, ensure_ascii=False, indent=2))
    print('Blue news:', report['synchronized'], 'synchronized,', status['held'], 'held,',
          status['errors'], 'source errors,', status['remaining'], 'topics queued', flush=True)
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--seed', action='store_true')
    group.add_argument('--collect', action='store_true')
    group.add_argument('--backfill', action='store_true', help='Apply matching Chinese editions to previously published English posts')
    parser.add_argument('--out', type=Path)
    parser.add_argument('--seed-if-needed', action='store_true')
    args = parser.parse_args()
    if args.backfill:
        backfill()
    elif args.seed:
        publish(load_seed()['items'], True)
    else:
        if not args.out: parser.error('--collect requires a persistent private --out directory')
        if args.seed_if_needed:
            args.out.mkdir(parents=True, exist_ok=True)
            marker = args.out/'first-publication.ok'
            if not marker.is_file():
                publish(load_seed()['items'], True)
                marker.touch()
        run(args.out, Path(os.environ.get('WOW_GAME_DIR','/nonexistent')), False, unattended=True)
        with sqlite3.connect(args.out/'pilot.sqlite3') as db:
            catalog = reviewed_catalog()
            relay = handoff.send if args.out in (Path('/var/lib/wow-butler-blue-news'), Path('/var/lib/wow-butler/blue-news')) else None
            report = collect_and_publish(db, args.out, catalog, relay)
            if report['held'] or report['discovery']['failed'] or report.get('relay','ok') != 'ok':
                raise SystemExit(2)
