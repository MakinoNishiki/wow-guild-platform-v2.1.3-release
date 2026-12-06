"""本轮真实SMTP/公共邮件定点清理；复用已验收清理护栏，默认仅预览。"""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import socket
import stat
import subprocess
import sys
import zipfile
HOST='VM-4-5-ubuntu'
TMP=Path('/tmp')
MAIN='req227-smtp-bundle.Pq6Lok'
LOCK=Path('/tmp/req227-auth-cohost.lock')
CHECKPOINT=Path('/tmp/req226-227-live-cleanup-state.json')
AUTH_ID='sha256:369913f15697d0b2f41fd556ce39f6f979512649f40c2e2e1abf4ed03b5591e7'
IMAGES={'postgres:17.6-alpine':'sha256:d741b376874687de90374fd34f55c6b2760e8f7bd7e4ae5cd47f50757fc08cf8','node:22.16.0-alpine':'sha256:fb419a5d2f1d0d7ebb463275ecb1b4e71b70ecc6b8afa26e48cbe8918cfd944b'}
STATE='req227-smtp-lmcgg4wh'
STATES={STATE:'req227smtp_92f7bdb27b17'}
PUBLIC='req227-smtp-continuation-92f7bdb27b17.json'
PUBLIC_RUN='925234e023974fe9'
MESSAGE_ID='01a24b1b-7658-787b-b611-3024417c76eb'
ARCHIVES={'req226-227-resend-live-v1.zip':'e90f20164d42e3726b83b7f8642cd314bbc4eff2eb3afa5df8ee448271559de0','req226-227-resend-remaining-v2.zip':'0bba00cb4b990250a602e228033e283b44794a2572aa2e131ae73acb36ea44c0','req226-public-check.py':'d08be2da141bd519f375f2c55a4da0cfa8354fc72b145fb3ad4f65787ac0c104',PUBLIC:None}
PATCHES={}
MANIFEST='req226-227-live-public-only-frozen-cleanup-v1'
BACKUPS={}

def digest(path):
    value=hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda:stream.read(65536),b''):value.update(block)
    return value.hexdigest()
def checked(path,root):
    path=Path(path).absolute();root=Path(root).resolve()
    if path.parent!=root or path.is_symlink() or path.resolve()!=path:
        raise ValueError('Exact temporary path or symlink check failed')
    return path
def mounts():
    # 检测树内挂载点，防止递归清理跨入任何挂载；不读取配置或凭据。
    values=set()
    for line in Path('/proc/self/mountinfo').read_text().splitlines():
        field=line.split()[4]
        values.add(Path(re.sub(r'\\([0-7]{3})',lambda m:chr(int(m[1],8)),field)))
    return values
def tree(path,expected,mounted=(),complete=True):
    mounted=set(mounted)
    if any(m==path or path in m.parents for m in mounted):raise ValueError('Mounted subtree refused')
    seen=set();expected_dirs={str(parent).replace('\\','/') for name in expected for parent in Path(name).parents if str(parent)!='.'}
    for current,dirs,files in os.walk(path,followlinks=False):
        for name in dirs+files:
            child=Path(current)/name
            if child.is_symlink() or child.resolve()!=child:raise ValueError('Symlink refused')
            if name in dirs and child.relative_to(path).as_posix() not in expected_dirs:raise ValueError('Unrecognized directory; preserved')
            if name in files:
                if not child.is_file():raise ValueError('Nonregular file refused')
                relative=child.relative_to(path).as_posix();seen.add(relative)
                if relative not in expected:raise ValueError('Unrecognized file; directory preserved')
                if expected[relative] is not None and digest(child)!=expected[relative]:raise ValueError('Changed file; directory preserved')
    if complete and seen!=set(expected):raise ValueError('Missing expected files; directory preserved')
