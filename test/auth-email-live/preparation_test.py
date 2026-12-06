"""仅验证新联调工具边界；不连接Docker、Resend、数据库或读取真实密钥。"""
import importlib.util
import json
from pathlib import Path
import unittest
import sys
import tempfile
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/auth-email-live'))

def module(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/'scripts/auth-email-live'/f'{name}.py')
    value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

class PreparationTests(unittest.TestCase):
    def test_live_profile_is_new_separate_network_with_only_auth_and_operator_egress(self):
        p=module('profile');stack=module_path('base_stack',ROOT/'scripts/auth-email/stack.py')
        images={k:'sha256:'+'a'*64 for k in ['auth','db','node']}
        value=p.build(stack.build_compose,ROOT,images,'a'*64,'b'*64,cohost=True)
        self.assertEqual(set(value['services']),{'db','auth','operator'})
        self.assertTrue(value['networks']['private']['internal'])
        self.assertFalse(value['networks']['delivery']['internal'])
        self.assertEqual(value['services']['db']['networks'],['private'])
        for name in ['auth','operator']:
            self.assertEqual(value['services'][name]['networks'],['private','delivery'])
        self.assertNotIn('capture',json.dumps(value))
        for service in value['services'].values():
            self.assertNotIn('ports',service);self.assertNotIn('privileged',service)

    def test_profile_uses_secret_reference_and_fixed_verified_templates(self):
        p=module('profile');stack=module_path('base_stack',ROOT/'scripts/auth-email/stack.py')
        config=p.build(stack.build_compose,ROOT,{k:'sha256:'+'a'*64 for k in ['auth','db','node']},'a'*64,'b'*64)
        env=config['services']['auth']['environment']
        self.assertEqual(env['GOTRUE_SMTP_PASS'],'${REQ227_LIVE_RESEND_KEY:-}')
        self.assertEqual(env['GOTRUE_SMTP_PORT'],'465')
        self.assertEqual(config['services']['operator']['environment']['RESEND_API_KEY'],env['GOTRUE_SMTP_PASS'])
        templates=[v for k,v in env.items() if k.startswith('GOTRUE_MAILER_TEMPLATES_')]
        self.assertEqual(len(templates),4)
        self.assertTrue(all(v.startswith('http://operator:8025/auth-email/req227-v1/') for v in templates))
        self.assertEqual(sum(int(v['mem_limit'][:-1]) for v in config['services'].values()),576)

    def test_budget_requires_each_manual_approval_and_records_before_send(self):
        flow=module('flow');events=[]
        f=flow.Budget(lambda prompt:'SEND 1',lambda rows:events.append(('record',len(rows))))
        def send():events.append(('send',1));raise TimeoutError('synthetic')
        with self.assertRaises(TimeoutError):f.send('registration',send)
        self.assertEqual(events,[('record',1),('send',1),('record',1)])
        self.assertEqual(len(f.rows),1)
        with self.assertRaises(ValueError):f.send('retry-forbidden',lambda:events.append(('send',2)))
        self.assertEqual(len(events),3)

    def test_budget_never_dispatches_eighth_message(self):
        flow=module('flow');n=[0];calls=[]
        def ask(prompt):n[0]+=1;return 'SEND '+str(n[0])
        f=flow.Budget(ask,lambda rows:None)
        for i in range(7):f.send('step',lambda:calls.append(1))
        with self.assertRaises(ValueError):f.send('eighth',lambda:calls.append(1))
        self.assertEqual(len(calls),7);self.assertEqual(n[0],7)

    def test_receipt_requires_distinct_delivery_and_inbox_attestation(self):
        flow=module('flow');identifier='12345678-1234-4234-8234-123456789abc'
        row=flow.receipt(identifier+' delivered PASS')
        self.assertTrue(row['providerAccepted'] and row['providerDelivered'] and row['humanInboxAndContentApproved'])
        for line in [identifier+' accepted PASS',identifier+' delivered FAIL','private-key delivered PASS']:
            with self.assertRaises(ValueError):flow.receipt(line)

    def test_runner_default_does_not_prompt_or_call_docker(self):
        run=module('run')
        with patch.object(run.stack,'docker',side_effect=AssertionError('must not contact Docker')), \
             patch.object(run.getpass,'getpass',side_effect=AssertionError('must not read key')):
            self.assertEqual(run.main([]),0)

    def test_live_cleanup_rejects_modified_compose_without_reading_live_key(self):
        run=module('run');stack=run.stack
        with tempfile.TemporaryDirectory(prefix='req227-smtp-') as name:
            p=Path(name);images={k:v[1] for k,v in run.REFERENCES.items()}
            config=run.profile.build(stack.build_compose,run.ROOT,images,'a'*64,'b'*64)
            (p/'compose.json').write_text(json.dumps(config),encoding='utf-8')
            marker={'project':'req227smtp_'+'a'*12,'context':'default','cohost':'VM-4-5-ubuntu',
                    'compose_sha256':run.digest(p/'compose.json'),'images':images,'root':str(run.ROOT)}
            (p/'state.json').write_text(json.dumps(marker),encoding='utf-8')
            self.assertEqual(run.load_state(p)[0]['project'],marker['project'])
            (p/'compose.json').write_text(json.dumps({'services':{'production':{}}}),encoding='utf-8')
            with self.assertRaises(ValueError):run.load_state(p)

    def test_finalization_records_and_fails_if_existing_container_changed(self):
        run=module('run')
        with tempfile.TemporaryDirectory(prefix='req227-live-report-') as name:
            p=Path(name);evidence={'status':'seven_human_receipts_passed'}
            with self.assertRaises(RuntimeError):run.finish(p,evidence,{'production':['old','running']},{'production':['new','running']})
            row=json.loads((p/'evidence.json').read_text(encoding='utf-8'))
            self.assertFalse(row['existingContainerIdentityStateUnchanged'])
            self.assertEqual(row['status'],'blocked_existing_container_changed')

    def test_resources_rechecked_at_start_and_failure_prevents_up(self):
        run=module('run');calls=[]
        with patch.object(run.stack,'resource_facts',return_value={'synthetic':'too-low'}), \
             patch.object(run.stack,'validate_resources',side_effect=ValueError('low memory')), \
             patch.object(run.stack,'docker',side_effect=lambda *a,**k:calls.append(a)):
            with self.assertRaises(ValueError):run.start_services(['synthetic-compose'])
        self.assertEqual(calls,[])

    def test_frozen_bundle_rejects_changed_source_and_parent_escape(self):
        run=module('run')
        with tempfile.TemporaryDirectory(prefix='req227-live-source-') as name:
            root=Path(name);file=root/'code.py';file.write_text('public source')
            manifest=root/'source-manifest.json'
            manifest.write_text(json.dumps([{'path':'code.py','sha256':run.digest(file)}]))
            run.verify_sources(root)
            file.write_text('changed')
            with self.assertRaises(ValueError):run.verify_sources(root)
            manifest.write_text(json.dumps([{'path':'../outside','sha256':'x'}]))
            with self.assertRaises(ValueError):run.verify_sources(root)

    def test_complete_orchestration_is_seven_manual_messages_with_safe_evidence(self):
        flow=module('flow');records=[];calls=[];ages=[]
        owner='12345678-1234-4234-8234-123456789abc';recipient='owned-test@example.test'
        ids=lambda n:f'12345678-1234-4234-8234-{n:012x}'
        def record(rows):records[:]=json.loads(json.dumps(rows))
        def ask(prompt):
            if prompt.startswith('第'):return 'SEND '+str(len(records)+1)
            return ids(len(records))+' delivered PASS'
        def invoke(request):
            calls.append(request)
            if request['action']=='public':return {'status':'accepted','messageId':ids(7)}
            if request['path'].startswith('/logout'):return {'status':204}
            if request['path']=='/signup':return {'status':200,'user_id':owner}
            return {'status':200,'user_id':owner,'access_token':'synthetic-access','refresh_token':'synthetic-refresh'}
        f=flow.Flow(invoke,ask,lambda prompt:'012345',record,ages.append,recipient,'req227smtp_'+'a'*12)
        result=f.run()
        self.assertEqual(len(result),7);self.assertEqual(ages,[owner])
        mail_paths=[r.get('path','public') for r in calls if r.get('path') in ['/signup','/user','/recover','/reauthenticate'] or r['action']=='public']
        self.assertEqual(mail_paths,['/signup','/user','/reauthenticate','/user','/recover','/user','public'])
        updates=[v['body'] for v in calls if v.get('path')=='/user']
        self.assertIn('current_password',updates[0]);self.assertIn('nonce',updates[1])
        self.assertEqual(set(updates[2]),{'password'})
        self.assertTrue(all(v['providerDelivered'] and v['humanInboxAndContentApproved'] for v in result))
        encoded=json.dumps(result)
        for private in [recipient,'012345','synthetic-access','synthetic-refresh',f.password]:self.assertNotIn(private,encoded)

    def test_bad_receipt_stops_before_second_message_and_does_not_retry(self):
        flow=module('flow');calls=[];answers=iter(['SEND 1','STOP'])
        f=flow.Flow(lambda r:calls.append(r) or {'status':200},lambda p:next(answers),lambda p:'012345',
                    lambda rows:None,lambda owner:None,'owned@example.test','req227smtp_'+'a'*12)
        with self.assertRaises(ValueError):f.run()
        self.assertEqual(len(calls),1)

    def test_receipt_typo_can_be_reentered_without_second_send(self):
        flow=module('flow');calls=[];messages=[]
        identifier='12345678-1234-4234-8234-123456789abc'
        answers=iter(['SEND 1',identifier+' deliverd PASS',identifier,'PASS'])
        f=flow.Flow(lambda r:calls.append(r) or {'status':200},lambda p:next(answers),lambda p:'012345',
                    lambda rows:None,lambda owner:None,'owned@example.test','req227smtp_'+'a'*12,notify=messages.append)
        f.mail('registration',lambda:f.auth('/signup',{}))
        self.assertEqual(len(calls),1);self.assertEqual(len(f.budget.rows),1)
        self.assertTrue(f.budget.rows[0]['humanInboxAndContentApproved']);self.assertTrue(messages)

    def test_three_remaining_messages_reuse_prior_spend_and_never_signup_or_reauth(self):
        flow=module('flow');calls=[];records=[];seeds=[]
        owner='12345678-1234-4234-8234-123456789abc';counter=[0]
        def record(rows):records[:]=json.loads(json.dumps(rows))
        def ask(prompt):
            if prompt.startswith('第'):return 'SEND '+str(3+len(records)+1)
            if 'PASS' in prompt:return 'PASS'
            return f'12345678-1234-4234-8234-{len(records):012x}'
        def invoke(request):
            calls.append(request)
            if request['action']=='public':return {'status':'accepted','messageId':'12345678-1234-4234-8234-000000000003'}
            if request['path'].startswith('/logout'):return {'status':204}
            return {'status':200,'user_id':owner,'access_token':'synthetic-access'}
        f=flow.Flow(invoke,ask,lambda p:'012345',record,lambda owner:None,'owned@example.test',
                    'req227smtp_'+'a'*12,spent=3,run_limit=3,notify=lambda text:None)
        f.run_remaining(lambda email,password:seeds.append(1) or owner)
        self.assertEqual(seeds,[1]);self.assertEqual([r['slot'] for r in records],[4,5,6])
        self.assertEqual([v.get('path','public') for v in calls],['/recover','/verify','/user','/logout?scope=global','public'])
        with self.assertRaises(ValueError):f.budget.send('extra',lambda:counter.__setitem__(0,1))
        self.assertEqual(counter[0],0)

    def test_budget_cannot_expand_original_seven(self):
        flow=module('flow')
        with self.assertRaises(ValueError):flow.Budget(lambda p:'',lambda r:None,spent=3,run_limit=5)

    def test_prior_partial_evidence_must_match_three_spent_slots(self):
        run=module('run')
        with tempfile.TemporaryDirectory(prefix='req227-prior-test-') as name:
            root=Path(name);source=root/'evidence.json'
            rows=[{'slot':n,'scenario':s,'requestStatus':200} for n,s in enumerate(['注册验证码','近期改密成功通知','旧会话改密验证码'],1)]
            for i in [0,1]:rows[i].update(providerMessageId=f'12345678-1234-4234-8234-{i:012x}',providerAccepted=True,providerDelivered=True,humanInboxAndContentApproved=True)
            source.write_text(json.dumps({'environment':'req227-resend-live','authorizationBudget':7,'mail':rows,'status':'stopped_no_retry',
                                          'projectCleanup':'completed','existingContainerIdentityStateUnchanged':True}))
            summary=run.read_prior_evidence(source)
            self.assertEqual(summary['spent'],3)
            data=json.loads(source.read_text());data['mail'].append({'slot':4});source.write_text(json.dumps(data))
            with self.assertRaises(ValueError):run.read_prior_evidence(source)

    def test_continuation_claim_cannot_be_reused_even_after_failure(self):
        run=module('run')
        with tempfile.TemporaryDirectory(prefix='req227-claim-test-') as name:
            file=Path(name)/'claim.json'
            run.claim_continuation(file,'a'*64)
            with self.assertRaises(FileExistsError):run.claim_continuation(file,'a'*64)
            value=json.loads(file.read_text());self.assertEqual(value['additionalLimit'],3)
            self.assertEqual(value['originalLimit'],7)

    def test_prior_mail_id_is_not_reused_for_new_receipt_and_does_not_resend(self):
        flow=module('flow');calls=[];old='12345678-1234-4234-8234-000000000001';new='12345678-1234-4234-8234-000000000004'
        answers=iter(['SEND 4',old,'PASS',new,'PASS'])
        f=flow.Flow(lambda r:None,lambda p:next(answers),lambda p:'012345',lambda r:None,lambda owner:None,
                    'owned@example.test','req227smtp_'+'a'*12,spent=3,run_limit=3,prior_message_ids=[old],notify=lambda text:None)
        f.mail('找回密码验证码',lambda:calls.append(1) or {'status':200})
        self.assertEqual(calls,[1]);self.assertEqual(f.budget.rows[0]['providerMessageId'],new)

    def test_remaining_release_refuses_full_seven_restart_before_any_side_effect(self):
        run=module('run')
        with patch.object(run.stack,'docker',side_effect=AssertionError('must not access Docker')), \
             patch.object(run.getpass,'getpass',side_effect=AssertionError('must not read key')), \
             patch.object(run,'launch',side_effect=AssertionError('must not launch full run')):
            with self.assertRaises(SystemExit) as result:run.main(['--run-authorized','--cohost','VM-4-5-ubuntu'])
            self.assertEqual(result.exception.code,2)

def module_path(name,path):
    spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

if __name__=='__main__':unittest.main()
