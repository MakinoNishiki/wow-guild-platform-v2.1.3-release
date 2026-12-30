'use strict';

// REQ-245 本机验收。使用仓外 v3.19.2 只读站点副本（导出 boot/serve/host/origin），
// WB_PGLITE_PATH 指向本机 PGlite。配图预览用 WB_UPDATE_REPLICA=replica-art.cjs
// 和 node test/updates/preview.cjs 55995。紧急公告同一副本使用 55998，测试专用 55999。
// 不加载站点 .env，公告只写仓外分端口隔离库。游客入口 /?role=guest#/home。
// BUG-204 另开端口，设 WB_PREVIEW_HOME=1 可在 /?role=admin#/admin/modules 读写本机首页配置。
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {createUpdateDb} = require('./api-db.cjs');

const root = path.resolve(__dirname, '../..');
const port = Number(process.argv[2] || 55986);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('端口不合法');
process.argv[2] = String(port);
process.chdir(root);
process.env.WOW_BUTLER_SKIP_DOTENV = '1';
const runtime = path.join(process.env.LOCALAPPDATA, 'WoWButler/preview/req245-runtime');
const replicaName = process.env.WB_UPDATE_REPLICA || 'replica.cjs';
if (!/^replica(?:-[a-z0-9-]+)?\.cjs$/.test(replicaName)) throw Error('本机副本名称不合法');
const replica = require(path.join(runtime, replicaName));
const origin = 'http://127.0.0.1:' + port;
if (replica.origin !== origin) throw Error('本机站点副本地址异常');
const adminId = '00000000-0000-4000-8000-000000000245';
const token = randomUUID();
const auth = async value => value === token ? {id:adminId, app_metadata:{role:'superadmin'}} : null;
const events = [];
// 隔离体验看板仅汇总本进程内的操作。没有生产身份，不推算 UV、注册或访客来源。
const policy = require('../../js/track.js');
function summary({page,start,end,excludeSelf}) {
  const contains=e=>e.at>=Date.parse(start)&&e.at<Date.parse(end)&&(page==='all'||page==='index'||page===e.page);
  const scope=events.filter(contains);
  const used=scope.filter(e=>!excludeSelf||!e.admin);
  const count=(rows,key)=>[...new Set(rows.map(x=>x[key]))].map(name=>({[key]:name,cnt:rows.filter(x=>x[key]===name).length}));
  const visits=used.filter(x=>x.event==='page_view');
  return {
    cards:{pv:visits.length,uv:'—',dau_avg:'—'},exclude_admins:!!excludeSelf,excluded_preview_pv:0,
    excluded_pv:scope.filter(x=>x.event==='page_view').length-visits.length,
    events:count(used.filter(x=>x.event!=='page_view'),'event'),
    pages:count(visits,'page').map(({page,cnt})=>({page,pv:cnt,uv:null})),series:[],tabs:[],refs:[]
  };
}

// 此函数仅追加到本机副本的 cloud.js。保留主站的实际鉴权判断与路由。
function localIdentity(id, bearer) {
  const role = new URLSearchParams(location.search).get('role');
  let guest = role === 'guest';
  try {
    if (role === 'guest' || role === 'admin') sessionStorage.setItem('req245-preview-role', role);
    guest = sessionStorage.getItem('req245-preview-role') === 'guest';
  } catch { /* 无存储时仍可使用显式查询参数切换。 */ }
  const user = guest ? null : {id, app_metadata:{role:'superadmin'}, user_metadata:{display_name:'本机超管'}};
  const session = user && {access_token:bearer, user};
  const client = {auth:{getSession:async () => ({data:{session}})}};
  const switchTo = role => { location.href = '/?role=' + role + '#/home'; };
  Object.assign(window.CloudSync, {
    // 模拟异步恢复登录，待主站的首屏统计监听器挂载完成再切页。
    init:() => document.readyState === 'loading' ?
      new Promise(resolve => window.addEventListener('DOMContentLoaded', () => resolve(client), {once:true})) :
      Promise.resolve(client),
    setupAuthListener:()=>{}, getClient:()=>client, isCloudMode:()=>true,
    getCurrentUser:async () => user, getCachedUser:()=>user, getAccessToken:async () => session?.access_token,
    getUnreadNotificationCount:async () => 0, loadUserGuilds:async () => [], getUserGuilds:()=>[],
    signOut:async () => switchTo('guest')
  });
  const toggle = document.createElement('a');
  toggle.textContent = guest ? '本机游客 · 切换超管' : '本机超管 · 切换游客';
  toggle.href = '/?role=' + (guest ? 'admin' : 'guest') + '#/home';
  toggle.style.cssText = 'position:fixed;bottom:6px;left:6px;z-index:45;font:12px/24px system-ui;color:#ccdae6;background:#18212b;border:1px solid #42566e;border-radius:5px;padding:0 7px;text-decoration:none';
  document.body.append(toggle);
  document.getElementById('iaLoginBtn')?.addEventListener('click', e => {
    e.stopImmediatePropagation();
    switchTo('admin');
  }, true);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 65536) throw Error('请求过大');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function seed({db, write}) {
  const present = await db.query('SELECT 1 FROM public.portal_updates UNION ALL SELECT 1 FROM public.portal_update_receipts LIMIT 1');
  if (present.rowCount) return;
  const fixture = path.join(runtime, 'seed-245.json');
  if (!fs.existsSync(fixture)) return;
  for (const notice of JSON.parse(fs.readFileSync(fixture, 'utf8'))) {
    const result = await write('POST','/rest/v1/rpc/portal_update_command', {
      p_actor:adminId, p_action:'publish', p_input:{id:randomUUID(), requestId:randomUUID(), expectedRevision:0, ...notice}
    });
    if (result.status !== 200) throw Error(result.body.message || '初始化示例失败');
  }
}

