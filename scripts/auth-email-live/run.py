"""独立真实SMTP联调；默认无操作，建栈/发信必须已有人工授权。"""
import argparse
import base64
import getpass
import hashlib
import hmac
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import socket
import sys
import tempfile
import threading
import time

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(HERE))
import flow
import profile

def load_stack():
    spec=importlib.util.spec_from_file_location('req227_smtp_stack',HERE.parent/'auth-email/stack.py')
    value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

stack=load_stack()
HOST='VM-4-5-ubuntu'
KEY='REQ227_LIVE_RESEND_KEY'
PRIOR_PROJECT='req227smtp_92f7bdb27b17'
PRIOR_DIRECTORY='req227-smtp-lmcgg4wh'
PRIOR_THIRD_ID='01a24aef-14ea-74ac-94ce-129524f80841'
CLAIM_NAME='req227-smtp-continuation-92f7bdb27b17.json'
REFERENCES={
    'auth':(stack.AUTH_DIGEST,stack.AUTH_ID),
    'db':('postgres@sha256:ef257d85f76e48da1c64832459b59fcaba1a4dac97bf5d7450c77753542eee94','sha256:d741b376874687de90374fd34f55c6b2760e8f7bd7e4ae5cd47f50757fc08cf8'),
    'node':('node@sha256:41e4389f3d988d2ed55392df4db1420ad048ae53324a8e2b7c6d19508288107e','sha256:fb419a5d2f1d0d7ebb463275ecb1b4e71b70ecc6b8afa26e48cbe8918cfd944b')}

def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()

def read_prior_evidence(path):
    path=Path(path)
    if path.is_symlink() or not path.is_file():raise ValueError('prior_safe_evidence_required')
    value=json.loads(path.read_text(encoding='utf-8'));rows=value.get('mail',[])
    if value.get('environment')!='req227-resend-live' or value.get('authorizationBudget')!=7 or value.get('status')!='stopped_no_retry':
        raise ValueError('unexpected_prior_run')
    if value.get('projectCleanup')!='completed' or value.get('existingContainerIdentityStateUnchanged') is not True:
        raise ValueError('prior_cleanup_not_confirmed')
    expected=['注册验证码','近期改密成功通知','旧会话改密验证码']
    if len(rows)!=3 or any(r.get('slot')!=i+1 or r.get('scenario')!=expected[i] or r.get('requestStatus')!=200 for i,r in enumerate(rows)):
        raise ValueError('prior_spend_not_exactly_three')
    for row in rows[:2]:
        if not flow.UUID.fullmatch(row.get('providerMessageId','')) or not all(row.get(k) is True for k in ['providerAccepted','providerDelivered','humanInboxAndContentApproved']):
            raise ValueError('prior_two_receipts_incomplete')
    return {'spent':3,'evidenceSha256':digest(path),'priorProject':PRIOR_PROJECT,
            'providerMessageIds':[r['providerMessageId'] for r in rows[:2]]}

def prior_state(directory):
    path=Path(directory).absolute()
    if path.is_symlink() or path.resolve()!=path or path.parent!=Path(tempfile.gettempdir()).resolve() or path.name!=PRIOR_DIRECTORY:
        raise ValueError('exact_prior_state_required')
    return read_prior_evidence(path/'evidence.json')

def claim_continuation(path,evidence_sha,third=None):
    flags=os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,'O_NOFOLLOW',0)
    descriptor=os.open(path,flags,0o600)
    with os.fdopen(descriptor,'w',encoding='utf-8') as target:
        json.dump({'scope':'req227-remaining-recovery-public','priorProject':PRIOR_PROJECT,
                   'priorEvidenceSha256':evidence_sha,'originalLimit':7,'priorSpent':3,'additionalLimit':3,
                   'priorThirdReceiptSupplement':third},target)
        target.flush();os.fsync(target.fileno())

def fixture_token(secret):
    if not re.fullmatch(r'[a-f0-9]{64}',secret):raise ValueError('new_isolated_jwt_secret_required')
    enc=lambda value:base64.urlsafe_b64encode(json.dumps(value,separators=(',',':')).encode()).rstrip(b'=')
    now=int(time.time());payload=enc({'alg':'HS256','typ':'JWT'})+b'.'+enc({'role':'service_role','aud':'authenticated','iat':now,'exp':now+300})
    signature=base64.urlsafe_b64encode(hmac.new(secret.encode(),payload,hashlib.sha256).digest()).rstrip(b'=')
    return (payload+b'.'+signature).decode()

