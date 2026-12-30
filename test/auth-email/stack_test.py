"""只测生成的隔离配置，绝不启动Docker或连接数据库。"""
import importlib.util
from pathlib import Path
import unittest
import os
import shutil
import subprocess
import json
import hashlib
import tempfile
import io
from contextlib import redirect_stdout
from contextlib import contextmanager
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
IMAGES = {'auth': 'sha256:'+'a'*64, 'db': 'sha256:'+'b'*64, 'node': 'sha256:'+'c'*64}
spec = importlib.util.spec_from_file_location('auth_email_stack', ROOT / 'scripts/auth-email/stack.py')
stack = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stack)


class StackIsolationTests(unittest.TestCase):
    def test_cohost_execution_stays_inside_exclusive_lock(self):
        events=[]
        @contextmanager
        def locked():
            events.append('locked')
            try: yield
            finally: events.append('released')
        def run(**kwargs):
            self.assertEqual(events,['locked'])
            events.append('run')
            raise RuntimeError('fixture')
        with patch.object(stack,'cohost_lock',locked), patch.object(stack,'_run_stack',run):
            with self.assertRaises(RuntimeError): stack.run_stack(cohost='VM-4-5-ubuntu')
        self.assertEqual(events,['locked','run','released'])

    def test_termination_kills_group_and_bounds_pipe_reaping(self):
        class Process:
            pid=12345
            timeout=None
            def communicate(self,timeout): self.timeout=timeout; return '', ''
        process=Process()
        with patch.object(stack.os,'killpg',create=True) as killpg, patch.object(stack.signal,'SIGKILL',9,create=True):
            stack.terminate_client(process,grouped=True)
            killpg.assert_called_once_with(12345,9)
        self.assertEqual(process.timeout,5)

    def test_cohost_reuses_existing_image_ids_without_pulling_their_tags(self):
        calls=[]
        def fake_docker(*args,**kwargs):
            calls.append(args)
            if args[:2] == ('image','ls'):
                return 'postgres:17.6-alpine\t'+IMAGES['db']+'\nnode:22.16.0-alpine\t'+IMAGES['node']
            if '{{.Id}}' in args: return args[-1] if args[-1].startswith('sha256:') else stack.AUTH_ID
            if '{{json .RepoDigests}}' in args: return '[]'
            return ''
        with patch.object(stack,'docker',fake_docker):
            ids,_=stack.resolve_images(cohost=True)
        self.assertEqual(ids,dict(IMAGES,auth=stack.AUTH_ID))
        self.assertFalse(any(c[0]=='pull' for c in calls))

    def test_cohost_check_performs_no_image_pull_or_container_mutation(self):
        calls = []
        def fake_docker(*args, **kwargs):
            calls.append(args)
            if args == ('context','show'): return 'default'
            if args[:2] == ('context','inspect'): return '"unix:///var/run/docker.sock"'
            if args[:2] == ('ps','-a'): return 'supabase-auth\n'
            if '{{.Name}}' in args: return 'VM-4-5-ubuntu'
            if '{{.DockerRootDir}}' in args: return '/var/lib/docker'
            if '{{.MemoryLimit}} {{.SwapLimit}} {{.CPUCfsQuota}}' in args: return 'true true true'
            if '{{.MemTotal}}' in args: return str(4*1024**3)
            if args[:2] == ('image','inspect'): return stack.AUTH_ID
            return '2.29.0'
        facts = dict(available=1740*1024**2,disk_free=40*1024**3,temp_free=40*1024**3,cpus=4,load=0.08)
        with patch.object(stack,'docker',fake_docker), patch.object(stack,'resource_facts',return_value=facts), \
             patch.object(stack.socket,'gethostname',return_value='VM-4-5-ubuntu'), \
             patch.object(stack.shutil,'which',return_value='docker'), patch.object(stack,'COHOST',None), \
             patch.object(stack,'CONTEXT',None), patch.object(stack,'DOCKER_ROOT',None), redirect_stdout(io.StringIO()) as output:
            stack.run_stack(cohost='VM-4-5-ubuntu',check=True)
        self.assertIn('checked_only',output.getvalue())
        self.assertFalse(any(c[0] in ['pull','run','exec','stop','rm'] or 'up' in c or 'down' in c for c in calls))

    def test_runtime_resource_abort_kills_active_docker_client(self):
        class Process:
            returncode = 0
            pid = 12345
            killed = False
            def communicate(self, **kwargs):
                if not self.killed: raise subprocess.TimeoutExpired('fixture',2)
                return '', ''
            def kill(self): self.killed=True
        process=Process()
        low=dict(available=0,disk_free=40*1024**3,temp_free=40*1024**3,cpus=4,load=0.08)
        with patch.object(stack.subprocess,'Popen',return_value=process), \
             patch.object(stack,'COHOST','VM-4-5-ubuntu'), patch.object(stack,'resource_facts',return_value=low), \
             patch.object(stack.os,'killpg',side_effect=lambda *_: process.kill(),create=True):
            with self.assertRaises(ValueError): stack.docker('compose','fixture')
        self.assertTrue(process.killed)

    def test_cleanup_leftovers_are_not_reported_as_success(self):
        def fake_docker(*args, **kwargs):
            return 'leftover' if args[:2] == ('volume','ls') else ''
        with patch.object(stack,'docker',fake_docker), redirect_stdout(io.StringIO()) as output:
            with self.assertRaises(RuntimeError):
                stack.cleanup_project(['compose','-p','req227auth_012345abcdef','-f','fixture'])
        self.assertNotIn('completed',output.getvalue())

    def test_cohost_requires_exact_local_host_and_explicit_opt_in(self):
        args = ('unix:///var/run/docker.sock', ['supabase-auth'], 'VM-4-5-ubuntu', 'VM-4-5-ubuntu')
        stack.validate_host(*args, cohost='VM-4-5-ubuntu')
        for endpoint, host, daemon, option in [
            ('tcp://remote:2375', 'VM-4-5-ubuntu', 'VM-4-5-ubuntu', 'VM-4-5-ubuntu'),
            ('unix:///var/run/docker.sock', 'other', 'VM-4-5-ubuntu', 'VM-4-5-ubuntu'),
            ('unix:///var/run/docker.sock', 'VM-4-5-ubuntu', 'other', 'VM-4-5-ubuntu'),
            ('unix:///var/run/docker.sock', 'VM-4-5-ubuntu', 'VM-4-5-ubuntu', 'anything')]:
            with self.assertRaises(ValueError):
                stack.validate_host(endpoint, [], host, daemon, cohost=option)

    def test_cohost_startup_and_runtime_resource_floors(self):
        enough = dict(available=1740*1024**2, disk_free=40*1024**3,
                      temp_free=40*1024**3, cpus=4, load=0.08)
        stack.validate_resources(enough)
        for key, value in [('available', 1200*1024**2), ('disk_free', 5*1024**3),
                           ('temp_free', 2*1024**3), ('cpus', 1), ('load', 3)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                stack.validate_resources(dict(enough, **{key:value}))
        stack.validate_resources(dict(enough, available=900*1024**2), startup=False)
        with self.assertRaises(ValueError):
            stack.validate_resources(dict(enough, available=700*1024**2), startup=False)

    def test_cohost_limits_bound_aggregate_memory_cpu_and_swap(self):
        config = stack.build_compose(ROOT, IMAGES, 'a'*64, 'b'*64, cohost=True)
        services = config['services']
        self.assertEqual({k:v['mem_limit'] for k,v in services.items()},
                         {'db':'256m','auth':'192m','capture':'64m','contracts':'128m'})
        self.assertEqual(sum(s['cpus'] for s in services.values()), 1.0)
        for service in services.values():
            self.assertEqual(service['memswap_limit'], service['mem_limit'])
            self.assertNotIn('ports', service)
            self.assertNotIn('container_name', service)
            self.assertNotIn('external', str(service))
        self.assertIn('shared_buffers=32MB', services['db']['command'])

    def test_failed_or_interrupted_project_only_cleans_its_own_scope(self):
        command = ['compose','-p','req227auth_012345abcdef','-f','synthetic-compose.json']
        for failure in [RuntimeError('fixture'), KeyboardInterrupt()]:
            calls = []
            def fake_docker(*args, **kwargs):
                calls.append(args)
                if 'up' in args: raise failure
                if args[:2] == ('volume','ls'):
                    self.assertEqual(args[-1], '{{.Name}}')
                return ''
            with patch.object(stack, 'docker', fake_docker):
                with self.assertRaises(type(failure)):
                    stack.execute_project(command)
            self.assertIn(tuple(command + ['down','--volumes','--remove-orphans']), calls)
            self.assertTrue(all(c[:len(command)] == tuple(command) for c in calls if c[0] == 'compose'))
            self.assertTrue(all('label=com.docker.compose.project=req227auth_012345abcdef' in c
                                for c in calls if c[0] != 'compose'))

    def test_manual_cleanup_rejects_modified_or_production_pointing_config(self):
        with tempfile.TemporaryDirectory(prefix='req227-auth-') as name:
            directory = Path(name)
            config = stack.build_compose(ROOT, IMAGES, 'a'*64, 'b'*64, cohost=True)
            marker = {'project':'req227auth_012345abcdef', 'context':'default', 'cohost':'VM-4-5-ubuntu',
                      'images':{k:{'id':v} for k,v in IMAGES.items()}}
            def write():
                raw = json.dumps(config).encode()
                (directory/'compose.json').write_bytes(raw)
                marker['compose_sha256'] = hashlib.sha256(raw).hexdigest()
                (directory/'state.json').write_text(json.dumps(marker), encoding='utf-8')
            write()
            self.assertEqual(stack.load_cleanup_state(directory)['project'], 'req227auth_012345abcdef')
            config['volumes']['db-data'] = {'external':True, 'name':'production'}
            write()
            with self.assertRaises(ValueError): stack.load_cleanup_state(directory)
            config['volumes']['db-data'] = {}
            marker['project'] = 'supabase'
            write()
            with self.assertRaises(ValueError): stack.load_cleanup_state(directory)

    def test_internal_network_no_host_ports_no_production_mounts(self):
        config = stack.build_compose(ROOT, IMAGES, 'a' * 64, 'b' * 64)
        self.assertTrue(config['networks']['isolated']['internal'])
        for service in config['services'].values():
            self.assertNotIn('ports', service)
            self.assertEqual(service['networks'], ['isolated'])
            self.assertNotIn('/var/run/docker.sock', str(service))
        auth = config['services']['auth']['environment']
        self.assertEqual(auth['GOTRUE_MAILER_OTP_EXP'], '600')
        self.assertEqual(auth['GOTRUE_SMTP_MAX_FREQUENCY'], '60s')
        self.assertEqual(auth['GOTRUE_SMTP_HOST'], 'capture')
        self.assertEqual(auth['GOTRUE_MAILER_AUTOCONFIRM'], 'false')
        self.assertNotIn('GOTRUE_SMTP_PASS', auth)
        self.assertNotIn('RESEND_API_KEY', str(config))
        self.assertIn('-h', config['services']['db']['healthcheck']['test'])

    def test_refuses_existing_production_and_nonlocal_daemons(self):
        for names in [['supabase-auth'], ['wow-guild-cn']]:
            with self.assertRaises(ValueError): stack.validate_host('unix:///var/run/docker.sock', names)
        with self.assertRaises(ValueError): stack.validate_host('tcp://example.com:2375', [])
        stack.validate_host('unix:///var/run/docker.sock', ['unrelated-test'])

    def test_all_services_use_resolved_image_ids(self):
        with self.assertRaises(ValueError):
            stack.build_compose(ROOT, {'auth': 'latest', 'db': 'sha256:b', 'node': 'sha256:c'}, 'a'*64, 'b'*64)
        with self.assertRaises(ValueError):
            stack.build_compose(ROOT, {'auth': 'sha256:a', 'db': IMAGES['db'], 'node': IMAGES['node']}, 'a'*64, 'b'*64)

    def test_known_production_host_is_refused_even_without_running_containers(self):
        for values in [{'hostname': 'VM-4-5-ubuntu'}, {'daemon_name': 'VM-4-5-ubuntu'}]:
            with self.assertRaises(ValueError):
                stack.validate_host('unix:///var/run/docker.sock', [], **values)

    def test_readonly_audit_clears_inherited_libpq_environment_without_empty_service(self):
        # 容器是唯一替身边界：运行真实Bash命令，核对发给Docker的进程参数。
        # Windows System32/bash.exe may be the WSL launcher without an installed distro.
        git_bash = Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / 'Git/bin/bash.exe'
        bash = str(git_bash) if os.name == 'nt' and git_bash.is_file() else shutil.which('bash')
        self.assertIsNotNone(bash, 'Bash is required for the offline audit test')
        for file in ['scripts/auth-email/production-readonly.sh',
                     'openspec/changes/archive/2026-12-07-integrate-auth-email/docs/read-only-checks.md']:
            with self.subTest(file=file):
                source = (ROOT / file).read_text(encoding='utf-8')
                block = source[source.index('docker exec -i '):].split('\nSQL', 1)[0] + '\nSQL\n'
                harness = 'set -eu\ndb_container=supabase-db\ndocker() { printf "%s\\n" "$@"; cat >/dev/null; }\n'
                result = subprocess.run([bash, '--noprofile', '--norc'], input=harness + block,
                                        text=True, capture_output=True,
                                        env=dict(os.environ, PGSERVICE='synthetic-hostile', PGPASSWORD='synthetic-only'))
                self.assertEqual(result.returncode, 0, result.stderr)
                args = result.stdout.splitlines()
                self.assertEqual(args[:5], ['exec', '-i', 'supabase-db', 'env', '-i'])
                self.assertIn('PGPASSFILE=/dev/null', args)
                self.assertIn('PGSERVICEFILE=/dev/null', args)
                self.assertNotIn('PGSERVICE=', args)
                self.assertNotIn('PGPASSWORD=', args)
                self.assertEqual(args[args.index('psql') + 1:],
                                 ['-X', '-w', '-h', '/var/run/postgresql', '-p', '5432', '-U', 'postgres',
                                  '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'])


if __name__ == '__main__': unittest.main()