// 只替换 PostgREST 传输，权限、修订冲突、保存及公开回读均走原首页路由和 SQL。
async function previewHome({db}) {
  const {createPortalRoutes} = require('../../lib/portal/routes.cjs');
  await db.exec('CREATE TABLE IF NOT EXISTS public.resource_objects(id text PRIMARY KEY,kind text,mime text,status text,storage_key text)');
  for (const file of ['64_req226_home_placements.sql','71_req224_raid_review.sql','72_req226_home_module_order.sql',
    '75_req228_collection_card.sql','80_req257_keystone_card.sql']) {
    await db.exec(fs.readFileSync(path.join(root,'sql',file),'utf8'));
  }
  async function write(method, endpoint, payload) {
    const home = endpoint === '/rest/v1/rpc/portal_home';
    if (method !== 'POST' || (!home && endpoint !== '/rest/v1/rpc/portal_command')) throw Error('仅支持本机首页配置');
    try {
      const result = await db.transaction(async tx => {
        await tx.exec('SET LOCAL ROLE service_role');
        return home ? tx.query('SELECT public.portal_home() AS result') :
          tx.query('SELECT public.portal_command($1,$2,$3) AS result',[payload.p_actor,payload.p_action,JSON.stringify(payload.p_input)]);
      });
      return {status:200,body:result.rows[0].result};
    } catch (error) {
      return {status:400,body:{message:error.message}};
    }
  }
  const {rows} = await db.query('SELECT revision FROM public.portal_home_settings');
  if (rows[0].revision === 0) {
    const result = await write('POST','/rest/v1/rpc/portal_command',{p_actor:adminId,p_action:'modules',p_input:{
      requestId:randomUUID(),expectedRevision:0,modules:['keystone','collection','review','drops','fonts','token']
    }});
    if (result.status !== 200) throw Error(result.body.message || '首页配置初始化失败');
  }
  return createPortalRoutes({auth,write,body:readBody});
}

function handlers(db) {
  const {createUpdateTargets} = require('../../lib/updates/targets.cjs');
  const {createUpdateRoutes} = require('../../lib/updates/routes.cjs');
  const {sources} = require('../../lib/terms/index.cjs');
  const translations = require('../../scripts/blue-news/translations.zh-CN.json');
  const news = sources.map(({slug,revision}) => {
    const [,topic,id] = revision.split('-');
    return {slug,title:translations['https://us.forums.blizzard.com/en/wow/t/'+topic+'/'+id].translation.title};
  }).reverse();
  async function get(query) {
    const {pathname,searchParams} = new URL(query, origin);
    if (pathname !== '/rest/v1/blue_news_feed') throw Error('仅允许本机蓝帖');
    const title = (searchParams.get('title') || '').replace(/^ilike\.\*|\*$/g,'').toLowerCase();
    const slugs = searchParams.get('slug')?.slice(4,-1).split(',');
    return {status:200, body:news.filter(x => (!slugs || slugs.includes(x.slug)) && x.title.toLowerCase().includes(title))};
  }
  async function write(method, endpoint, payload) {
    if (endpoint === '/rest/v1/rpc/guide_command' && payload.p_action === 'references') {
      const response = await fetch(replica.guides.origin + '/api/guides/references?offset=' + Number(payload.p_input.offset || 0));
      return {status:response.status,body:await response.json()};
    }
    return db.write(method, endpoint, payload);
  }
  const targets = createUpdateTargets({auth,get,write});
  const updates = createUpdateRoutes({auth,get,write,body:readBody, ...targets});
  return async (req,res,p) => await targets.handleTargets(req,res,{},p) || await updates(req,res,{},p);
}