def seed_user(command,secret,email,password):
    value=invoke(command,{'action':'fixture','recipient':email,'password':password,'service_token':fixture_token(secret)})
    if value.get('status')!=200 or not flow.UUID.fullmatch(value.get('user_id','')):raise ValueError('isolated_confirmed_fixture_failed_no_mail_sent')
    return value['user_id']

def verify_sources(root=ROOT):
    root=Path(root).resolve();manifest=root/'source-manifest.json'
    if manifest.is_symlink() or not manifest.is_file():raise ValueError('frozen_delivery_bundle_required')
    seen=set()
    for item in json.loads(manifest.read_text(encoding='utf-8')):
        name=item['path'];path=root/name
        if name in seen or Path(name).is_absolute() or '..' in Path(name).parts or path.is_symlink() or not path.resolve().is_relative_to(root):
            raise ValueError('source_manifest_path_refused')
        seen.add(name)
        if not path.is_file() or digest(path)!=item['sha256']:raise ValueError('source_fingerprint_changed')
    if not seen:raise ValueError('empty_source_manifest_refused')

def emit(value):print(json.dumps(value,ensure_ascii=False),flush=True)

def write_json(path,value):
    temporary=path.with_suffix('.tmp')
    descriptor=os.open(temporary,os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600)
    with os.fdopen(descriptor,'w',encoding='utf-8') as target:
        json.dump(value,target,ensure_ascii=False);target.flush();os.fsync(target.fileno())
    temporary.replace(path)

def resolve_images():
    images={}
    for name,(reference,expected) in REFERENCES.items():
        if name!='auth':stack.docker('pull',reference)
        actual=stack.docker('image','inspect','--format','{{.Id}}',reference).strip()
        if actual!=expected:raise ValueError('fixed_official_image_id_mismatch')
        images[name]=actual
    return images

def load_state(directory):
    directory=Path(directory).absolute()
    if directory.is_symlink() or directory.resolve()!=directory or directory.parent!=Path(tempfile.gettempdir()).resolve() or not directory.name.startswith('req227-smtp-'):
        raise ValueError('exact_live_temporary_directory_required')
    if any(p.is_symlink() or not p.is_file() for p in directory.iterdir()):raise ValueError('state_symlink_or_nonfile_refused')
    if set(p.name for p in directory.iterdir())-{'state.json','compose.json','evidence.json','evidence.tmp'}:
        raise ValueError('foreign_state_file_preserved')
    marker=json.loads((directory/'state.json').read_text(encoding='utf-8'))
    if not re.fullmatch(r'req227smtp_[a-f0-9]{12}',marker.get('project','')) or marker.get('cohost')!=HOST or marker.get('root')!=str(ROOT):
        raise ValueError('live_state_scope_mismatch')
    if marker.get('images')!={k:v[1] for k,v in REFERENCES.items()}:raise ValueError('unrecognized_live_image_ids')
    if digest(directory/'compose.json')!=marker.get('compose_sha256'):raise ValueError('live_compose_fingerprint_changed')
    config=json.loads((directory/'compose.json').read_text(encoding='utf-8'))
    env=config['services']['auth']['environment']
    expected=profile.build(stack.build_compose,ROOT,marker['images'],config['services']['db']['environment']['POSTGRES_PASSWORD'],env['GOTRUE_JWT_SECRET'])
    if config!=expected:raise ValueError('live_configuration_not_canonical')
    return marker,['compose','-p',marker['project'],'-f',str(directory/'compose.json')]

def invoke(command,request):
    # stdout为仅父子进程可见的私有协议；不打印原生响应/凭据，不跟随外部URL。
    raw=stack.docker(*command,'exec','-T','operator','node','scripts/auth-email-live/driver.cjs','invoke',
                     input=json.dumps(request),timeout=45)
    return json.loads(raw)

def age_session(command,owner):
    if not flow.UUID.fullmatch(owner):raise ValueError('synthetic_user_id_required')
    sql="WITH aged AS (UPDATE auth.sessions SET created_at=now()-interval '25 hours' WHERE user_id='"+owner+"'::uuid RETURNING id) SELECT count(*) FROM aged;"
    count=stack.docker(*command,'exec','-T','db','psql','-X','-t','-A','-v','ON_ERROR_STOP=1','-U','postgres',input=sql)
    if count.strip()!='1':raise ValueError('isolated_session_age_fixture_failed')

