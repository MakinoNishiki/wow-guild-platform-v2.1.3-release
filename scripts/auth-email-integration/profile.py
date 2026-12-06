"""最终集成 profile：只复用本机官方镜像，生命周期仍由原 stack 负责。"""
import json
import re
from pathlib import Path

SERVICES = {'rest': ('supabase-rest', 'postgrest/postgrest:v14.12'),
            'edge': ('supabase-caddy', 'caddy:2')}

def existing_images(stack):
    ids, fingerprints = {}, {}
    for name, (container, declared) in SERVICES.items():
        source = stack.docker('inspect', '--type', 'container', '--format', '{{.Config.Image}}', container).strip()
        image = stack.docker('inspect', '--type', 'container', '--format', '{{.Image}}', container).strip()
        if source not in [declared, 'docker.io/'+declared] or not re.fullmatch(r'sha256:[a-f0-9]{64}', image):
            raise ValueError('Existing official image declaration changed; review metadata before running')
        actual = stack.docker('image', 'inspect', '--format', '{{.Id}}', image).strip()
        digests = json.loads(stack.docker('image', 'inspect', '--format', '{{json .RepoDigests}}', image))
        prefix = declared.split(':')[0] + '@sha256:'
        if actual != image or not any(value.startswith(prefix) for value in digests):
            raise ValueError('Official image digest unavailable or mismatched')
        ids[name] = image
        fingerprints[name] = {'tag':declared, 'id':image, 'digests':digests}
    return ids, fingerprints

def validate_caddy_syntax(stack,root):
    # adapt只解析候选stdin；不使用--validate、不provision证书、不reload生产配置。
    source=(root/'scripts/auth-email-integration/fixtures/Caddyfile').read_text(encoding='utf-8')
    raw=stack.docker('exec','-i','supabase-caddy','caddy','adapt','--config','-',
                     '--adapter','caddyfile',input=source)
    value=json.loads(raw)
    if not value.get('apps',{}).get('http'):raise ValueError('Caddy candidate did not adapt to HTTP config')
    return True

def build(original, root, images, password, jwt, cohost=False):
    config = original(root, images, password, jwt, cohost=cohost)
    services = config['services']
    source = str(root / 'scripts/auth-email-integration')
    common = {'restart':'no', 'networks':['isolated'], 'logging':{'driver':'none'}, 'pids_limit':128}
    def service(image, memory, **kwargs):
        return dict(common, image=image, mem_limit=memory, memswap_limit=memory,
                    cpus=0.15 if cohost else 1.0, **kwargs)
    mounts = [str(root / name)+':/work/'+name+':ro' for name in
              ['server.js','lib','js','css','index.html','assets/vendor','auth-email','scripts/auth-email',
               'scripts/auth-email-integration','scripts/resources/worker.cjs','sql/schema_baseline_v1.sql']]
    # 不挂项目根/.env；只有明确的只读源码子树。
    state = ['contract-state:/state']
    config['volumes']['edge-data'] = {}
    services['db']['volumes'].append(source+'/fixtures:/integration-fixtures:ro')
    services['db']['volumes'].append(source+'/fixtures/init.sh:/docker-entrypoint-initdb.d/20-integration.sh:ro')
    services['db']['volumes'].append(str(root/'sql/schema_baseline_v1.sql')+':/integration-schema.sql:ro')
    services['auth']['environment'].update({
        'API_EXTERNAL_URL':'https://edge:8443/auth/v1', 'GOTRUE_JWT_EXP':'180',
        'GOTRUE_JWT_DEFAULT_GROUP_NAME':'authenticated',
        'GOTRUE_RATE_LIMIT_VERIFY':'1', 'GOTRUE_SECURITY_MANUAL_LINKING_ENABLED':'false',
        'GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED':'false', 'SSL_CERT_FILE':'/state/test-ca.pem'})
    services['auth']['volumes'] = state
    for slot, name in [('CONFIRMATION','confirmation'),('REAUTHENTICATION','reauthentication'),
                       ('RECOVERY','recovery'),('PASSWORD_CHANGED_NOTIFICATION','password-changed-notification')]:
        services['auth']['environment']['GOTRUE_MAILER_TEMPLATES_'+slot] = 'https://edge:8443/auth-email/req227-v1/'+name+'.html'
    services['auth']['depends_on'].update({'edge':{'condition':'service_healthy'},'website':{'condition':'service_healthy'}})
    services['rest'] = service(images['rest'], '64m' if cohost else '128m', environment={
        'PGRST_DB_URI':f'postgres://authenticator:{password}@db:5432/postgres', 'PGRST_DB_ANON_ROLE':'anon',
        'PGRST_DB_SCHEMAS':'public', 'PGRST_JWT_SECRET':jwt, 'PGRST_JWT_AUD':'authenticated',
        'PGRST_DB_POOL':'2', 'PGRST_JWT_CACHE_MAX_LIFETIME':'0', 'PGRST_LOG_LEVEL':'crit'},
        depends_on={'db':{'condition':'service_healthy'}})
    services['edge'] = service(images['edge'], '48m' if cohost else '64m',
        volumes=[source+'/fixtures:/integration:ro','edge-data:/data',*state],
        entrypoint=['sh','/integration/edge.sh'],
        healthcheck={'test':['CMD-SHELL','test -s /state/test-ca.pem && wget -q -O /dev/null http://127.0.0.1:8080/health'],
                     'interval':'2s','timeout':'2s','retries':45})
    services['website'] = service(images['node'], '96m' if cohost else '128m', working_dir='/work',
        volumes=mounts+state, command=['node','scripts/auth-email-integration/fixtures/app.cjs'],
        environment={'REQ227_RUN_CONTRACTS':'isolated','REQ227_SYNTHETIC_JWT_SECRET':jwt,
                     'NODE_EXTRA_CA_CERTS':'/state/test-ca.pem'},
        depends_on={'edge':{'condition':'service_healthy'}},
        healthcheck={'test':['CMD','node','-e',"fetch('http://127.0.0.1:5000/api/auth-email-config').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"],
                     'interval':'2s','timeout':'2s','retries':45})
    services['contracts']['volumes'] = mounts+state
    services['contracts']['environment']['NODE_EXTRA_CA_CERTS'] = '/state/test-ca.pem'
    services['contracts']['command'] = ['node','scripts/auth-email-integration/cases/main.cjs']
    if cohost:
        for name,cpu in {'db':0.15,'auth':0.75,'capture':0.10,'contracts':0.15,
                         'website':0.10,'rest':0.10,'edge':0.10}.items():
            services[name]['cpus']=cpu
    return config
