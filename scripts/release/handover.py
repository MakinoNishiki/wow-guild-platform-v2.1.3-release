#!/usr/bin/python3 -I
"""BUG-199. Installed (not imported from the live checkout) as the restricted
production deploy command. Rehearsal exercises the same cutover() and checks."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import http.client

SITE = 'wow.ddctl.com'
MAIN = 'wow-guild-cn'
BRIDGE = MAIN + '-bridge'
PROXY = 'supabase-caddy'
APP = Path('/opt/wow-guild-platform')
CONFIG = Path('/opt/supabase/volumes/proxy/caddy/Caddyfile')
STATE = Path('/var/lib/wow-handover')
SNAP = '.wb-previous.json'


def check(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write_atomic(path, data, mode=0o600):
    fd, name = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as target:
            target.write(data)
            if path.exists():
                st = path.stat()
                if hasattr(os, 'chown'):
                    os.fchown(fd, st.st_uid, st.st_gid)
                mode = st.st_mode & 0o777
            os.chmod(name, mode)
            target.flush()
            os.fsync(fd)
        os.replace(name, path)
    finally:
        Path(name).unlink(missing_ok=True)


FLAG = '.wow-use-bridge'
GATE = CONFIG.with_name(FLAG)


def proxy_config(text, source, dest, site='https://' + SITE, directory='/etc/caddy'):
    # A single literal upstream in this vhost only. Reject ambiguous layouts.
    hosts = list(re.finditer(r'(?ms)^' + re.escape(site) + r'[ \t]*\{\n(.*?)^\}', text))
    check(len(hosts) == 1, 'unexpected Caddy site')
    host = hosts[0]
    pattern = r'(?m)^([ \t]*)reverse_proxy[ \t]+' + re.escape(source) + r'[ \t]*(\{[ \t]*)?$'
    matches = list(re.finditer(pattern, host[1]))
    check(len(matches) == 1 and dest not in host[1] and '@wb_handover' not in host[1],
          'unexpected Caddy upstream')
    match = matches[0]
    end = match.end()
    if match[2]:
        close = re.search(r'(?m)^' + re.escape(match[1]) + r'\}[ \t]*$', host[1][end:])
        check(close, 'unexpected proxy block')
        end += close.end()
    block = host[1][match.start():end]
    gate = ('    @wb_handover file {\n        root "' + directory + '"\n'
            '        try_files /' + FLAG + '\n    }\n')
    # Same proxy headers/transports for both origins. No request parameter
    # or HTTP header selects the slot. The gateway is NOT reloaded per release.
    alternate = block.replace('reverse_proxy', 'reverse_proxy @wb_handover', 1).replace(source, dest, 1)
    return text[:host.start(1)] + gate + host[1][:match.start()] + alternate + '\n' + host[1][match.start():] + text[host.end(1):]


def select_origin(flag, side):
    if side == 'bridge':
        write_atomic(flag, b'1\n', 0o644)
    else:
        check(side == 'primary', 'unknown slot')
        flag.unlink(missing_ok=True)


def read_url(base, path):
    check(re.fullmatch(r'http://127\.0\.0\.1:\d+', base), 'only loopback origins')
    client = http.client.HTTPConnection(base[7:], timeout=8)
    try:
        client.request('GET',path,headers={'X-WB-Check': 'handover', 'Host': SITE})
        with client.getresponse() as resp:
            check(resp.status == 200, 'HTTP ' + str(resp.status) + ' at ' + path)
            return resp.read(), resp.headers.get('X-WB-Serving')
    finally:
        client.close()


def bundle(root):
    result = {'/': (root / 'index.html').read_bytes()}
    urls = re.findall(r'''(?:href|src)=["']([^"'\s]+\?v=[\w.-]+)["']''', result['/'].decode())
    for item in urls:
        url = '/' + item.lstrip('/')
        check(re.fullmatch(r'/(?:[\w-]+/)*[\w.-]+\.(?:js|css)\?v=[\w.-]+', url), 'invalid asset URL')
        relative = url[1:].split('?')[0].replace('loot-appearance/', 'design-plans/loot-refresh/')
        result[url] = (root / relative).read_bytes()
    check(len(result) > 2 and any(k.startswith('/js/app.js?v=') for k in result), 'missing app')
    return result


def snapshot(previous, current):
    for url in (previous.keys() & current.keys()) - {'/'}:
        check(previous[url] == current[url], 'changed bytes at same URL ' + url)
    return json.dumps([{'url': u, 'hash': sha(data), 'content': base64.b64encode(data).decode()}
                       for u, data in previous.items() if u not in current]).encode()


def verify(read, root, side, full=True):
    files = bundle(root)
    html, served = read('/')
    check(served == side and html == files['/'], 'wrong release or upstream')
    if full:
        for url, content in files.items():
            if url != '/':
                check(read(url)[0] == content, 'asset mismatch ' + url)
        for entry in json.loads((root / SNAP).read_bytes()):
            check(sha(read(entry['url'])[0]) == entry['hash'], 'old asset mismatch ' + entry['url'])
        mail = json.loads((root / 'auth-email/manifest.json').read_bytes())
        for entry in mail['templates']:
            data, _ = read('/auth-email/' + mail['version'] + '/' + entry['file'])
            check(sha(data) == entry['sha256'], 'mail mismatch')
    else:
        key = next(url for url in files if url.startswith('/js/app.js?v='))
        check(read(key)[0] == files[key], 'wrong script')
    check(json.loads(read('/api/auth-email-config')[0]).get('enabled') is True, 'email auth disabled')
    check(isinstance(json.loads(read('/api/updates?active=1')[0])['rows'], list), 'updates API')
    cards = json.loads(read('/api/portal/home')[0])['modules']
    check(isinstance(cards, list) and 2 <= len(cards) <= 8, 'home API')


def wait_for(probe, seconds):
    until = time.monotonic() + seconds
    while True:
        try:
            return probe()
        except (OSError, RuntimeError, ValueError, KeyError, http.client.HTTPException, subprocess.TimeoutExpired):
            if time.monotonic() >= until:
                raise
            time.sleep(.35)


def cutover(host, resume=False):
    """Never mutate the mounted checkout until the public proxy has moved.
    Before the critical section restore the old origin on failure. Thereafter
    keep the verified bridge online until the primary is safe to serve."""
    if not resume:
        if host.prepare() is False:
            return
        try:
            host.start()
            host.ready('bridge')
            host.route('bridge')
            host.confirm('bridge')
        except BaseException:
            host.cancel()
            raise
    elif host.returned():
        host.confirm('primary')
        host.drain('bridge')
        host.finish()
        return
    # After the new route is confirmed, never go back to a stale checkout.
    if resume:
        host.confirm('bridge')
    host.drain('primary')
    host.confirm('bridge')
    host.promote()
    host.ready('primary')
    try:
        host.route('primary')
        host.confirm('primary')
    except BaseException:
        host.route('bridge')
        host.confirm('bridge')
        raise
    host.drain('bridge')
    host.finish()


def run(*args, data=None, timeout=60, output=subprocess.PIPE):
    # Never forward docker inspect, environment, Caddy configuration or full
    # subprocess errors to Actions. Failure messages name only the executable.
    p = subprocess.run(list(args), input=data, stdout=output, stderr=subprocess.PIPE,
                       umask=0o022 if args[0] == 'git' and 'merge' in args else -1,
                       timeout=timeout, stdin=subprocess.DEVNULL if data is None else None)
    check(not p.returncode, str(args[0]) + ' failed (' + str(p.returncode) + ')')
    return p.stdout


def git(*args, **kw):
    return run('git', '-C', APP, *args, **kw)


def bridge_args(info, proxy, root):
    networks = set(info['NetworkSettings']['Networks']) & set(proxy['NetworkSettings']['Networks'])
    # The original container can also have Docker's default bridge. Only attach
    # the temporary instance to the single application network shared with Caddy.
    extra = set(info['NetworkSettings']['Networks']) - networks
    check(len(networks) == 1 and not networks.intersection({'bridge','host','none'})
          and extra <= {'bridge'}, 'check Docker network')
    check(info['State']['Running'] and proxy['State']['Running'], 'inactive production container')
    cfg = info['Config']
    check(cfg['WorkingDir'] == '/app' and cfg['Image'], 'unknown Node runtime')
    args = ['docker', 'run', '-d', '--name', BRIDGE, '--label', 'wb.handover=1',
            '--network', next(iter(networks)), '--restart', 'unless-stopped',
            '--publish', '127.0.0.1::5000', '--workdir', '/app', '--env-file', '/dev/stdin',
            '--env', 'WB_RELEASE_BRIDGE=1', '--env', 'DEPLOY_RUN_PORT=5000',
            '--env', 'DEPLOY_RUN_HOST=0.0.0.0']
    if cfg['User']:
        args.extend(['--user', cfg['User']])
    if info['HostConfig']['Memory']:
        args.extend(['--memory', str(info['HostConfig']['Memory'])])
    mounted = set()
    for mount in info['Mounts']:
        dest, src = mount['Destination'], mount['Source']
        check(mount['Type'] == 'bind' and dest not in mounted and ',' not in src + dest, 'check bind mounts')
        check(not dest.startswith('/app/') or dest == '/app/.env', 'check nested app mount')
        readonly = not mount['RW'] or dest == '/app/.env'
        if dest == '/app':
            check(Path(src) == APP, 'unexpected checkout')
            src, readonly = str(root), True
        args.extend(['--mount', 'type=bind,src=' + src + ',dst=' + dest + (',readonly' if readonly else '')])
        mounted.add(dest)
    check('/app' in mounted, 'checkout not mounted')
    if '/app/.env' not in mounted and (APP / '.env').is_file():
        check(not (APP / '.env').is_symlink(), 'check environment path')
        args.extend(['--mount', 'type=bind,src=' + str(APP / '.env') + ',dst=/app/.env,readonly'])
    check(all('\n' not in v and '\r' not in v for v in cfg['Env']), 'multiline container variable')
    return args + ['--entrypoint', 'node', info['Image'], 'server.js'], ('\n'.join(cfg['Env']) + '\n').encode()


def origin(path):
    raw = run('curl', '-fsS', '--max-time', '10', '--noproxy', '*', '--resolve', SITE + ':443:127.0.0.1',
              '-H', 'X-WB-Check: handover', '-D', '-', 'https://' + SITE + path)
    header, sep, body = raw.partition(b'\r\n\r\n')
    check(sep and b' 200' in header.splitlines()[0], 'unexpected public status')
    slot = re.search(br'(?im)^x-wb-serving:\s*(\w+)', header)
    return body, slot[1].decode() if slot else None


def container_id(name):
    return run('docker', 'ps', '-aq', '--no-trunc', '--filter', 'name=^/' + name + '$').strip()


def caddy(action, path):
    # Same Caddy entrypoint conventions as scripts/resources/enable-version.py.
    shell = ('PROXY_AUTH_PASSWORD="$(caddy hash-password --plaintext "$PROXY_AUTH_PASSWORD")"; '
             'export PROXY_AUTH_PASSWORD; caddy "$1" --config "$2" --adapter caddyfile')
    run('docker', 'exec', PROXY, '/bin/sh', '-ec', shell, 'handover', action, '/etc/caddy/' + path.name)


def request(line):
    # Older installed hosts must reject this input before they can switch.
    m = re.fullmatch(r'WB_AUDIT_V2 ([0-9a-f]{40})\n?', line)
    if m:
        return True, m[1], ''
    m = re.fullmatch(r'WB_DEPLOY_V2 ([0-9a-f]{40}) ([0-9a-f]{64})\n?', line)
    check(m, 'expected approved release v2 input')
    return False, m[1], m[2]


FAMILIES = {'collection': 143, 'trading-post': 14, 'loot': 20}


def receipt(output, expected, full):
    lines = [s[11:] for s in output.splitlines() if s.startswith(b'WB_RECEIPT=')]
    check(len(lines) == 1 and len(lines[0]) < 192*1024, 'media proof missing or malformed')
    data = json.loads(lines[0])
    check(data['count'] == expected and data['total'] > 0
          and len(data['rows']) == (0 if full else expected), 'media scope changed')
    return data


def run_media(root, image, network, ip, family, full=False):
    # No host network, checkout, runtime env, SSH credentials or Docker socket.
    # Use the existing Node image, HTTPS hostname & TLS validation on the LAN.
    import secrets
    name = 'wb-audit-' + secrets.token_hex(8)
    args = ['docker','run','--rm','--name',name,'--read-only','--user','65534:65534',
            '--cap-drop','ALL','--security-opt','no-new-privileges','--pids-limit','64',
            '--memory','768m','--memory-swap','768m','--cpus','0.75','--blkio-weight','100',
            '--network',network,'--add-host',SITE+':'+ip,
            '--mount','type=bind,src='+str(root)+',dst=/verify,readonly',
            '--workdir','/verify','--env','WB_CAPTURE_MEDIA=1','--entrypoint','node',image,
            '--max-old-space-size=512','--require','./scripts/release/media.cjs',
            'scripts/verify-'+family+'-public.cjs','--media-only']
    if family == 'collection':
        args += ['--all-effects','--split']
        if full:
            args.append('--full')
    if family == 'trading-post':
        args.append('--expanded')
    try:
        return run(*args, timeout=900 if full else 150)
    except (subprocess.TimeoutExpired, RuntimeError):
        if container_id(name):
            run('docker','rm','-f',name)
        raise RuntimeError('isolated '+family+' resource check failed') from None


def media_check(target, full=False):
    import ipaddress
    info, proxy = json.loads(run('docker','inspect',MAIN,PROXY))
    an, pn = [i['NetworkSettings']['Networks'] for i in (info,proxy)]
    shared = set(an).intersection(pn)
    check(len(shared)==1 and not shared.intersection({'bridge','host','none'}),'review verifier network')
    network = next(iter(shared))
    ip = ipaddress.IPv4Address(pn[network]['IPAddress'])
    check(ip.is_private and not ip.is_loopback and not ip.is_unspecified,'gateway address is not private')
    check(re.fullmatch('sha256:[0-9a-f]{64}',info['Image']),'unrecognized verifier image')
    mem = re.search(r'MemAvailable:\s+(\d+)', Path('/proc/meminfo').read_text())
    check(mem and int(mem[1])>=1152*1024,'insufficient memory for isolated resource checks')
    paths = ['scripts/verify-'+k+'-public.cjs' for k in FAMILIES]
    paths += ['scripts/release/media.cjs','design-plans/req228-collection/quick-illusions.cjs']
    records = []
    with tempfile.TemporaryDirectory(dir=STATE) as tmp:
        root = Path(tmp)
        # Only fixed regular files from the approved SHA. 0700 STATE above
        # protects this directory on the host even with an unprivileged reader.
        root.chmod(0o755)
        for filename in paths:
            dest = root/filename
            dest.parent.mkdir(mode=0o755,parents=True,exist_ok=True)
            for directory in dest.relative_to(root).parents:
                (root/directory).chmod(0o755)
            dest.write_bytes(git('show',target+':'+filename))
            dest.chmod(0o644)
        def verify_one(name, deep=False):
            output = run_media(root,info['Image'],network,str(ip),name,deep)
            proof = receipt(output,36812 if deep else FAMILIES[name],deep)
            print('Gateway verified',name,proof['count'],'reads,',proof['total'],'decoded bytes',flush=True)
            return proof['rows']
        if full:
            verify_one('collection',True)
        for name in FAMILIES:
            records.extend(verify_one(name))
    check(len({r['path'] for r in records})==sum(FAMILIES.values()),'duplicated media proof')
    return json.dumps(sorted(records,key=lambda r:r['path']),sort_keys=True,separators=(',',':')).encode('ascii')


def release(host, resume):
    # Repeat before any routing change, including re-runs of the same SHA.
    check(sha(host.media(True))==host.proof,'resources changed after public preflight')
    cutover(host,resume)
    final = host.media(False)
    check(sha(final)==host.proof,'resources changed during handover')
    print('WB_MEDIA='+final.decode('ascii'))
    print('WB_DEPLOYED='+host.target,flush=True)


class DockerHost:
    root = STATE / 'candidate'
    record = STATE / 'cutover.json'

    def __init__(self, target, resume):
        self.target = target
        self.routing = False
        self.proof = ''
        if resume:
            saved = json.loads(self.record.read_bytes())
            self.old, self.target = saved['old'], saved['target']
            self.proof = saved['proof']
            check(re.fullmatch('[0-9a-f]{64}',self.proof),'missing media preflight')
            check(re.fullmatch('[a-f0-9]{40}', self.target) and not self.root.is_symlink(), 'invalid recovery state')
            if not self.root.exists() and not GATE.exists() and not container_id(BRIDGE):
                check(git('rev-parse','HEAD').decode().strip() in (self.old,self.target)
                      and origin('/')[0] == (APP / 'index.html').read_bytes(), 'verify completed cleanup')
                self.record.unlink()
                print('Cleared completed handover. Retry the approved workflow.')
                sys.exit(0)
            self.main = (STATE / 'Caddyfile.before').read_bytes()
            check(CONFIG.read_bytes() == self.main, 'check Caddy before recovery')
            if not GATE.exists() and git('rev-parse','HEAD').decode().strip() == self.old:
                # Interrupted before publishing the new slot. No new application files are live.
                check(read_url('http://127.0.0.1:5100','/')[0] == (APP / 'index.html').read_bytes()
                      and origin('/')[0] == (APP / 'index.html').read_bytes()
                      and origin('/')[1] != 'bridge','verify original before cleanup')
                if container_id(BRIDGE) and self.owned() and run('docker','inspect','-f','{{.State.Running}}',BRIDGE).strip() == b'true':
                    self.drain('bridge')
                self.finish()
                print('Original confirmed. Retry the approved workflow.')
                sys.exit(0)
            if GATE.exists():
                check(self.owned(), 'check bridge before recovery')

    def returned(self):
        return not GATE.exists()

    def owned(self):
        return run('docker', 'inspect', '-f', '{{index .Config.Labels "wb.handover"}}', BRIDGE).strip() == b'1'

    def clean(self):
        check(not git('status', '--porcelain', '-uno'), 'tracked changes, stop')
        check(not git('ls-files', '.env', SNAP), 'private data tracked')
        check(not (APP / SNAP).is_symlink(), 'unsafe snapshot path')

    def preflight(self, install=False):
        check(not self.record.exists() and not self.root.exists() and not container_id(BRIDGE),
              'pending handover, check state first')
        check(not CONFIG.is_symlink() and not APP.is_symlink(), 'unexpected mount')
        self.clean()
        self.old = git('rev-parse', 'HEAD').decode().strip()
        self.main = CONFIG.read_bytes()
        check(not GATE.exists() and not GATE.is_symlink(), 'pending bridge, check recovery')
        if not install:
            check(b'reverse_proxy @wb_handover' in self.main and FLAG.encode() in self.main, 'gate not installed')
        info, proxy = json.loads(run('docker', 'inspect', MAIN, PROXY))
        self.args, self.env = bridge_args(info, proxy, self.root)
        check((APP / 'index.html').read_bytes() == origin('/')[0] == read_url('http://127.0.0.1:5100','/')[0],
              'active site differs from checkout')
        check(any(m['Destination'] == '/etc/caddy' and Path(m['Source']) == CONFIG.parent
                  for m in proxy['Mounts']), 'Caddy config directory is not bound')
        check(shutil.disk_usage(STATE).free > 1024**3, 'disk headroom')
        mem = re.search(r'MemAvailable:\s+(\d+)', Path('/proc/meminfo').read_text())
        check(mem and int(mem[1]) >= 512 * 1024, 'memory headroom')
        caddy('validate', CONFIG)

    def media(self, full=False):
        return media_check(self.target,full)

    def resolve(self):
        self.preflight()
        git('fetch', 'origin', 'master', timeout=180)
        head = git('rev-parse', 'FETCH_HEAD').decode().strip()
        check(head == self.target, 'queued commit differs from master, skip stale rollout')
        git('merge-base', '--is-ancestor', self.old, head)
        check(not git('ls-tree', head, '--', SNAP, '.env'), 'private files in target')
        check(not re.search(rb'(?m)^(120000|160000) ', git('ls-tree', '-r', head)), 'review links/submodules')
        return head

    def prepare(self):
        head = self.resolve()
        if self.old == head:
            verify(origin,APP,'primary',False)
            return False
        # No checkout, hooks, build scripts or running process sees partial new files.
        with tempfile.TemporaryDirectory(dir=STATE) as tmp:
            folder = Path(tmp) / 'app'
            folder.mkdir(mode=0o755)
            os.chmod(folder, 0o755)
            with tempfile.TemporaryFile(dir=STATE) as archive:
                git('archive', '--format=tar', head, output=archive, timeout=120)
                archive.seek(0)
                unpack = subprocess.run(['tar','-xf','-', '--no-same-owner', '--same-permissions','-C',folder],
                                        stdin=archive, stderr=subprocess.PIPE, timeout=120)
                check(unpack.returncode == 0, 'extract failed')
            check((folder / 'lib/releaseBridge.cjs').is_file(), 'target lacks bridge support')
            before, after = bundle(APP), bundle(folder)
            previous = snapshot(before, after)
            if before.keys() == after.keys() and (APP / SNAP).exists():
                previous = (APP / SNAP).read_bytes()
            # Docker cannot create a missing nested mount point on read-only /app.
            if any('dst=/app/.env,' in arg for arg in self.args):
                (folder / '.env').touch(mode=0o600, exist_ok=False)
            write_atomic(folder / SNAP, previous, 0o644)
            write_atomic(STATE / 'Caddyfile.before', self.main)
            folder.rename(self.root)
        write_atomic(self.record, json.dumps({'old': self.old, 'target': head, 'proof': self.proof}).encode())

    def start(self):
        run(*self.args, data=self.env, timeout=90)

    def ready(self, side):
        endpoint = '127.0.0.1:5100'
        if side == 'bridge':
            endpoint = run('docker','port', BRIDGE,'5000/tcp').decode().strip()
            check(re.fullmatch(r'127\.0\.0\.1:\d+', endpoint), 'bridge port must be private')
        read = lambda path: read_url('http://' + endpoint, path)
        wait_for(lambda: verify(read, self.root, side, False), 45)
        verify(read, self.root, side)
        # A loopback port does not prove Docker DNS or proxy-to-origin access.
        raw = run('docker','exec',PROXY,'curl','--noproxy','*','-fsS','--max-time','8',
                  '-H','Host: ' + SITE,'-H','X-WB-Check: handover','-D','-',
                  'http://' + (BRIDGE if side == 'bridge' else MAIN) + ':5000/')
        headers, _, page = raw.partition(b'\r\n\r\n')
        marker = re.search(br'(?im)^x-wb-serving:\s*(\w+)', headers)
        check(marker and marker[1].decode() == side and page == (self.root/'index.html').read_bytes(),
              'gateway cannot reach expected instance')
        print(side, 'ready, homepage, versioned assets, templates and APIs verified', flush=True)

    def install_gate(self):
        self.preflight(install=True)
        updated = proxy_config(self.main.decode(), MAIN + ':5000', BRIDGE + ':5000').encode()
        backup = STATE / ('Caddyfile.pre-install-' + str(time.time_ns()))
        candidate = CONFIG.with_name('.wb-check')
        try:
            write_atomic(candidate,updated,0o644)
            caddy('validate',candidate)
        finally:
            candidate.unlink(missing_ok=True)
        check(CONFIG.read_bytes() == self.main, 'Caddy changed')
        write_atomic(backup,self.main)
        write_atomic(CONFIG,updated)
        try:
            caddy('reload',CONFIG)
            wait_for(lambda:check(origin('/')[0] == (APP/'index.html').read_bytes(),
                                  'origin changed unexpectedly'),15)
        except BaseException:
            check(CONFIG.read_bytes() == updated, 'Caddy changed during installation')
            write_atomic(CONFIG,self.main)
            caddy('reload',CONFIG)
            raise

    def route(self, side):
        check(CONFIG.read_bytes() == self.main, 'Caddy changed, leave both running')
        self.routing = True
        select_origin(GATE,side)

    def confirm(self, side):
        wait_for(lambda: verify(origin, self.root, side, False), 4)
        print('Origin now serves', side, flush=True)

    def drain(self, side):
        # Require two quiet observations. A slow upload never gets killed on timeout.
        name = MAIN if side == 'primary' else BRIDGE
        script = r"""const fs=require('fs');
        const rows=['tcp','tcp6'].flatMap(f=>{
          const p='/proc/net/'+f;
          return fs.existsSync(p)?fs.readFileSync(p,'utf8').trim().split('\n').slice(1):[];
        }).map(x=>x.trim().split(/\s+/)).filter(x=>x[1].endsWith(':1388'));
        if(!rows.some(x=>x[3]==='0A'))process.exit(1);
        console.log(rows.some(x=>['01','03','08'].includes(x[3]))?'busy':'idle')"""
        def idle():
            check(run('docker','exec',name,'node','-e',script).strip() == b'idle','still draining ' + name)
        wait_for(idle, 90)
        time.sleep(.5)
        wait_for(idle, 90)

    def promote(self):
        self.clean()
        check(CONFIG.read_bytes() == self.main and GATE.exists() and self.owned(), 'bridge no longer selected')
        rev = git('rev-parse', 'HEAD').decode().strip()
        check(rev in (self.old,self.target), 'primary changed')
        if rev != self.target:
            git('merge', '--ff-only', self.target, timeout=120)
        write_atomic(APP / SNAP, (self.root / SNAP).read_bytes(), 0o644)
        run('docker','restart',MAIN,timeout=90)

    def cancel(self):
        if self.routing:
            check(git('rev-parse','HEAD').decode().strip() == self.old and
                  read_url('http://127.0.0.1:5100','/')[0] == (APP / 'index.html').read_bytes(),
                  'original unavailable, keep both')
            self.route('primary')
            check(origin('/')[0] == (APP / 'index.html').read_bytes() and origin('/')[1] != 'bridge',
                  'old origin not confirmed; preserve both')
            self.drain('bridge')
        self.finish()

    def finish(self):
        check(CONFIG.read_bytes() == self.main and not GATE.exists(), 'keep bridge for recovery')
        if container_id(BRIDGE):
            check(self.owned(), 'unknown container')
            run('docker','stop',BRIDGE)
            run('docker','rm',BRIDGE)
        if self.root.exists():
            shutil.rmtree(self.root)
        self.record.unlink()
        print('Temporary instance retired', flush=True)


def main():
    opts = argparse.ArgumentParser()
    action = opts.add_mutually_exclusive_group()
    action.add_argument('--install-gate', action='store_true', help='one-time local installation, never via CI')
    action.add_argument('--deploy', action='store_true', help='requires the reviewed commit SHA on stdin')
    action.add_argument('--resume', action='store_true', help='local operator only, verified bridge still active')
    args = opts.parse_args()
    import fcntl
    check(os.geteuid() == 0,'installed root command required')
    os.umask(0o077)
    STATE.mkdir(mode=0o700, exist_ok=True)
    check(not STATE.is_symlink() and STATE.stat().st_uid == 0 and STATE.stat().st_mode & 0o077 == 0,
          'private state directory required')
    with (STATE / 'lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX | fcntl.LOCK_NB)
        audit,sha1,proof = request(sys.stdin.readline(128)) if args.deploy else (False,'','')
        host = DockerHost(sha1, args.resume)
        if args.install_gate:
            host.install_gate()
        elif args.deploy or args.resume:
            with observe_transfer():
                if not args.resume:
                    host.resolve()
                    host.proof = proof
                if audit:
                    rows = host.media(False)
                    print('WB_MEDIA='+rows.decode('ascii'))
                    print('WB_AUDITED='+sha1,flush=True)
                else:
                    release(host,args.resume)
        else:
            host.preflight()
            print('Preflight only, live checkout and routing unchanged')


def observe_transfer():
    # Optional diagnostics are installed separately, never loaded from APP.
    import contextlib
    import importlib.util
    source=Path('/usr/local/libexec/wow-egress.py')
    try:
        check(not source.is_symlink() and source.stat().st_uid==0 and
              not source.stat().st_mode & 0o022,'untrusted observer')
        spec=importlib.util.spec_from_file_location('wb_egress',source)
        module=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        samples=STATE/'samples'
        samples.mkdir(mode=0o700,exist_ok=True)
        check(not samples.is_symlink() and samples.stat().st_uid==0 and
              not samples.stat().st_mode & 0o077,'untrusted samples path')
        for old in sorted(samples.glob('rates-*.jsonl'))[:-29]:
            if re.fullmatch(r'rates-[0-9]+\.jsonl',old.name) and not old.is_symlink():
                old.unlink()
        return module.observe(samples/('rates-'+str(time.time_ns())+'.jsonl'),PROXY)
    except Exception:
        print('Optional egress diagnostics not available',file=sys.stderr)
        return contextlib.nullcontext()


if __name__ == '__main__':
    main()
