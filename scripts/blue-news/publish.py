"""Publish sanitized official material. Use --seed once and --collect via a timer."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
from urllib import request
from urllib.parse import urlsplit

from pilot import run, snapshot_data
from richtext import sanitize_article

ROOT = Path(__file__).resolve().parents[2]
SOURCES = {'美服蓝帖': ('us.forums.blizzard.com', r'/en/wow/t/\d+/\d+'),
           '国服公告': ('wow.blizzard.cn', r'/news/[\w/.-]+\.html')}


def publication_rows(items):
    seen = set()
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
        key = item['product'], item['source'], date[:10], ' '.join(item['title'].split())
        if key in seen:
            continue
        seen.add(key)
        payload = dict(item)
        payload['bodyHtml'] = sanitize_article(item['bodyHtml'], url)
        translated = dict(item.get('translation') or {})
        if translated:
            translated['bodyHtml'] = sanitize_article(translated['bodyHtml'], url)
            payload['translation'] = translated
        yield dict(slug=hashlib.sha256(url.encode()).hexdigest()[:32], url=url, product=item['product'],
                   source=item['source'], published_at=date, title=translated.get('title') or item['title'],
                   summary=translated.get('summary') or item.get('summary') or item.get('preview',''), payload=payload)


def publish(items, seed):
    base = os.environ.get('COZE_SUPABASE_URL') or os.environ['SUPABASE_URL']
    secret = os.environ.get('COZE_SUPABASE_SERVICE_ROLE_KEY') or os.environ['SUPABASE_SERVICE_ROLE_KEY']
    if not base.startswith('https://') and urlsplit(base).hostname not in ('127.0.0.1', 'localhost', 'supabase-kong', 'kong'):
        raise ValueError('Set a protected Supabase URL')
    rows = list(publication_rows(items))
    prefer = 'resolution=' + ('ignore-duplicates' if seed else 'merge-duplicates') + ',return=minimal'
    for start in range(0, len(rows), 50):
        req = request.Request(base.rstrip('/')+'/rest/v1/blue_news_articles?on_conflict=slug',
                              data=json.dumps(rows[start:start+50],ensure_ascii=False).encode(),
                              headers={'apikey':secret,'Authorization':'Bearer '+secret,
                                       'Content-Type':'application/json','Prefer':prefer})
        with request.urlopen(req,timeout=30): pass
    print(f'{len(rows)} official articles synchronized', flush=True)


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
    parser.add_argument('--out', type=Path)
    parser.add_argument('--seed-if-needed', action='store_true')
    args = parser.parse_args()
    if args.seed:
        data = load_seed()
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
            data = snapshot_data(db, json.loads((args.out/'npc-zhCN.json').read_text(encoding='utf8')))
    publish(data['items'],args.seed)
