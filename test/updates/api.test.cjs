'use strict';
// node --test test/updates/api.test.cjs。设置 WB_PGLITE_PATH 指向仓库外 PGlite 依赖可运行隔离 SQL 测试。
const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {createServer} = require('node:http');
const {once} = require('node:events');
const {setTimeout: delay} = require('node:timers/promises');
const {createUpdateRoutes} = require('../../lib/updates/routes.cjs');
const {createUpdateDb} = require('./api-db.cjs');
const {artwork,hasArt,artUrl} = require('../../js/updates.js');
const specs = require('../../js/wbRaidSpecs.js');

const admin = '/api/portal/admin/updates';
const player = '/api/updates';
const announcement = (overrides = {}) => ({
  action: 'save', id: randomUUID(), requestId: randomUUID(), expectedRevision: 0,
  title: '职业攻略更新', body: '可按专精查找', art: 71, level: 'B', target: 'guides', refs: ['log1'],
  ...overrides
});
const next = (row, action, extra) => ({
  ...row, windowVersion:1, expectedRevision: row.revision, action, requestId: randomUUID(), ...extra
});

async function start(t, deps) {
  const calls = [];
  const targets = new Map([['guides','/guides/'], ['news','/blue-news/']]);
  const resolveTarget = Object.assign(() => assert.fail('应使用独立解析器'), {
    scoped() {
      const seen = [];
      calls.push(seen);
      return async id => {
        seen.push(id);
        const href = targets.get(id);
        if (href instanceof Error) throw href;
        return href ? {id, href, name:id, tag:'栏目', label:'查看', internal:'private'} : null;
      };
    }
  });
  const handle = createUpdateRoutes({
    ...deps, resolveTarget, validRef: id => /^log[1-6]$/.test(id),
    auth: async token => {
      if (token === 'logged-out') return null;
      if (token === 'reader') return {id: randomUUID(), app_metadata: {role:'reader'}};
      return {id: token === 'revoked' ? randomUUID() : deps.adminId, app_metadata:{role:'superadmin'}};
    },
    body: async req => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      return Buffer.concat(chunks).toString('utf8');
    }
  });
  const server = createServer(async (req,res) => {
    if (!await handle(req,res,{},req.url.split('?')[0])) res.writeHead(404).end('{}');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });

  async function request(path, {method='GET', data, token, status=200} = {}) {
    const headers = token ? {Authorization: 'Bearer ' + token} : {};
    const response = await fetch('http://127.0.0.1:' + server.address().port + path,
      {method, headers, body:typeof data === 'string' ? data : JSON.stringify(data)});
    const raw = await response.text();
    if (Array.isArray(status)) assert.ok(status.includes(response.status), raw.slice(0,200));
    else assert.equal(response.status, status, raw.slice(0, 200));
    if (status !== 404) assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.doesNotMatch(raw, /private|fingerprint|requestId|p_actor|created_at/);
    const result = raw ? JSON.parse(raw) : null;
    return Array.isArray(status) ? {status:response.status,result} : result;
  }
  const command = (data, status=200) => request(admin, {method:'POST', token:'admin', data, status});
  const state = () => request(admin, {token:'admin'});
  const read = () => request(player);
  return {request, command, state, read, calls, targets};
}

