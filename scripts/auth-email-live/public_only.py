"""REQ-226单封人工验收；复用首轮源码，只启动一个临时Node容器。"""
import argparse
import getpass
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import signal
import socket
import sys
import tempfile

HOST='VM-4-5-ubuntu'
BUNDLE=Path('/tmp/req227-smtp-bundle.Pq6Lok')
PRIOR=Path('/tmp/req227-smtp-lmcgg4wh/evidence.json')
CLAIM=Path('/tmp/req227-smtp-continuation-92f7bdb27b17.json')
NODE_ID='sha256:fb419a5d2f1d0d7ebb463275ecb1b4e71b70ecc6b8afa26e48cbe8918cfd944b'
PINS={
 'lib/email/config.cjs':'4a2228f61faf1b78583c7438fc60a0e06aed447e5e9b43dc114d06c89a47f3eb',
 'lib/email/errors.cjs':'b60148108cd9e6f63dffaba645f3f8d61a29f883cd6b7b7e4b47a5921dbcfb3d',
 'lib/email/index.cjs':'37d1cf61c34a90b548b439e2db72ad6bc22d514f4ef3cadbcf281e0a470f8d7b',
 'lib/email/resend.cjs':'eb374d8341925f0577aa50dafda20060352c9bd9f9de312743133f499504d319',
 'lib/email/validation.cjs':'3e5eb841880d3477b3a41f641902df0106f4d54da64c9710b3288f74b837a623',
 'scripts/email/smoke.cjs':'9848b13826be591a0e01bca1d34dd3d2e833a8c6c83856ac7babe9fcb13de38f',
 'scripts/auth-email/stack.py':'a1f31ad7417e4421d0a2afafd84c21a3de2b7db2c6d4e2426a1dce722d7c918f'}
ENV_NAMES=['RESEND_API_KEY','EMAIL_SMOKE_TO','EMAIL_FROM_ADDRESS','EMAIL_FROM_NAME',
           'EMAIL_SMOKE_SUBJECT','EMAIL_SMOKE_TEXT','EMAIL_SMOKE_IDEMPOTENCY_KEY']

def emit(value):print(json.dumps(value,ensure_ascii=False),flush=True)

def verify_bundle(bundle):
    bundle=Path(bundle)
    if bundle.is_symlink() or bundle.resolve()!=bundle.absolute():raise ValueError('original_bundle_link_refused')
    if any((bundle/name).is_symlink() for name in ['lib','lib/email','scripts','scripts/email','scripts/auth-email']):
        raise ValueError('mounted_source_parent_link_refused')
    for name,expected in PINS.items():
        path=bundle/name
        if path.is_symlink() or not path.resolve().is_relative_to(bundle.resolve()) or hashlib.sha256(path.read_bytes()).hexdigest()!=expected:
            raise ValueError('original_email_source_fingerprint_differs')
    for directory in ['lib/email','scripts/email']:
        expected={name for name in PINS if name.startswith(directory+'/')}
        actual=set()
        for path in (bundle/directory).rglob('*'):
            if path.is_symlink() or not path.is_file():raise ValueError('unexpected_mounted_source_entry')
            actual.add(path.relative_to(bundle).as_posix())
        if actual!=expected:raise ValueError('unexpected_mounted_source_file')

def check_prior(path=PRIOR):
    path=Path(path)
    if path.is_symlink() or path.resolve()!=path.absolute() or not path.is_file():raise ValueError('original_safe_evidence_required')
    value=json.loads(path.read_text(encoding='utf-8'));rows=value.get('mail',[])
    if value.get('environment')!='req227-resend-live' or value.get('authorizationBudget')!=7 or len(rows)!=3:
        raise ValueError('prior_budget_must_be_three_of_seven')
    if value.get('status')!='stopped_no_retry' or value.get('projectCleanup')!='completed' or value.get('existingContainerIdentityStateUnchanged') is not True:
        raise ValueError('prior_run_or_cleanup_unconfirmed')
    if any(row.get('slot')!=n+1 or row.get('requestStatus')!=200 for n,row in enumerate(rows)):
        raise ValueError('prior_spend_differs')

