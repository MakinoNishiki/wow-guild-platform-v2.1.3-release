#!/usr/bin/env python3
"""REQ-227合成隔离合同；同机模式须精确指定已核对主机，不操作生产服务。"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import tempfile
import time
import signal
from contextlib import contextmanager

IMAGES = {'auth': 'supabase/gotrue:v2.189.0', 'db': 'postgres:17.6-alpine', 'node': 'node:22.16.0-alpine'}
ROOT = Path(__file__).resolve().parents[2]
CONTEXT = None
COHOST = None
DOCKER_ROOT = None
AUTH_DIGEST = 'supabase/gotrue@sha256:385184459f57569c54c25209f51f3b2be99ddd7c4ce9e3555b5d3eea8447b7cf'
AUTH_ID = 'sha256:369913f15697d0b2f41fd556ce39f6f979512649f40c2e2e1abf4ed03b5591e7'
COHOST_LOCK = Path('/tmp/req227-auth-cohost.lock')


def validate_host(endpoint, names, hostname='', daemon_name='', cohost=None):
    if not endpoint.startswith(('unix://', 'npipe://')):
        raise ValueError('Only a local Docker daemon is allowed')
    if cohost is not None:
        if cohost != 'VM-4-5-ubuntu' or hostname != cohost or daemon_name != cohost or not endpoint.startswith('unix://'):
            raise ValueError('Cohost opt-in requires the exact verified local Linux host and daemon')
        return
    if any(value.casefold() == 'vm-4-5-ubuntu' for value in (hostname, daemon_name)):
        raise ValueError('Known production host refused, even when its containers are stopped')
    if not endpoint.startswith(('unix://', 'npipe://')):
        raise ValueError('Only a local Docker daemon on the separate test host is allowed')
    if any(n in {'supabase-auth', 'supabase-db', 'wow-guild-cn', 'supabase-kong'} for n in names):
        raise ValueError('Production container names detected; use the separate Docker host')


def validate_resources(facts, startup=True):
    floor = 1536 if startup else 768
    if facts['available'] < floor * 1024**2:
        raise ValueError('Available host memory below safety floor')
    if facts['disk_free'] < (6 if startup else 2) * 1024**3 or facts['temp_free'] < (4 if startup else 1) * 1024**3:
        raise ValueError('Docker or temporary filesystem free space below safety floor')
    if facts['cpus'] < 2 or facts['load'] > facts['cpus'] * (0.5 if startup else 1):
        raise ValueError('Host CPU capacity or load outside safety floor')


def resource_facts():
    values = dict(line.split(':', 1) for line in Path('/proc/meminfo').read_text().splitlines())
    return {'available': int(values['MemAvailable'].split()[0]) * 1024,
            'disk_free': shutil.disk_usage(DOCKER_ROOT).free,
            'temp_free': shutil.disk_usage(tempfile.gettempdir()).free,
            'cpus': os.cpu_count() or 1, 'load': os.getloadavg()[0]}


def build_compose(root, images, password, jwt, cohost=False):
    if any(not re.fullmatch(r'sha256:[a-f0-9]{64}', value) for value in images.values()):
        raise ValueError('Resolve official image IDs before creating the stack')
    if not all(re.fullmatch(r'[a-f0-9]{64}', value) for value in (password, jwt)):
        raise ValueError('Synthetic random credentials required')
    base = {'restart': 'no', 'networks': ['isolated'], 'logging': {'driver': 'none'}, 'pids_limit': 128}
    def service(image, memory, **extra):
        return dict(base, image=image, mem_limit=memory, memswap_limit=memory,
                    cpus=0.25 if cohost else 1.0, **extra)
    mounts = [str(root / 'scripts/auth-email') + ':/work/scripts/auth-email:ro',
              str(root / 'auth-email') + ':/work/auth-email:ro']
    auth = {
        'GOTRUE_API_HOST': '0.0.0.0', 'GOTRUE_API_PORT': '9999',
        'API_EXTERNAL_URL': 'http://auth:9999', 'GOTRUE_SITE_URL': 'http://preview.invalid',
        'GOTRUE_DB_DRIVER': 'postgres',
        'GOTRUE_DB_DATABASE_URL': f'postgres://supabase_auth_admin:{password}@db:5432/postgres',
        'GOTRUE_JWT_SECRET': jwt, 'GOTRUE_JWT_EXP': '60', 'GOTRUE_JWT_AUD': 'authenticated',
        'GOTRUE_JWT_ADMIN_ROLES': 'service_role', 'GOTRUE_EXTERNAL_EMAIL_ENABLED': 'true',
        'GOTRUE_EXTERNAL_EMAIL_MAGIC_LINK_ENABLED': 'true',
        'GOTRUE_EXTERNAL_PHONE_ENABLED': 'false', 'GOTRUE_DISABLE_SIGNUP': 'false',
        'GOTRUE_MAILER_AUTOCONFIRM': 'false', 'GOTRUE_MAILER_ALLOW_UNVERIFIED_EMAIL_SIGN_INS': 'false',
        'GOTRUE_MAILER_OTP_LENGTH': '6', 'GOTRUE_MAILER_OTP_EXP': '600',
        'GOTRUE_SMTP_HOST': 'capture', 'GOTRUE_SMTP_PORT': '1025',
        'GOTRUE_SMTP_ADMIN_EMAIL': 'noreply@ddctl.com', 'GOTRUE_SMTP_SENDER_NAME': '魔兽管家',
        'GOTRUE_SMTP_MAX_FREQUENCY': '60s', 'GOTRUE_SMTP_LOGGING_ENABLED': 'false',
        'GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD': 'true',
        'GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_REAUTHENTICATION': 'true',
        'GOTRUE_MAILER_NOTIFICATIONS_PASSWORD_CHANGED_ENABLED': 'true',
        'GOTRUE_MAILER_SECURE_EMAIL_CHANGE_ENABLED': 'true',
        'GOTRUE_RATE_LIMIT_EMAIL_SENT': '10000/1h', 'GOTRUE_RATE_LIMIT_OTP': '10000',
        'GOTRUE_RATE_LIMIT_VERIFY': '10000', 'GOTRUE_RATE_LIMIT_HEADER': 'X-Forwarded-For',
        'GOTRUE_LOG_LEVEL': 'error',
    }
    mapping = [('CONFIRMATION', 'confirmation', '注册邮箱验证码'),
               ('REAUTHENTICATION', 'reauthentication', '修改密码验证码'),
               ('RECOVERY', 'recovery', '找回密码验证码'),
               ('PASSWORD_CHANGED_NOTIFICATION', 'password-changed-notification', '密码修改成功安全提醒')]
    for key, file, subject in mapping:
        auth['GOTRUE_MAILER_TEMPLATES_' + key] = f'http://capture:8025/templates/{file}.html'
        auth['GOTRUE_MAILER_SUBJECTS_' + key] = '【魔兽管家】' + subject
    # 仅隔离审计：让magiclink也显示原生Token，复用候选正文，不增加第五份产品模板。
    auth['GOTRUE_MAILER_TEMPLATES_MAGIC_LINK'] = 'http://capture:8025/templates/recovery.html'
    services = {
        'db': service(images['db'], '512m', environment={'POSTGRES_PASSWORD': password, 'PGPASSWORD': password},
                      volumes=['db-data:/var/lib/postgresql/data', str(root / 'scripts/auth-email/fixtures/init.sh') + ':/docker-entrypoint-initdb.d/10-auth.sh:ro'],
                      healthcheck={'test': ['CMD', 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'], 'interval': '2s', 'timeout': '2s', 'retries': 45}),
        'capture': service(images['node'], '128m', working_dir='/work', volumes=mounts,
                           command=['node', 'scripts/auth-email/capture.cjs'],
                           healthcheck={'test': ['CMD', 'node', '-e', "fetch('http://127.0.0.1:8025/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"], 'interval': '2s', 'timeout': '2s', 'retries': 20}),
        'auth': service(images['auth'], '256m', environment=auth,
                        depends_on={'db': {'condition': 'service_healthy'}, 'capture': {'condition': 'service_healthy'}}),
        'contracts': service(images['node'], '256m', working_dir='/work', volumes=mounts + ['contract-state:/state'],
                             environment={'REQ227_RUN_CONTRACTS': 'isolated'},
                             command=['node', 'scripts/auth-email/contracts.cjs']),
    }
    if cohost:
        for name, memory in {'db':'256m', 'auth':'192m', 'capture':'64m', 'contracts':'128m'}.items():
            services[name].update(mem_limit=memory, memswap_limit=memory)
        services['db']['command'] = ['postgres','-c','shared_buffers=32MB','-c','max_connections=20',
                                     '-c','maintenance_work_mem=16MB','-c','work_mem=2MB']
    return {'services': services, 'networks': {'isolated': {'internal': True}}, 'volumes': {'db-data': {}, 'contract-state': {}}}


def terminate_client(process, grouped):
    try:
        if grouped: os.killpg(process.pid, signal.SIGKILL)
        else: process.kill()
    except ProcessLookupError:
        pass
    try: process.communicate(timeout=5)
    except subprocess.TimeoutExpired: raise RuntimeError('Docker client group termination unconfirmed; check project cleanup')


def docker(*args, input=None, timeout=300, monitor=True):
    context_args = ['--context', CONTEXT] if CONTEXT else []
    grouped = os.name == 'posix'
    process = subprocess.Popen(['docker', *context_args, *args], stdin=subprocess.PIPE,
                               stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, start_new_session=grouped)
    deadline = time.monotonic() + timeout
    try:
        while True:
            try:
                output, _ = process.communicate(input=input, timeout=2)
                break
            except subprocess.TimeoutExpired:
                input = None
                if COHOST and monitor: validate_resources(resource_facts(), startup=False)
                if time.monotonic() >= deadline: raise RuntimeError('Docker operation timed out')
    except BaseException:
        terminate_client(process, grouped)
        raise
    if process.returncode:
        raise RuntimeError('Docker operation failed; raw output withheld to protect generated credentials')
    return output


def execute_project(command):
    try:
        docker(*command, 'up', '-d', 'db', 'capture', 'auth')
        failures, baseline_ok = 0, False
        for phase in ['base', 'aged', 'matrix']:
            if phase == 'aged' and not baseline_ok:
                print(json.dumps({'phase':'aged', 'status':'blocked', 'reason':'baseline_failed'}), flush=True)
                continue
            if COHOST: validate_resources(resource_facts(), startup=False)
            if phase == 'aged':
                sql = "UPDATE auth.sessions SET created_at = now() - interval '25 hours' WHERE user_id IN (SELECT id FROM auth.users WHERE email LIKE 'req227-old-%@example.test');"
                docker(*command, 'exec', '-T', 'db', 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-c', sql)
            print(json.dumps({'phase':phase, 'status':'running'}), flush=True)
            result = docker(*command, 'run', '--rm', '--no-deps', 'contracts', 'node', 'scripts/auth-email/contracts.cjs', phase, timeout=600)
            report = json.loads(result)
            if report.get('environment') != 'req227-isolated-contracts': raise RuntimeError('Unexpected contract report')
            print(json.dumps(report, ensure_ascii=False), flush=True)
            failures += report.get('failed', 1)
            if phase == 'base': baseline_ok = report.get('failed', 1) == 0
        if failures: raise RuntimeError('Native contract failures recorded')
    finally:
        cleanup_project(command)


def cleanup_project(command):
    docker(*command, 'down', '--volumes', '--remove-orphans', monitor=False, timeout=90)
    selector = 'label=com.docker.compose.project=' + command[2]
    for prefix, field in [(('ps','-a'),'{{.ID}}'), (('volume','ls'),'{{.Name}}'), (('network','ls'),'{{.ID}}')]:
        remaining = docker(*prefix, '--filter', selector, '--format', field, monitor=False).strip()
        if remaining: raise RuntimeError('Project cleanup incomplete; use --cleanup with its state directory')
    print(json.dumps({'cleanup':'completed', 'project':command[2]}), flush=True)


def load_cleanup_state(directory):
    directory = Path(directory)
    if directory.is_symlink() or directory.resolve().parent != Path(tempfile.gettempdir()).resolve() or not directory.name.startswith('req227-auth-'):
        raise ValueError('Cleanup accepts only this tool temporary state directory')
    if any((directory/name).is_symlink() for name in ['state.json','compose.json']): raise ValueError('Symlink refused')
    marker = json.loads((directory/'state.json').read_text(encoding='utf-8'))
    raw = (directory/'compose.json').read_bytes()
    if not re.fullmatch(r'req227auth_[a-f0-9]{12}', marker['project']) or hashlib.sha256(raw).hexdigest() != marker['compose_sha256']:
        raise ValueError('Invalid project or changed compose configuration')
    config = json.loads(raw)
    images = {name:value['id'] for name,value in marker['images'].items()}
    expected = build_compose(ROOT, images, config['services']['db']['environment']['POSTGRES_PASSWORD'],
                             config['services']['auth']['environment']['GOTRUE_JWT_SECRET'], cohost=bool(marker.get('cohost')))
    if config != expected: raise ValueError('Cleanup configuration differs from generated isolated stack')
    return marker


def manual_cleanup(directory):
    global CONTEXT
    marker = load_cleanup_state(directory)
    CONTEXT = marker['context']
    endpoint = json.loads(docker('context','inspect','--format','{{json .Endpoints.docker.Host}}', monitor=False))
    validate_host(endpoint, docker('ps','-a','--format','{{.Names}}', monitor=False).splitlines(),
                  socket.gethostname(), docker('info','--format','{{.Name}}', monitor=False).strip(), cohost=marker.get('cohost'))
    cleanup_project(['compose','-p',marker['project'],'-f',str(Path(directory)/'compose.json')])


def container_snapshot():
    # 只取标识/状态，不读容器环境、挂载、日志或生产用户。
    raw = docker('ps', '-a', '--format', '{{.Names}}\t{{.ID}}\t{{.Image}}\t{{.State}}', monitor=False)
    return dict((fields[0], fields[1:]) for line in raw.splitlines()
                if (fields := line.split('\t')) and not fields[0].startswith('req227auth_'))


@contextmanager
def cohost_lock():
    import fcntl  # Linux同机模式专用；锁覆盖预检、拉取、运行、清理与核对。
    descriptor = os.open(COHOST_LOCK, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        try: fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError: raise ValueError('Another cohost run holds the safety lock')
        yield
    finally:
        os.close(descriptor)


def run_stack(cohost=None, check=False):
    if cohost and not check:
        with cohost_lock(): _run_stack(cohost=cohost, check=False)
    else:
        _run_stack(cohost=cohost, check=check)


def resolve_images(cohost=False):
    local = {}
    if cohost:
        raw = docker('image','ls','--no-trunc','--format','{{.Repository}}:{{.Tag}}\t{{.ID}}')
        local = dict(line.split('\t',1) for line in raw.splitlines() if '\t' in line)
    ids, fingerprints = {}, {}
    for name, tag in IMAGES.items():
        if cohost and name == 'auth': reference = AUTH_DIGEST
        elif cohost and tag in local: reference = local[tag]
        else:
            docker('pull', tag)
            reference = tag
        image_id = docker('image','inspect','--format','{{.Id}}', reference).strip()
        if cohost and name == 'auth' and image_id != AUTH_ID: raise ValueError('Verified Auth image ID changed; audit again')
        ids[name] = image_id
        fingerprints[name] = {'tag':tag, 'id':image_id, 'digests':json.loads(docker('image','inspect','--format','{{json .RepoDigests}}',image_id))}
    return ids, fingerprints


def _run_stack(cohost=None, check=False):
    global CONTEXT, COHOST, DOCKER_ROOT
    if not shutil.which('docker'):
        raise RuntimeError('Docker unavailable; this tool needs the reviewed Docker host')
    CONTEXT = docker('context', 'show').strip()
    endpoint = json.loads(docker('context', 'inspect', '--format', '{{json .Endpoints.docker.Host}}'))
    names = docker('ps', '-a', '--format', '{{.Names}}').splitlines()
    validate_host(endpoint, names,
                  hostname=socket.gethostname(), daemon_name=docker('info', '--format', '{{.Name}}').strip(), cohost=cohost)
    if cohost and any(name.startswith('req227auth_') for name in names):
        raise ValueError('Previous test project remains; clean it using its state directory first')
    docker('compose', 'version', '--short')
    COHOST = cohost
    if cohost:
        DOCKER_ROOT = docker('info', '--format', '{{.DockerRootDir}}', monitor=False).strip()
        facts = resource_facts()
        validate_resources(facts)
        controls = docker('info','--format','{{.MemoryLimit}} {{.SwapLimit}} {{.CPUCfsQuota}}', monitor=False).strip().split()
        if controls != ['true','true','true']: raise ValueError('Required memory/swap/CPU controllers unavailable')
        if docker('image','inspect','--format','{{.Id}}', AUTH_DIGEST).strip() != AUTH_ID:
            raise ValueError('Verified Auth image ID changed; audit again')
        print(json.dumps({'preflight':'passed', 'cohost':cohost, 'resources':facts}), flush=True)
    if int(docker('info', '--format', '{{.MemTotal}}')) < 1536 * 1024**2 or shutil.disk_usage(tempfile.gettempdir()).free < 4 * 1024**3:
        raise ValueError('At least 1.5GiB Docker memory and 4GiB temporary disk are required')
    if check:
        print(json.dumps({'status':'checked_only', 'created_containers':False}), flush=True)
        return
    before = container_snapshot() if cohost else {}
    # ---- 同机复用已有tag对应image ID，只下载缺失的测试镜像 ----
    ids, fingerprints = resolve_images(cohost=bool(cohost))
    temp = Path(tempfile.mkdtemp(prefix='req227-auth-'))
    os.chmod(temp, 0o700)
    project = 'req227auth_' + secrets.token_hex(6)
    if cohost: validate_resources(resource_facts())
    compose = build_compose(ROOT, ids, secrets.token_hex(32), secrets.token_hex(32), cohost=bool(cohost))
    config = temp / 'compose.json'
    config.write_text(json.dumps(compose, ensure_ascii=False), encoding='utf-8'); os.chmod(config, 0o600)
    marker = {'project': project, 'compose_sha256': hashlib.sha256(config.read_bytes()).hexdigest(),
              'images': fingerprints, 'context':CONTEXT, 'cohost':cohost}
    (temp / 'state.json').write_text(json.dumps(marker), encoding='utf-8')
    command = ['compose', '-p', project, '-f', str(config)]
    print(json.dumps({'state_directory': str(temp), 'images': fingerprints}, ensure_ascii=False), flush=True)
    try:
        execute_project(command)
    finally:
        if cohost:
            after = container_snapshot()
            changed = [name for name in before if after.get(name) != before[name]]
            print(json.dumps({'existing_container_identity_state_unchanged':not changed, 'changed_names':changed}), flush=True)
            if changed: raise RuntimeError('Existing container identity/state changed; inspect without automatic repair')


def interrupted(signum, frame):
    raise KeyboardInterrupt()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run', action='store_true', help='run one isolated stack; production host needs explicit --cohost')
    parser.add_argument('--check', action='store_true', help='read-only host/resource preflight; no pulls or containers')
    parser.add_argument('--cohost', choices=['VM-4-5-ubuntu'], help='explicitly opt into the reviewed constrained cohost profile')
    parser.add_argument('--cleanup', metavar='STATE_DIRECTORY', help='verify generated configuration and clean only its project')
    args = parser.parse_args()
    if sum([bool(args.run),bool(args.check),bool(args.cleanup)]) > 1: parser.error('Choose --check, --run or --cleanup')
    for signum in [signal.SIGTERM, getattr(signal, 'SIGHUP', signal.SIGTERM)]: signal.signal(signum, interrupted)
    if not (args.run or args.check or args.cleanup):
        print('Use --check or --run. No action performed.')
    else:
        try:
            if args.cleanup: manual_cleanup(args.cleanup)
            else: run_stack(cohost=args.cohost, check=args.check)
        except KeyboardInterrupt:
            print(json.dumps({'status':'interrupted', 'reason':'Cleanup attempted; verify cleanup result above'}))
            raise SystemExit(130)
        except Exception as error:
            print(json.dumps({'status': 'not_passed', 'reason': str(error) if isinstance(error, (ValueError, RuntimeError)) else type(error).__name__}))
            raise SystemExit(1)