def watch_resources(stop):
    while not stop.wait(2):
        try:stack.validate_resources(stack.resource_facts(),startup=False)
        except Exception:os.kill(os.getpid(),signal.SIGTERM);return

def cleanup(directory):
    marker,command=load_state(directory);stack.CONTEXT=marker['context']
    endpoint=json.loads(stack.docker('context','inspect','--format','{{json .Endpoints.docker.Host}}',monitor=False))
    stack.validate_host(endpoint,[],socket.gethostname(),stack.docker('info','--format','{{.Name}}',monitor=False).strip(),cohost=HOST)
    with stack.cohost_lock():
        stack.cleanup_project(command)
        emit({'private_state':'retained_for_receipt_review','production_auth_and_cohost_lock':'preserved'})

def start_services(command):
    stack.validate_resources(stack.resource_facts())
    stack.docker(*command,'up','-d','db','operator','auth')

def finish(directory,evidence,before,after):
    unchanged=all(after.get(name)==v for name,v in before.items())
    evidence['existingContainerIdentityStateUnchanged']=unchanged
    if not unchanged:evidence['status']='blocked_existing_container_changed'
    write_json(directory/'evidence.json',evidence);emit(evidence)
    if not unchanged:raise RuntimeError('existing_container_changed_no_automatic_repair')

