// Isolated C-batch preview. Use --offline for local audited files only.
// Never forward browser requests, cookies, user data or telemetry to an upstream.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { readIconPack } = require('../lib/itemIcons.cjs');
const { check, index, live } = require('./check-loot-release.cjs');
const { packageArt, standardPaths } = require('./package-loot-art.cjs');
const { readCurrencyPack } = require('./package-loot-currency.cjs');
const { libraryRoute } = require('../lib/library-routes.cjs');
const project = path.resolve(__dirname, '..');
const publicAssets = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png',
  '.jpg':'image/jpeg', '.webp':'image/webp', '.woff2':'font/woff2'
};
const dictionaries = [
  'game_seasons','game_raids','game_bosses','tier_sets',
  'game_dungeons','game_classes','game_specs','tier_set_pieces'
];
const rpc = 'rpc/get_public_loot_detail';
async function publicSnapshot() {
  const request = async url => {
    const response = await fetch(url, {redirect:'error',signal:AbortSignal.timeout(20000)});
    assert(response.ok, 'Public config HTTP ' + response.status);
    return response.json();
  };
  const config = await request('https://wow.ddctl.com/api/supabase-config');
  const anon = config.anonKey || config.supabaseAnonKey;
  assert(new URL(config.url || config.supabaseUrl).origin === 'https://api.ddctl.com' && anon);
  const headers = {apikey:anon, Authorization:'Bearer '+anon};
  const ref = JSON.parse(fs.readFileSync(index,'utf8'));
  const snapshot = new Map();
  const tables = dictionaries.map(async table => {
    const select = table === 'tier_set_pieces' ? 'season_id,slot,item_name,official_item_id,armor_type' : '*';
    const res = await fetch('https://api.ddctl.com/rest/v1/'+table+'?select='+select, {
      headers, redirect:'error', signal:AbortSignal.timeout(20000)
    });
    assert(res.ok, table+' HTTP '+res.status);
    const rows = await res.json();
    assert(Array.isArray(rows) && rows.length > 0 && rows.length < 1000, 'Incomplete dictionary '+table);
    snapshot.set(table, rows);
  });
  const [rows] = await Promise.all([live(ref), ...tables]);
  const result = check(rows, ref);
  assert(result.issues.length === 0, 'Public rows differ from the approved release. Run check-loot-release.cjs --live.');
  assert.deepEqual(snapshot.get('game_seasons').filter(x => x.is_current).map(x=>x.id), [ref.scope.current]);
  snapshot.set(rpc, rows);
  return snapshot;
}

// Reconstruct the read-only dictionary fixture from the approved local export.
// The synthetic season / set IDs never leave loopback. No live fallback.
function offlineSnapshot() {
  const preview = path.join(process.env.LOCALAPPDATA,'WoWButler','preview');
  const load = name => JSON.parse(fs.readFileSync(path.join(preview,name+'.json'),'utf8'));
  const ref = JSON.parse(fs.readFileSync(index,'utf8'));
  const rows = load('loot-refresh/reviewed-B');
  assert.deepEqual(check(rows,ref).issues,[]);
  const cat = load('loot-refresh/catalog');
  const ids = [...new Set(rows.map(x=>x.season_id))].sort((a,b)=>Number(a===ref.scope.current)-Number(b===ref.scope.current));
  assert.equal(ids.length,2);
  const seasons = ids.map((id,i)=>({id,name:'S'+(i+1),is_current:id===ref.scope.current,start_date:String(i+1)}));
  const source = load('req248-formulas/classes');
  const classes = source.classes.map(c=>{
    const name_zh = ({'潜行者':'盗贼','萨满祭司':'萨满'})[c.name] || c.name;
    return {id:String(c.id),name_zh,class_key:cat.classes.findIndex(x=>x.name===name_zh)};
  });
  const specs = source.specs.map(s=>{
    const cls = classes.find(c=>c.id===String(s.classId));
    const spec = cat.classes[cls.class_key].specs.find(x=>x.name===s.name);
    return {id:String(s.id),name_zh:s.name,class_id:cls.id,role:({'坦克':'TANK','治疗':'HEALER','输出':'DAMAGE'})[s.role],spec_key:spec?.id ?? s.id};
  });
  const dictionary = {};
  require('node:vm').runInNewContext(fs.readFileSync(path.join(project,'js/lootTaxonomy.js'),'utf8'),{window:dictionary});
  const tiers = [], pieces = [];
  for (const set of load('loot-history/sets').filter(s=>/^mid[12]$/.test(s.season))) {
    const season_id = ids[Number(set.season.at(-1))-1], class_id = String(set.classId);
    const armor_type = dictionary.LootTaxonomy.CLASS_ARMOR[classes.find(c=>c.id===class_id).name_zh];
    for (const spec of specs.filter(x=>x.class_id===class_id)) {
      tiers.push({id:set.season+'-'+spec.id,season_id,class_id,spec_id:spec.id,set_name:set.name});
    }
    for (const item of set.pieces) pieces.push({season_id,slot:item.slot,item_name:item.name,official_item_id:item.id,armor_type});
  }
  const locations = new Map(), bosses = new Map();
  for (const row of rows) {
    const item = cat.rows.find(x=>x.id===row.official_item_id && x.instance===row.instance_name && x.source===row.source);
    locations.set(row.instance_id,{id:row.instance_id,name:row.instance_name,season_id:row.season_id,sort_order:item?.instanceOrder||0,source:row.source});
    if (row.boss_id) bosses.set(row.boss_id,{id:row.boss_id,name:row.boss_name,raid_id:row.instance_id,boss_order:item?.bossOrder||0});
  }
  return new Map(Object.entries({
    game_seasons:seasons,game_raids:[...locations.values()].filter(x=>x.source==='raid'),
    game_dungeons:[...locations.values()].filter(x=>x.source==='dungeon'),game_bosses:[...bosses.values()],
    tier_sets:tiers,tier_set_pieces:pieces,game_classes:classes,game_specs:specs,[rpc]:rows
  }));
}