test('匿名读与超管写路径严格分开，认证、非法字段、长度和跳转校验在写入前完成', async t => {
  let writes = 0;
  const {request, command, targets} = await start(t, {
    adminId:randomUUID(), write:async () => { ++writes; throw Error('private'); }
  });
  await request('/api/portal/home', {status:404});
  await request(player, {method:'POST',status:405});
  await request(admin, {method:'PATCH',status:405});
  for (const method of ['GET','POST']) {
    await request(admin, {method,status:401});
    await request(admin, {method,status:401,token:'logged-out'});
    await request(admin, {method,status:403,token:'reader'});
  }
  await command('{oops',400);
  await command(' '.repeat(16385),413);
  await command(null,400);
  for (const invalid of [
    {action:'state'}, {id:0}, {requestId:[randomUUID()]}, {expectedRevision:-1}, {expectedRevision:1.1},
    {title:' '}, {title:'一'.repeat(41)}, {title:'分\n行'}, {body:'\u0000'}, {body:'文'.repeat(181)},
    {body:'\ud800'}, {art:'71'}, {art:99}, {art:'1480'}, {art:1480.5}, {art:null}, {art:'../71.webp'},
    {urgentUntil:Date.now()+60000}, {level:'A',urgentUntil:Date.now()+60000},
    {level:'S',urgentUntil:'123'}, {level:'S',urgentUntil:123.5}, {level:'S',urgentUntil:null},
    {level:'S',urgentUntil:0}, {level:'S',urgentUntil:253402272000000},
    {action:'schedule',level:'S',urgentUntil:5000,at:5000},
    {displayUntil:null}, {displayUntil:0}, {displayUntil:'100'}, {displayUntil:1.2},
    {displayUntil:253402272000000}, {displayStart:-1}, {displayStart:'200'},
    {displayStart:200,displayUntil:200}, {action:'schedule',at:300,displayUntil:299},
    {level:'S',urgentUntil:100,displayUntil:101}, {level:'S',urgentUntil:100,persist:true},
    {level:'A',persist:true}, {level:'S',persist:true}, {level:'B',persist:true,displayUntil:100},
    {persist:'true',displayUntil:100}, {persist:null},
    {level:'X'}, {target:'https://outside.invalid'},
    {target:{}}, {target:'gone'}, {target:'',action:'publish'}, {refs:'log1'},
    {refs:['log1','log1']}, {refs:['log7']}, {refs:['log1','log2','log3','log4','log5','log6']},
    {action:'schedule',at:1.5}, {action:'schedule',at:253402300800000}, {action:'schedule'}
  ]) await command(announcement(invalid),400);
  for (const href of ['//outside.invalid','/\\outside.invalid','javascript:alert(1)']) {
    targets.set('guides',href);
    await command(announcement({action:'publish'}),400);
  }
  assert.equal(writes,0);
  await request(player, {status:503});
});

test('即使上游快照异常，公开响应不投影草稿、预约、操作人和内部字段', async t => {
  const row = announcement({state:'live', at:10, actor:'private', revision:1});
  const {read, calls, request} = await start(t, {write:async () => ({status:200, body:{
    now:11, rows:[row, {...row,state:'draft'}, {...row,state:'later'}, {...row,at:12}, {...row,state:'held'}]
  }})});
  const data = await read();
  assert.equal(data.rows.length,1);
  assert.deepEqual(calls,[['guides']]);
  assert.equal(data.rows[0].page.href,'/guides/');
  assert.equal(await request(player,{method:'HEAD'}),null);
});

test('公告插画覆盖 13 个职业的 40 个独立专精，职业默认和旧图编号一致', () => {
  const defaults = {WARRIOR:73,PALADIN:65,HUNTER:255,ROGUE:259,PRIEST:256,DEATHKNIGHT:250,
    SHAMAN:262,MAGE:62,WARLOCK:265,MONK:268,DRUID:102,DEMONHUNTER:577,EVOKER:1473};
  assert.deepEqual(Object.fromEntries(artwork.map(g=>[g.key,g.defaultId])), defaults);
  const ids = artwork.flatMap(g=>g.ids);
  assert.equal(ids.length,40);
  assert.equal(new Set(ids).size,40);
  for (const {key,defaultId,ids} of artwork) {
    assert.ok(ids.includes(defaultId));
    for (const id of ids) {
      assert.equal(specs.byId(id).classFile,key);
      assert.equal(artUrl(id),'/guides/art/'+id+'.webp');
    }
  }
  for (const id of ['1480',undefined,0,-1,99,{},'//outside.invalid']) {
    assert.equal(hasArt(id),false);
    assert.equal(artUrl(id),'/guides/art/71.webp');
  }
});

