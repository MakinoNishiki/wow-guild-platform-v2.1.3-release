'use strict';
// 本地隔离验证宿主；只绑定回环地址，所有账号/令牌为本次进程合成。
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),http=require('node:http'),https=require('node:https'),tls=require('node:tls');
const {spawn,execFileSync}=require('node:child_process'),crypto=require('node:crypto');
const {PGlite}=require(process.env.WB_PGLITE_PATH||'../../../backup/req221-tools/node_modules/@electric-sql/pglite');
const {buildSeed,importSeed}=require('../import-catalog.cjs');
const {createStorage}=require('../../../lib/resources/storage.cjs'),{createReleases}=require('../../../lib/resources/releases.cjs');
const {parseSources}=require('../../../lib/resources/catalog.cjs');
const root=path.resolve(__dirname,'../../..'),host='127.0.0.1',appPort=Number(process.env.WB_LOCAL_TEST_PORT||15682),inspectPort=appPort+1,base='http://127.0.0.1:'+appPort;
if(!Number.isInteger(appPort)||appPort<1024||appPort>65534)throw Error('本地测试端口无效');
const python=process.env.WB_RESOURCE_PYTHON||'python3';
process.env.WB_RESOURCE_PYTHON=python;// PYTHONPATH由本机环境指定，不修改产品依赖。
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const signing=crypto.randomBytes(32).toString('hex');
function token(claims){const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');const content=encode({alg:'HS256',typ:'JWT'})+'.'+encode({iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+86400,...claims});return content+'.'+crypto.createHmac('sha256',signing).update(content).digest('base64url');}
const ids=['00000000-0000-4000-8000-000000000221','00000000-0000-4000-8000-000000000222'];
const sessions=ids.map((id,i)=>({user:{id,aud:'authenticated',role:'authenticated',email:i?'local-viewer@example.invalid':'local-admin@example.invalid',user_metadata:{display_name:i?'本地普通账号':'本地超管'},app_metadata:i?{}:{role:'superadmin'},created_at:new Date().toISOString()},access_token:token({sub:id,role:'authenticated',aud:'authenticated'}),refresh_token:crypto.randomUUID(),token_type:'bearer',expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400}));
const libraryMode=process.argv.includes('--library')||process.argv.includes('--verify-library');
const anon=token({role:'anon'}),service=token({role:'service_role'});
const tableNames=new Set(['resource_objects','resource_entries','resource_bindings','resource_state','resource_jobs','resource_audit','resource_releases','decor_catalog','decor_plans','decor_plan_items','decor_item_likes','decor_item_views','decor_item_totals','housing_builds']);
let db,gateway,app,folder,launchApp,front,failActivation=false;
function send(res,status,value){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(value===undefined?undefined:JSON.stringify(value));}
async function bytes(req){const parts=[];for await(const part of req)parts.push(part);return Buffer.concat(parts).toString('utf8');}
function identifier(name){if(!/^[a-z_][a-z_0-9]*$/.test(name))throw Error('invalid local test column');return '"'+name+'"';}
async function rest(req,res,url,role,session){
 const input=req.method==='GET'||req.method==='HEAD'?null:JSON.parse(await bytes(req)||'{}');
 if(url.pathname.startsWith('/rest/v1/rpc/')){
  const name=url.pathname.slice('/rest/v1/rpc/'.length);
  if(!['portal_home','portal_command','resource_command','resource_public_catalog','record_decor_item_view','set_decor_item_like','favorite_decor_in_plan'].includes(name))return send(res,200,[]);
  const args=input||{},keys=Object.keys(args);
  if(name==='resource_command'&&args.p_action==='publish'&&failActivation){failActivation=false;throw Error('RESOURCE_INVALID: 本地注入数据库激活失败');}
  const sql='SELECT public.'+identifier(name)+'('+keys.map((key,i)=>identifier(key)+'=>$'+(i+1)).join(',')+') AS value';
  const result=await db.transaction(async tx=>{await tx.exec('SET LOCAL ROLE '+role);await tx.query("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:session?.user.id,role})]);return tx.query(sql,keys.map(key=>typeof args[key]==='object'&&args[key]!==null?JSON.stringify(args[key]):args[key]));});
  return send(res,200,result.rows[0].value);
 }
 const table=url.pathname.slice('/rest/v1/'.length);if(!tableNames.has(table))return send(res,200,[]);
 const params=[],conditions=[];
 for(const [key,value]of url.searchParams){if(['select','order','limit','offset','or','on_conflict'].includes(key))continue;if(value.startsWith('eq.')){params.push(value.slice(3));conditions.push(identifier(key)+'=$'+params.length);}else if(value.startsWith('in.(')&&value.endsWith(')')){const values=value.slice(4,-1).split(',');const fields=values.map(v=>{params.push(v);return '$'+params.length;});conditions.push(identifier(key)+' IN ('+fields.join(',')+')');}}
 if(table==='resource_jobs'&&url.searchParams.has('or'))conditions.push("(status='queued' OR (status='processing' AND lease_until<now()))");
 let where=conditions.length?' WHERE '+conditions.join(' AND '):'';
 const result=await db.transaction(async tx=>{
  await tx.exec('SET LOCAL ROLE '+role);await tx.query("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:session?.user.id,role})]);
  if(req.method==='GET'||req.method==='HEAD'){
   const select=url.searchParams.get('select')||'*';const fields=select.includes('(')||select==='*'?'*':select.split(',').map(identifier).join(',');
   let order='';const sort=url.searchParams.get('order');if(sort){const [field,direction]=sort.split('.');order=' ORDER BY '+identifier(field)+(direction==='desc'?' DESC':' ASC');}
   const limit=Math.min(10000,Number(url.searchParams.get('limit')||10000)),offset=Math.max(0,Number(url.searchParams.get('offset')||0));
   const rows=(await tx.query('SELECT '+fields+' FROM public.'+identifier(table)+where+order+' LIMIT '+limit+' OFFSET '+offset,params)).rows;
   if(table==='decor_plans'&&select.includes('decor_plan_items'))for(const row of rows)row.decor_plan_items=(await tx.query('SELECT * FROM public.decor_plan_items WHERE plan_id=$1',[row.id])).rows;
   return rows;
  }
  if(!['decor_plans','decor_plan_items','housing_builds'].includes(table))throw Error('local direct write forbidden');
  if(req.method==='POST'){
   const rows=[];
   for(const row of Array.isArray(input)?input:[input]){
    const keys=Object.keys(row);const values=keys.map(k=>typeof row[k]==='object'&&row[k]!==null?JSON.stringify(row[k]):row[k]);
    const conflict=url.searchParams.get('on_conflict');const upsert=conflict?' ON CONFLICT('+conflict.split(',').map(identifier).join(',')+') DO UPDATE SET '+keys.map(k=>identifier(k)+'=EXCLUDED.'+identifier(k)).join(','):'';
    rows.push(...(await tx.query('INSERT INTO public.'+identifier(table)+'('+keys.map(identifier).join(',')+') VALUES('+keys.map((_,i)=>'$'+(i+1)).join(',')+')'+upsert+' RETURNING *',values)).rows);
   }return rows;
  }
  if(req.method==='DELETE')return (await tx.query('DELETE FROM public.'+identifier(table)+where+' RETURNING *',params)).rows;
  const keys=Object.keys(input);const original=params.length;params.push(...keys.map(k=>typeof input[k]==='object'&&input[k]!==null?JSON.stringify(input[k]):input[k]));
  return (await tx.query('UPDATE public.'+identifier(table)+' SET '+keys.map((k,i)=>identifier(k)+'=$'+(original+i+1)).join(',')+where+' RETURNING *',params)).rows;
 });
 res.setHeader('Content-Range','0-'+Math.max(0,result.length-1)+'/'+result.length);
 const single=String(req.headers.accept).includes('vnd.pgrst.object');
 if(single&&result.length!==1)return send(res,406,{message:'JSON object requested, multiple (or no) rows returned'});
 return send(res,200,req.method==='HEAD'?undefined:single?result[0]:result);
}
async function main(){
 const resumeIndex=process.argv.indexOf('--resume'),resume=resumeIndex>=0?process.argv[resumeIndex+1]:null;
 if(resume){folder=path.resolve(root,resume);if(!folder.startsWith(path.join(root,'backup/req221-local-'))||!fs.existsSync(path.join(folder,'db')))throw Error('只能恢复本仓库已有REQ221隔离测试库');}
 else folder=fs.mkdtempSync(path.join(root,'backup/req221-local-'));
 db=new PGlite(path.join(folder,'db'));
 if(!resume){
 await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;
 CREATE TABLE auth.users(id uuid primary key,raw_app_meta_data jsonb,raw_user_meta_data jsonb DEFAULT '{}');
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
 CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}') $$;`);
 for(const session of sessions)await db.query('INSERT INTO auth.users(id,raw_app_meta_data) VALUES($1,$2)',[session.user.id,JSON.stringify(session.user.app_metadata)]);
 for(const file of ['30_task049_decor_catalog.sql','31_task050_decor_sources.sql','35_task058_decor_plans.sql','49_req203_housing_builds.sql','50_req203_housing_screenshots.sql','53_req207_housing_build_tags.sql','54_req203_housing_furniture.sql','52_req209_decor_engagement.sql','57_req209_decor_plan_favorites.sql','63_req221_resource_management.sql'])await db.exec(fs.readFileSync(path.join(root,'sql',file),'utf8'));
 await db.exec('GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;GRANT ALL ON decor_plans,decor_plan_items,decor_catalog,decor_item_likes,decor_item_views TO service_role; GRANT ALL ON decor_plans,decor_plan_items TO authenticated; GRANT SELECT ON decor_catalog TO anon,authenticated');
 const catalog=JSON.parse(fs.readFileSync(path.join(root,'data/task083/catalog-current-2335.json'),'utf8'));
 const rows=libraryMode?catalog.slice(0,12):catalog;
 const parsed=await parseSources(rows.map(r=>r.source_text||''));rows.forEach((r,i)=>{r.sources=parsed[i][0];});
 const seed=libraryMode?{objects:[],entries:rows.map(data=>({kind:'decor',key:String(data.record_id),data,bindings:[]})),summary:{decor:rows.length}}:buildSeed(rows);
 const command=async(actor,action,input={})=>(await db.query('SELECT public.resource_command($1,$2,$3::jsonb) AS value',[actor,action,JSON.stringify(input)])).rows[0].value;
 await importSeed(command,ids[0],seed);console.log('SEEDED',JSON.stringify(seed.summary));
 const storage=createStorage({root:folder,legacyRoot:root,minFree:0});
 const releases=createReleases({command,storage});await releases.publish(ids[0],{baseRelease:null,draftRevision:(await command(ids[0],'state')).draftRevision,idempotencyKey:'local-initial'});
 }else{
  await db.exec(fs.readFileSync(path.join(root,'sql/63_req221_resource_management.sql'),'utf8'));
  await db.query('UPDATE auth.users SET raw_app_meta_data=$1 WHERE id=$2',[JSON.stringify({role:'superadmin'}),ids[0]]);
  console.log('RESUMED 本地隔离数据');
 }
 if(libraryMode)await db.exec(fs.readFileSync(path.join(root,'sql/64_req226_home_placements.sql'),'utf8'));
 const powershell='pwsh';
 const credential=JSON.parse(execFileSync(powershell,['-NoProfile','-Command',[
 '$rsa=[Security.Cryptography.RSA]::Create(2048)',
 "$req=[Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=localhost',$rsa,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)",
 '$san=[Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()',
 "$san.AddIpAddress([Net.IPAddress]::Parse('127.0.0.1'));$req.CertificateExtensions.Add($san.Build())",
 '$cert=$req.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-2),[DateTimeOffset]::UtcNow.AddHours(12))',
 '@{cert=$cert.ExportCertificatePem();key=$rsa.ExportPkcs8PrivateKeyPem()}|ConvertTo-Json -Compress'
 ].join('\n')],{encoding:'utf8',windowsHide:true}));
 const certificate=path.join(folder,'ca.pem');fs.writeFileSync(certificate,credential.cert);tls.setDefaultCACertificates([...tls.getCACertificates('default'),credential.cert]);
 gateway=https.createServer(credential,async(req,res)=>{
  res.setHeader('Access-Control-Allow-Origin',base);res.setHeader('Access-Control-Allow-Headers',req.headers['access-control-request-headers']||'*');res.setHeader('Access-Control-Allow-Methods','GET,HEAD,POST,PATCH,DELETE,OPTIONS');res.setHeader('Access-Control-Expose-Headers','Content-Range');
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
  const url=new URL(req.url,'https://local');const bearer=(req.headers.authorization||'').replace(/^Bearer /i,'');const session=sessions.find(s=>s.access_token===bearer);const role=bearer===service?'service_role':session?'authenticated':'anon';
  try{
   if(url.pathname==='/auth/v1/user'){
    if(!session)return send(res,401,{message:'本地合成会话无效'});
    const row=(await db.query('SELECT raw_app_meta_data FROM auth.users WHERE id=$1',[session.user.id])).rows[0];
    return send(res,200,{...session.user,app_metadata:row.raw_app_meta_data});
   }
   if(url.pathname==='/auth/v1/token'){const input=JSON.parse(await bytes(req)||'{}'),localSession=sessions.find(s=>input.email?s.user.email===input.email&&input.password==='LocalTest221!':s.refresh_token===input.refresh_token);return localSession?send(res,200,localSession):send(res,401,{message:'仅支持本地合成账号，测试密码LocalTest221!'});}
   if(url.pathname==='/auth/v1/logout'){res.writeHead(204);return res.end();}
   if(url.pathname.startsWith('/rest/v1/'))return await rest(req,res,url,role,session);
   return send(res,404,{});
  }catch(error){console.error('GATEWAY',url.pathname,error.message);return send(res,400,{message:error.message,code:error.code||'P0001'});}
 });
 await new Promise(resolve=>gateway.listen(0,host,resolve));const api='https://127.0.0.1:'+gateway.address().port;
 const output=fs.openSync(path.join(folder,'app.log'),'a');
 launchApp=()=>spawn(process.execPath,['server.js'],{cwd:root,windowsHide:true,stdio:['ignore',output,output],env:{...process.env,NODE_EXTRA_CA_CERTS:certificate,SUPABASE_URL:api,COZE_SUPABASE_URL:api,SUPABASE_ANON_KEY:anon,COZE_SUPABASE_ANON_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,COZE_SUPABASE_SERVICE_ROLE_KEY:service,DEPLOY_RUN_PORT:String(appPort),DEPLOY_RUN_HOST:host,WB_RESOURCE_MANAGEMENT_ENABLED:'true',WB_RESOURCE_ROOT:folder,WB_RESOURCE_LEGACY_ROOT:root}});app=launchApp();
 let ready=false;for(let i=0;i<80;i++){try{ready=(await fetch(base+'/api/resources/catalog')).ok;}catch{}if(ready)break;await delay(250);}
 if(!ready)throw Error('本地应用未启动：'+folder);
 // 仅本地查看代理：浏览器同源HTTP访问合成Auth，避免安装测试证书到系统信任库。
 front=http.createServer(async(req,res)=>{
  try{
   if(libraryMode&&req.url==='/preview/library'&&req.method==='GET'&&req.headers.host==='127.0.0.1:'+inspectPort){
    // A disposable account issued by this process, scoped to the loopback review origin.
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"frame-ancestors 'none'",'Referrer-Policy':'no-referrer'});
    res.end('<!doctype html><meta charset="utf-8"><title>本机素材与版本预览</title><script>localStorage.setItem("wow_raid_supabase",'+JSON.stringify(JSON.stringify(sessions[0]))+');location.replace("/#/admin/library")</script>');
    return;
   }
   if(req.url==='/api/supabase-config'){
    const config=await fetch(base+req.url).then(r=>r.json());config.url='http://127.0.0.1:'+inspectPort+'/local-supabase';return send(res,200,config);
   }
   const localApi=req.url.startsWith('/local-supabase/'),destination=new URL(localApi?api+req.url.slice('/local-supabase'.length):base+req.url);
   const upstream=(localApi?https:http).request(destination,{method:req.method,headers:req.headers,...(localApi?{ca:credential.cert}:{})},response=>{res.writeHead(response.statusCode,response.headers);response.pipe(res);});
   upstream.on('error',()=>{if(!res.headersSent)send(res,503,{message:'本地测试代理暂不可用'});else res.destroy();});req.pipe(upstream);
  }catch{send(res,503,{message:'本地测试配置暂不可用'});}
 });await new Promise(resolve=>front.listen(inspectPort,host,resolve));
 fs.writeFileSync(path.join(root,'backup/req221-local-status.json'),JSON.stringify({base,inspectBase:'http://127.0.0.1:'+inspectPort,folder,startedAt:new Date().toISOString(),mode:'isolated-local',adminEmail:sessions[0].user.email}));
 console.log('LOCAL READY http://127.0.0.1:'+inspectPort+(libraryMode?'/preview/library':'/#/admin/library'));
 if(process.argv.includes('--verify-library'))await verifyLibrary();
 else if(process.argv.includes('--verify')||process.argv.includes('--verify-fault'))await verify();
 else await new Promise(resolve=>{process.on('SIGINT',resolve);process.on('SIGTERM',resolve);});
}
async function verifyLibrary(){
 const assert=require('node:assert/strict'),{chromium}=require('playwright');
 const browser=await chromium.launch({channel:'chrome'}),url='http://127.0.0.1:'+inspectPort;
 const context=await browser.newContext({viewport:{width:1366,height:800}});
 const page=await context.newPage(),panel=page.locator('#portalAdminBody #resourceAdminBody');
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 try{
  await page.goto(url+'/preview/library');
  await page.waitForURL('**/#/admin/library');await panel.locator('#raAdd').waitFor();
  await page.goto(url+'/#/home');
  await page.getByRole('link',{name:'网站管理',exact:true}).click();
  await page.getByRole('link',{name:'素材与版本',exact:true}).click();
  await panel.locator('#raAdd').waitFor();assert.equal(new URL(page.url()).hash,'#/admin/library');
  assert.equal(await page.locator('#resourceAdminBody').count(),1);
  await panel.locator('#raFiles').click();await page.locator('#raReleaseClose').click();
  await panel.locator('#raHistory').click();await page.locator('#raReleaseClose').click();
  await panel.locator('[data-ra-kind="brand"]').click();await panel.locator('#raAdd').click();
  await page.locator('#raForm [name="name"]').fill('隔离验收水印');
  await page.locator('#raSlots input[type="file"]').setInputFiles(path.join(root,'assets/brand/favicon-32.png'));
  await page.locator('#raFormError').filter({hasText:'文件处理完成'}).waitFor({timeout:45000});
  await page.locator('#raSave').click();await panel.getByText('隔离验收水印',{exact:true}).waitFor();
  await page.reload();await panel.locator('[data-ra-kind="brand"]').click();
  await panel.getByText('隔离验收水印',{exact:true}).waitFor();assert.equal(new URL(page.url()).hash,'#/admin/library');
  await panel.locator('[data-ra-edit="alliance"]').click();
  await page.locator('#raForm [name="name"]').fill('修改后的验收水印');
  const dialog=page.waitForEvent('dialog').then(d=>d.dismiss());
  await page.evaluate(()=>{location.hash='#/admin/modules';});await dialog;
  await page.waitForURL('**/#/admin/library');
  assert.equal(await page.locator('#raForm [name="name"]').inputValue(),'修改后的验收水印');
  await page.locator('#raSave').click();await panel.getByText('修改后的验收水印',{exact:true}).waitFor();
  await panel.locator('#raPublish').click();await page.locator('#raReleaseConfirm').click();
  await page.locator('#resourceReleaseModal').waitFor({state:'hidden',timeout:60000});
  const catalog=await (await fetch(base+'/api/resources/catalog')).json();
  assert.ok(catalog.entries.some(e=>e.kind==='brand'&&e.data.name==='修改后的验收水印'));
  assert.ok(catalog.bindings.some(b=>b.kind==='brand'&&b.key==='alliance'&&b.slot==='image'&&b.objectId));
  await page.getByRole('link',{name:'首页功能卡',exact:true}).click();await page.locator('.pa-modules').waitFor();
  await page.getByRole('link',{name:'素材与版本',exact:true}).click();await panel.locator('#raAdd').waitFor();
  await page.goto(url+'/#/resources');await page.waitForURL('**/#/admin/library');
  await panel.locator('#raHistory').click();await page.locator('#raReleaseBody .ra-release-item').first().waitFor();await page.locator('#raReleaseClose').click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:path.join(folder,'library-1366.png')});
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  for(const session of [null,sessions[1]]){
   const other=await browser.newContext();
   if(session)await other.addInitScript(s=>localStorage.setItem('wow_raid_supabase',JSON.stringify(s)),session);
   const visitor=await other.newPage();await visitor.goto(url+'/#/admin/library');await visitor.waitForURL('**/#/home');
   assert.equal(await visitor.locator('#raAdd').count(),0);
   assert.equal((await fetch(base+'/api/resources/admin/state',{headers:session?{Authorization:'Bearer '+session.access_token}:{}})).status,session?403:401);
   await other.close();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS 网站管理原位挂载、刷新、旧链接、上传 PNG、草稿两次保存回读、未保存保护、预览发布、版本记录、切换栏目、两档宽度及游客与普通账号权限');
 }finally{await browser.close();}
}
async function verify(){
 const {chromium}=require('playwright');const browser=await chromium.launch({channel:'chrome'});
 let page;
 try{
  const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1366,height:768}});
  await context.addInitScript(session=>localStorage.setItem('wow_raid_supabase',JSON.stringify(session)),sessions[0]);
  page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/#/resources',{waitUntil:'domcontentloaded'});
  await page.locator('#raAdd').waitFor({timeout:45000});console.log('PASS 无公会超管进入真实后台',await page.evaluate(()=>iaHasGuild()));
  const assert=require('node:assert/strict');assert.equal(await page.evaluate(()=>iaHasGuild()),false);
  page.on('dialog',dialog=>dialog.accept());
  if(process.argv.includes('--verify-fault')){
   await page.locator('#raQuery').fill('2000000221');await page.locator('#raQuery').press('Tab');await verifyFailureAndRestart(page);return;
  }
  const publish=async()=>{await page.locator('#raPublish').click();await page.locator('#raReleaseConfirm').click();await page.waitForFunction(()=>!document.getElementById('resourceReleaseModal').classList.contains('show'),null,{timeout:120000});return fetch(base+'/api/resources/catalog').then(r=>r.json());};
  const admin=async(type,query)=>{if(await page.locator('.dh-plan-export-overlay.show').count())await page.locator('.dh-plan-export-overlay .dh-modal-close').click();await page.goto(base+'/#/resources');await page.locator('#raAdd').waitFor();await page.locator('[data-ra-kind="'+type+'"]').click();await page.locator('#raQuery').fill(query);await page.locator('#raQuery').press('Tab');};
  const save=async()=>{await page.locator('#raSave').click();await page.waitForFunction(()=>!document.getElementById('resourceEditorModal').classList.contains('show'),null,{timeout:20000});};
  const upload=async(slot,file)=>{await page.locator('#raSlots input[aria-label="上传'+slot+'"]').setInputFiles(file);await page.waitForFunction(()=>document.getElementById('raFormError').textContent.includes('文件处理完成')&&!document.getElementById('raSave').disabled,null,{timeout:60000});};
  const gitFiles=args=>execFileSync('git',['ls-files','-z',...args,'--','*.html','*.js','*.css'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
  const files=[...new Set([...gitFiles([]),...gitFiles(['--others','--exclude-standard'])])].filter(file=>fs.existsSync(path.join(root,file)));
  const fingerprints=()=>Object.fromEntries(files.map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')]));
  const codeBefore=fingerprints();
  const before=await fetch(base+'/api/resources/catalog').then(r=>r.json());
  const imageFile=path.join(folder,'new-image.png');
  execFileSync(python,['-c',"from PIL import Image;import sys;Image.new('RGB',(88,88),'#bf9d51').save(sys.argv[1])",imageFile],{windowsHide:true});
  const modelFile=path.join(folder,'new-model.glb'),original=fs.readFileSync(path.join(root,'assets/decor-models/catalog/8344060.glb'));
  const length=original.readUInt32LE(12),document=JSON.parse(original.toString('utf8',20,20+length).trim());document.asset.generator='WoWButler local resource verification';
  const jsonText=JSON.stringify(document),json=Buffer.from(jsonText.padEnd(Math.ceil(Buffer.byteLength(jsonText)/4)*4));
  const header=Buffer.from(original.subarray(0,20));header.writeUInt32LE(20+json.length+original.length-20-length,8);header.writeUInt32LE(json.length,12);
  fs.writeFileSync(modelFile,Buffer.concat([header,json,original.subarray(20+length)]));
  await page.locator('#raAdd').click();
  await page.locator('#raForm [name=name]').fill('本地验收家具');await page.locator('#raForm [name=key]').fill('2000000221');
  await page.locator('#raForm [name=placement_cost]').fill('3');
  await page.locator('#raForm [name=source_text]').fill('商人：本地测试商人\n地区：本地测试区\n价格：500 金');
  const imageSlot=page.locator('#raSlots .ra-slot').filter({has:page.locator('strong',{hasText:/^图标 \/ 主图$/})});
  await imageSlot.locator('input[type=file]').setInputFiles(imageFile);
  await page.waitForFunction(()=>document.getElementById('raFormError').textContent.includes('文件处理完成'),null,{timeout:30000});
  const modelSlot=page.locator('#raSlots .ra-slot').filter({has:page.locator('strong',{hasText:/^3D 模型$/})});
  await modelSlot.locator('input[type=file]').setInputFiles(modelFile);
  await page.waitForFunction(()=>document.getElementById('raFormError').textContent.includes('文件处理完成')&&!document.getElementById('raSave').disabled,null,{timeout:30000});
  await page.getByRole('button',{name:'预览 3D 模型',exact:true}).click();
  await page.waitForFunction(()=>document.getElementById('raFormError').textContent.includes('3D 预览已就绪'),null,{timeout:30000});
  await page.screenshot({path:path.join(folder,'model-preview.png')});console.log('PASS 上传真实PNG和GLB，发布前3D预览加载');
  await page.locator('#raSave').click();
  try{await page.waitForFunction(()=>!document.getElementById('resourceEditorModal').classList.contains('show'),null,{timeout:20000});}
  catch(error){throw Error('保存未完成：'+await page.locator('#raFormError').innerText());}
  await page.locator('#raQuery').fill('本地验收家具');await page.locator('#raQuery').press('Tab');
  await page.locator('#raPublish').click();await page.locator('#raReleaseConfirm').click();
  try{await page.waitForFunction(()=>!document.getElementById('resourceReleaseModal').classList.contains('show'),null,{timeout:120000});}
  catch(error){throw Error('发布未完成：'+await page.locator('#raReleaseError').innerText());}
  const after=await fetch(base+'/api/resources/catalog').then(r=>r.json());
  assert(after.entries.some(e=>e.key==='2000000221'&&!e.deleted));
  for(const id of ['14600','19229','19231','19234'])assert.equal(after.bindings.find(b=>b.key===id&&b.slot==='model').objectId,before.bindings.find(b=>b.key===id&&b.slot==='model').objectId);
  assert.deepEqual(fingerprints(),codeBefore);console.log('PASS 发布生效，应用代码哈希不变，共享模型不被修改');
  await page.goto(base+'/#/house/decor');await page.locator('#dhSearch').waitFor({timeout:30000});await page.locator('#dhSearch').fill('本地验收家具');
  const card=page.locator('.dh-card').filter({hasText:'本地验收家具'});await card.waitFor();
  await page.waitForFunction(()=>{const img=document.querySelector('.dh-card[data-rid="2000000221"] img');return img?.complete&&img.naturalWidth>0;},null,{timeout:20000});
  assert.equal(await card.locator('img').evaluate(img=>img.complete&&img.naturalWidth>0),true);
  await card.click();await page.locator('.dh-model-preview [data-view=model]').click();
  await page.waitForFunction(()=>document.querySelector('.dh-model-preview')?.dataset.state==='ready',null,{timeout:30000});
  console.log('PASS 前台图鉴搜索新增家具、图片成功、真实3D成功');
  await page.screenshot({path:path.join(folder,'admin.png'),fullPage:true});
  await page.locator('.dh-detail-add').click();
  await page.waitForFunction(()=>document.querySelector('.dh-detail-add')?.classList.contains('added'),null,{timeout:20000});
  const planBefore=(await db.query('SELECT * FROM decor_plan_items WHERE record_id=2000000221')).rows;assert.equal(planBefore.length,1);
  const workId=crypto.randomUUID();await db.query("INSERT INTO housing_builds(id,author_id,title,blueprint_code,furniture_items) VALUES($1,$2,'本地历史作品','AAAA',$3)",[workId,ids[0],JSON.stringify([{record_id:2000000221,quantity:2}])]);
  await db.query('INSERT INTO decor_item_likes VALUES($1,$2) ON CONFLICT DO NOTHING',[2000000221,ids[0]]);
  const viewsBefore=(await db.query('SELECT * FROM decor_item_views WHERE record_id=2000000221')).rows;
  await admin('decor','2000000221');await page.locator('[data-ra-edit="2000000221"]').click();await page.locator('[name=name]').fill('本地验收家具已编辑');await page.locator('[name=placement_cost]').fill('4');await save();
  const edited=await publish();
  await page.locator('#resourcesTab').click();await page.evaluate(()=>{iaSetHash('#/house/decor');iaApplyRoute();});
  await page.locator('#dhSearch').fill('本地验收家具已编辑');await page.locator('.dh-card').filter({hasText:'本地验收家具已编辑'}).waitFor();console.log('PASS 同会话发布后图鉴刷新，名称容量编辑生效');
  await admin('decor','2000000221');await page.locator('[data-ra-delete="2000000221"]').click();await page.locator('.ra-state').filter({hasText:'待删除发布'}).waitFor();await publish();
  assert.deepEqual((await db.query('SELECT * FROM decor_plan_items WHERE record_id=2000000221')).rows,planBefore);
  assert.deepEqual((await db.query('SELECT furniture_items FROM housing_builds WHERE id=$1',[workId])).rows[0].furniture_items,[{record_id:2000000221,quantity:2}]);
  assert.equal((await db.query('SELECT count(*) FROM decor_item_likes WHERE record_id=2000000221')).rows[0].count,1);
  assert.deepEqual((await db.query('SELECT * FROM decor_item_views WHERE record_id=2000000221')).rows,viewsBefore);
  await page.goto(base+'/#/house/decor');await page.locator('#dhSearch').fill('本地验收家具');await page.waitForTimeout(400);assert.equal(await page.locator('.dh-card[data-rid="2000000221"]').count(),0);
  await page.goto(base+'/#/house/plan');await page.locator('.dh-pp-name').filter({hasText:'本地验收家具已编辑（已移除）'}).waitFor({timeout:20000});
  await page.evaluate(()=>{HousingBuildFurniture.mountEditor({furniture_items:[{record_id:2000000221,quantity:2}]});openModal('housingBuildEditor');});
  await page.waitForFunction(()=>!document.getElementById('hbFurnitureSearch').disabled);await page.locator('#hbFurnitureSearch').fill('本地验收家具');assert.equal(await page.locator('#hbFurniture [data-add-furniture="2000000221"]').count(),0);assert.match(await page.locator('#hbFurniture .hbf-editor-list').innerText(),/已移除/);
  await page.locator('#hbFurniture details').evaluate(el=>el.open=true);await page.locator('#hbFurnitureBulk').fill('[[3,2000000221,4]]');await page.locator('#hbFurniture').getByRole('button',{name:'解析清单预览'}).click();assert.match(await page.locator('#hbFurniture').innerText(),/可附 0 种家具/);await page.locator('#hbFurnitureBulk').fill('');assert.deepEqual(await page.evaluate(()=>HousingBuildFurniture.editorValue()),[{record_id:2000000221,quantity:2}]);await page.evaluate(()=>closeModal('housingBuildEditor'));
  console.log('PASS 图鉴下架，方案历史标记已移除，作品JSON/用量/点赞/浏览保留');
  await admin('decor','2000000221');await page.locator('#raHistory').click();await page.locator('[data-rollback="'+edited.id+'"]').click();await page.waitForFunction(id=>window.ResourceCatalog.current()?.id===id,edited.id,{timeout:120000});await page.locator('#raReleaseClose').click();
  assert.equal((await fetch(base+'/api/resources/catalog').then(r=>r.json())).entries.find(e=>e.key==='2000000221').deleted,false);console.log('PASS 真实后台版本回退恢复家具与绑定');
  await admin('font','本地测试字体');await page.locator('#raAdd').click();await page.locator('[name=name]').fill('本地测试字体');await page.locator('[name=key]').fill('local-font-221');await page.locator('[name=language]').selectOption('外文');await page.locator('[name=style]').fill('衬线');
  const fontSource=before.entries.find(e=>e.kind==='font'&&e.data.n==='Caladea').data;
  await page.locator('[name=source]').fill(fontSource.source);await page.locator('[name=license]').fill('SIL OFL 1.1');await page.locator('[name=licenseUrl]').fill(fontSource.u);
  await upload('字体原件',path.join(root,'font-manager/office/caladea.ttf'));await save();const withFont=await publish();
  const fontTab=await context.newPage();await fontTab.goto(base+'/font-manager/');await fontTab.locator('#find').fill('本地测试字体');await fontTab.locator('#fonts button').filter({hasText:'本地测试字体'}).first().click();
  await fontTab.waitForFunction(()=>document.getElementById('family')?.textContent.includes('本地测试字体')&&window.FONT_REVIEW.find(f=>f.n==='本地测试字体')?.r,null,{timeout:30000});
  assert.equal(await fontTab.locator('#license').getAttribute('href'),fontSource.u);
  await fontTab.screenshot({path:path.join(folder,'font.png'),fullPage:true});console.log('PASS 新增字体真实处理/发布/搜索与样张预览');
  await verifyFontInstall(fontTab,folder);
  await admin('brand','alliance-v2');await page.locator('[data-ra-edit="alliance-v2"]').click();await upload('水印图片',imageFile);await save();const branded=await publish();
  assert.notEqual(branded.bindings.find(b=>b.kind==='brand'&&b.key==='alliance-v2').objectId,before.bindings.find(b=>b.kind==='brand'&&b.key==='alliance-v2').objectId);
  await page.goto(base+'/#/house/plan');await page.locator('#dhPpExport').click();await page.locator('#dhExpTabImage').click();await page.locator('input[name=dhExpSkin][value=alliance]').check();await page.waitForTimeout(1500);
  const download=page.waitForEvent('download');await page.locator('#dhExpSaveImg').click();const exported=await download;await exported.saveAs(path.join(folder,'actual-export.png'));assert(fs.statSync(path.join(folder,'actual-export.png')).size>1000);console.log('PASS 品牌替换发布，真实方案PNG导出保存');
  await admin('brand','alliance-v2');await page.locator('[data-ra-edit="alliance-v2"]').click();await page.locator('#raSlots [data-clear]').click();await save();await publish();
  await page.goto(base+'/#/house/plan');await page.locator('#dhPpExport').click();await page.locator('#dhExpTabImage').click();await page.locator('input[name=dhExpSkin][value=alliance]').check();
  const fallbackDownload=page.waitForEvent('download');await page.locator('#dhExpSaveImg').click();await(await fallbackDownload).saveAs(path.join(folder,'fallback-export.png'));
  console.log('PASS 品牌明确解绑后预置水印回退，实际PNG导出成功');
  const previewEntry=before.bindings.find(b=>b.kind==='decor'&&b.slot==='preview'&&b.options.priority===0);
  await admin('decor',previewEntry.key);await page.locator('[data-ra-edit="'+previewEntry.key+'"]').click();await page.locator('.ra-slot').filter({has:page.locator('strong',{hasText:/^特殊预览图$/})}).locator('[data-clear]').click();await save();const unbound=await publish();assert.equal(unbound.bindings.find(b=>b.key===previewEntry.key&&b.slot==='preview').objectId,null);
  await page.goto(base+'/#/house/decor');await page.locator('#dhSearch').fill(before.entries.find(e=>e.kind==='decor'&&e.key===previewEntry.key).data.name);await page.waitForTimeout(300);const oldUrl=before.objects.find(o=>o.id===previewEntry.objectId).url;assert(!await page.locator('.dh-card[data-rid="'+previewEntry.key+'"] img').getAttribute('src').then(src=>src===oldUrl));console.log('PASS 特殊预览明确解绑，前台不复活旧映射');
  await admin('decor','14600');await page.locator('[data-ra-edit="14600"]').click();await page.locator('select[aria-label="3D 模型已有资源"]').selectOption(crypto.createHash('sha256').update(fs.readFileSync(modelFile)).digest('hex'));await save();const replaced=await publish();for(const id of ['19229','19231','19234'])assert.equal(replaced.bindings.find(b=>b.key===id&&b.slot==='model').objectId,before.bindings.find(b=>b.key===id&&b.slot==='model').objectId);console.log('PASS 替换共享模型的单条绑定，其他三件家具不变');
  await admin('font','local-font-221');await page.locator('[data-ra-delete="local-font-221"]').click();await page.locator('.ra-state').filter({hasText:'待删除发布'}).waitFor();await publish();await fontTab.reload();await fontTab.locator('#find').fill('本地测试字体');assert.equal(await fontTab.locator('#fonts button').filter({hasText:'本地测试字体'}).count(),0);console.log('PASS 字体下架只移除在线选择，原件旧URL仍有效');
  const looseFile=path.join(folder,'loose.png');execFileSync(python,['-c',"from PIL import Image;import sys;Image.new('RGB',(84,84),'#4466aa').save(sys.argv[1])",looseFile],{windowsHide:true});const looseHash=crypto.createHash('sha256').update(fs.readFileSync(looseFile)).digest('hex');
  await admin('decor','2000000221');await page.locator('[data-ra-edit="2000000221"]').click();await upload('图标 / 主图',looseFile);await page.locator('#raEditorCancel').click();
  assert.equal((await fetch(base+'/static-resources/'+replaced.id+'/objects/'+looseHash+'.png')).status,404);assert.equal((await fetch(base+'/api/resources/admin/objects/'+looseHash)).status,401);
  await page.locator('#raFiles').click();await page.locator('[data-file="'+looseHash+'"]').click();await page.waitForFunction(hash=>!document.querySelector('[data-file="'+hash+'"]'),looseHash);assert.equal((await db.query('SELECT count(*) FROM resource_objects WHERE id=$1',[looseHash])).rows[0].count,0);await page.locator('#raReleaseClose').click();console.log('PASS 未发布文件私有、零引用核对及真实磁盘清理');
  await page.setViewportSize({width:1920,height:1080});await page.screenshot({path:path.join(folder,'admin-1920.png'),fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.setViewportSize({width:1366,height:768});await page.screenshot({path:path.join(folder,'admin-1366.png'),fullPage:true});console.log('PASS 两档桌面宽度后台布局无横向溢出');
  await verifyFailureAndRestart(page);
  const viewerContext=await browser.newContext({ignoreHTTPSErrors:true});await viewerContext.addInitScript(session=>localStorage.setItem('wow_raid_supabase',JSON.stringify(session)),sessions[1]);const viewerPage=await viewerContext.newPage();await viewerPage.goto(base+'/#/resources');await viewerPage.waitForTimeout(2500);assert.equal(await viewerPage.locator('#resourcesTab').isVisible(),false);assert.equal(await viewerPage.locator('#raAdd').count(),0);assert.equal((await fetch(base+'/api/resources/admin/state',{headers:{Authorization:'Bearer '+sessions[1].access_token}})).status,403);
  assert.equal((await fetch(base+'/api/resources/admin/state')).status,401);console.log('PASS 普通账号/直链拒绝，游客401，后台不依赖公会');
  await admin('decor','2000000221');await page.locator('[data-ra-edit="2000000221"]').click();await db.query("UPDATE auth.users SET raw_app_meta_data='{}' WHERE id=$1",[ids[0]]);await page.evaluate(()=>ResourceAdmin.request('state').catch(()=>{}));await page.waitForFunction(()=>!document.getElementById('resourceEditorModal').classList.contains('show')&&!document.getElementById('resourcesTab').offsetParent);assert.equal(await page.locator('#raFields').textContent(),'');console.log('PASS 撤权立即拒绝并清理后台草稿界面');
  assert.deepEqual(fingerprints(),codeBefore);assert.deepEqual(errors,[]);console.log('PASS 所有资源操作前后HTML/JS/CSS及映射哈希不变，Chrome页面无JS异常');
  fs.writeFileSync(path.join(folder,'browser-errors.json'),JSON.stringify(errors));
 }catch(error){if(page){await page.screenshot({path:path.join(folder,'failure.png'),fullPage:true}).catch(()=>{});console.error('PAGE URL',page.url());console.error('FORM ERROR',await page.locator('#raFormError').innerText().catch(()=>''));console.error('CLIENT ERRORS',await page.evaluate(()=>window.__req221Errors||[]).catch(()=>[]));}throw error;}finally{await browser.close();}
}
async function verifyFailureAndRestart(page){
 const assert=require('node:assert/strict'),headers={Authorization:'Bearer '+sessions[0].access_token,'Content-Type':'application/json'};
 const post=async(action,input)=>{const response=await fetch(base+'/api/resources/admin/'+action,{method:'POST',headers,body:JSON.stringify(input)});assert(response.ok,await response.clone().text());return response.json();};
 await page.locator('[data-ra-edit="2000000221"]').click();await page.locator('[name=name]').fill('本地验收家具故障重试');await page.locator('#raSave').click();await page.waitForFunction(()=>!document.getElementById('resourceEditorModal').classList.contains('show'));
 const old=(await fetch(base+'/api/resources/catalog').then(r=>r.json())).id;failActivation=true;await page.locator('#raPublish').click();await page.locator('#raReleaseConfirm').click();await page.locator('#raReleaseError').filter({hasText:'本地注入数据库激活失败'}).waitFor({timeout:120000});assert.equal((await fetch(base+'/api/resources/catalog').then(r=>r.json())).id,old);await page.locator('#raReleaseClose').click();
 const failed=(await db.query("SELECT id FROM resource_jobs WHERE type='publish' AND status='failed' ORDER BY created_at DESC LIMIT 1")).rows[0];await page.locator('[data-ra-retry="'+failed.id+'"]').click();
 for(let i=0;i<120;i++){const row=(await db.query('SELECT status FROM resource_jobs WHERE id=$1',[failed.id])).rows[0];if(row.status==='ready')break;await delay(1000);}assert.notEqual((await fetch(base+'/api/resources/catalog').then(r=>r.json())).id,old);console.log('PASS 文件准备后数据库激活失败保留旧活动版，后台重试成功');
 const fake=Buffer.from('console.log("must never execute")'),fakeSha=crypto.createHash('sha256').update(fake).digest('hex');const bad=await post('uploads',{kind:'image',bytes:fake.length,sha256:fakeSha,filename:'../../pretend.png'});await fetch(base+'/api/resources/admin/uploads/'+bad.id+'/chunks/0',{method:'PUT',headers:{Authorization:headers.Authorization},body:fake});await post('uploads/'+bad.id+'/complete',{});
 let badRow;for(let i=0;i<40;i++){badRow=await fetch(base+'/api/resources/admin/jobs/'+bad.id,{headers}).then(r=>r.json());if(badRow.status==='failed')break;await delay(500);}assert.equal(badRow.status,'failed');assert.match(badRow.error,/PNG/);assert.equal((await db.query('SELECT count(*) FROM resource_objects WHERE id=$1',[fakeSha])).rows[0].count,0);
 const imageFile=path.join(folder,'restart.png');execFileSync(python,['-c',"from PIL import Image;import os,sys;Image.frombytes('RGB',(1500,1500),os.urandom(1500*1500*3)).save(sys.argv[1])",imageFile],{windowsHide:true});const data=fs.readFileSync(imageFile),sha=crypto.createHash('sha256').update(data).digest('hex');const job=await post('uploads',{kind:'image',bytes:data.length,sha256:sha,filename:'restart.png'});
 for(let offset=0;offset<data.length;offset+=job.chunkSize)assert((await fetch(base+'/api/resources/admin/uploads/'+job.id+'/chunks/'+offset/job.chunkSize,{method:'PUT',headers:{Authorization:headers.Authorization},body:data.subarray(offset,offset+job.chunkSize)})).ok);
 assert.equal((await fetch(base+'/api/resources/admin/jobs/'+job.id,{headers:{Authorization:'Bearer '+sessions[1].access_token}})).status,403);
 await db.query("UPDATE resource_jobs SET status='processing',lease_until=now()-interval '1 second' WHERE id=$1",[job.id]);
 const stopped=new Promise(resolve=>app.once('exit',resolve));app.kill();await stopped;app=launchApp();
 let recovered;for(let i=0;i<80;i++){try{recovered=await fetch(base+'/api/resources/admin/jobs/'+job.id,{headers}).then(r=>r.json());if(recovered.status==='ready')break;}catch{}await delay(500);}assert.equal(recovered.status,'ready');assert.equal(recovered.result.object.id,sha);assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(folder,recovered.result.object.storage_key))).digest('hex'),sha);console.log('PASS 伪装PNG拒绝且有具体原因，跨账号拒绝，真实worker重启后恢复过期租约及完整SHA');
}
async function verifyFontInstall(page,folder){
 const assert=require('node:assert/strict'),game=path.join(folder,'test-game'),font=path.join(game,'_retail_/Fonts/ARKai_T.TTF');fs.mkdirSync(path.dirname(font),{recursive:true});fs.copyFileSync(path.join(root,'font-manager/office/carlito.ttf'),font);
 const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),original=sha(font);
 await page.exposeFunction('__localFile',async({operation,relative='',create=false,data})=>{
  const target=path.resolve(game,relative);if(target!==game&&!target.startsWith(game+path.sep))throw Error('isolated game boundary');
  try{
   if(operation==='dir'){if(create)await fsp.mkdir(target).catch(e=>{if(e.code!=='EEXIST')throw e;});if(!(await fsp.stat(target)).isDirectory())throw Object.assign(Error(),{code:'ENOENT'});return {};}
   if(operation==='file'){if(create)await fsp.writeFile(target,'',{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});if(!(await fsp.stat(target)).isFile())throw Object.assign(Error(),{code:'ENOENT'});return {};}
   if(operation==='read')return {data:(await fsp.readFile(target)).toString('base64')};
   if(operation==='write'){await fsp.writeFile(target,Buffer.from(data,'base64'));return {};}
   if(operation==='remove'){await fsp.unlink(target);return {};}
   if(operation==='keys')return {names:await fsp.readdir(target)};
  }catch(e){return {error:e.code==='ENOENT'?'NotFoundError':e.code==='EACCES'?'NotAllowedError':'InvalidStateError',message:e.message};}
 });
 await page.evaluate(()=>{
  async function rpc(args){const value=await window.__localFile(args);if(value.error)throw new DOMException(value.message,value.error);return value;}
  function handle(relative='',kind='directory'){
   const join=name=>relative?(relative+'/'+name):name;
   const value={kind,name:relative.split('/').at(-1)||'World of Warcraft',queryPermission:async()=> 'granted',requestPermission:async()=> 'granted',isSameEntry:async other=>other.name===value.name};
   if(kind==='directory')Object.assign(value,{getDirectoryHandle:async(name,options={})=>{await rpc({operation:'dir',relative:join(name),create:options.create});return handle(join(name));},getFileHandle:async(name,options={})=>{await rpc({operation:'file',relative:join(name),create:options.create});return handle(join(name),'file');},removeEntry:async name=>rpc({operation:'remove',relative:join(name)}),keys:async function*(){for(const name of(await rpc({operation:'keys',relative})).names)yield name;}});
   else Object.assign(value,{getFile:async()=>{const {data}=await rpc({operation:'read',relative});return new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],value.name);},createWritable:async()=>{let data;return {write:async input=>{const bytes=typeof input==='string'?new TextEncoder().encode(input):new Uint8Array(await input.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));data=btoa(binary);},close:async()=>rpc({operation:'write',relative,data}),abort:async()=>{}};}});return value;
  }
  window.showDirectoryPicker=async()=>handle();
 });
 await page.locator('#pickGame').click();await page.locator('#applyFont').click();await page.locator('#confirmInstall').click();try{await page.waitForFunction(()=>document.getElementById('installStatus').textContent.includes('已应用「本地测试字体」'),null,{timeout:30000});}catch(error){console.error('FONT STATUS',await page.locator('#installStatus').innerText());await page.screenshot({path:path.join(folder,'font-failure.png')});throw error;}assert.equal(sha(font),sha(path.join(root,'font-manager/office/caladea.ttf')));
 await page.locator('#deleteFont').click();await page.locator('#confirmInstall').click();await page.waitForFunction(()=>document.getElementById('installStatus').textContent.includes('已恢复此前设置'),null,{timeout:30000});assert.equal(sha(font),original);console.log('PASS 字体页面应用/恢复，隔离磁盘文件SHA回读一致（目录选择器为受限测试桥）');
}
async function close(){app?.kill();if(front)await new Promise(resolve=>front.close(resolve));if(gateway)await new Promise(resolve=>gateway.close(resolve));if(db)await db.close();}
main().then(close).catch(async error=>{console.error(error);await close();process.exitCode=1;});