function staticPath(url) {
  if (url === '/') url = '/index.html';
  if (!/^\/(?:index\.html|data\.html|(?:js|css|assets)\/[\w\u4e00-\u9fff./-]+)$/.test(url) ||
      url.split('/').some(segment => segment.startsWith('.'))) return null;
  const type = publicAssets[path.extname(url)];
  const file = path.join(project, url);
  if (!type || !fs.existsSync(file) || !fs.lstatSync(file).isFile()) return null;
  if (!fs.realpathSync.native(file).startsWith(fs.realpathSync.native(project)+path.sep)) return null;
  return {type,file};
}

async function run(port) {
  assert(Number.isInteger(port) && port > 1024 && port < 65536);
  const host = '127.0.0.1:' + port;
  const origin = 'http://' + host;
  const {images,manifestSha256} = packageArt(...standardPaths());
  const currencies = readCurrencyPack();
  assert.equal(manifestSha256, '6ea3af86565d0ae500796fc0858ad060e78cb8cc118c99af2bcd078df90e02b6');
  const pack = readIconPack(path.join(process.env.LOCALAPPDATA,'WoWButler','releases','loot-icons','12.1.7.71535-f57853ef4e18'),
    'f57853ef4e1828ba2eac63419f7417d784c5263fa7b1e89a22fd5da1297adac4');
  assert.equal(pack.images.size,509);
  const history = process.argv.includes('--history') && require('../design-plans/loot-history/routes.cjs')();
  const snapshot = history ? history.snapshot : process.argv.includes('--offline') ? offlineSnapshot() : await publicSnapshot();
  assert(snapshot.get(rpc).every(row => pack.images.has(String(row.icon_id))));
  const current = snapshot.get('game_seasons').find(x=>x.is_current).id;
  const raids = snapshot.get(rpc).filter(r=>r.source==='raid' && r.season_id===current);
  const d1 = process.argv.includes('--d1') && require('../design-plans/loot-refresh/appearance.routes.cjs')(
    path.join(process.env.LOCALAPPDATA,'WoWButler','preview','loot-refresh'),
    new Map(raids.map(r=>[Number(r.official_item_id),r]))
  );
  const galleryRelease = process.argv.includes('--collection') && require('./preview-collection-public.cjs')();
  const client = require('../lib/lootAppearance.cjs').createLootAppearanceRoutes(project,require('../lib/collection/routes.cjs').createCollectionRoutes(project));
  const server = http.createServer((req,res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'; object-src 'none'");
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin)) return res.writeHead(403).end();
    let url;
    try { url = decodeURIComponent(req.url.split('?')[0]); }
    catch { return res.writeHead(400).end(); }
    const send = (type,data) => {
      res.writeHead(200, {'Content-Type':type,'Content-Length':data.length});
      res.end(req.method === 'HEAD' ? undefined : data);
    };
    const json = data => send('application/json; charset=utf-8',Buffer.from(JSON.stringify(data)));
    const prefix = '/fixture/rest/v1/';
    if (req.method === 'POST' && url === prefix+rpc) return json(snapshot.get(rpc));
    if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
    url = libraryRoute(req,res,url);
    if (!url) return;
    if (history && history.serve(url,send)) return;
    if (url==='/library/loot/' || url==='/library/sets/') url='/';
    if (galleryRelease && url.startsWith('/collection/')) return galleryRelease(req,res,url);
    if (d1 && url.startsWith('/loot-appearance/')) {
      if (/\.(?:js|css|html)$/.test(url)) return client(req,res,url);
      const key = url.slice('/loot-appearance/'.length);
      if (!d1(req,res,key==='appearance.json'?'/appearance.json':'/collection/'+key)) res.writeHead(404).end();
      return;
    }
    if (d1 && url==='/shield.svg') return res.writeHead(302,{Location:'/assets/brand/favicon-32.png'}).end();
    // 独立图鉴预览已启动时才开放跨页链接。只转发固定的公开索引，不带浏览器请求头。
    const gallery = 'http://127.0.0.1:55878/';
    if (url === '/collection/') return res.writeHead(302,{Location:gallery}).end();
    if (url === '/collection/catalog.json') {
      return fetch(gallery+'catalog.json',{redirect:'error',signal:AbortSignal.timeout(2500)})
        .then(r => r.json()).then(json).catch(() => json({items:[]}));
    }
    if (url.startsWith('/assets/home-cards/')) {
      const version = /^\/assets\/home-cards\/(v[12])\/features\.webp$/.exec(url)?.[1];
      if (!version || !process.env.LOCALAPPDATA) return res.writeHead(404).end();
      const file = path.join(process.env.LOCALAPPDATA,'WoWButler','releases','home-cards',version,'features.webp');
      return fs.readFile(file,(err,data)=>err ? res.writeHead(404).end() : send('image/webp',data));
    }
    if (url === '/api/supabase-config') return json({url:origin+'/fixture',anonKey:'local-preview'});
    // The shell primes these unrelated pages even on a direct loot link.
    if (url === '/api/auth-email-config') return json({enabled:false});
    if (url === '/api/portal/home') return json({modules:['review','drops','collection','fonts','token','ranks'],banners:[]});
    if (url === '/api/blue-news/latest') return json({items:[]});
    if (/^\/trading-post\/(models|data\/\d{4}-\d{2})\.json$/.test(url)) return json({});
    if (url.startsWith(prefix)) return json(snapshot.get(url.slice(prefix.length)) || []);
    if (url.startsWith('/assets/loot-currency/')) {
      const name = /^\/assets\/loot-currency\/v1\/([^/]+)$/.exec(url)?.[1];
      if (!currencies.has(name)) return res.writeHead(404).end();
      return send('image/png',currencies.get(name));
    }
    const artId = /^\/assets\/loot-art\/v1\/([1-9]\d*)\.png$/.exec(url)?.[1];
    if (artId && images.has(Number(artId))) return send('image/png',images.get(Number(artId)));
    const iconId = /^\/assets\/icons\/items\/([1-9]\d*)\.jpg$/.exec(url)?.[1];
    if (iconId && pack.images.has(iconId)) return send('image/png',pack.images.get(iconId).data);
    try {
      const file = staticPath(url);
      if (!file) return res.writeHead(404).end();
      if (history && file.file===path.join(project,'index.html')) {
        const html = fs.readFileSync(file.file,'utf8');
        return send(file.type,Buffer.from(history.html(d1 ? html : html.replace(/^.*\/loot-appearance\/appearance\.(?:css|js)\?v=.*$/gm,''))));
      }
      if (!d1 && file.file===path.join(project,'index.html')) {
        return send(file.type,Buffer.from(fs.readFileSync(file.file,'utf8').replace(/^.*\/loot-appearance\/appearance\.(?:css|js)\?v=.*$/gm,'')));
      }
      send(file.type, fs.readFileSync(file.file));
    } catch { res.writeHead(404).end(); }
  });
  server.listen(port, '127.0.0.1', () => {
    console.log('Read-only preview:',origin+'/library/loot/?item='+(d1?'268245':'268265'), 'rows:',snapshot.get(rpc).length,
      'icons:',pack.images.size,'art:',images.size,'currencies:',currencies.size);
  });
}
if (require.main === module) run(Number(process.argv[2] || 55882)).catch(e => {
  console.error('Preview not started:', e.message);
  process.exitCode = 1;
});
