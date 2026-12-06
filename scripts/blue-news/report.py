"""Summarize the pilot without counting the initial import as late discovery."""
from datetime import datetime, timezone
import argparse
import json
import math
from pathlib import Path
import sqlite3


def summarize(folder):
    db = sqlite3.connect((folder / 'pilot.sqlite3').resolve().as_uri() + '?mode=ro', uri=True)
    checks = db.execute('SELECT source,count(*),sum(result="ok"),min(checked_at),max(checked_at) FROM checks GROUP BY source').fetchall()
    result = {'sources': [], 'products': {}, 'revisions': 0, 'delaySamples': 0, 'discoveryP95Seconds': None}
    starts = {}
    for source, total, ok, start, latest in checks:
        starts[source] = start
        result['sources'].append({'source': source, 'runs': total, 'ok': ok, 'lastCheck': datetime.fromtimestamp(latest,timezone.utc).isoformat()})
    delays = []
    for seq, seen, payload in db.execute('SELECT seq,seen_at,payload FROM revisions'):
        if seq > 1:
            result['revisions'] += 1
            continue
        item = json.loads(payload)
        product = item['product']
        result['products'][product] = result['products'].get(product, 0) + 1
        if item['source'] == '国服公告' or 'T' not in item['date']:
            continue
        published = datetime.fromisoformat(item['date'].replace('Z','+00:00')).timestamp()
        if item.get('stage') == 'ptr':
            source = '正式服 PTR 论坛'
        else:
            source = '无限服论坛' if product == 'forever' else '正式服论坛'
        if starts.get(source, seen) < published <= seen:
            delays.append(seen - published)
    if delays:
        result['delaySamples'] = len(delays)
        result['discoveryP95Seconds'] = round(sorted(delays)[math.ceil(len(delays)*.95)-1])
    db.close()
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('folder', type=Path)
    print(json.dumps(summarize(parser.parse_args().folder), ensure_ascii=False, indent=2))
