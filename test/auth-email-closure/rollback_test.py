"""REQ-227：在自有临时Git仓库演练已审阅部署算法；不运行生产脚本。"""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


class DeploymentModel:
    def __init__(self, root):
        self.root = root.resolve()
        self.code = self.root / 'website'
        self.source = self.root / 'source'
        self.origin = self.root / 'origin.git'
        self.restarts = []
        # -C不能抵消GIT_DIR等外部注入；清除继承的Git定位/配置再固定测试环境。
        self.env = {key: value for key, value in os.environ.items()
                    if not key.upper().startswith('GIT_')}
        self.env.update(GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL=os.devnull,
                        GIT_TERMINAL_PROMPT='0')
        self.git(self.root, 'init', '-b', 'master', str(self.source))
        self.git(self.source, 'config', 'user.name', 'Synthetic REQ227')
        self.git(self.source, 'config', 'user.email', 'synthetic@example.test')
        (self.source / '.gitignore').write_text('.env\n', encoding='utf-8')
        (self.source / 'server.cjs').write_text('module.exports = 1;\n', encoding='utf-8')
        self.git(self.source, 'add', '.')
        self.git(self.source, 'commit', '-m', 'synthetic baseline')
        self.git(self.root, 'clone', '--bare', str(self.source), str(self.origin))
        self.git(self.root, 'clone', '--no-hardlinks', str(self.origin), str(self.code))
        self.before = self.git(self.code, 'rev-parse', 'HEAD')
        (self.code / '.env').write_bytes(b'AUTH_EMAIL_MODE=off\n')
        self.config = self.root / 'auth-settings.fixture'
        self.config.write_bytes(b'confirmation=false\n')

    def git(self, cwd, *args):
        resolved = Path(cwd).resolve()
        if not resolved.is_relative_to(self.root):
            raise AssertionError('test Git target escaped owned root')
        return subprocess.check_output(['git', '-C', str(resolved), *args],
                                       env=self.env, stderr=subprocess.DEVNULL,
                                       text=True, encoding='utf-8').strip()

    def advance(self, broken=False):
        (self.source / 'server.cjs').write_text(
            'const = broken;\n' if broken else 'module.exports = 2;\n', encoding='utf-8')
        self.git(self.source, 'add', 'server.cjs')
        self.git(self.source, 'commit', '-m', 'synthetic candidate')
        # 仅从自有本地路径取对象；不用push，也不连接GitHub。
        self.git(self.origin, 'fetch', str(self.source), 'master:master')
        return self.git(self.source, 'rev-parse', 'HEAD')

    def restart(self, label):
        # 容器重启是明确替身；没有Docker调用。
        self.restarts.append(label)

    def deploy(self, *, pre_health=True, restart_ok=True,
               post_health=True, rollback_health=True):
        if not pre_health:
            return 'pre_health_failed'
        if self.git(self.code, 'status', '--porcelain', '--untracked-files=no'):
            return 'dirty_refused'
        if self.git(self.code, 'ls-files', '.env'):
            return 'tracked_env_refused'
        old = self.git(self.code, 'rev-parse', 'HEAD')
        assert Path(self.git(self.code, 'remote', 'get-url', 'origin')).resolve() == self.origin
        self.git(self.code, 'fetch', '--prune', 'origin')
        target = self.git(self.code, 'rev-parse', 'origin/master')
        if old == target:
            return 'unchanged_no_restart'
        self.git(self.code, 'merge-base', '--is-ancestor', old, target)
        self.git(self.code, 'merge', '--ff-only', target)
        syntax = subprocess.run(['node', '--check', str(self.code / 'server.cjs')],
                                env=self.env, stdout=subprocess.DEVNULL,
                                stderr=subprocess.DEVNULL, check=False).returncode == 0
        if syntax:
            self.restart('candidate')
        if syntax and restart_ok and post_health:
            return 'deployed'
        # reset只允许在已确认的自有临时clone内；对应生产脚本已审阅语义。
        assert self.code.parent == self.root and self.code.name == 'website'
        self.git(self.code, 'reset', '--hard', old)
        self.restart('rollback')
        return 'rolled_back' if rollback_health else 'rollback_unhealthy'


class RollbackTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='req227-rollback-model-')
        self.root = Path(self.temp.name).resolve()
        self.assertEqual(self.root.parent, Path(tempfile.gettempdir()).resolve())
        self.assertTrue(self.root.name.startswith('req227-rollback-model-'))
        self.addCleanup(self.cleanup_owned_root)
        self.model = DeploymentModel(self.root)

    def cleanup_owned_root(self):
        # Windows递归清理前再次核对最终绝对目录，不删除任何仓库/生产路径。
        self.assertEqual(self.root.parent, Path(tempfile.gettempdir()).resolve())
        self.assertTrue(self.root.name.startswith('req227-rollback-model-'))
        self.assertFalse(self.root.is_symlink())
        self.temp.cleanup()

    def assert_private_config_preserved(self):
        self.assertEqual((self.model.code / '.env').read_bytes(), b'AUTH_EMAIL_MODE=off\n')
        self.assertEqual(self.model.config.read_bytes(), b'confirmation=false\n')

    def test_preflight_failure_does_not_update_or_restart(self):
        self.model.advance()
        self.assertEqual(self.model.deploy(pre_health=False), 'pre_health_failed')
        self.assertEqual(self.model.git(self.model.code, 'rev-parse', 'HEAD'), self.model.before)
        self.assertEqual(self.model.restarts, [])

    def test_same_revision_does_not_reload_env(self):
        self.assertEqual(self.model.deploy(), 'unchanged_no_restart')
        self.assertEqual(self.model.restarts, [])
        self.assert_private_config_preserved()

    def test_dirty_tracked_code_is_not_reset(self):
        self.model.advance()
        (self.model.code / 'server.cjs').write_text('local change', encoding='utf-8')
        self.assertEqual(self.model.deploy(), 'dirty_refused')
        self.assertEqual((self.model.code / 'server.cjs').read_text(), 'local change')
        self.assertEqual(self.model.restarts, [])

    def test_tracked_env_is_refused(self):
        self.model.git(self.model.code, 'config', 'user.name', 'Synthetic REQ227')
        self.model.git(self.model.code, 'config', 'user.email', 'synthetic@example.test')
        (self.model.code / '.gitignore').write_text('', encoding='utf-8')
        self.model.git(self.model.code, 'add', '.gitignore', '.env')
        self.model.git(self.model.code, 'commit', '-m', 'synthetic bad tracked env')
        self.assertEqual(self.model.deploy(), 'tracked_env_refused')
        self.assertEqual(self.model.restarts, [])

    def test_success_fast_forwards_and_preserves_private_config(self):
        target = self.model.advance()
        self.assertEqual(self.model.deploy(), 'deployed')
        self.assertEqual(self.model.git(self.model.code, 'rev-parse', 'HEAD'), target)
        self.assertEqual(self.model.restarts, ['candidate'])
        self.assert_private_config_preserved()

    def test_real_node_syntax_failure_rolls_back_without_candidate_restart(self):
        self.model.advance(broken=True)
        self.assertEqual(self.model.deploy(), 'rolled_back')
        self.assertEqual(self.model.git(self.model.code, 'rev-parse', 'HEAD'), self.model.before)
        self.assertEqual(self.model.restarts, ['rollback'])
        self.assert_private_config_preserved()

    def test_restart_failure_rolls_back(self):
        self.model.advance()
        self.assertEqual(self.model.deploy(restart_ok=False), 'rolled_back')
        self.assertEqual(self.model.git(self.model.code, 'rev-parse', 'HEAD'), self.model.before)
        self.assertEqual(self.model.restarts, ['candidate', 'rollback'])
        self.assert_private_config_preserved()

    def test_post_health_failure_rolls_back(self):
        self.model.advance()
        self.assertEqual(self.model.deploy(post_health=False), 'rolled_back')
        self.assertEqual(self.model.git(self.model.code, 'rev-parse', 'HEAD'), self.model.before)
        self.assert_private_config_preserved()

    def test_rollback_health_failure_is_not_success(self):
        self.model.advance()
        self.assertEqual(self.model.deploy(post_health=False, rollback_health=False),
                         'rollback_unhealthy')
        self.assertEqual(self.model.git(self.model.code, 'rev-parse', 'HEAD'), self.model.before)
        self.assert_private_config_preserved()


if __name__ == '__main__':
    unittest.main()
