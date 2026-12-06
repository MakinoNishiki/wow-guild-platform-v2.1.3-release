"""新的真实投递联调profile；不改变此前禁止外发的捕获栈。"""
KEY_REF='${REQ227_LIVE_RESEND_KEY:-}'

def build(original,root,images,password,jwt,cohost=True):
    value=original(root,images,password,jwt,cohost=cohost)
    db=value['services']['db'];auth=value['services']['auth']
    db['cpus']=0.15;auth['cpus']=0.75
    db['networks']=['private'];auth['networks']=['private','delivery']
    env=auth['environment']
    env.update({'GOTRUE_SMTP_HOST':'smtp.resend.com','GOTRUE_SMTP_PORT':'465',
                'GOTRUE_SMTP_USER':'resend','GOTRUE_SMTP_PASS':KEY_REF,
                'GOTRUE_JWT_DEFAULT_GROUP_NAME':'authenticated','GOTRUE_JWT_EXP':'3600',
                'GOTRUE_EXTERNAL_EMAIL_MAGIC_LINK_ENABLED':'false','GOTRUE_RATE_LIMIT_EMAIL_SENT':'6/1h'})
    env.pop('GOTRUE_MAILER_TEMPLATES_MAGIC_LINK',None)
    for slot,file in [('CONFIRMATION','confirmation'),('REAUTHENTICATION','reauthentication'),
                      ('RECOVERY','recovery'),('PASSWORD_CHANGED_NOTIFICATION','password-changed-notification')]:
        env['GOTRUE_MAILER_TEMPLATES_'+slot]='http://operator:8025/auth-email/req227-v1/'+file+'.html'
    mounts=[str(root/name)+':/work/'+name+':ro' for name in
            ['scripts/auth-email-live','scripts/email','lib/email','auth-email']]
    operator={'image':images['node'],'restart':'no','networks':['private','delivery'],
              'logging':{'driver':'none'},'pids_limit':64,'mem_limit':'128m','memswap_limit':'128m','cpus':0.15,
              'working_dir':'/work','volumes':mounts,
              'environment':{'RESEND_API_KEY':KEY_REF,'REQ227_LIVE_OPERATOR':'authorized-session'},
              'command':['node','scripts/auth-email-live/driver.cjs','serve'],
              'healthcheck':{'test':['CMD','node','-e',"fetch('http://127.0.0.1:8025/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"],
                             'interval':'2s','timeout':'2s','retries':30}}
    auth['depends_on']={'db':{'condition':'service_healthy'},'operator':{'condition':'service_healthy'}}
    return {'services':{'db':db,'auth':auth,'operator':operator},
            'networks':{'private':{'internal':True},'delivery':{'internal':False}},'volumes':{'db-data':{}}}
