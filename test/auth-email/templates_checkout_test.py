"""BUG-186：在临时 Git 仓库检验邮件检出字节，不读写业务仓库的索引或配置。"""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]


class TemplateCheckoutTests(unittest.TestCase):
    def test_clean_checkout_keeps_template_fingerprints(self):
        manifest = json.loads((ROOT / 'auth-email/manifest.json').read_bytes())
        files = {Path('auth-email/templates') / item['file']: item['sha256']
                 for item in manifest['templates']}
        env = {k: v for k, v in os.environ.items() if not k.upper().startswith('GIT_')}
        env.update(GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL=os.devnull,
                   GIT_ATTR_NOSYSTEM='1', GIT_TERMINAL_PROMPT='0')
        with tempfile.TemporaryDirectory() as temp:
            repo = Path(temp)

            def git(*args):
                subprocess.run(['git', '-c', 'core.attributesFile=' + os.devnull, *args],
                               cwd=repo, env=env, check=True, stdout=subprocess.DEVNULL)

            git('init', '--quiet')
            (repo / 'auth-email/templates').mkdir(parents=True)
            for path in [Path('.gitattributes'), *files]:
                (repo / path).write_bytes((ROOT / path).read_bytes())
            git('-c', 'core.autocrlf=false', 'add', '--', '.gitattributes', 'auth-email/templates')
            for mode in ('true', 'false', 'input'):
                with self.subTest(autocrlf=mode):
                    git('-c', 'core.autocrlf=' + mode, 'checkout-index', '--all', '--prefix=' + mode + '/')
                    for path, expected in files.items():
                        body = (repo / mode / path).read_bytes()
                        self.assertFalse(b'\r' in body, str(path))
                        self.assertEqual(hashlib.sha256(body).hexdigest(), expected, str(path))
