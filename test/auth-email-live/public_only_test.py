"""单封公共邮件入口的合成验证；不启动Docker或访问真实供应商。"""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]

def load():
    spec=importlib.util.spec_from_file_location('req226_public_only',ROOT/'scripts/auth-email-live/public_only.py')
    value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

class PublicOnlyTests(unittest.TestCase):
    def test_default_has_no_key_prompt_or_container_operation(self):
        module=load()
        with patch.object(module.getpass,'getpass',side_effect=AssertionError('no key read')), \
             patch.object(module,'preflight',side_effect=AssertionError('no Docker')):
            self.assertEqual(module.main([]),0)

    def test_command_mounts_only_email_code_and_passes_key_by_environment_name(self):
        module=load();args=module.create_command(Path('/tmp/known'),'public-run')
        encoded=' '.join(args)
        self.assertIn(module.NODE_ID,args);self.assertNotIn('auth',args);self.assertNotIn('db',args)
        self.assertNotIn('.env',encoded);self.assertNotIn('RESEND_API_KEY=',encoded)
        self.assertEqual(args.count('RESEND_API_KEY'),1)
        self.assertIn('scripts/email/smoke.cjs',args);self.assertIn('--send-authorized',args)
        self.assertIn('--log-driver',args)

    def test_one_send_returns_id_and_keeps_delivery_receipt_pending(self):
        module=load();calls=[];identifier='12345678-1234-4234-8234-123456789abc'
        class Fake:
            def docker(self,*args,**kwargs):
                calls.append(args)
                if args[0]=='create':return 'a'*64
                if args[0]=='start':return json.dumps({'provider':'resend','status':'accepted','messageId':identifier})
                if args[0]=='ps':return 'a'*64 if not any(c[0]=='rm' for c in calls) else ''
                return ''
        with tempfile.TemporaryDirectory(prefix='req226-public-test-') as name:
            file=Path(name)/'claim.json'
            with patch.dict(module.os.environ,{},clear=True):
                result=module.send_once(Fake(),Path('/tmp/known'),file,'owned@example.test','synthetic-private-key')
                self.assertNotIn('RESEND_API_KEY',module.os.environ)
            self.assertEqual(result['messageId'],identifier)
            self.assertEqual(result['providerDelivered'],'pending_manual')
            self.assertEqual(sum(c[0]=='start' for c in calls),1)
            self.assertTrue(any(c[0]=='rm' for c in calls))
            self.assertNotIn('synthetic-private-key',file.read_text())
            with self.assertRaises(FileExistsError):module.send_once(Fake(),Path('/tmp/known'),file,'owned@example.test','synthetic-private-key')
            self.assertEqual(sum(c[0]=='start' for c in calls),1)

    def test_timeout_is_not_retried_and_owned_container_is_removed(self):
        module=load();calls=[]
        class Fake:
            def docker(self,*args,**kwargs):
                calls.append(args)
                if args[0]=='create':return 'a'*64
                if args[0]=='start':raise TimeoutError('synthetic')
                if args[0]=='ps':return 'a'*64 if not any(c[0]=='rm' for c in calls) else ''
                return ''
        with tempfile.TemporaryDirectory(prefix='req226-public-test-') as name:
            file=Path(name)/'claim.json'
            with patch.dict(module.os.environ,{},clear=True):
                result=module.send_once(Fake(),Path('/tmp/known'),file,'owned@example.test','synthetic-private-key')
            self.assertEqual(result['status'],'unknown_no_retry')
            self.assertEqual(sum(c[0]=='start' for c in calls),1)
            self.assertTrue(any(c[0]=='rm' for c in calls));self.assertTrue(file.exists())

    def test_prior_spend_change_refuses_before_any_public_send(self):
        module=load()
        with tempfile.TemporaryDirectory(prefix='req226-public-test-') as name:
            file=Path(name)/'evidence.json'
            rows=[{'slot':n,'requestStatus':200} for n in [1,2,3]]
            value={'environment':'req227-resend-live','authorizationBudget':7,'mail':rows,'status':'stopped_no_retry',
                   'projectCleanup':'completed','existingContainerIdentityStateUnchanged':True}
            file.write_text(json.dumps(value));module.check_prior(file)
            value['mail'].append({'slot':4});file.write_text(json.dumps(value))
            with self.assertRaises(ValueError):module.check_prior(file)

    def test_bundle_link_is_rejected_before_reading_any_source(self):
        module=load()
        with patch.object(Path,'is_symlink',return_value=True), \
             patch.object(Path,'read_bytes',side_effect=AssertionError('must not follow link')):
            with self.assertRaises(ValueError):module.verify_bundle(Path('/tmp/known'))

if __name__=='__main__':unittest.main()
