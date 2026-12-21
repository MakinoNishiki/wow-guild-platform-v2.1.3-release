"""Reconcile the official CN lists against public articles using GET only."""
import argparse
from collections import Counter
from datetime import date, datetime, timezone
from hashlib import sha256
import html
import json
from pathlib import Path
import re
import sqlite3

import audit_ptr
import pilot
from publish import publication_rows


def read_public():
    published, duplicates = audit_ptr.public_rows()
    rows = []
    for slug, (product, _, us) in published.items():
        if us:
            continue
        markup = audit_ptr.site_html(f'/blue-news/post/{slug}/')
        original = re.search(r'<a class="bn-source"[^>]* href="([^"]+)"', markup)
        title = re.search(r'<h1>(.*?)</h1>', markup, re.S)
        posted = re.search(r'<time datetime="(\d{4}-\d{2}-\d{2})', markup)
        if not original or not title or not posted:
            raise ValueError('incomplete public metadata ' + slug)
        url = html.unescape(original[1])
        if not url.startswith(pilot.CN + '/news/') or sha256(url.encode()).hexdigest()[:32] != slug:
            raise ValueError('unexpected public source ' + slug)
        rows.append(dict(slug=slug, url=url, product=product, title=pilot.plain(title[1]),
                         published_at=posted[1]))
    return len(published), duplicates, rows


def reconcile(known, index, preview=None):
    # The public view intentionally does not expose withdrawals or private drafts.
    # A candidate here is not an instruction to reinstate an unpublished article.
    origins, titles = {}, {}
    for row in known:
        key = pilot.cn_identity(row['url'])
        if key in origins:
            raise ValueError('duplicate public article identity ' + row['slug'])
        origins[key] = row
        titles[(row['published_at'][:10], row['title'])] = row['slug']
    plan, candidates = [], []
    for link, title, desc, stamp in index:
        date.fromisoformat(stamp)
        found = origins.get(pilot.cn_identity(link))
        line = dict(url=link, date=stamp, title=title)
        plan.append(line)
        if found:
            line.update(slug=found['slug'], product=found['product'],
                        status='published' if link == found['url'] else 'alias')
        elif (stamp, title) in titles:
            line.update(status='title_review', slug=titles[stamp, title])
        else:
            item = pilot.cn_article(link, title, desc, stamp)
            if not item:
                line['status'] = 'unclassified'
                continue
            line.update(status='candidate', product=item['product'])
            candidates.append(item)

    rows = list(publication_rows(candidates))
    if len(rows) != len(candidates):
        raise ValueError('publisher would skip a candidate')
    # Replay twice in memory. No remote write path and no service credentials.
    db = sqlite3.connect(':memory:')
    try:
        db.execute('CREATE TABLE preview(slug TEXT PRIMARY KEY, url TEXT UNIQUE, payload TEXT)')
        db.executemany('INSERT INTO preview VALUES (?,?,NULL)', [(r['slug'], r['url']) for r in known])
        inserts = []
        for _ in range(2):
            before = db.total_changes
            db.executemany('INSERT OR IGNORE INTO preview VALUES (?,?,?)',
                           [(r['slug'], r['url'], json.dumps(r, ensure_ascii=False)) for r in rows])
            inserts.append(db.total_changes - before)
        if inserts != [len(rows), 0]:
            raise ValueError('unexpected duplicate in dry run')
        for record in plan:
            if record['status'] == 'candidate':
                payload, = db.execute('SELECT payload FROM preview WHERE url=?', (record['url'],)).fetchone()
                item = json.loads(payload)
                if not pilot.plain(item['payload']['bodyHtml']):
                    raise ValueError('empty publication body')
                record.update(slug=item['slug'], digest=item['payload']['digest'])
    finally:
        db.close()
    if preview is not None:
        preview.extend(rows)
    return dict(statuses=dict(Counter(r['status'] for r in plan)), dryRunInserts=inserts, plan=plan)


def audit(since=None, preview=None):
    total, duplicates, known = read_public()
    if duplicates:
        raise ValueError('duplicate public slugs, repeat after the list stabilizes')
    index = [row for row in pilot.cn_index() if not since or date.fromisoformat(row[3]) >= since]
    return dict(checkedAt=datetime.now(timezone.utc).isoformat(), publicTotal=total,
                publicCN=len(known), **reconcile(known, index, preview))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True, help='private directory outside the repository')
    parser.add_argument('--since', type=date.fromisoformat, help='limit to recent items within the collector window')
    parser.add_argument('--preview', action='store_true', help='also export verified candidate articles for the local review site')
    args = parser.parse_args()
    if args.out.resolve().is_relative_to(Path(__file__).resolve().parents[2]):
        parser.error('choose a directory outside the repository')
    preview = [] if args.preview else None
    result = audit(args.since, preview)
    args.out.mkdir(parents=True, exist_ok=True)
    output = args.out / ('cn-' + datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ') + '.json')
    pilot.atomic(output, json.dumps(result, ensure_ascii=False, indent=2))
    if preview is not None:
        pilot.atomic(args.out / 'review.json', json.dumps(preview, ensure_ascii=False))
    print(result['statuses'], result['dryRunInserts'], output)
    if result['statuses'].get('candidate') or result['statuses'].get('title_review'):
        raise SystemExit(2)
