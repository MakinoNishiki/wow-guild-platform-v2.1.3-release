#!/usr/bin/env python3
"""REQ-220：仅在现有服务器开通固定版本资源网址，不重建容器。"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time

VERSION = '20261203-v1'
PREFIX = '/static-resources/' + VERSION
MARKER = '# WB_RESOURCE_VERSION_20261203_v1'
CADDY = Path('/opt/supabase/volumes/proxy/caddy/Caddyfile')
ROOT = Path('/opt/wowbutler-resources')
PATHS = ('/font-manager/originals/', '/font-manager/office/', '/assets/decor-models/', '/assets/decor-icons/', '/assets/decor-brand/')
SAMPLES = (
    ('font-manager/originals/changaone.ttf', '7ac4d26a3a45b4731904b59cbb8a9cc15b7b70d447fc2b5dda40ef17c5d2e16d'),
    ('font-manager/office/caladea.ttf', 'f1e899278b7b4491aba5b6a8253c4b04c050cc59b21865be5c37559a775153cd'),
    ('assets/decor-models/catalog/199809.glb', '022037e002fd02e0fc6d17859dce3e4eda79a1564cdeff2020597dbb481d6a83'),
    ('assets/decor-icons/_placeholder.png', '10e933c4e78ad1c326246499fe056c280cba4de5a4c27fbe1ce136016d2fc9ee'),
    ('assets/decor-brand/wm-horde.png', 'a695b15189ea446db43c597add0611436013017471fac5e1edac72ba15264458'),
)


def command(args):
    result = subprocess.run([str(a) for a in args], capture_output=True, timeout=120)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors='replace').strip())
    return result.stdout


def versioned_config(text):
    if MARKER in text:
        raise RuntimeError('固定版本入口已存在，停止重复修改。')
    matches = list(re.finditer(r'(?ms)^https://wow\.ddctl\.com[ \t]*\{\n(.*?)^\}', text))
    if len(matches) != 1:
        raise RuntimeError('目标站点块不唯一。')
    match = matches[0]
    body = match[1]
    roots = re.findall(r'(?m)^\s*root \* (/srv/wowbutler-resources/20261203-[A-Za-z0-9]{6})\s*$', body)
    if len(roots) != 1 or body.count('# WB_RESOURCE_FILES') != 1:
        raise RuntimeError('现有资源路由与已验收结构不同，停止修改。')
    block = '\n'.join([
        '    ' + MARKER,
        '    @wb_resource_version path ' + ' '.join(PREFIX + p + '*' for p in PATHS),
        '    handle @wb_resource_version {',
        '        uri strip_prefix ' + PREFIX,
        '        root * ' + roots[0],
        '        header Cache-Control "public, max-age=31536000, immutable"',
        '        @wb_version_ttf path *.ttf',
        '        header @wb_version_ttf Content-Type font/ttf',
        '        @wb_version_otf path *.otf',
        '        header @wb_version_otf Content-Type font/otf',
        '        @wb_version_glb path *.glb',
        '        header @wb_version_glb Content-Type model/gltf-binary',
        '        file_server',
        '    }', ''
    ])
    return text[:match.start(1)] + block + body + text[match.end(1):], roots[0]


def caddy_action(action, config):
    # 沿用当前容器入口的密码处理，只输出校验/重载结果，不输出环境变量。
    shell = ('PROXY_AUTH_PASSWORD="$(caddy hash-password --plaintext "$PROXY_AUTH_PASSWORD")"; '
             'export PROXY_AUTH_PASSWORD; caddy "$1" --config "$2" --adapter caddyfile')
    command(['docker', 'exec', 'supabase-caddy', '/bin/sh', '-ec', shell,
             'resource-version', action, '/etc/caddy/' + config.name])


def replace_file(target, content):
    stat = target.stat()
    fd, name = tempfile.mkstemp(prefix=target.name + '.version-', dir=target.parent)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.chmod(name, stat.st_mode & 0o777)
        if hasattr(os, 'chown'):
            os.chown(name, stat.st_uid, stat.st_gid)
        os.replace(name, target)
    finally:
        if os.path.exists(name):
            os.unlink(name)


def verify_origin():
    for name, expected in SAMPLES:
        data = command(['curl', '--fail', '--silent', '--show-error', '--max-time', '30',
                        '--noproxy', '*', '--resolve', 'wow.ddctl.com:443:127.0.0.1',
                        'https://wow.ddctl.com' + PREFIX + '/' + name])
        if hashlib.sha256(data).hexdigest() != expected:
            raise RuntimeError('版本入口哈希不符：' + name)
        print('  Origin SHA256 OK: ' + name, flush=True)


def activate(target, candidate, backup, verify):
    original_hash = hashlib.sha256(backup.read_bytes()).digest()
    if hashlib.sha256(target.read_bytes()).digest() != original_hash:
        raise RuntimeError('配置已被其他操作修改，停止覆盖。')
    try:
        replace_file(target, candidate.read_bytes())
        caddy_action('reload', target)
        verify()
    except BaseException:
        print('  Reload/check failed; restoring previous Caddy configuration.', flush=True)
        replace_file(target, backup.read_bytes())
        caddy_action('reload', target)
        raise


def deployment_summary():
    script = Path('/usr/local/sbin/deploy-wow-cn')
    if not script.is_file():
        return {'scriptExists': False}
    text = script.read_text()
    return {'scriptExists': True, 'codeDirectoryMentioned': '/opt/wow-guild-platform' in text,
            'fastForwardOnlyMentioned': '--ff-only' in text,
            'gitCleanMentioned': bool(re.search(r'git\s+(?:-C\s+\S+\s+)?clean\b', text)),
            'resourceRootMentioned': str(ROOT) in text}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', help='校验后重载 Caddy；默认只预检')
    options = parser.parse_args()
    if not hasattr(os, 'geteuid') or os.geteuid() != 0:
        raise RuntimeError('请在服务器使用 sudo python3 执行。')
    info = json.loads(command(['docker', 'inspect', 'supabase-caddy']))[0]
    mounts = [m for m in info['Mounts'] if m['Destination'] == '/srv/wowbutler-resources']
    if len(mounts) != 1 or mounts[0]['Source'] != str(ROOT / 'releases') or mounts[0]['RW']:
        raise RuntimeError('既有只读资源挂载不符。')
    original = CADDY.read_text()
    changed, root = versioned_config(original)
    host = ROOT / 'releases' / Path(root).name
    for name, expected in SAMPLES:
        if hashlib.sha256((host / name).read_bytes()).hexdigest() != expected:
            raise RuntimeError('源站原件不匹配：' + name)
    parent = ROOT / 'backups'
    parent.mkdir(mode=0o700, exist_ok=True)
    backup = Path(tempfile.mkdtemp(prefix='resource-version-' + time.strftime('%Y%m%d-%H%M%S') + '-', dir=parent))
    shutil.copy2(CADDY, backup / 'Caddyfile')
    candidate = CADDY.with_name('Caddyfile.version-' + backup.name + '.candidate')
    try:
        candidate.write_text(changed)
        candidate.chmod(0o600)
        print('Stage 1/2: validating candidate configuration', flush=True)
        caddy_action('validate', candidate)
        summary = deployment_summary()
        print('  Deployment inspection (no secrets): ' + json.dumps(summary), flush=True)
        if not options.apply:
            print('Preflight passed. Add --apply to activate. Backup: ' + str(backup))
            return
        print('Stage 2/2: graceful Caddy reload; no container recreation', flush=True)
        activate(CADDY, candidate, backup / 'Caddyfile', verify_origin)
        report = {'release': VERSION, 'root': root, 'originSamplesVerified': len(SAMPLES), 'deploymentInspection': summary}
        (backup / 'verification.json').write_text(json.dumps(report, indent=2) + '\n')
        print('PASS fixed resource version active: ' + PREFIX)
        print('Verification report: ' + str(backup / 'verification.json'))
    finally:
        candidate.unlink(missing_ok=True)


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print('ERROR: ' + str(error))
        raise SystemExit(1)
