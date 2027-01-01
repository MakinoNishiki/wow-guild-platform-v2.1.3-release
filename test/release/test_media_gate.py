"""No Docker daemon or production filesystem needed."""
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts/release'))
import handover as h

SHA='e'*40
class MediaGate(unittest.TestCase):
    def test_old_and_bad_protocols_fail_before_a_deploy(self):
        self.assertEqual(h.request('WB_AUDIT_V2 '+SHA+'\n'),(True,SHA,''))
        self.assertEqual(h.request('WB_DEPLOY_V2 '+SHA+' '+'0'*64+'\n'),(False,SHA,'0'*64))
        for value in [SHA, 'WB_DEPLOY_V2 '+SHA, 'WB_AUDIT_V2 '+SHA+' -x', 'WB_AUDIT_V2 '+SHA+'\nfoo']:
            with self.assertRaises(RuntimeError):
                h.request(value)
    def test_digest_binding_and_missing_items(self):
        s={'count':1,'total':1,'rows':[{'path':'/collection/x'}]}
        valid=b'WB_RECEIPT='+json.dumps(s).encode()
        self.assertEqual(h.receipt(valid,1,False),s)
        for value in [b'',valid+b'\n'+valid,valid.replace(b'"count": 1',b'"count": 2')]:
            with self.assertRaises(RuntimeError):h.receipt(value,1,False)
        with self.assertRaises(RuntimeError):h.receipt(valid,36812,True)
    def test_isolation(self):
        with patch.object(h,'container_id',return_value=None), patch.object(h,'run',return_value=b'ok') as run:
            h.run_media(Path('/tmp/verified'),'sha256:'+'a'*64,'backend','172.20.2.8','collection',True)
            args=run.call_args.args
            for x in ['--read-only','--cap-drop','ALL','--full','--split','--all-effects','--media-only',
                      '65534:65534','wow.ddctl.com:172.20.2.8','--memory','--cpus']:
                self.assertIn(x,args)
            self.assertNotIn('--env-file',args)
            self.assertNotIn('host',args)
            self.assertNotIn(str(h.APP),' '.join(map(str,args)))
    def test_preflight_stops_before_switch_and_postflight_stops_receipt(self):
        from unittest.mock import Mock
        for mode in ['initial','retry','recovered']:
            host=Mock(target=SHA,proof=h.sha(b'proof'))
            if mode=='retry':
                host.media.side_effect=RuntimeError('full verifier unavailable')
            else:
                host.media.return_value=b'changed'
            with patch.object(h,'cutover') as cut, self.assertRaises(RuntimeError):
                h.release(host,mode=='recovered')
            cut.assert_not_called()
        host=Mock(target=SHA,proof=h.sha(b'proof'))
        host.media.side_effect=[b'proof',b'changed']
        with patch.object(h,'cutover') as cut,patch('builtins.print') as out,self.assertRaises(RuntimeError):
            h.release(host,False)
        cut.assert_called_once()
        self.assertFalse(any('WB_DEPLOYED' in str(c) for c in out.call_args_list))
    def test_private_media_bundle_and_digest(self):
        from tempfile import TemporaryDirectory
        from unittest.mock import Mock
        network={'backend':{'IPAddress':'172.18.0.7'}}
        app={'NetworkSettings':{'Networks':network},'Image':'sha256:'+'2'*64}
        calls=[]
        def sample(root,image,net,ip,name,deep=False):
            self.assertEqual(len([f for f in root.rglob('*') if f.is_file()]),5)
            self.assertEqual((image,net,ip),(app['Image'],'backend','172.18.0.7'))
            calls.append((name,deep))
            n=36812 if deep else h.FAMILIES[name]
            rows=[] if deep else [{'path':'/'+name+'/'+str(i)} for i in range(n)]
            return b'WB_RECEIPT='+json.dumps(dict(count=n,total=n,rows=rows)).encode()
        with TemporaryDirectory() as tmp, patch.object(h,'STATE',Path(tmp)), \
                patch.object(h,'run',return_value=json.dumps([app,app])), \
                patch.object(h,'run_media',side_effect=sample), \
                patch.object(h,'git',return_value=b'code') as git, \
                patch.object(Path,'read_text',return_value='MemAvailable: 1966080 kB'), \
                patch('builtins.print'):
            first=h.media_check(SHA,False)
            self.assertEqual(first,h.media_check(SHA,True))
            self.assertEqual(len(json.loads(first)),177)
            self.assertEqual(calls,[('collection',False),('trading-post',False),('loot',False),
                                    ('collection',True),('collection',False),('trading-post',False),('loot',False)])
            self.assertTrue(all(a.args[0]=='show' and a.args[1].startswith(SHA+':') for a in git.call_args_list))
            self.assertEqual(list(Path(tmp).iterdir()),[])
if __name__=='__main__':unittest.main()