async function main() {
  await replica.boot();
  const db = await createUpdateDb({adminId, dataDir:port===55999?undefined:path.join(runtime, 'db-'+port)});
  const home = process.env.WB_PREVIEW_HOME === '1' ? await previewHome(db) : null;
  if (!home) await seed(db);
  let api;
  async function local(req,res) {
    const reply = (status,data='',type='application/json') => {
      res.writeHead(status, {'Content-Type':type+'; charset=utf-8'});
      res.end(req.method === 'HEAD' ? undefined : data);
    };
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('X-Content-Type-Options','nosniff');
    if (req.headers.host !== replica.host || (req.headers.origin && req.headers.origin !== origin) ||
        !req.url.startsWith('/') || req.url.startsWith('//')) return reply(403);
    const read = ['GET','HEAD'].includes(req.method);
    if (!read && (req.method !== 'POST' || req.headers.origin !== origin)) return reply(403);
    const p = new URL(req.url, origin).pathname;
    // 旧副本只统计掉落。主站全页改走真实 track.js 的本机隔离接收器。
    if (read && p === '/hist/preview-stats.js') return reply(200,';', 'text/javascript');
    if (read && p === '/js/track.js') {
      const code = fs.readFileSync(path.join(root,'js/track.js'),'utf8');
      const sink = 'window.__wbTrackTestSink=({page,event})=>fetch("/api/track",{method:"POST",credentials:"omit",keepalive:true,'+
        'headers:{"Content-Type":"application/json"},body:JSON.stringify({page,event,admin:!!window.MasterData?.isSuperadmin()})}).catch(()=>{});';
      return reply(200,sink+'\n'+code,'text/javascript');
    }
    if (read && p === '/js/cloud.js') {
      const code = fs.readFileSync(path.join(root,'js/cloud.js'),'utf8');
      return reply(200,code+'\n;('+localIdentity.toString()+')("'+adminId+'","'+token+'");','text/javascript');
    }
    if (p === '/api/analytics/summary' && req.method==='POST') {
      if(req.headers.authorization!=='Bearer '+token)return reply(401);
      return reply(200,JSON.stringify(summary(JSON.parse(await readBody(req)))));
    }
    if (p === '/__local/events' || p === '/api/track') {
      if (read) return reply(200, JSON.stringify(events));
      let payload;
      try { payload = JSON.parse(await readBody(req)); } catch { return reply(400); }
      const {page,event} = payload || {};
      if (typeof page === 'string' && typeof event === 'string' &&
          /^index:[a-z-]{1,36}$/.test(page) && /^[a-z][a-z0-9_]{0,70}$/.test(event)) {
        if(policy.guideAndTermAction(page,event)===false)return reply(204);
        events.push({page,event,admin:!!payload.admin,at:Date.now()});
        if (events.length > 1000) events.shift();
      }
      return reply(204);
    }
    if (p === '/api/updates' || p.startsWith('/api/portal/admin/update')) {
      api ||= handlers(db);
      if (await api(req,res,p)) return;
      return reply(404);
    }
    if (home && ['/api/portal/home','/api/portal/admin/state','/api/portal/admin/command'].includes(p)) {
      return home(req,res,{},p);
    }
    if (p === '/api/portal/admin/state' && read && req.headers.authorization === 'Bearer '+token) {
      return reply(200,JSON.stringify({now:Date.now(),revision:0,items:[],order:[],modules:['review','drops','collection','fonts','token','ranks']}));
    }
    return replica.serve(req,res);
  }
  const server = http.createServer((req,res) => local(req,res).catch(err => {
    console.error(err.message);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }));
  server.listen(port,'127.0.0.1',() => console.log('REQ-245 local',origin));
  const stop = () => server.close(async () => {
    await db.close();
    await replica.guides.close();
    process.exit(0);
  });
  process.once('SIGTERM',stop);
  process.once('SIGINT',stop);
}
main().catch(err => {console.error(err.message);process.exit(1);});