let skip = false;
try { require.resolve(process.env.WB_PGLITE_PATH || '@electric-sql/pglite'); }
catch (error) {
  if (process.env.WB_PGLITE_PATH) throw error;
  skip = '隔离 SQL 需仓库外的 @electric-sql/pglite 或 WB_PGLITE_PATH';
}
test('77 旧稿升级到 78 后保留原图、修订与幂等凭据，40 个配图可经 API 保存并公开回读', {skip}, async t => {
  const store = await createUpdateDb({through:77});
  t.after(store.close);
  const {command,state,read} = await start(t,store);
  const old = [71,251,269].map((art,i)=>announcement({art,action:i?'publish':'save'}));
  for (const input of old) await command(input);
  const before = (await state()).rows;
  assert.equal(before.length,3);
  const replaceArt = id => store.db.query('UPDATE public.portal_updates SET art=$1', [id]);
  await assert.rejects(replaceArt(1480), {code:'23514'});
  await store.migrate();
  await store.migrate();
  assert.deepEqual((await state()).rows,before);
  for (const input of old) assert.deepEqual((await command(input)).rows,before);
  await assert.rejects(replaceArt(99), {code:'23514'});
  const ids = artwork.flatMap(g=>g.ids);
  const result = await store.db.query("SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='public.portal_updates'::regclass AND conname='portal_updates_art_check'");
  assert.deepEqual(new Set(result.rows[0].definition.match(/\d+/g).map(Number)),new Set(ids));
  for (const art of ids) {
    const input = announcement({art});
    const draft = (await command(input)).rows.find(row=>row.id===input.id);
    assert.equal(draft.art,art);
    await command(next(draft,'publish'));
    const live = (await read()).rows.find(row=>row.id===input.id);
    assert.equal(live.art,art);
    const held = (await command(next(live,'withdraw'))).rows.find(row=>row.id===input.id);
    await command(next(held,'delete'));
  }
  assert.deepEqual((await state()).rows,before);
});

test('79 升级后保留旧常驻和操作凭据，展示时间独立于是否常驻，多条提醒按优先级返回', {skip}, async t => {
  const store = await createUpdateDb({through:79});
  t.after(store.close);
  const {request, command, read, state} = await start(t,store);
  const save = async input => (await command(input)).rows.find(r => r.id === input.id);
  const active = async () => (await request(player+'?active=1')).rows;
  const ids = async () => (await active()).map(r=>r.id);
  const lead = async () => (await request(player+'?lead=1')).rows[0]?.id;
  const now = (await state()).now;
  const displayUntil = now+120000;
  const old = announcement({action:'publish',level:'S',urgentUntil:displayUntil});
  const legacy = await save(old);
  const obsolete = await save(announcement({action:'publish'}));
  const before = (await state()).rows;
  await store.migrate();
  await store.migrate();
  assert.deepEqual((await state()).rows,before);
  assert.deepEqual(await save(old),legacy);
  assert.deepEqual(await ids(),[legacy.id,obsolete.id]);
  const nonPersistent = await save(announcement({action:'publish',level:'S',displayUntil}));
  assert.equal(nonPersistent.persist,false);
  assert.deepEqual(await ids(),[nonPersistent.id,legacy.id]);
  assert.equal(await lead(),legacy.id);
  const focus = await save(announcement({action:'publish',level:'A',displayUntil,persist:true}));
  const normal = await save(announcement({action:'publish',level:'B',displayUntil}));
  const urgent = await save(announcement({action:'publish',level:'S',displayUntil,persist:true}));
  const latest = await save(announcement({action:'publish',level:'B'}));
  assert.equal(await lead(),urgent.id);
  const rows = await active();
  assert.deepEqual(rows.map(r=>r.id),[urgent.id,nonPersistent.id,legacy.id,focus.id,latest.id,normal.id]);
  assert.equal(rows[0].persist,true);
  assert.equal(rows[0].displayUntil,displayUntil);
  assert.equal(rows[2].urgentUntil,displayUntil);
  assert.equal(rows[3].persist,true);
  assert.equal(rows[5].persist,false);
  for (const row of rows) {
    assert.ok(Object.keys(row).every(k=>['id','state','at','revision','level','title','displayUntil','persist','urgentUntil'].includes(k)));
    assert.equal(row.state,'live');
  }
  assert.equal(await request(player+'?active=1',{method:'HEAD'}),null);
  for (const row of [urgent,legacy]) await save(next(row,'withdraw'));
  assert.equal(await lead(),focus.id);
  assert.deepEqual(await ids(),[nonPersistent.id,focus.id,latest.id,normal.id]);
  assert.equal((await read()).rows[0].id,focus.id);
  const scheduled = await save(announcement({level:'A',displayStart:now+30000,displayUntil,persist:true}));
  assert.equal(scheduled.at,0);
  assert.equal(scheduled.displayStart,now+30000);
  const booked = await save(next(scheduled,'schedule',{at:now+40000}));
  assert.equal(booked.at,now+40000);
  assert.equal(booked.displayStart,undefined);
  assert(!(await ids()).includes(booked.id));
  assert(!(await read()).rows.some(r=>r.id===booked.id));
  const draft = await save(next(booked,'cancel'));
  assert.equal(draft.displayStart,booked.at);
  assert.equal(draft.displayUntil,displayUntil);
  assert.equal(draft.persist,true);
  assert.equal(draft.at,0);
  const live = await save(next(draft,'publish'));
  assert.equal(live.displayStart,undefined);
  assert.equal(live.state,'live');
  assert.equal(await lead(),live.id);
  assert.deepEqual(await ids(),[nonPersistent.id,live.id,focus.id,normal.id]);
  await store.migrate();
  assert.deepEqual(await save(old),(await state()).rows.find(r=>r.id===legacy.id));
  assert.deepEqual(await ids(),[nonPersistent.id,live.id,focus.id,normal.id]);
});