def preflight():
    verify_bundle(BUNDLE);check_prior()
    if CLAIM.exists() or CLAIM.is_symlink():raise ValueError('public_or_remaining_mode_already_claimed_no_retry')
    if 'RESEND_API_KEY' in os.environ:raise ValueError('unset_inherited_resend_key_before_private_input')
    spec=importlib.util.spec_from_file_location('req226_public_stack',BUNDLE/'scripts/auth-email/stack.py')
    stack=importlib.util.module_from_spec(spec);spec.loader.exec_module(stack)
    stack.CONTEXT=stack.docker('context','show').strip()
    endpoint=json.loads(stack.docker('context','inspect','--format','{{json .Endpoints.docker.Host}}'))
    names=stack.docker('ps','-a','--format','{{.Names}}').splitlines()
    stack.validate_host(endpoint,names,socket.gethostname(),stack.docker('info','--format','{{.Name}}').strip(),cohost=HOST)
    if any(n.startswith(('req227smtp_','req226public_')) for n in names):raise ValueError('previous_live_test_container_remains')
    stack.COHOST=HOST;stack.DOCKER_ROOT=stack.docker('info','--format','{{.DockerRootDir}}').strip()
    facts=stack.resource_facts();stack.validate_resources(facts,startup=False)
    if facts['available']<1024*1024**2:raise ValueError('available_memory_below_one_gib')
    controls=stack.docker('info','--format','{{.MemoryLimit}} {{.SwapLimit}} {{.CPUCfsQuota}}').strip().split()
    if controls!=['true','true','true']:raise ValueError('resource_controllers_required')
    if stack.docker('image','inspect','--format','{{.Id}}',NODE_ID).strip()!=NODE_ID:raise ValueError('existing_fixed_node_image_required_no_pull')
    return stack

def create_command(bundle,run_id):
    args=['create','--pull=never','--name','req226public_'+run_id,'--label','req226.public-run='+run_id,
          '--memory','128m','--memory-swap','128m','--cpus','0.15','--pids-limit','64',
          '--log-driver','none','--network','bridge','--workdir','/work']
    for directory in ['lib/email','scripts/email']:
        args+=['--mount',f'type=bind,source={bundle/directory},target=/work/{directory},readonly']
    for name in ENV_NAMES:args+=['--env',name]
    return args+['--entrypoint','node',NODE_ID,'scripts/email/smoke.cjs','--send-authorized']

def save(path,report):
    descriptor,name=tempfile.mkstemp(prefix='.req226-public-evidence-',dir=path.parent)
    temporary=Path(name)
    try:
        with os.fdopen(descriptor,'w',encoding='utf-8') as stream:
            json.dump(report,stream,ensure_ascii=False);stream.flush();os.fsync(stream.fileno())
        os.replace(temporary,path)
    finally:
        if temporary.exists():temporary.unlink()

