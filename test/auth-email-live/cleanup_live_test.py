"""本轮实际邮件清理范围的合成验证，不访问Docker、真实密钥或用户资料。"""
from contextlib import nullcontext,redirect_stdout
import importlib.util
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('req226_live_cleanup',ROOT/'scripts/auth-email-live/cleanup_live.py')
c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)

class LiveCleanupTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='req226-live-cleanup-test-');self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name).resolve()

    def state(self):
        folder=self.root/c.STATE;folder.mkdir();(folder/'compose.json').write_text('synthetic configuration, not JSON')
        images={'auth':c.AUTH_ID,'db':c.IMAGES['postgres:17.6-alpine'],'node':c.IMAGES['node:22.16.0-alpine']}
        value={'project':c.STATES[c.STATE],'cohost':c.HOST,'context':'default','root':str(self.root/c.MAIN),
               'images':images,'images_before':[c.AUTH_ID],'compose_sha256':c.digest(folder/'compose.json')}
        (folder/'state.json').write_text(json.dumps(value))
        report={'authorizationBudget':7,'status':'stopped_no_retry','mail':[{}, {}, {}],'projectCleanup':'completed','existingContainerIdentityStateUnchanged':True}
        (folder/'evidence.json').write_text(json.dumps(report))
        return folder

    def public(self):
        value={'scope':'req226-public-only','originalLimit':7,'priorSpent':3,'additionalLimit':1,'plannedCumulative':4,
               'runLabel':c.PUBLIC_RUN,'status':'accepted','provider':'resend','messageId':c.MESSAGE_ID,'cleanup':'completed',
               'existingContainerIdentityStateUnchanged':True,'providerDelivered':'pending_manual','humanInboxAndContentApproved':'pending_manual'}
        path=self.root/c.PUBLIC;path.write_text(json.dumps(value));return path

    def test_original_before_inventory_and_live_ids_without_parsing_compose(self):
        folder=self.state();original=Path.read_text
        def read(path,*args,**kwargs):
            if path.name=='compose.json':raise AssertionError('Do not parse private configuration')
            return original(path,*args,**kwargs)
        with patch.object(Path,'read_text',read):before,used=c.live_state(self.root,'default')
        self.assertEqual(before,{c.AUTH_ID});self.assertIn(c.IMAGES['node:22.16.0-alpine'],used)
        (folder/'compose.json').write_text('changed local valid configuration')
        with self.assertRaises(ValueError):c.live_state(self.root,'default')

    def test_public_receipt_must_match_exact_scope_and_message(self):
        path=self.public();c.public_evidence(self.root)
        value=json.loads(path.read_text());value['messageId']='other';path.write_text(json.dumps(value))
        with self.assertRaises(ValueError):c.public_evidence(self.root)
        self.assertTrue(path.exists())

    def test_public_container_or_old_project_volume_blocks_cleanup(self):
        def docker(*args):return 'owned-container' if 'label=req226.public-run='+c.PUBLIC_RUN in args else ''
        with self.assertRaises(ValueError):c.no_project_resources(docker)
        with self.assertRaises(ValueError):c.no_project_resources(lambda *a:'volume' if a[:2]==('volume','ls') else '')

    def test_foreign_file_in_state_is_preserved(self):
        folder=self.state();(folder/'valuable.txt').write_text('keep')
        with self.assertRaises(ValueError):c.live_state(self.root,'default')
        self.assertTrue((folder/'valuable.txt').exists())

if __name__=='__main__':unittest.main()
