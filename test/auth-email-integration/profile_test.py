"""只测新profile/审计/清理护栏，不调用Docker，不冒称原生集成通过。"""
import hashlib
import importlib.util
import io
import json
import re
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from contextlib import redirect_stdout

ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('req227_final_runner',ROOT/'scripts/auth-email-integration/run.py')
runner=importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)
IMAGES={key:'sha256:'+character*64 for key,character in [('auth','a'),('db','b'),('node','c'),('rest','d'),('edge','e')]}

class FinalProfileTests(unittest.TestCase):
    def test_native_user_role_is_an_explicit_initialized_nonprivileged_database_role(self):
        config=runner.build(ROOT,IMAGES,'f'*64,'a'*64,cohost=True)
        role=config['services']['auth']['environment'].get('GOTRUE_JWT_DEFAULT_GROUP_NAME')
        self.assertEqual(role,'authenticated','Auth has no implicit default role; native user JWTs must enter PostgREST as authenticated')
        bootstrap=(ROOT/'scripts/auth-email-integration/fixtures/init.sh').read_text(encoding='utf-8')
        self.assertIn('CREATE ROLE authenticated NOLOGIN NOINHERIT;',bootstrap)
        self.assertIn('GRANT anon, authenticated, service_role TO authenticator;',bootstrap)

    def test_native_auth_owns_bootstrap_functions_before_postgrest_compatibility_setup(self):
        fixtures=ROOT/'scripts/auth-email-integration/fixtures'
        bootstrap=(fixtures/'init.sh').read_text(encoding='utf-8')
        self.assertIsNone(re.search(r'CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+auth\.',bootstrap,re.I),
                          'Auth migrations must create their own functions before postgres compatibility setup')
        setup=(fixtures/'setup.sql').read_text(encoding='utf-8')
        self.assertLess(setup.index('CREATE OR REPLACE FUNCTION auth.uid()'),setup.index('\\i /integration-schema.sql'))

    def test_seven_services_keep_resource_network_mount_and_tls_boundaries(self):
        config=runner.build(ROOT,IMAGES,'f'*64,'a'*64,cohost=True)
        services=config['services']
        self.assertEqual(set(services),{'auth','db','capture','contracts','rest','website','edge'})
        self.assertEqual(sum(int(s['mem_limit'][:-1]) for s in services.values()),848)
        self.assertAlmostEqual(sum(s['cpus'] for s in services.values()),1.45)
        self.assertEqual(config['networks'],{'isolated':{'internal':True}})
        for service in services.values():
            self.assertNotIn('ports',service)
            self.assertEqual(service['mem_limit'],service['memswap_limit'])
            self.assertFalse(any('.env:' in value or 'docker.sock' in value for value in service.get('volumes',[])))
        site=services['website']
        self.assertEqual(site['environment']['NODE_EXTRA_CA_CERTS'],'/state/test-ca.pem')
        self.assertNotIn('NODE_TLS_REJECT_UNAUTHORIZED',site['environment'])
        self.assertFalse(any(value.startswith(str(ROOT)+':') for value in site['volumes']))

    def test_metadata_audit_uses_running_image_id_not_mutable_tag(self):
        seen=[]
        def docker(*args):
            seen.append(args)
            name='rest' if args[-1]=='supabase-rest' or args[-1]==IMAGES['rest'] else 'edge'
            if '{{.Config.Image}}' in args:return runner.integration_profile.SERVICES[name][1]
            if '{{.Image}}' in args or '{{.Id}}' in args:return IMAGES[name]
            repo=runner.integration_profile.SERVICES[name][1].split(':')[0]
            return json.dumps([repo+'@sha256:'+'1'*64])
        with patch.object(runner.stack,'docker',docker):
            images,_=runner.integration_profile.existing_images(runner.stack)
        self.assertEqual(images,{'rest':IMAGES['rest'],'edge':IMAGES['edge']})
        self.assertTrue(all(args[-1].startswith('sha256:') for args in seen if args[:2]==('image','inspect')))
        self.assertFalse(any('Env' in ' '.join(args) for args in seen))

    def test_unknown_image_stops_before_any_resource_creation(self):
        with patch.object(runner.stack,'docker',return_value='unreviewed/mirror:latest') as docker:
            with self.assertRaises(ValueError):runner.integration_profile.existing_images(runner.stack)
        self.assertEqual(docker.call_count,2)
        self.assertTrue(all(call.args[0]=='inspect' for call in docker.call_args_list))

    def test_caddy_precheck_adapts_only_candidate_stdin_without_provision_or_reload(self):
        with patch.object(runner.stack,'docker',return_value='{"apps":{"http":{"servers":{"fixture":{}}}}}') as docker:
            self.assertTrue(runner.integration_profile.validate_caddy_syntax(runner.stack,ROOT))
        args=docker.call_args.args
        self.assertEqual(args[:4],('exec','-i','supabase-caddy','caddy'))
        self.assertIn('adapt',args)
        self.assertFalse(any(value in args for value in ['--validate','reload','--environ']))
        self.assertIn('tls internal',docker.call_args.kwargs['input'])

    def test_cleanup_rejects_foreign_mount_even_if_hash_is_recomputed(self):
        with tempfile.TemporaryDirectory(prefix='req227-auth-') as directory:
            path=Path(directory);config=runner.build(ROOT,IMAGES,'f'*64,'a'*64,cohost=True)
            config['services']['db']['volumes'].append('unrelated-production-volume:/unsafe')
            raw=json.dumps(config).encode();(path/'compose.json').write_bytes(raw)
            marker={'project':'req227auth_'+'1'*12,'compose_sha256':hashlib.sha256(raw).hexdigest(),
                    'cohost':'VM-4-5-ubuntu','context':'default','images':{key:{'id':value} for key,value in IMAGES.items()}}
            (path/'state.json').write_text(json.dumps(marker))
            with self.assertRaises(ValueError):runner.stack.load_cleanup_state(path)

    def test_incremental_failures_do_not_run_old_matrix_and_always_cleanup(self):
        phases=[]
        def docker(*args,**kwargs):
            if 'run' in args:
                phases.append(args[-1]);return json.dumps({'environment':'req227-final-integration','phase':args[-1],'failed':int(args[-1]=='sdk')})
            return ''
        with patch.object(runner.stack,'docker',docker),patch.object(runner.stack,'cleanup_project') as cleanup,redirect_stdout(io.StringIO()):
            with self.assertRaises(RuntimeError):runner.execute(['compose','-p','synthetic'])
            cleanup.assert_called_once()
        self.assertEqual(phases,['ready','schema','sdk','native','direct','limits'])

    def test_retry_scope_reuses_passed_evidence_and_only_runs_failed_chains(self):
        phases=[]
        def docker(*args,**kwargs):
            if 'run' in args:
                phases.append(args[-1]);return json.dumps({'environment':'req227-final-integration','phase':args[-1],'failed':0})
            return ''
        with patch.object(runner,'SELECTED_PHASES',('sdk-security',)),patch.object(runner.stack,'docker',docker),patch.object(runner.stack,'cleanup_project') as cleanup,redirect_stdout(io.StringIO()):
            runner.execute(['compose','-p','synthetic'])
            cleanup.assert_called_once()
        self.assertEqual(phases,['ready','schema','sdk-security'])

    def test_final_check_does_not_publish_success_before_extra_image_checks(self):
        output=io.StringIO()
        with (patch.object(runner.stack,'run_stack',side_effect=lambda **_:print('{"status":"checked_only"}')),
              patch.object(runner.integration_profile,'existing_images',side_effect=ValueError('changed')),
              redirect_stdout(output)):
            with self.assertRaises(ValueError):runner.checked_only('VM-4-5-ubuntu')
        self.assertNotIn('checked_only',output.getvalue())

    def test_extra_memory_floor_and_runtime_floor_do_not_get_relaxed(self):
        facts={'available':1600*1024**2,'disk_free':10*1024**3,'temp_free':10*1024**3,'cpus':4,'load':0.1}
        with self.assertRaises(ValueError):runner.resources(facts,startup=True)
        facts['available']=700*1024**2
        with self.assertRaises(ValueError):runner.resources(facts,startup=False)

    def test_failure_diagnostics_only_select_scoped_nonsecret_container_states(self):
        output=io.StringIO();seen=[]
        def docker(*args,**kwargs):
            seen.append(args)
            return 'a'*12 if args[0]=='ps' else 'auth\texited\t137\ttrue\tnone'
        with patch.object(runner.stack,'docker',docker),redirect_stdout(output):
            runner.failure_states(['compose','-p','req227auth_'+'1'*12])
        result=json.loads(output.getvalue())['diagnostic_container_states'][0]
        self.assertEqual(result,{'service':'auth','status':'exited','exit_code':137,'oom_killed':True,'health':'none'})
        self.assertIn('label=com.docker.compose.project=req227auth_'+'1'*12,seen[0])
        self.assertFalse(any(word in ' '.join(args) for args in seen for word in ['.Env','.State.Error','logs']))

    def test_untrusted_diagnostic_values_are_withheld_and_never_skip_cleanup(self):
        output=io.StringIO()
        def docker(*args,**kwargs):
            if 'run' in args:return json.dumps({'environment':'req227-final-integration','phase':'ready','failed':1})
            return 'private-value'
        with patch.object(runner.stack,'docker',docker),patch.object(runner.stack,'cleanup_project') as cleanup,redirect_stdout(output):
            with self.assertRaisesRegex(RuntimeError,'Native integration readiness failed'):
                runner.execute(['compose','-p','req227auth_'+'1'*12])
            cleanup.assert_called_once()
        self.assertNotIn('private-value',output.getvalue())
        self.assertIn('"diagnostic_container_states": "unavailable_no_raw_output"',output.getvalue())

if __name__=='__main__':unittest.main()