test('时间范围由数据库时钟决定，截止后正文可回看，重试不重新提醒更早的普通公告', {skip}, async t => {
  const store = await createUpdateDb();
  t.after(store.close);
  const {request, command, read, state} = await start(t,store);
  const now = (await state()).now;
  const displayUntil = now+60000;
  for (const bad of [
    {displayStart:now}, {displayUntil:now}, {action:'publish',level:'A',displayUntil:now,persist:true}
  ]) await command(announcement(bad),400);
  for (const bad of [
    {displayUntil:String(displayUntil)}, {displayUntil:now}, {displayUntil:null},
    {displayUntil,displayStart:displayUntil}, {displayStart:now-1}, {displayStart:String(displayUntil)},
    {displayUntil,persist:true}, {level:'A',persist:true}, {level:'S',persist:'true',displayUntil},
    {level:'S',displayUntil,urgentUntil:displayUntil}, {level:'S',displayUntil,persist:null},
    {action:'schedule',at:displayUntil,displayUntil}
  ]) {
    const input = announcement(bad);
    const response = await store.write('POST','/rest/v1/rpc/portal_update_command',
      {p_actor:store.adminId,p_action:input.action,p_input:input});
    assert.equal(response.status,400);
    assert.match(response.body.message,/^UPDATE_(INVALID|TIME|DISPLAY_UNTIL)$/);
  }
  assert.deepEqual((await state()).rows,[]);
  const previous = announcement({action:'publish'});
  await command(previous);
  const at=(await state()).now+750;
  const window = announcement({action:'schedule',at,level:'B',displayUntil:at+1050});
  const ids = async () => (await request(player+'?active=1')).rows.map(r=>r.id);
  const wait = async when => delay(Math.max(0,when-(await state()).now+30));
  await command(window);
  assert.deepEqual(await ids(),[previous.id]);
  await wait(at);
  assert.deepEqual(await ids(),[window.id]);
  await wait(window.displayUntil);
  assert.deepEqual(await ids(),[]);
  assert.deepEqual((await request(player+'?lead=1')).rows,[]);
  assert.deepEqual((await read()).rows.map(r=>r.id),[window.id,previous.id]);
  const replay = await command(window);
  assert.equal(replay.rows[0].revision,1);
  assert.deepEqual(await ids(),[]);
  await command({...window,displayUntil},409);
});