def patch_bundle(path,archive,mounted=()):
    expected={}
    with zipfile.ZipFile(archive) as source:
        for item in source.infolist():
            if item.is_dir():continue
            name=item.filename
            if Path(name).is_absolute() or '..' in Path(name).parts or name in expected:raise ValueError('Invalid archive path')
            expected[name]=hashlib.sha256(source.read(item)).hexdigest()
    tree(path,expected,mounted)
class Docker:
    def __init__(self):self.context=None
    def __call__(self,*args):
        command=['docker']+(['--context',self.context] if self.context else [])+list(args)
        result=subprocess.run(command,capture_output=True,text=True,timeout=30)
        if result.returncode:raise RuntimeError('Docker operation failed; raw output withheld')
        return result.stdout.strip()
def image_plan(docker,before,after):
    present=set(docker('image','ls','--no-trunc','--quiet').splitlines());result=[]
    for tag,identifier in IMAGES.items():
        status='absent' if identifier not in present else 'preexisting' if identifier in before else 'candidate'
        if status=='candidate':
            if identifier not in after:raise ValueError('Candidate absent from recorded after inventory')
            if docker('ps','-a','--filter','ancestor='+identifier,'--format','{{.ID}}'):status='shared'
        result.append({'tag':tag,'id':identifier,'status':status})
    return result
def snapshot(docker):
    raw=docker('ps','-a','--format','{{.Names}}\t{{.ID}}\t{{.Image}}\t{{.State}}')
    return dict((v[0],v[1:]) for line in raw.splitlines() if len(v:=line.split('\t'))==4)
def scope():
    value=[HOST,MAIN,STATES,ARCHIVES,PATCHES,IMAGES,AUTH_ID,MANIFEST,BACKUPS]
    return hashlib.sha256(json.dumps(value,sort_keys=True).encode()).hexdigest()
