"""只验证新增边界入口的 profile 和清理调度，不启动 Docker。"""
import importlib.util
import io
import json
from contextlib import redirect_stdout
from pathlib import Path
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('req227_incremental', ROOT / 'scripts/auth-email/fixtures/incremental.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class IncrementalTests(unittest.TestCase):
    def test_new_profile_keeps_internal_stack_and_only_changes_test_rates(self):
        images = {key:'sha256:'+letter*64 for key,letter in [('auth','a'),('db','b'),('node','c')]}
        config = module.build_boundary(ROOT,images,'d'*64,'e'*64,cohost=True)
        self.assertEqual(config['networks'],{'isolated':{'internal':True}})
        self.assertEqual(config['services']['auth']['environment']['GOTRUE_RATE_LIMIT_VERIFY'],'1')
        self.assertEqual(config['services']['auth']['environment']['GOTRUE_JWT_EXP'],'300')
        self.assertFalse(any('ports' in item for item in config['services'].values()))
        self.assertEqual(config['services']['contracts']['mem_limit'],'128m')

    def test_only_incremental_phases_run_and_failure_still_cleans_project(self):
        commands=[]
        def docker(*args,**kwargs):
            commands.append(args)
            if 'run' in args: return json.dumps({'environment':'req227-isolated-boundaries','failed':1})
            return ''
        with patch.object(module.stack,'docker',docker), patch.object(module.stack,'cleanup_project') as cleanup, redirect_stdout(io.StringIO()):
            with self.assertRaises(RuntimeError): module.execute_boundary(['compose','-p','synthetic'])
            cleanup.assert_called_once_with(['compose','-p','synthetic'])
        runs=[item for item in commands if 'run' in item]
        self.assertEqual(len(runs),1)
        self.assertEqual(runs[0][-1],'seed')
        self.assertFalse(any(phase in runs[0] for phase in ['base','aged','matrix']))

if __name__ == '__main__': unittest.main()
