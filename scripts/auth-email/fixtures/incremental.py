"""REQ-227 新增原生边界合同；不重跑已通过的 323 项核心矩阵。"""
import argparse
import json
import signal
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import stack

original_build = stack.build_compose

def build_boundary(*args, **kwargs):
    config = original_build(*args, **kwargs)
    # 独立测试配置，不是生产建议值；手工 cleanup 必须使用本入口重建同一指纹。
    env = config['services']['auth']['environment']
    env['GOTRUE_JWT_EXP'] = '300'
    env['GOTRUE_RATE_LIMIT_VERIFY'] = '1'
    return config

def execute_boundary(command):
    try:
        stack.docker(*command, 'up', '-d', 'db', 'capture', 'auth')
        for phase in ['seed', 'check']:
            if phase == 'check':
                sql = """BEGIN;
UPDATE auth.users SET confirmation_sent_at=now()-interval '610 seconds' WHERE email='req227-expired-1@example.test';
UPDATE auth.users SET confirmation_sent_at=now()-interval '590 seconds' WHERE email='req227-valid-2@example.test';
UPDATE auth.users SET confirmation_sent_at=now()-interval '61 seconds' WHERE email LIKE 'req227-rotation-%@example.test';
UPDATE auth.users SET recovery_sent_at=now()-interval '610 seconds' WHERE email LIKE 'req227-recover-expired-%@example.test';
UPDATE auth.users SET recovery_sent_at=now()-interval '590 seconds' WHERE email LIKE 'req227-recover-valid-%@example.test';
UPDATE auth.users SET reauthentication_sent_at=now()-interval '610 seconds' WHERE email LIKE 'req227-reauth-expired-%@example.test';
UPDATE auth.users SET reauthentication_sent_at=now()-interval '590 seconds' WHERE email LIKE 'req227-reauth-valid-%@example.test';
UPDATE auth.sessions SET created_at=now()-interval '25 hours' WHERE user_id IN (SELECT id FROM auth.users WHERE email LIKE 'req227-reauth-%@example.test');
UPDATE auth.sessions SET created_at=now()-interval '23 hours 59 minutes' WHERE user_id IN (SELECT id FROM auth.users WHERE email LIKE 'req227-before24-%@example.test');
UPDATE auth.sessions SET created_at=now()-interval '24 hours 1 minute' WHERE user_id IN (SELECT id FROM auth.users WHERE email LIKE 'req227-after24-%@example.test');
COMMIT;"""
                stack.docker(*command, 'exec', '-T', 'db', 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', input=sql)
            print(json.dumps({'phase':'incremental_'+phase,'status':'running'}), flush=True)
            raw = stack.docker(*command, 'run', '--rm', '--no-deps', 'contracts', 'node',
                               'scripts/auth-email/fixtures/incremental.cjs', phase, timeout=600)
            report = json.loads(raw)
            if report.get('environment') != 'req227-isolated-boundaries':
                raise RuntimeError('Unexpected boundary report')
            print(json.dumps(report, ensure_ascii=False), flush=True)
            if report.get('failed',1): raise RuntimeError('Incremental native contract failed')
    finally:
        stack.cleanup_project(command)

stack.build_compose = build_boundary
stack.execute_project = execute_boundary

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--check',action='store_true')
    group.add_argument('--run',action='store_true')
    group.add_argument('--cleanup')
    parser.add_argument('--cohost',choices=['VM-4-5-ubuntu'])
    args = parser.parse_args()
    for sig in [signal.SIGTERM, getattr(signal,'SIGHUP',signal.SIGTERM)]: signal.signal(sig,stack.interrupted)
    try:
        if args.cleanup: stack.manual_cleanup(args.cleanup)
        else: stack.run_stack(cohost=args.cohost,check=args.check)
    except KeyboardInterrupt:
        print(json.dumps({'status':'interrupted','reason':'verify cleanup result'})); sys.exit(130)
    except Exception as error:
        print(json.dumps({'status':'not_passed','reason':str(error) if isinstance(error,(ValueError,RuntimeError)) else type(error).__name__})); sys.exit(1)