def checkpoint_create(paths,context,docker):
    before,after=main_bundle(TMP/MAIN)
    records=[]
    for path in paths:
        attrs=path.stat();directory=path.is_dir()
        files={p.relative_to(path).as_posix():digest(p) for p in path.rglob('*') if p.is_file()} if directory else {}
        records.append({'name':path.name,'device':attrs.st_dev,'inode':attrs.st_ino,
                        'directory':directory,'files':files,'sha256':None if directory else digest(path)})
    value={'scope':scope(),'context':context,'paths':records,'before_images':sorted(before),
           'after_images':sorted(after),'containers':snapshot(docker)}
    descriptor=os.open(CHECKPOINT,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(descriptor,'w',encoding='utf-8') as stream:
        json.dump(value,stream);stream.flush();os.fsync(stream.fileno())
    return value
def checkpoint_read(context):
    descriptor=os.open(CHECKPOINT,os.O_RDONLY|os.O_NOFOLLOW)
    with os.fdopen(descriptor,'r',encoding='utf-8') as stream:
        attrs=os.fstat(stream.fileno())
        if not stat.S_ISREG(attrs.st_mode) or attrs.st_uid!=os.getuid() or stat.S_IMODE(attrs.st_mode)!=0o600 or attrs.st_size>1024*1024:
            raise ValueError('Unrecognized cleanup checkpoint; preserved')
        value=json.load(stream)
    if value.get('scope')!=scope() or value.get('context')!=context:raise ValueError('Checkpoint scope differs')
    return value
def checkpoint_plan(value,docker,mounted):
    allowed=set(STATES)|set(PATCHES)|set(ARCHIVES)|{MAIN};seen=set();paths=[]
    for record in value['paths']:
        name=record['name']
        if name not in allowed or name in seen:raise ValueError('Invalid checkpoint path')
        seen.add(name);path=checked(TMP/name,TMP)
        if not path.exists():continue
        attrs=path.stat()
        if (attrs.st_dev,attrs.st_ino)!=(record['device'],record['inode']):raise ValueError('Recreated target preserved')
        if path.is_dir()!=record['directory']:raise ValueError('Target type changed')
        if record['directory']:tree(path,record['files'],mounted,complete=False)
        elif digest(path)!=record['sha256']:raise ValueError('Changed archive preserved')
        paths.append(path)
    no_project_resources(docker)
    current=snapshot(docker)
    if any(current.get(name)!=v for name,v in value['containers'].items()):raise ValueError('Existing container state changed; paths preserved')
    cwd=Path.cwd().resolve()
    if any(cwd==p or p in cwd.parents for p in paths):raise ValueError('Run outside deletion targets')
    return paths,image_plan(docker,set(value['before_images']),set(value['after_images']))
@contextmanager
def safety_lock():
    import fcntl
    descriptor=os.open(LOCK,os.O_RDWR|os.O_NOFOLLOW)
    try:
        if not stat.S_ISREG(os.fstat(descriptor).st_mode) or os.fstat(descriptor).st_size!=0:raise ValueError('Unrecognized safety lock')
        fcntl.flock(descriptor,fcntl.LOCK_EX|fcntl.LOCK_NB)
        yield
    finally:os.close(descriptor)
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--apply',action='store_true');args=parser.parse_args()
    if sys.platform!='linux' or socket.gethostname()!=HOST:raise ValueError('Exact authorized Linux host required')
    docker=Docker();docker.context=docker('context','show')
    endpoint=json.loads(docker('context','inspect','--format','{{json .Endpoints.docker.Host}}'))
    if not endpoint.startswith('unix://') or docker('info','--format','{{.Name}}')!=HOST:raise ValueError('Local reviewed Docker daemon required')
    with safety_lock():
        value=checkpoint_read(docker.context) if CHECKPOINT.exists() or CHECKPOINT.is_symlink() else None
        paths,images=checkpoint_plan(value,docker,mounts()) if value else plan(TMP,docker.context,docker,mounts())
        if not args.apply:
            print(json.dumps({'status':'checked_only','paths':[str(p) for p in paths],'images':images,
                              'preserved_auth_image':AUTH_ID,'preserved_lock_file':str(LOCK)}));return
        value=value or checkpoint_create(paths,docker.context,docker)
        before=value['containers']
        for item in images:
            if item['status']=='candidate':
                if docker('ps','-a','--filter','ancestor='+item['id'],'--format','{{.ID}}'):item['status']='shared';continue
                docker('image','rm','--no-prune',item['id'])
                if item['id'] in docker('image','ls','--no-trunc','--quiet').splitlines():raise RuntimeError('Image removal unconfirmed; paths preserved')
                item['status']='removed'
        # 再核所有文件/挂载/容器，未知修改不会被递归删除。
        current=snapshot(docker)
        if any(current.get(name)!=value for name,value in before.items()):raise ValueError('Existing container state changed; paths preserved')
        checked_paths,_=checkpoint_plan(value,docker,mounts())
        if checked_paths!=paths:raise ValueError('Cleanup plan changed; paths preserved')
        removed=[]
        for path in paths:
            if path.is_dir():shutil.rmtree(path)
            else:path.unlink()
            removed.append(str(path))
        after=snapshot(docker)
        unchanged=all(after.get(name)==value for name,value in before.items())
        if unchanged:CHECKPOINT.unlink()
        own=Path(__file__).absolute()
        if unchanged and own==Path('/tmp/cleanup-req226-227-live.py') and not own.is_symlink():own.unlink();removed.append(str(own))
        print(json.dumps({'status':'completed' if unchanged else 'needs_review','removed_paths':removed,'images':images,
                          'existing_container_identity_state_unchanged':unchanged,'preserved_auth_image':AUTH_ID,'preserved_lock_file':str(LOCK)}))
        if not unchanged:raise RuntimeError('Existing container state changed; no automatic repair')

def live_state(root,context=None,mounted=()):
    path=checked(root/STATE,root)
    tree(path,{'state.json':None,'compose.json':None,'evidence.json':None},mounted)
    marker=json.loads((path/'state.json').read_text(encoding='utf-8'))
    expected={'auth':AUTH_ID,'db':IMAGES['postgres:17.6-alpine'],'node':IMAGES['node:22.16.0-alpine']}
    if marker.get('project')!=STATES[STATE] or marker.get('cohost')!=HOST or marker.get('root')!=str(root/MAIN) or marker.get('images')!=expected:
        raise ValueError('Original SMTP state ownership differs')
    if context is not None and marker.get('context')!=context:raise ValueError('Original Docker context differs')
    if digest(path/'compose.json')!=marker.get('compose_sha256'):raise ValueError('Original synthetic compose changed; preserved')
    report=json.loads((path/'evidence.json').read_text(encoding='utf-8'))
    if report.get('authorizationBudget')!=7 or report.get('status')!='stopped_no_retry' or len(report.get('mail',[]))!=3 or report.get('projectCleanup')!='completed' or report.get('existingContainerIdentityStateUnchanged') is not True:
        raise ValueError('Original SMTP safe evidence differs')
    before=marker.get('images_before')
    if not isinstance(before,list) or not before or any(not isinstance(v,str) or not re.fullmatch(r'sha256:[a-f0-9]{64}',v) for v in before):raise ValueError('Original images_before required')
    return set(before),set(expected.values())

def public_evidence(root):
    path=checked(root/PUBLIC,root)
    if not path.is_file():raise ValueError('Public mail receipt required')
    value=json.loads(path.read_text(encoding='utf-8'))
    expected={'scope':'req226-public-only','originalLimit':7,'priorSpent':3,'additionalLimit':1,'plannedCumulative':4,'runLabel':PUBLIC_RUN,'status':'accepted','provider':'resend','messageId':MESSAGE_ID,'cleanup':'completed','existingContainerIdentityStateUnchanged':True}
    if set(value)!=set(expected)|{'providerDelivered','humanInboxAndContentApproved'} or any(value.get(k)!=v for k,v in expected.items()):raise ValueError('Public safe receipt differs; preserved')
    if value.get('providerDelivered')!='pending_manual' or value.get('humanInboxAndContentApproved')!='pending_manual':raise ValueError('Public receipt modified; review before cleanup')

def main_bundle(path,mounted=()):
    archive=checked(path.parent/'req226-227-resend-live-v1.zip',path.parent)
    if not archive.is_file() or digest(archive)!=ARCHIVES[archive.name]:raise ValueError('Original frozen ZIP required')
    patch_bundle(path,archive,mounted)
    return live_state(path.parent,mounted=mounted)

def no_project_resources(docker):
    for project in STATES.values():
        for command,field in [(('ps','-a'),'{{.ID}}'),(('volume','ls'),'{{.Name}}'),(('network','ls'),'{{.ID}}')]:
            if docker(*command,'--filter','label=com.docker.compose.project='+project,'--format',field):raise ValueError('Original SMTP project resources remain')
    if docker('ps','-a','--filter','label=req226.public-run='+PUBLIC_RUN,'--format','{{.ID}}'):raise ValueError('Public email container remains')

def plan(root,context,docker,mounted):
    root=Path(root).resolve();paths=[]
    for name,sha in ARCHIVES.items():
        path=checked(root/name,root)
        if path.exists() and sha is not None and (not path.is_file() or digest(path)!=sha):raise ValueError('Changed archive/helper preserved: '+name)
    main=checked(root/MAIN,root)
    before,after=main_bundle(main,mounted)
    live_state(root,context,mounted);public_evidence(root)
    no_project_resources(docker)
    paths.append(checked(root/STATE,root))
    paths.extend(checked(root/name,root) for name in ARCHIVES if (root/name).exists())
    paths.append(main)
    cwd=Path.cwd().resolve()
    if any(cwd==p or p in cwd.parents for p in paths):raise ValueError('Run from /tmp outside deletion targets')
    return paths,image_plan(docker,before,after)

if __name__=='__main__':
    try:main()
    except Exception as error:
        print(json.dumps({'status':'not_completed','reason':str(error) if isinstance(error,(ValueError,RuntimeError)) else type(error).__name__}));sys.exit(1)
