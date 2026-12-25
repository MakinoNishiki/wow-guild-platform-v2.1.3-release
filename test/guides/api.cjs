'use strict';
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {create}=require('./preview.cjs');
const {buildDocument}=require('../../lib/guides/document.cjs');
async function test(){
 const t=await create({sharedRoot:__dirname});
 let checks=0;
 const expect=async (status,role,op,data={},method)=>{
  const r=await t.api(role,op,data,method);
  assert.equal(r.status,status,op+': '+r.status+' '+JSON.stringify(r.data).slice(0,200));checks++;return r.data;
 };
 const get=(op,data={},role='',code=200)=>expect(code,role,op,data,'GET');
 const id=randomUUID(),img='photo-'+randomUUID();
 const pathname='/guides/post/'+id+'/';
 async function share(status,title=''){
  const response=await fetch(t.origin+pathname+'?from=share&key=private-param',{headers:{Authorization:'Bearer staff'}});
  assert.equal(response.status,status);checks++;
  assert.match(response.headers.get('cache-control'),/no-store/);
  const html=await response.text();
  assert.doesNotMatch(html,/private-param|private-record|fake-nga|00001234567890123456|example\.org|测试技能|photo-|UID 10081/);
  if(status===200){
   assert.ok(html.includes('<title>'+title+' · 职业攻略 · 魔兽管家</title>'));
   assert.ok(html.includes('<meta property="og:title" content="'+title+'">'));
   assert.ok(html.includes('<link rel="canonical" href="https://wow.ddctl.com'+pathname+'">'));
   assert.ok(html.includes('<meta property="og:image" content="https://wow.ddctl.com/assets/brand/logo_B_256.png">'));
   assert.ok(html.includes('<meta name="author" content="原作（授权转载）">'));
   assert.doesNotMatch(html,/仅限站内摘要/);
   assert.ok(html.includes('<meta property="article:section" content="武器战士">'));
   assert.ok(html.includes('<meta name="guide-id" content="'+id+'">'));
   assert.ok(html.includes('src="/guides/app.js?'));
  }else{
   assert.doesNotMatch(html,/原始标题|私有修订|原作|og:|twitter:|canonical|<script/);
   assert.match(html,/返回职业攻略/);
  }
  return html;
 }
 const ref={type:'spell',id:'test',branch:'live',edition:'retail',version:'v1',revision:'r1',variant:'local-test'};
 const blocks=[{id:'p7',tag:'p',children:['🌙<测试>',{tag:'ref',key:'r1',text:'测试技能',ref},{tag:'ref',key:'r2',text:'测试技能',ref}]}];
 const doc={blocks,title:'原始标题',deck:'仅限站内摘要',cls:'战士',spec:'武器',specId:71,origin:'reprint',source:'https://example.org/guide',credit:'原作'};
 const compiled=buildDocument(doc);
 assert.equal(compiled.references[0].start,6);assert.equal(compiled.references[1].start,10);assert.ok(compiled.rich.includes('&lt;测试&gt;'));
 assert.throws(()=>buildDocument({...doc,blocks:[{id:'p',tag:'p',children:[{tag:'a',href:'javascript:void(0)'}]}]}));
 assert.throws(()=>buildDocument({...doc,specId:65}));
 try{
  await t.db.exec('set role anon');
  await assert.rejects(t.db.query('select * from public.guide_posts'),{code:'42501'});
  await t.db.exec('set role authenticated');
  await assert.rejects(t.call(t.accounts.staff.id,'queue'),{code:'42501'});
  await t.db.exec('reset role;set role service_role');
  assert.deepEqual(await t.call(null,'catalog'),{rows:[]});
  await t.db.exec('reset role');
  assert.equal((await (await fetch(t.origin+'/guides/')).text()).includes('wbTerms.js'),false);
  await expect(401,'','save',{id,revision:0,doc});
  await get('queue',{},'author',403);
  await expect(400,'author','save',{id,revision:0,doc:{...doc,cover:img}});
  await expect(400,'author','upload',{id:img,index:0,total:1,part:'AAAA'});
  const part=require('fs').readFileSync('assets/brand/favicon-32.png').toString('base64');
  await expect(200,'author','upload',{id:img,index:0,total:1,part});
  await get('media',{id:img},'',404);await get('media',{id:img},'staff',404);
  doc.cover=img;
  let revision=0;
  const work=async(op,extra={},role='author',code=200)=>{
   const data=await expect(code,role,op,{id,revision,...extra});
   if(code===200){assert.equal(data.revision,revision+1);revision++;}
   return data;
  };
  await work('save',{doc});
  await share(404);
  await get('work',{id},'other',403);await get('inspect',{id},'staff',403);
  await work('save',{doc},'other',403);assert.ok((await expect(200,'author','save',{id,revision:0,doc})).replayed);
  await work('save',{doc:{...doc,title:'冲突'},revision:0},'author',409);
  await get('post',{id},'',404);
  await work('submit');
  await share(404);
  await get('media',{id:img},'staff');
  await work('publish',{},'staff',400);
  const checks3={checks:[true,true,true]};
  await work('approve',checks3,'staff',400);
  await work('return',{note:'请补充资料'},'staff');
  await work('save',{doc});await work('submit');
  await work('approve',{...checks3,evidence:'private-record',expiry:'2020-01-01'},'staff',400);
  await work('approve',{...checks3,evidence:'private-record',attribution:{biliId:'UID'}},'staff',400);
  await work('approve',{...checks3,evidence:'private-record',attribution:{biliId:'00001234567890123456',ngaId:'fake-nga'},expiry:'2099-01-01'},'staff');
  assert.equal((await get('inspect',{id},'staff')).attribution.biliId,'00001234567890123456');
  assert.ok(!(await get('work',{id},'author')).attribution);
  assert.equal((await get('catalog')).rows.length,0);
  await share(404);
  await work('publish',{},'staff');
  await share(200,'原始标题');
  const head=await fetch(t.origin+pathname,{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
  assert.equal((await fetch(t.origin+pathname,{method:'POST'})).status,405);
  assert.equal((await fetch(t.origin+'/guides/post/invalid/')).status,404);
  const old=(await get('catalog')).rows[0];assert.equal(old.uid,'10081');assert.ok(!old.rich);
  const {article}=await get('post',{id});assert.deepEqual(article.references,compiled.references);
  assert.ok(!/private-record|fake-nga|00001234567890123456/.test(JSON.stringify(article)));
  assert.equal((await get('references')).rows[0].versionId,old.versionId);
  await get('media',{id:img});
  const visitor=randomUUID();
  for(const recorded of [true,false])assert.equal((await expect(200,'','view',{id,visitor})).recorded,recorded);
  const other=(op,x={},status=200)=>expect(status,'other',op,{id,...x});
  await other('view');await other('like');await other('like');await other('move',{folder:'测试收藏夹'});
  await other('folder',{folder:'默认收藏夹'},400);await other('folder',{folder:'测试收藏夹'});
  const uid=t.accounts.other.id;
  await t.db.query('update public.guide_readers set prefs=$1::jsonb where user_id=$2',[JSON.stringify(['战士']),uid]);
  await other('prefs',{prefs:['法师']},404);await get('prefs',{},'other',404);
  const mine=await get('mine',{},'other');
  assert.equal(Object.hasOwn(mine,'prefs'),false);
  assert.deepEqual(mine.likes,[id]);assert.deepEqual(mine.history,[id]);
  const commentId=randomUUID();
  await other('comment',{commentId,text:'讨论'});
  await expect(403,'author','uncomment',{id,commentId});
  assert.deepEqual((await get('post',{id})).article.base,[2,1,1,1]);
  assert.equal((await get('mine',{},'other')).saved[id],'默认收藏夹');
  await other('uncomment',{commentId});await other('clear');await other('unlike');await other('remove');
  assert.deepEqual((await t.db.query('select prefs from public.guide_readers where user_id=$1',[uid])).rows[0].prefs,['战士']);
  await work('revise');await work('save',{doc:{...doc,title:'私有修订',blocks:[{tag:'p',id:'p1',children:['新稿']}]}});
  assert.doesNotMatch(await share(200,'原始标题'),/私有修订|新稿/);
  assert.equal((await get('queue',{},'staff')).rows[0].title,old.title);
  assert.equal((await get('inspect',{id},'staff')).doc.title,old.title);
  await work('submit');assert.equal((await get('post',{id})).article.title,old.title);
  await work('approve',{...checks3,evidence:'ok',expiry:'2099-01-01'},'staff');await work('publish',{},'staff');
  await share(200,'私有修订');
  const updated=(await get('references')).rows[0];assert.notEqual(updated.versionId,old.versionId);assert.deepEqual(updated.references,[]);
  // A popular older post, revised more recently, must stay below the newer first publication.
  const older=randomUUID();
  await t.db.query(`insert into guide_posts(id,owner_id,state,published,public_revision,first_published_at,published_at,views)
   select $1,$2,'live',published,public_revision,first_published_at-interval '1 day',now(),5000 from guide_posts where id=$3`,[older,uid,id]);
  assert.deepEqual((await get('catalog',{},'other')).rows.map(row=>row.id),[id,older]);
  await t.db.query("update guide_posts set expires_at=now()-interval '1 hour'");
  await share(404);
  assert.equal((await get('catalog')).rows.length,0);assert.equal((await get('references')).rows.length,0);
  assert.equal((await get('drafts',{},'author')).rows[0].expired,true);
  await get('post',{id},'',404);await get('media',{id:img},'',404);
  await work('withdraw',{},'staff');await share(404);await work('revise');await work('delete');await share(404);
  assert.equal((await get('drafts',{},'author')).rows.length,0);
  console.log('OK · '+checks+' HTTP assertions · SQL twice, RLS, state, anchors, expiry, privacy, interactions');
 }finally{await t.close();}
}
test().catch(e=>{console.error(e.message,e.where,e.stack?.slice(0,450));process.exitCode=1;});