test('旧后台无法覆盖新草稿的时段，新后台仍能清空，旧稿可照常保存', {skip}, async t => {
  const store=await createUpdateDb();
  t.after(store.close);
  const {state,command}=await start(t,store);
  const now=(await state()).now;
  const write=announcement({level:'A',displayStart:now+60000,displayUntil:now+120000,persist:true,windowVersion:1});
  const [draft]=(await command(write)).rows;
  for(const action of ['save','publish','schedule']){
    const old=announcement({action,id:draft.id,expectedRevision:draft.revision,level:'A',at:now+65000});
    await command(old,409);
  }
  assert.deepEqual((await state()).rows,[draft]);
  const clear=next(draft,'save',{displayStart:undefined,displayUntil:undefined,persist:undefined});
  const [plain]=(await command(clear)).rows;
  assert.equal(plain.displayStart,undefined);assert.equal(plain.displayUntil,undefined);
  assert(!plain.persist);
  await command(next(plain,'save',{windowVersion:undefined}));
  assert.equal((await state()).rows[0].revision,draft.revision+2);
});

test('公告 SQL 与本机 HTTP 接口', {skip}, async t => {
  const store = await createUpdateDb();
  t.after(store.close);
  const {db} = store;
  const {request, command, read, state, targets, calls} = await start(t,store);
  const only = snapshot => { assert.equal(snapshot.rows.length,1); return snapshot.rows[0]; };

  await t.test('RLS 阻断直接读写，普通角色无 RPC 权限，数据库再次核对超管',async () => {
    for (const role of ['anon','authenticated','service_role']) {
      for (const query of ['SELECT * FROM public.portal_updates','SELECT * FROM public.portal_update_receipts',
        'DELETE FROM public.portal_updates','DELETE FROM public.portal_update_receipts',
        'SELECT public.portal_update_snapshot(true)', ...(role === 'service_role' ? [] :
          ['SELECT public.portal_updates_active()', 'SELECT public.portal_updates_lead()', 'SELECT public.portal_updates_public()', "SELECT public.portal_update_command(NULL,'state','{}')"])]) {
        await assert.rejects(db.transaction(async tx => {
          await tx.exec('SET LOCAL ROLE ' + role);
          await tx.query(query);
        }), {code:'42501'});
      }
    }
    await request(admin,{token:'revoked',status:403});
    await request(admin,{token:'revoked',method:'POST',data:announcement(),status:403});
    assert.deepEqual((await state()).rows,[]);
  });

  await t.test('草稿、重复迁移、网络重试、并发编辑、发布与撤回、删除',async () => {
    const input = announcement({target:'',title:'  新公告  '});
    const saved = only(await command(input));
    assert.equal(saved.title,'新公告');
    assert.equal(saved.revision,1);
    assert.equal(saved.state,'draft');
    assert.equal(saved.page,null);
    assert.equal(saved.at,0);
    await store.migrate();
    assert.deepEqual(only(await state()),saved);
    assert.deepEqual(only(await command(input)),saved);
    await command({...input,title:'其他内容'},409);
    assert.deepEqual((await read()).rows,[]);
    const edit = next(saved,'save',{title:'一'.repeat(40),body:'文'.repeat(180),refs:['log1','log2','log3','log4','log5'],target:'guides'});
    const results = await Promise.all([command(edit),command(edit)]);
    const edited = only(results[0]);
    assert.deepEqual(only(results[1]),edited);
    assert.equal(edited.revision,2);
    assert.equal(edited.refs.length,5);
    await command(next(saved,'save'),409);
    await command(next(edited,'cancel'),409);
    const live = only(await command(next(edited,'publish',{art:251,level:'A'})));
    assert.equal(live.revision,3);
    assert.equal(live.state,'live');
    assert.equal(live.art,251);
    assert.equal(live.level,'A');
    assert.deepEqual(only(await read()), live);
    for (const action of ['save','publish','delete','cancel']) await command(next(live,action),409);
    const held = only(await command(next(live,'withdraw')));
    assert.equal(held.state,'held');
    assert.deepEqual((await read()).rows,[]);
    const remove = next(held,'delete');
    assert.deepEqual((await command(remove)).rows,[]);
    assert.deepEqual((await command(remove)).rows,[]);
    await command(next(held,'save'),404);
    await command({...input,requestId:randomUUID()},404);
    assert.deepEqual((await command(input)).rows,[]);
  });

  await t.test('同修订号两份不同修改同时到达时只接受其一，另一份返回冲突',async () => {
    const draft = only(await command(announcement()));
    const replies = await Promise.all(['第一份','第二份'].map(title =>
      command(next(draft,'save',{title}), [200,409])));
    assert.deepEqual(replies.map(r => r.status).sort(),[200,409]);
    const winner = only(replies.find(r => r.status === 200).result);
    assert.equal(winner.revision,draft.revision + 1);
    assert.deepEqual(only(await state()),winner);
    await command(next(winner,'delete'));
  });

  await t.test('以数据库时间判断预约，取消后可再预约，到点可见且无法提前撤回或过期取消',async () => {
    const {now} = await state();
    const plan = announcement({action:'schedule',at:now-1,art:269,level:'S'});
    await command(plan,400);
    const later = only(await command({...plan,at:now+60000}));
    assert.equal(later.state,'later');
    assert.deepEqual((await request(player+'?lead=1')).rows,[]);
    assert.deepEqual((await read()).rows,[]);
    await command(next(later,'withdraw'),409);
    await command(next(later,'save'),409);
    const draft = only(await command(next(later,'cancel')));
    assert.equal(draft.state,'draft');
    assert.equal(draft.at,0);
    const at = (await state()).now + 650;
    const schedule = next(draft,'schedule',{at});
    assert.equal(only(await command(schedule)).state,'later');
    const before = await read();
    assert.deepEqual(before.rows,[]);
    await delay(at - before.now + 30);
    const live = only(await read());
    assert.equal(live.state,'live');
    assert.equal(live.at,at);
    assert.deepEqual(only(await request(player+'?lead=1')), {
      at,id:live.id,title:live.title,level:live.level,state:'live',revision:live.revision
    });
    assert.deepEqual(only(await command(schedule)),live);
    await command(next(live,'cancel'),409);
    const held = only(await command(next(live,'withdraw')));
    const updated = only(await command(next(held,'save')));
    assert.equal(updated.state,'draft');
    await command(next(updated,'delete'));
  });

  await t.test('持续紧急保存、锁定与旧稿切换，数据库核验 S 和实际发布、预约时间',async () => {
    const now=(await state()).now;
    const input=announcement({level:'S',urgentUntil:now+60000});
    await command({...input,urgentUntil:now},400);
    await command({...input,action:'publish',urgentUntil:now-1000},400);
    const direct=async extra=>store.write('POST','/rest/v1/rpc/portal_update_command',{
      p_actor:store.adminId,p_action:'schedule',p_input:{...input,at:now+30000,...extra}
    });
    for(const bad of [{level:'A'},{urgentUntil:now+30000},{urgentUntil:now+12000},{urgentUntil:String(now+60000)}]){
      assert.equal((await direct(bad)).status,400);
    }
    const saved=only(await command(input));
    assert.equal(saved.urgentUntil,input.urgentUntil);
    await store.migrate();
    assert.deepEqual(only(await state()),saved);
    assert.deepEqual(only(await command(input)),saved);
    await command({...input,urgentUntil:now+70000},409);
    const scheduled=only(await command(next(saved,'schedule',{at:now+30000})));
    assert.equal(scheduled.urgentUntil,input.urgentUntil);
    assert.deepEqual((await request(player+'?lead=1')).rows,[]);
    assert.deepEqual((await read()).rows,[]);
    const retracted=only(await command(next(scheduled,'cancel')));
    assert.equal(retracted.urgentUntil,input.urgentUntil);
    const normal=only(await command(next(retracted,'save',{level:'B',urgentUntil:undefined})));
    assert.equal(normal.urgentUntil,undefined);
    await command(next(normal,'delete'));
  });

  await t.test('最新有效持续紧急优先，撤回恢复上一条，到期恢复后发提醒，正文不删除',async () => {
    const lead=async()=>only(await request(player+'?lead=1'));
    const place=async input=>(await command(input)).rows.find(r=>r.id===input.id);
    const now=(await state()).now;
    const first=await place(announcement({level:'S',action:'publish',urgentUntil:now+60000}));
    const newer=await place(announcement({level:'S',action:'publish',urgentUntil:now+70000}));
    const ordinary=await place(announcement({action:'publish',level:'B'}));
    const important=await place(announcement({action:'publish',level:'A'}));
    const pinned=await lead();
    assert.equal(pinned.id,newer.id);
    assert.equal(pinned.urgentUntil,newer.urgentUntil);
    for(const key of ['body','target','refs','page'])assert.equal(pinned[key],undefined);
    assert.equal((await read()).rows[0].id,newer.id);
    const held=await place(next(newer,'withdraw'));
    assert.equal((await lead()).id,first.id);
    await command(next(held,'delete'));
    await command(next(await place(next(first,'withdraw')),'delete'));
    assert.equal((await lead()).id,important.id);
    const at=(await state()).now+450;
    const action=announcement({action:'schedule',level:'S',at,urgentUntil:at+900});
    const plan=await place(action);
    assert.equal((await lead()).id,important.id);
    const waitUntil=async ms=>delay(Math.max(0,ms-(await state()).now+40));
    await waitUntil(at);
    assert.equal((await lead()).id,plan.id);
    const after=await place(announcement({action:'publish',level:'A'}));
    assert.equal((await lead()).id,plan.id);
    await waitUntil(plan.urgentUntil);
    assert.equal((await lead()).id,after.id);
    assert((await read()).rows.some(r=>r.id===plan.id));
    await command(next(await place(next(after,'withdraw')),'delete'));
    assert.deepEqual((await request(player+'?lead=1')).rows,[]);
    assert.equal((await read()).rows[0].id,plan.id);
    assert.equal((await place(action)).urgentUntil,plan.urgentUntil);
    for(const row of [plan,important,ordinary]){
      await command(next(await place(next(row,'withdraw')),'delete'));
    }
  });

  await t.test('重复目标单次解析，跳转下线或解析异常时正文保留，其他公告不受影响',async () => {
    for (const target of ['guides','news','guides']) await command(announcement({action:'publish',target}));
    const rows = (await read()).rows;
    assert.equal(rows.length,3);
    assert.equal(calls.at(-1).length,2);
    assert.ok(rows[0].at >= rows[1].at && rows[1].at >= rows[2].at);
    for (const unavailable of [null,new Error('private')]) {
      targets.set('guides', unavailable);
      const result = (await read()).rows;
      assert.equal(result.length,3);
      assert.ok(result.filter(row=>row.target==='guides').every(row => row.page === null));
      assert.equal(result.find(row=>row.target==='news').page.href,'/blue-news/');
    }
    await command(announcement({action:'publish'}),503);
    assert.equal((await state()).rows.length,3);
  });
});


