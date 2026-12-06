'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const https=require('node:https'),http=require('node:http');
const {EventEmitter}=require('node:events');
Object.assign(process.env,{WOW_BUTLER_SKIP_DOTENV:'1',COZE_SUPABASE_URL:'https://supabase.invalid',
  COZE_SUPABASE_ANON_KEY:'synthetic-anon',COZE_SUPABASE_SERVICE_ROLE_KEY:'synthetic-service'});
let site;
const originalCreate=http.createServer;
http.createServer=(...args)=>{site=originalCreate(...args);return site;};
let proxy;
try{proxy=require('../../server.js').proxyToSupabase;}finally{http.createServer=originalCreate;}
const user='00000000-0000-4000-8000-000000000001',token='synthetic-verified-user';

function transport(action){
  const original=https.request,seen=[];
  https.request=(options,callback)=>{
    seen.push(options);
    const req=new EventEmitter();req.setTimeout=()=>req;req.write=()=>true;
    req.destroy=()=>{req.emit('error',new Error('synthetic'));};
    req.end=()=>queueMicrotask(()=>{
      const response=new EventEmitter();response.statusCode=200;response.headers={};response.setEncoding=()=>response;
      callback(response);req.emit('response',response);
      const body=options.path==='/auth/v1/user'?{id:user,app_metadata:{}}:1;
      response.emit('data',JSON.stringify(body));response.emit('end');req.emit('close');
    });
    return req;
  };
  return Promise.resolve().then(()=>action(seen)).finally(()=>{https.request=original;});
}
test('只读RPC传递已验真的调用者JWT，保留auth.uid而非service_role身份',()=>transport(async seen=>{
  await new Promise(resolve=>proxy('POST','/rest/v1/rpc/get_unread_notification_count',{},'{}',resolve,token));
  assert.equal(seen[0].headers.Authorization,'Bearer '+token);
  assert.equal(seen[0].headers.apikey,'synthetic-anon');
}));
test('表写代理继续使用服务身份，不能把用户JWT选项扩展成通用转发',()=>transport(async seen=>{
  await new Promise(resolve=>proxy('POST','/rest/v1/user_profiles',{},'{}',resolve));
  assert.equal(seen[0].headers.Authorization,'Bearer synthetic-service');
  const result=await new Promise(resolve=>proxy('POST','/rest/v1/user_profiles',{},'{}',resolve,token));
  assert.equal(result.statusCode,403);assert.equal(seen.length,1);
}));
test('实际Node RPC入口先验证用户与本人参数，再把同一JWT送至白名单RPC',async t=>{
  await new Promise(resolve=>site.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>site.close(resolve)));
  await transport(async seen=>{
    const result=await new Promise((resolve,reject)=>{
      const req=http.request({hostname:'127.0.0.1',port:site.address().port,path:'/api/db/rpc/v1/get_unread_notification_count',method:'POST',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}},res=>{
        let body='';res.on('data',part=>{body+=part;});res.on('end',()=>resolve({status:res.statusCode,body}));
      });req.on('error',reject);req.end(JSON.stringify({p_user_id:user}));
    });
    assert.equal(result.status,200);assert.equal(result.body,'1');
    const rpc=seen.find(value=>value.path==='/rest/v1/rpc/get_unread_notification_count');
    assert.equal(rpc.headers.Authorization,'Bearer '+token);
  });
});
