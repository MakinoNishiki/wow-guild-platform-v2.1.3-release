"""Durably spool signed editor snapshots on logon/resume. Only a chat run merges its private ledger."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
import uuid


def read(f):
    return json.loads(f.read_text('utf-8-sig'))


def atomic(f, value):
    temp = f.with_suffix('.'+uuid.uuid4().hex+'.tmp')
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
    os.replace(temp, f)


def download(port=0):
    bundled = Path.home()/'.cache/codex-runtimes/codex-primary-runtime/dependencies/native/powershell/pwsh.exe'
    cmd = [str(bundled) if bundled.is_file() else shutil.which('pwsh.exe') or 'pwsh.exe','-NoProfile','-NonInteractive','-File',str(Path(__file__).with_name('read-editor.ps1'))]
    if port:
        cmd.extend(['-TestPort', str(port)])
    p = subprocess.run(cmd, capture_output=True, timeout=28)
    if p.returncode:
        hint = re.search(rb'\b(403|404|503)\b', p.stderr)
        raise OSError('editor_snapshot_'+(hint[1].decode() if hint else 'unavailable'))
    return json.loads(p.stdout)


def check(report, now):
    if type(report['at']) != int or report['at'] > now+90 or not isinstance(report['tasks'], list):
        raise ValueError('invalid_snapshot')
    for t,n,kind,digest,first in report['tasks']:
        if (any(type(i)!=int or i<=0 for i in (t,n,first)) or kind not in ('retail','forever','ptr')
                or not re.fullmatch('[a-f0-9]{64}',digest)):
            raise ValueError('invalid_floor')
    issues = [key for key in ['errors','unsupported','failed'] if report[key]]
    if report['at'] < now-1800:
        issues.append('stale')
    if report['held'] > len(report['tasks']):
        issues.append('incomplete')
    if report['blockedUntil']>now:
        issues.append('backoff')
    if any((done and done < now-(2*86400 if lane=='audit' else 3600)) for _,lane,_,done,_ in report['boards']):
        issues.append('overdue')
    return issues


def merge(root, inbox, catalog):
    ledger = root/'待办.json'
    original = ledger.read_bytes()
    todo = json.loads(original.decode('utf-8-sig'))
    queue = todo['pendingPublications']
    progress = {x['url']:x for x in read(root/'进度索引.json')}
    files = sorted(inbox.glob('batch-*.json'))
    added = 0
    for f in files:
        snapshot = read(f)
        check(snapshot, int(time.time()))
        for tid,n,kind,digest,first in snapshot['tasks']:
            u = f'https://us.forums.blizzard.com/en/wow/t/{tid}/{n}'
            product = 'forever' if kind=='forever' else 'retail'
            stage = 'ptr' if kind=='ptr' else 'standard'
            prev = progress.get(u, {})
            edition = catalog.get(u,{})
            if (prev.get('digest')==digest==edition.get('digest') and prev.get('product')==product
                    and prev.get('stage','standard')==stage
                    and prev.get('translationHash')==hashlib.sha256(json.dumps(edition.get('translation'),ensure_ascii=False,sort_keys=True).encode()).hexdigest()
                    and prev.get('status')=='已正式发布并逐篇回读'):
                continue
            if any(x['url']==u and x.get('product')==product and x.get('digest')==digest for x in queue):
                continue
            queue.append(dict(url=u, product=product, stage=stage, digest=digest,
                firstSeen=datetime.fromtimestamp(first,timezone.utc).isoformat(),
                sourceFile=f.relative_to(root).as_posix(),status='服务器发现，待复读',
                nextStep='按官方楼层复读并核实分类。对照最新远端和回执，旧修订不覆盖现行版本。'))
            added += 1
    if ledger.read_bytes()!=original:
        raise RuntimeError('ledger_changed')
    if added:
        atomic(ledger,todo)
    # Rename only after write-through. Crash/replay deduplicates on the same floor and revision.
    for f in files:
        os.replace(f, inbox/('seen-'+f.name))
    return added


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('--catalog',type=Path)
    parser.add_argument('--wake',action='store_true')
    args = parser.parse_args()
    inbox = args.root/'服务器收件箱'
    inbox.mkdir(exist_ok=True)
    error = None
    for delay in ([0,20,70,180] if args.wake else [0,4]):
        time.sleep(delay)
        try:
            snapshot = download()
            issues = check(snapshot,int(time.time()))
            if snapshot['tasks']:
                batch = inbox/f"batch-{snapshot['at']}.json"
                if not (inbox/('seen-'+batch.name)).exists():
                    atomic(batch, snapshot)
            atomic(inbox/'最近快照.json', snapshot)
            error = None
            if 'stale' not in issues:
                break
        except (OSError, ValueError, KeyError, TypeError, subprocess.TimeoutExpired) as exc:
            error = type(exc).__name__ if not isinstance(exc,OSError) else str(exc)[:80]
            issues = ['unavailable']
    count = merge(args.root,inbox,read(args.catalog)) if args.catalog else 0
    result = dict(at=int(time.time()),issues=issues,error=error,added=count)
    atomic(inbox/('唤醒接收.json' if args.wake else '接收结果.json'),result)
    print(json.dumps(result))
    return 2 if issues else 0


if __name__=='__main__':
    sys.exit(main())