def launch(prior=None):
    if prior is None:raise ValueError('full_seven_restart_disabled_use_remaining_mode')
    verify_sources()
    if sys.platform!='linux' or not sys.stdin.isatty():raise ValueError('interactive_linux_terminal_required')
    if KEY in os.environ:raise ValueError('remove_previous_live_key_environment_before_start')
    approval='AUTHORIZE REMAINING 3' if prior else 'AUTHORIZE 7'
    if input(f'仅按已有授权继续；累计上限7封，不重试。请输入 {approval}: ')!=approval:
        raise ValueError('explicit_authorization_required')
    if prior:print('先补录上轮第3封的投递/收件证明；本步骤不发信，也不输入旧验证码。',flush=True)
    third=flow.collect_receipt(input,identifier=PRIOR_THIRD_ID) if prior else None
    with stack.cohost_lock():
        stack.run_stack(cohost=HOST,check=True)
        names=stack.docker('ps','-a','--format','{{.Names}}').splitlines()
        if any(v.startswith(('req227smtp_','req227auth_')) for v in names):raise ValueError('previous_test_project_remains')
        if prior:claim_continuation(Path(tempfile.gettempdir())/CLAIM_NAME,prior['evidenceSha256'],third)
        before=stack.container_snapshot()
        images_before=stack.docker('image','ls','--no-trunc','--quiet').splitlines()
        images=resolve_images()
        recipient=getpass.getpass('请输入你控制的唯一测试邮箱（隐藏输入，不回传）: ')
        if not re.fullmatch(r'[A-Za-z0-9.!#$%&\x27*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}',recipient):raise ValueError('single_owned_ascii_mailbox_required')
        key=getpass.getpass('请输入测试专用Resend Key（隐藏，不保存）: ')
        if not re.fullmatch(r'[\x21-\x7e]+',key):raise ValueError('key_format_rejected')
        directory=Path(tempfile.mkdtemp(prefix='req227-smtp-')).resolve();os.chmod(directory,0o700)
        project='req227smtp_'+secrets.token_hex(6)
        config=profile.build(stack.build_compose,ROOT,images,secrets.token_hex(32),secrets.token_hex(32))
        write_json(directory/'compose.json',config)
        marker={'project':project,'cohost':HOST,'context':stack.CONTEXT,'root':str(ROOT),'images':images,
                'images_before':images_before,'compose_sha256':digest(directory/'compose.json')}
        write_json(directory/'state.json',marker)
        command=['compose','-p',project,'-f',str(directory/'compose.json')]
        evidence={'environment':'req227-resend-live','authorizationBudget':7,'mail':[],'status':'not_started'}
        if prior:evidence.update(priorSpent=3,additionalLimit=3,plannedCumulative=6,priorEvidence=prior,
                                 priorThirdReceiptSupplement=third,oldSessionFullLiveFlowVerified=False)
        record=lambda rows:write_json(directory/'evidence.json',dict(evidence,mail=rows))
        record([]);emit({'state_directory':str(directory),'project':project,'mail_budget':7,'prior_spent':3 if prior else 0,
                        'run_limit':3 if prior else 7,'memory_limit_mib':576,'cpu_limit':1.05})
        stop=threading.Event();watcher=threading.Thread(target=watch_resources,args=(stop,),daemon=True)
        signal.alarm(45*60);session=None
        try:
            os.environ[KEY]=key;key=None
            watcher.start()
            start_services(command);os.environ.pop(KEY,None)
            for _ in range(60):
                try:
                    ready=invoke(command,{'action':'auth','path':'/health','method':'GET'})
                    if ready.get('status')==200:break
                except RuntimeError:pass
                time.sleep(2)
            else:raise ValueError('native_auth_not_ready_no_mail_sent')
            evidence.update(invoke(command,{'action':'tls'}))
            if not evidence.get('smtpTLSVerified'):raise ValueError('smtp_tls_not_verified')
            session=flow.Flow(lambda value:invoke(command,value),input,getpass.getpass,record,
                              lambda owner:age_session(command,owner),recipient,project,
                              spent=3 if prior else 0,run_limit=3 if prior else 7,
                              prior_message_ids=prior['providerMessageIds']+[PRIOR_THIRD_ID] if prior else ())
            if prior:
                session.run_remaining(lambda email,password:seed_user(command,config['services']['auth']['environment']['GOTRUE_JWT_SECRET'],email,password))
                evidence['status']='remaining_three_human_receipts_passed'
            else:session.run();evidence['status']='seven_human_receipts_passed'
        except BaseException:
            evidence['status']='stopped_no_retry';raise
        finally:
            os.environ.pop(KEY,None);key=None;stop.set();signal.alarm(0)
            if watcher.is_alive():watcher.join(timeout=3)
            evidence['mail']=session.budget.rows if session else []
            evidence['projectCleanup']='not_confirmed'
            try:stack.cleanup_project(command);evidence['projectCleanup']='completed'
            finally:
                after=stack.container_snapshot()
                finish(directory,evidence,before,after)

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    group=parser.add_mutually_exclusive_group();group.add_argument('--check',action='store_true')
    group.add_argument('--run-authorized',action='store_true');group.add_argument('--cleanup')
    group.add_argument('--run-remaining-authorized',action='store_true')
    parser.add_argument('--cohost',choices=[HOST])
    parser.add_argument('--prior-state')
    args=parser.parse_args(argv)
    if args.run_authorized:parser.error('This continuation release refuses full seven-message restart; use --run-remaining-authorized with --prior-state')
    if not (args.check or args.run_authorized or args.run_remaining_authorized or args.cleanup):
        emit({'status':'prepared_only','created_containers':False,'sent_emails':0,'budget':7});return 0
    if not args.cohost:parser.error('explicit reviewed --cohost required')
    if args.run_remaining_authorized and not args.prior_state:parser.error('--prior-state required for remaining-only mode')
    if args.prior_state and not (args.check or args.run_remaining_authorized):parser.error('--prior-state only for check or remaining mode')
    for signum in [signal.SIGTERM,getattr(signal,'SIGHUP',signal.SIGTERM),getattr(signal,'SIGALRM',signal.SIGTERM)]:
        signal.signal(signum,stack.interrupted)
    try:
        if args.cleanup:cleanup(args.cleanup)
        elif args.check:
            verify_sources();prior=prior_state(args.prior_state) if args.prior_state else None
            if prior and (Path(tempfile.gettempdir())/CLAIM_NAME).exists():raise ValueError('continuation_already_claimed_no_retry')
            stack.run_stack(cohost=HOST,check=True)
            emit({'smtp_profile':'prepared','mail_budget':7,'prior_spent':3 if prior else 0,'run_limit':3 if prior else 7,'created_containers':False})
        else:launch(prior_state(args.prior_state) if args.run_remaining_authorized else None)
    except BaseException as error:
        if isinstance(error,SystemExit):raise
        emit({'status':'stopped','code':str(error) if isinstance(error,ValueError) else type(error).__name__,
              'action':'no automatic retry; return safe evidence only'});return 1
    return 0

if __name__=='__main__':sys.exit(main())
