"""No Docker access or deployment. Exercise orchestration, not just HTTP success."""
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts/release'))
import handover as h


class Sequence:
    def __init__(self, fail=''):
        self.steps = []
        self.active = 'primary'
        self.fail = fail

    def __getattr__(self,name):
        def step(side=''):
            key = (name+' '+side).strip()
            self.steps.append(key)
            if self.fail == key:
                raise RuntimeError(key)
            if name=='cancel':
                self.active='primary'
            if name=='route':
                self.active=side
            if name=='returned':
                return self.active=='primary'
        return step


class Rollout(unittest.TestCase):
    def test_order(self):
        site = Sequence()
        h.cutover(site)
        self.assertEqual(site.steps, ['prepare','start','ready bridge','route bridge','confirm bridge',
            'drain primary','confirm bridge','promote','ready primary','route primary','confirm primary','drain bridge','finish'])

    def test_candidate_failures_abort_before_mutating_live_files(self):
        for step in ('start','ready bridge','route bridge','confirm bridge'):
            site = Sequence(step)
            with self.assertRaises(RuntimeError):
                h.cutover(site)
            self.assertNotIn('promote',site.steps)
            self.assertEqual(site.steps[-1],'cancel')
            self.assertEqual(site.active,'primary')

    def test_handover_failures_do_not_kill_verified_bridge(self):
        for step in ('drain primary','promote','ready primary','route primary','confirm primary'):
            site = Sequence(step)
            with self.assertRaises(RuntimeError):
                h.cutover(site)
            self.assertEqual(site.active,'bridge')
            self.assertNotIn('finish',site.steps)
            site.fail = ''
            h.cutover(site,resume=True)
            self.assertEqual(site.active,'primary')
            self.assertEqual(site.steps.count('start'),1)

    def test_drain_timeout_can_resume_without_a_second_restart(self):
        site = Sequence('drain bridge')
        with self.assertRaises(RuntimeError):
            h.cutover(site)
        self.assertEqual(site.active,'primary')
        self.assertNotIn('finish',site.steps)
        site.fail = ''
        h.cutover(site,resume=True)
        self.assertEqual(site.steps.count('promote'),1)
        self.assertEqual(site.steps[-1],'finish')

    def test_route_scope_and_fail_closed(self):
        other = 'https://api.ddctl.com {\n reverse_proxy kong:8000\n}\n'
        proxy = '    reverse_proxy wow-guild-cn:5000 {\n        header_up X-Real-IP {remote_host}\n    }\n'
        site = 'https://wow.ddctl.com {\n  handle /media/* {\n    file_server\n  }\n  handle {\n'+proxy+'  }\n}\n'
        result = h.proxy_config(other+site,'wow-guild-cn:5000','wow-guild-cn-bridge:5000')
        self.assertTrue(result.startswith(other))
        self.assertEqual(result.count('header_up X-Real-IP'),2)
        self.assertIn('reverse_proxy @wb_handover wow-guild-cn-bridge:5000',result)
        self.assertIn('try_files /.wow-use-bridge',result)
        for bad in [other,site+site,site.replace(proxy,proxy*2),result]:
            with self.assertRaises(RuntimeError):
                h.proxy_config(bad,'wow-guild-cn:5000','wow-guild-cn-bridge:5000')

    def test_switch_does_not_modify_caddyfile(self):
        with tempfile.TemporaryDirectory() as directory:
            flag = Path(directory)/h.FLAG
            for side in ['bridge','bridge','primary','primary']:
                h.select_origin(flag,side)
                self.assertEqual(flag.exists(),side=='bridge')
                self.assertEqual(len(list(Path(directory).iterdir())),int(flag.exists()))

    def test_static_version_and_snapshot_scope(self):
        old = {'/':b'index','/js/app.js?v=1':b'old'}
        with self.assertRaises(RuntimeError):
            h.snapshot(old,{'/js/app.js?v=1':b'new'})
        snap=json.loads(h.snapshot(old,{'/':b'next','/js/app.js?v=2':b'new'}))
        self.assertEqual([entry['url'] for entry in snap],['/js/app.js?v=1'])
        self.assertEqual(snap[0]['hash'],h.sha(b'old'))

    def test_docker_inherits_only_expected_bindings(self):
        container = {'State':{'Running':True}, 'NetworkSettings':{'Networks':{'one':{}}},
            'Image':'local-image','Config':{'WorkingDir':'/app','Image':'node','Env':['SAMPLE=test-only'],'User':'1000'},
            'HostConfig':{'Memory':0},'Mounts':[{'Type':'bind','Destination':'/app','Source':str(h.APP),'RW':True},
                {'Type':'bind','Destination':'/media','Source':'/private/files','RW':False}]}
        args,stdin=h.bridge_args(container,container,'/staged')
        self.assertIn('127.0.0.1::5000',args)
        self.assertIn('type=bind,src=/private/files,dst=/media,readonly',args)
        self.assertIn('type=bind,src=/staged,dst=/app,readonly',args)
        self.assertNotIn('test-only',' '.join(args))
        self.assertIn(b'SAMPLE=test-only',stdin)
        proxy={'State':{'Running':True}, 'NetworkSettings':{'Networks':{'one':{},'other':{}}}}
        container['NetworkSettings']['Networks']['bridge']={}
        args,_=h.bridge_args(container,proxy,'/staged')
        self.assertEqual(args[args.index('--network')+1],'one')
        container['NetworkSettings']['Networks']['second']={}
        with self.assertRaises(RuntimeError):
            h.bridge_args(container,container,'/staged')


if __name__ == '__main__':
    unittest.main()