def send_once(stack,bundle,claim,recipient,key):
    run_id=secrets.token_hex(8)
    report={'scope':'req226-public-only','originalLimit':7,'priorSpent':3,'additionalLimit':1,
            'plannedCumulative':4,'runLabel':run_id,'status':'reserved_before_request',
            'providerDelivered':'pending_manual','humanInboxAndContentApproved':'pending_manual'}
    flags=os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,'O_NOFOLLOW',0)
    descriptor=os.open(claim,flags,0o600)
    with os.fdopen(descriptor,'w',encoding='utf-8') as stream:
        json.dump(report,stream);stream.flush();os.fsync(stream.fileno())
    cid=None
    try:
        os.environ.update({'RESEND_API_KEY':key,'EMAIL_SMOKE_TO':recipient,'EMAIL_FROM_ADDRESS':'noreply@ddctl.com',
            'EMAIL_FROM_NAME':'魔兽管家','EMAIL_SMOKE_SUBJECT':'【魔兽管家】REQ-226公共邮件联调',
            'EMAIL_SMOKE_TEXT':'这是经人工授权的魔兽管家公共邮件模块验收邮件，不包含认证凭据。',
            'EMAIL_SMOKE_IDEMPOTENCY_KEY':'req226-live/req227smtp_92f7bdb27b17/public-only'})
        cid=stack.docker(*create_command(bundle,run_id)).strip()
        if not re.fullmatch(r'[a-f0-9]{64}',cid):raise RuntimeError('created_container_id_unconfirmed')
        for name in ENV_NAMES:os.environ.pop(name,None)
        value=json.loads(stack.docker('start','--attach',cid,timeout=45))
        if value.get('provider')!='resend' or value.get('status')!='accepted' or not re.fullmatch(r'[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}',value.get('messageId','')):
            raise RuntimeError('provider_acceptance_unconfirmed')
        report.update(provider='resend',status='accepted',messageId=value['messageId'])
    except BaseException:
        report['status']='unknown_no_retry'
    finally:
        for name in ENV_NAMES:os.environ.pop(name,None)
        report['cleanup']='not_confirmed'
        try:
            selector='label=req226.public-run='+run_id
            owned=stack.docker('ps','-a','--filter',selector,'--format','{{.ID}}',monitor=False).split()
            if len(owned)>1 or any(not re.fullmatch(r'[a-f0-9]{12,64}',v) for v in owned):raise RuntimeError('container_scope_unconfirmed')
            for identifier in owned:
                if cid and not cid.startswith(identifier):raise RuntimeError('unexpected_container_in_scope')
                stack.docker('rm','--force',identifier,monitor=False)
            if stack.docker('ps','-a','--filter',selector,'--format','{{.ID}}',monitor=False).strip():raise RuntimeError('container_cleanup_incomplete')
            report['cleanup']='completed'
        finally:save(claim,report)
    return report

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--send-authorized',action='store_true');args=parser.parse_args(argv)
    if not args.send_authorized:
        emit({'status':'prepared_only','additional_mail_limit':1,'created_containers':False,'sent_emails':0});return 0
    key=None
    try:
        if sys.platform!='linux' or not sys.stdin.isatty():raise ValueError('interactive_linux_terminal_required')
        stack=preflight()
        for signum in [signal.SIGTERM,signal.SIGHUP]:signal.signal(signum,stack.interrupted)
        with stack.cohost_lock():
            if CLAIM.exists() or CLAIM.is_symlink():raise ValueError('public_or_remaining_mode_already_claimed_no_retry')
            before=stack.container_snapshot()
            recipient=getpass.getpass('请输入原测试邮箱（隐藏输入）: ')
            if not re.fullmatch(r'[A-Za-z0-9.!#$%&\x27*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}',recipient):raise ValueError('single_owned_ascii_mailbox_required')
            key=getpass.getpass('请输入Resend测试Key（隐藏，不写配置文件）: ')
            if not re.fullmatch(r'[\x21-\x7e]+',key):raise ValueError('key_format_rejected')
            stack.validate_resources(stack.resource_facts(),startup=False)
            report=send_once(stack,BUNDLE,CLAIM,recipient,key)
            after=stack.container_snapshot()
            report['existingContainerIdentityStateUnchanged']=all(after.get(name)==value for name,value in before.items())
            if not report['existingContainerIdentityStateUnchanged']:report['status']='blocked_existing_container_changed'
            save(CLAIM,report);emit(report)
            return 0 if report['status']=='accepted' and report['cleanup']=='completed' else 1
    except BaseException as error:
        if isinstance(error,SystemExit):raise
        emit({'status':'stopped_no_retry','code':str(error) if isinstance(error,ValueError) else type(error).__name__});return 1
    finally:
        key=None
        for name in ENV_NAMES:os.environ.pop(name,None)

if __name__=='__main__':sys.exit(main())
