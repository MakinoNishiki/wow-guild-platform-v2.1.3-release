"""七封人工触发流程；只保存安全验收字段，不保存邮箱、密码、JWT或验证码。"""
import re
import secrets

UUID=re.compile(r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}')

def receipt(line):
    parts=line.strip().split()
    if len(parts)!=3 or not UUID.fullmatch(parts[0]) or parts[1:]!=['delivered','PASS']:
        raise ValueError('receipt_not_approved_stop_without_resend')
    return {'providerMessageId':parts[0],'providerAccepted':True,'providerDelivered':True,
            'humanInboxAndContentApproved':True,'evidenceSource':'human_dashboard_and_mailbox'}

def collect_receipt(ask,notify=print,identifier=None):
    while True:
        prompt=(f'核对Resend邮件 {identifier} 已受理并Delivered、实际收件/品牌/主题/正文均通过，输入 PASS 或 STOP: '
                if identifier else '只粘贴Resend邮件记录UUID，或输入 STOP；本步骤不会发送邮件: ')
        text=ask(prompt).strip()
        if text.upper()=='STOP':raise ValueError('receipt_not_approved_stop_without_resend')
        if identifier and text=='PASS':return receipt(identifier+' delivered PASS')
        try:
            proof=receipt(text)
            if identifier and proof['providerMessageId']!=identifier:raise ValueError('wrong_id')
            return proof
        except ValueError:
            if not identifier and UUID.fullmatch(text):identifier=text;continue
            notify('回执格式不符，请重新录入；不会重发邮件。')


class Budget:
    def __init__(self,ask,record,spent=0,run_limit=None):
        run_limit=7-spent if run_limit is None else run_limit
        if spent not in range(8) or run_limit not in range(1,8-spent):raise ValueError('budget_exceeds_original_seven')
        self.ask=ask;self.record=record;self.rows=[];self.closed=False
        self.spent=spent;self.run_limit=run_limit

    def send(self,scenario,dispatch):
        number=self.spent+len(self.rows)+1
        if self.closed or number>7 or len(self.rows)>=self.run_limit:raise ValueError('budget_closed_no_retry')
        if self.ask(f'第{number}/7封 {scenario}；确认发送请输入 SEND {number}: ')!='SEND '+str(number):
            self.closed=True;raise ValueError('manual_send_not_approved')
        self.rows.append({'slot':number,'scenario':scenario,'reservedBeforeRequest':True})
        self.record(self.rows)
        try:return dispatch()
        except BaseException:
            self.closed=True;self.rows[-1]['requestOutcome']='unknown_or_failed';self.record(self.rows);raise

class Flow:
    def __init__(self,invoke,ask,secret,record,age,recipient,run_id,*,spent=0,run_limit=None,notify=print,prior_message_ids=()):
        self.invoke=invoke;self.ask=ask;self.secret=secret;self.age=age
        self.recipient=recipient;self.run_id=run_id;self.budget=Budget(ask,record,spent,run_limit);self.notify=notify
        self.prior_message_ids=set(prior_message_ids)
        self.owner=None;self.password='Req227-'+secrets.token_hex(16)+'A1'

    def auth(self,path,body=None,token=None,method='POST'):
        value=self.invoke({'action':'auth','path':path,'method':method,'body':body,'token':token})
        if value.get('status') not in [200,204]:raise ValueError('native_auth_request_failed_stop')
        return value

    def mail(self,name,dispatch):
        result=self.budget.send(name,dispatch)
        row=self.budget.rows[-1];row['requestStatus']=result.get('status')
        self.budget.record(self.budget.rows)
        if result.get('status') not in [200,'accepted']:raise ValueError('mail_request_not_accepted_stop')
        known=result.get('messageId') if name=='REQ-226公共邮件' else None
        while True:
            proof=self.confirm_receipt(known)
            if proof['providerMessageId'] not in self.prior_message_ids and not any(v.get('providerMessageId')==proof['providerMessageId'] for v in self.budget.rows):break
            self.notify('此ID已用于其他邮件，只重新录入回执，不会重发。')
        row.update(proof);self.budget.record(self.budget.rows)
        return result

    def confirm_receipt(self,identifier=None):
        return collect_receipt(self.ask,self.notify,identifier)

    def verify(self,kind):
        code=self.secret('请输入收件箱中的6位验证码（隐藏输入，不回传）: ')
        if not re.fullmatch(r'[0-9]{6}',code):raise ValueError('six_digit_code_required')
        result=self.auth('/verify',{'email':self.recipient,'type':kind,'token':code})
        if not UUID.fullmatch(result.get('user_id','')) or not result.get('access_token'):
            raise ValueError('verified_session_missing')
        if self.owner and result['user_id']!=self.owner:raise ValueError('session_owner_mismatch')
        self.owner=result['user_id'];return result

    def login(self):
        return self.auth('/token?grant_type=password',{'email':self.recipient,'password':self.password})

    def change(self,session,name,nonce=None):
        next_password='Req227-'+secrets.token_hex(16)+'A1'
        body={'password':next_password,'current_password':self.password}
        if nonce is not None:body['nonce']=nonce
        self.mail(name,lambda:self.auth('/user',body,session['access_token'],'PUT'))
        self.password=next_password
        self.auth('/logout?scope=global',token=session['access_token'])

    def run(self):
        pending=self.mail('注册验证码',lambda:self.auth('/signup',{'email':self.recipient,'password':self.password}))
        if pending.get('access_token'):raise ValueError('registration_must_be_pending')
        session=self.verify('signup')
        self.change(session,'近期改密成功通知')
        session=self.login();self.age(self.owner)
        self.mail('旧会话改密验证码',lambda:self.auth('/reauthenticate',token=session['access_token'],method='GET'))
        nonce=self.secret('请输入改密邮件6位验证码（隐藏输入）: ')
        if not re.fullmatch(r'[0-9]{6}',nonce):raise ValueError('six_digit_code_required')
        self.change(session,'旧会话改密成功通知',nonce)
        return self.recover_and_public()

    def run_remaining(self,seed):
        if self.budget.spent!=3 or self.budget.run_limit!=3:raise ValueError('remaining_plan_requires_three_prior_slots')
        self.owner=seed(self.recipient,self.password)
        if not UUID.fullmatch(self.owner or ''):raise ValueError('synthetic_fixture_owner_missing')
        return self.recover_and_public()

    def recover_and_public(self):
        self.mail('找回密码验证码',lambda:self.auth('/recover',{'email':self.recipient}))
        recovery=self.verify('recovery')
        # recovery最终更新不提交原密码，仍由原生Auth确定恢复权限。
        new_password='Req227-'+secrets.token_hex(16)+'A1'
        self.mail('找回密码成功通知',lambda:self.auth('/user',{'password':new_password},recovery['access_token'],'PUT'))
        self.password=new_password
        self.auth('/logout?scope=global',token=recovery['access_token'])
        self.mail('REQ-226公共邮件',lambda:self.invoke({'action':'public','recipient':self.recipient,'run_id':self.run_id}))
        return self.budget.rows
