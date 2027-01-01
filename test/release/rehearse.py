"""Local proof. Caddy, Node and Git are required. Never uses a production URL."""
import argparse
import concurrent.futures as futures
from collections import Counter
import http.client
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tarfile
import tempfile
import threading
import time

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / 'scripts/release'))
import handover as h


def free():
    with socket.socket() as s:
        s.bind(('127.0.0.1',0))
        return s.getsockname()[1]


def export(destination, version):
    destination.mkdir()
    tar = destination.parent / 'app.tar'
    subprocess.run(['git','archive','--format=tar','--output',tar,version],
                   cwd=REPO,check=True)
    with tarfile.open(tar) as archive:
        archive.extractall(destination,members=[i for i in archive if i.name.split('/')[0] not in
                 {'docs','.agents','.github','tasks','test','sql','addon'}],filter='data')
    tar.unlink()


def stop(proc):
    if proc and proc.poll() is None:
        proc.terminate()
        proc.wait(10)


class Lab:
    def __init__(self, tmp, binary, previous):
        self.tmp, self.caddy = tmp, binary
        self.old, self.root = tmp/'old', tmp/'current'
        export(self.old, previous)
        export(self.root, 'HEAD')
        # Overlay only runtime files from the current working tree, never .env or caches.
        for item in ('index.html','server.js','js','lib','css','auth-email/templates'):
            src = REPO/item
            if src.is_dir():
                shutil.copytree(src,self.root/item,dirs_exist_ok=True,ignore=shutil.ignore_patterns('node_modules','.env*'))
            else:
                shutil.copy2(src,self.root/item)
        self.env = {**os.environ,'WOW_BUTLER_SKIP_DOTENV':'1','WB_CN_DIRECTORY':'off',
                    'AUTH_EMAIL_MODE':'isolated','COZE_SUPABASE_URL':'http://127.0.0.1:1',
                    'WB_RESOURCE_MANAGEMENT_ENABLED':'false','XDG_CONFIG_HOME':str(tmp),
                    'XDG_DATA_HOME':str(tmp),'APPDATA':str(tmp),'LOCALAPPDATA':str(tmp)}
        self.pool = futures.ThreadPoolExecutor(10)
        self.running, self.active = {}, 'primary'
        self.ports = {k:free() for k in ('primary','bridge','public','admin')}
        self.bind = {k:'127.0.0.1:'+str(v) for k,v in self.ports.items()}
        self.orig = tmp/'Caddyfile'
        self.site = 'http://:'+str(self.ports['public'])
        self.orig.write_text('{\n admin '+self.bind['admin']+'\n auto_https off\n}\n'+self.site+
            ' {\n bind 127.0.0.1\n reverse_proxy '+self.bind['primary']+'\n}\n', encoding='utf8')
        self.orig.write_text(h.proxy_config(self.orig.read_text(),self.bind['primary'],self.bind['bridge'],
                           self.site,tmp.as_posix()),encoding='utf8')
        self.trace = tmp/'writes.log'
        self.log = (tmp/'runtime.log').open('wb')
        self.errors, self.hits, self.observers = [], Counter(), []
        self.done = threading.Event()
        self.slow = None
        self.fault = None
        self.promoted = False
        self.proof = h.sha(b'fixture')
        self.target = '1'*40

    def media(self, full):
        # Only the binding and sequencing are under test here. The real
        # media validators run against the independent local resource pack.
        return b'wrong' if self.fault == 'media' else b'fixture'

    def launch(self, side, source):
        env = {**self.env,'WB_RELEASE_BRIDGE':str(int(side=='bridge'))}
        self.running[side] = subprocess.Popen(['node',Path(__file__).with_name('origin.cjs'),source,
                str(self.ports[side]), self.trace],cwd=source,env=env,stdout=self.log,stderr=self.log)
        h.wait_for(lambda:self.read(side,'/'),10)

    def read(self, side, url):
        return h.read_url('http://'+self.bind[side],url)

    def prepare(self):
        (self.root/h.SNAP).write_bytes(h.snapshot(h.bundle(self.old),h.bundle(self.root)))

    def start(self):
        self.launch('bridge',self.root)

    def ready(self, side):
        if self.fault=='broken' and side=='bridge':
            file=self.root/'js/auth-email/view.js'
            data=file.read_bytes()
            try:
                file.unlink()
                h.verify(lambda url:self.read(side,url), self.root, side)
            finally:
                file.write_bytes(data)
        h.verify(lambda url:self.read(side,url), self.root, side)
        if self.fault=='restart' and side=='primary':
            raise RuntimeError('injected failed primary health check')

    def route(self, side):
        if self.slow is None and side=='bridge':
            def submit():
                c = http.client.HTTPConnection(self.bind['public'],timeout=8)
                c.request('POST','/slow',body=b'once')
                response = c.getresponse()
                h.check(response.status==200 and response.read()==b'saved','lost in-flight POST')
                c.close()
            self.slow = self.pool.submit(submit)
            h.wait_for(lambda:h.check(self.trace.exists(),'no write'),3)
        h.select_origin(self.tmp/h.FLAG,side)
        self.active = side

    def confirm(self, side):
        h.verify(lambda url:self.read('public',url),self.root,side,False)

    def returned(self):
        return self.active=='primary'

    def drain(self, side):
        if self.slow:
            self.slow.result(10)
        time.sleep(.3)

    def promote(self):
        # Exaggerate the restart gap so that even a slow test host samples it.
        stop(self.running['primary'])
        time.sleep(.9)
        self.launch('primary',self.root)
        self.promoted = True

    def cancel(self):
        h.check(self.active=='primary','unexpected promotion')
        self.finish()

    def finish(self):
        stop(self.running.get('bridge'))

    def observe(self, category, checks):
        while not self.done.is_set():
            for url,expected in checks:
                if self.done.is_set():
                    return
                try:
                    data,marker=self.read('public',url)
                    if expected:
                        h.check(data in expected,'unexpected bytes')
                    else:
                        h.check('rows' in json.loads(data),'invalid API')
                    # Both recent versions send primary. Retire the old
                    # identity only after the old process has been stopped.
                    if not self.promoted and marker in (None,'primary'):
                        marker='old'
                    h.check(marker in ('old','bridge','primary'),'unknown upstream')
                    self.hits[category+'-'+marker]+=1
                except Exception as error:
                    self.errors.append((url,str(error)))
                time.sleep(.02)

    def run(self):
        self.launch('primary',self.old)
        self.running['caddy'] = subprocess.Popen([self.caddy,'run','--config',self.orig],env=self.env,
                                                  cwd=self.tmp,stdout=self.log,stderr=self.log)
        h.wait_for(lambda:self.read('public','/'),10)
        old, new = h.bundle(self.old), h.bundle(self.root)
        # Baseline: the old single-container architecture is unserved on restart.
        stop(self.running['primary'])
        try:
            self.read('public','/')
            raise AssertionError('baseline unexpectedly available')
        except RuntimeError as error:
            h.check('HTTP 502 at /' == str(error),'wrong control response')
            print('Control: stopped the sole origin, reproduced HTTP 502',flush=True)
        self.launch('primary',self.old)
        h.wait_for(lambda:self.read('public','/'),5)
        self.observers = [
            self.pool.submit(self.observe,'html',[('/',[old['/'],new['/']])]),
            self.pool.submit(self.observe,'api',[('/api/updates?active=1',None)]),
            self.pool.submit(self.observe,'assets',[(u,[b]) for u,b in old.items() if u!='/']),
            self.pool.submit(self.observe,'css',[(u,[b]) for u,b in old.items() if '.css?' in u]),
        ]
        self.fault='media'
        try:
            h.release(self,False)
            raise AssertionError('bad media reached the bridge')
        except RuntimeError as error:
            h.check('resources changed' in str(error) and self.active=='primary'
                    and self.read('public','/')[0]==old['/'],'media gate failed')
            print('Changed media proof rejected while original served',flush=True)
        self.fault='broken'
        try:
            h.release(self,False)
            raise AssertionError('missing JS passed readiness')
        except FileNotFoundError:
            h.check(self.read('public','/')[0]==old['/'],'old unavailable')
            print('Candidate missing a script: rejected, original serving',flush=True)
        self.fault='restart'
        try:
            h.release(self,False)
            raise AssertionError('restart failure ignored')
        except RuntimeError as e:
            h.check('injected' in str(e),str(e))
            self.confirm('bridge')
            print('Failed primary check: verified bridge still serving',flush=True)
        self.fault=None
        h.release(self,resume=True)
        h.verify(lambda url:self.read('public',url), self.root, 'primary')
        self.done.set()
        for task in self.observers:
            task.result(10)
        h.check(self.trace.read_text().splitlines()==['accepted','done'],'POST interrupted or retried')
        print(json.dumps({'requests':sum(self.hits.values())+len(self.errors),'by_origin':dict(self.hits),
              'errors':len(self.errors),'first_errors':self.errors[:3],'current_assets':len(new)-1,
              'old_assets':len(old)-1,'long_post':1}))
        h.check(not self.errors and all(self.hits[a+'-'+b] for a in ['html','api','css','assets']
                    for b in ['old','bridge','primary']),'continuity failure')

    def close(self):
        self.done.set()
        self.pool.shutdown()
        for process in self.running.values():
            stop(process)
        self.log.close()


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--caddy',default='caddy')
    parser.add_argument('--previous',default='v3.21.4')
    args=parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='wb-bridge-') as temp:
        lab=Lab(Path(temp),args.caddy,args.previous)
        try:
            lab.run()
        except Exception:
            lab.log.flush()
            print((lab.tmp/'runtime.log').read_text(errors='replace')[-1500:])
            raise
        finally:
            lab.close()