test('同刻预约按发布顺序消歧，预告只给下次刷新时间，不泄露待发公告', {skip}, async t => {
  const store=await createUpdateDb();
  t.after(store.close);
  const {request,command,read,state}=await start(t,store);
  const at=(await state()).now+1200;
  const schedule=patch=>announcement({action:'schedule',at,...patch});
  const urgent=schedule({level:'S',title:'同刻紧急',displayUntil:at+60000,persist:true});
  const normal=schedule({level:'B',title:'同刻普通'});
  const focus=schedule({level:'A',title:'同刻重点'});
  for(const input of [urgent,normal,focus])await command(input);
  const active=()=>request(player+'?active=1');
  for(const snapshot of [await read(),await active()]){
    assert.equal(snapshot.nextAt,at);
    assert.deepEqual(snapshot.rows,[]);
    assert(!JSON.stringify(snapshot).includes('同刻'));
    for(const input of [urgent,normal,focus])assert(!JSON.stringify(snapshot).includes(input.id));
  }
  await delay(Math.max(0,at-(await state()).now+35));
  assert.deepEqual((await active()).rows.map(row=>row.id),[urgent.id,focus.id]);
  const archive=await read();
  assert.equal(archive.latestId,focus.id);
  assert.equal(archive.rows.length,3);
  assert(!archive.nextAt);
});
