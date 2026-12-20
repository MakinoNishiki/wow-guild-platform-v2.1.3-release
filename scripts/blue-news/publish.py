"""Publish sanitized official material. Use --seed once and --collect via a timer."""
import argparse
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

from pilot import atomic, coverage_fields, reviewed_floor, run, snapshot_data
from richtext import sanitize_article
from translation import TranslationQueue, complete, reviewed_translation

ROOT = Path(__file__).resolve().parents[2]
SOURCES = {'美服蓝帖': ('us.forums.blizzard.com', r'/en/wow/t/\d+/\d+'),
           '国服公告': ('wow.blizzard.cn', r'/news/[\w/.-]+\.html')}


def publication_rows(items, queue=None, held=None):
    seen = set()
    catalog = json.loads(Path(__file__).with_name('translations.zh-CN.json').read_text(encoding='utf8'))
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
                translated['bodyHtml'] = sanitize_article(translated['bodyHtml'], url)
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
    for start in range(0, len(rows), 50):
        article_store({'on_conflict':'slug'}, 'POST', rows[start:start+50], prefer)
    print(f'{len(rows)} official articles synchronized; {len(held)} awaiting Chinese editions', flush=True)
    return dict(synchronized=len(rows), held=held)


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
        if db.execute('SELECT 1 FROM revisions WHERE url=? AND digest=?', key).fetchone():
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
                last = db.execute('SELECT coalesce(max(seq),0) FROM revisions WHERE url=?', (url,)).fetchone()[0]
                db.execute('INSERT INTO revisions(url,seq,digest,seen_at,payload) VALUES (?,?,?,?,?)',
                           (url, last+1, item['digest'], now, json.dumps(item, ensure_ascii=False)))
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
        run(args.out, Path(os.environ.get('WOW_GAME_DIR','/nonexistent')), False)
        with sqlite3.connect(args.out/'pilot.sqlite3') as db:
            catalog = json.loads(Path(__file__).with_name('translations.zh-CN.json').read_text(encoding='utf8'))
            recovery = recover_reviewed(db, catalog)
            db.commit()
            data = snapshot_data(db, json.loads((args.out/'npc-zhCN.json').read_text(encoding='utf8')))
            # Never merge a stale cached payload over a post that failed its freshness check.
            blocked = {row['url'] for row in recovery['pending']}
            report = publish([row for row in data['items'] if row['url'] not in blocked],
                             False, TranslationQueue(db))
            report['reviewed'] = recovery
            report['held'].extend(recovery['pending'])
            print('Reviewed editions:', len(recovery['recovered']), 'recovered,',
                  len(recovery['pending']), 'pending', flush=True)
            report['finished'] = datetime.now(timezone.utc).isoformat()
            atomic(args.out/'publication-status.json', json.dumps(report, ensure_ascii=False, indent=2))
            if report['held']:
                raise SystemExit(2)
