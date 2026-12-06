"""REQ-227最终隔离集成；--check无创建，--run须人工明确授权。"""
import argparse
from contextlib import redirect_stdout
import hashlib
import io
import importlib.util
import json
from pathlib import Path
import re
import signal
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'auth-email'))
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,path)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module
stack=load('req227_final_stack',HERE.parent/'auth-email/stack.py')
integration_profile=load('req227_final_profile',HERE/'profile.py')

original_build=stack.build_compose
original_resolve=stack.resolve_images
original_resources=stack.validate_resources
SELECTED_PHASES=('sdk','native','direct','limits')

def resources(facts,startup=True):
    original_resources(facts,startup=startup)
    if startup and facts['available']<1664*1024**2:
        raise ValueError('Final seven-service profile needs at least 1664MiB available memory')

def build(*args,**kwargs): return integration_profile.build(original_build,*args,**kwargs)

def resolve(cohost=False):
    if not cohost: raise ValueError('Final profile requires the explicitly reviewed cohost')
    extra,extra_fingerprints=integration_profile.existing_images(stack)
    integration_profile.validate_caddy_syntax(stack,stack.ROOT)
    ids,fingerprints=original_resolve(cohost=cohost)
    return dict(ids,**extra),dict(fingerprints,**extra_fingerprints)

def phase(command,name):
    print(json.dumps({'phase':name,'status':'running'}),flush=True)
    result=stack.docker(*command,'run','--rm','--no-deps','contracts','node',
                       'scripts/auth-email-integration/cases/main.cjs',name,timeout=600)
    report=json.loads(result)
    if report.get('environment')!='req227-final-integration' or report.get('phase')!=name:
        raise RuntimeError('Unexpected integration report')
    print(json.dumps(report,ensure_ascii=False),flush=True)
    return report.get('failed',1)

def failure_states(command):
    # 只查本轮标签的固定状态字段；不读环境、日志、命令或错误字符串。
    try:
        project=command[2]
        if not re.fullmatch(r'req227auth_[a-f0-9]{12}',project):raise ValueError('invalid diagnostic project')
        ids=stack.docker('ps','-a','--filter','label=com.docker.compose.project='+project,
                         '--format','{{.ID}}',timeout=10).split()
        values=[]
        format='{{index .Config.Labels "com.docker.compose.service"}}\t{{.State.Status}}\t{{.State.ExitCode}}\t{{.State.OOMKilled}}\t{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}'
        for identifier in ids:
            if not re.fullmatch(r'[a-f0-9]{12,64}',identifier):raise ValueError('invalid diagnostic id')
        raw=stack.docker('inspect','--type','container','--format',format,*ids,timeout=10) if ids else ''
        for line in raw.splitlines():
            fields=line.strip().split('\t')
            if len(fields)!=5 or fields[0] not in {'auth','db','capture','contracts','rest','edge','website'}:
                raise ValueError('unexpected diagnostic fields')
            service,status,exit_code,oom,health=fields
            if status not in {'created','running','paused','restarting','removing','exited','dead'} or not exit_code.isdigit():raise ValueError('unexpected diagnostic state')
            if oom not in {'true','false'} or health not in {'none','starting','healthy','unhealthy'}:raise ValueError('unexpected diagnostic state')
            values.append({'service':service,'status':status,'exit_code':int(exit_code),'oom_killed':oom=='true','health':health})
        print(json.dumps({'diagnostic_container_states':values}),flush=True)
    except Exception:
        print(json.dumps({'diagnostic_container_states':'unavailable_no_raw_output'}),flush=True)

def execute(command):
    failures=0
    try:
        stack.docker(*command,'up','-d','db','capture','rest','edge','website','auth')
        if phase(command,'ready'):
            failure_states(command)
            raise RuntimeError('Native integration readiness failed')
        stack.docker(*command,'exec','-T','db','psql','-X','-v','ON_ERROR_STOP=1','-U','postgres',
                     '-f','/integration-fixtures/setup.sql')
        source=stack.ROOT/'sql/schema_baseline_v1.sql'
        print(json.dumps({'loaded_schema_source':'sql/schema_baseline_v1.sql',
                          'sha256':hashlib.sha256(source.read_bytes()).hexdigest(),
                          'production_schema_equivalence':False}),flush=True)
        if phase(command,'schema'): raise RuntimeError('Isolated schema readiness failed')
        for name in SELECTED_PHASES:
            failures+=phase(command,name)
        if failures: raise RuntimeError('Integration assertions failed; see safe reports')
    finally: stack.cleanup_project(command)

stack.build_compose=build
stack.resolve_images=resolve
stack.execute_project=execute
stack.validate_resources=resources

def checked_only(cohost):
    # 先完成原check，再核额外镜像；所有检查完成前不打印最终checked_only。
    output=io.StringIO()
    with redirect_stdout(output): stack.run_stack(cohost=cohost,check=True)
    _,images=integration_profile.existing_images(stack)
    integration_profile.validate_caddy_syntax(stack,stack.ROOT)
    for line in output.getvalue().splitlines():
        value=json.loads(line)
        if value.get('status')!='checked_only': print(json.dumps(value),flush=True)
    print(json.dumps({'status':'integration_checked_only','created_containers':False,
                      'total_memory_limit_mib':848,'total_cpu_limit':1.45,'caddy_candidate_adapted':True,
                      'additional_running_images':images}),flush=True)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    group=parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--check',action='store_true')
    group.add_argument('--run',action='store_true')
    group.add_argument('--cleanup')
    parser.add_argument('--cohost',choices=['VM-4-5-ubuntu'])
    parser.add_argument('--retry-failed',action='store_true',help='retry the remaining SDK security chain only, reusing passed native evidence')
    args=parser.parse_args()
    if args.retry_failed:
        if not args.run:parser.error('--retry-failed requires --run')
        global SELECTED_PHASES
        SELECTED_PHASES=('sdk-security',)
        print(json.dumps({'execution_scope':'retry_failed_only','phases':SELECTED_PHASES,
                          'reused_passed':'all native TTL including reauth599, resend/replay/24h, direct and limits'}),flush=True)
    for signum in [signal.SIGTERM,getattr(signal,'SIGHUP',signal.SIGTERM)]: signal.signal(signum,stack.interrupted)
    try:
        if args.cleanup: stack.manual_cleanup(args.cleanup)
        elif not args.cohost: parser.error('Provide the reviewed --cohost; no resources created')
        elif args.check: checked_only(args.cohost)
        else: stack.run_stack(cohost=args.cohost)
    except KeyboardInterrupt:
        print(json.dumps({'status':'interrupted','reason':'verify project cleanup result'}));return 130
    except Exception as error:
        print(json.dumps({'status':'not_passed','reason':str(error) if isinstance(error,(ValueError,RuntimeError)) else type(error).__name__}));return 1
    return 0

if __name__=='__main__': sys.exit(main())
