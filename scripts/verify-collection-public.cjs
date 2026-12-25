'use strict';
// Read-only. Use --origin http://127.0.0.1:PORT for a local production replica.
// --media-only checks the resource mount independently. --full also fetches all
// 50 deferred effects, unique icons and 939 covers. Never posts analytics.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {parseArgs} = require('node:util');

const {values: options} = parseArgs({options:{
  origin:{type:'string',default:'https://wow.ddctl.com'},
  full:{type:'boolean'}, split:{type:'boolean'}, 'media-only':{type:'boolean'},
  review:{type:'string'}, 'all-effects':{type:'boolean'}
}});
const origin = new URL(options.origin);
assert(['http:','https:'].includes(origin.protocol) && origin.href === origin.origin+'/', 'Expected a bare HTTP(S) origin');
const base = new URL('/collection/', origin);
// A review must be the actual approved preview, never an alias of the candidate.
// Compare all five independent indexes and all 50 lazy bundles byte for byte.
const review=options.review&&new URL(options.review);
if(review)assert(review.protocol==='http:' && review.hostname==='127.0.0.1' &&
  review.origin!==origin.origin && review.href===review.origin+'/', 'Expected a distinct loopback review URL');
const allFX=!!(review||options.full||options['all-effects']);
const hashes=new Map();
const digest=data=>createHash('sha256').update(data).digest('hex');
const samples = {
  'catalog.json':'6ddb9ba2355a71f24df9eca62afb7daa0d5e3b15b5cb94f9a4fba3802499e071',
  'illusions.json':'4b7ff82ad9e99db683c5127ebf1a26dcedcd2231e6af867ae3a37f1924d27d03',
  'illusion-preview.json':'3e70b1cf6dc0dd6a0c2b1a5b8e0e5af120c5c5ceaf9803442128812c8ab3ca14',
  'illusions/fx-8.json':'c7f1b3a3a122a0d8cdfbdef52798109bde66fda4ea7c8b2146bde0093518ac87',
  'illusions/fx-60.json':'ad56345be103339624d3c2918831235263d3f6be3e5ff4e96f10ac5f21d65e6c',
  'models/1311707.glb':'bb90c5fa45ac0d417c655c95ed7d4a7ecc75920b00a7f97e63d31b9c9cb530b2',
  'models/1311588-motion.webp':'bf85859b07997a94e89fb8e18fb659d74e570118a28c9c0e09969e55ba6bdd1a',
  'models/1304342.glb':'c91b1f0f9694f41bdb3e558a2d4c932c332d2aabe5093dfa0f1874c3b827c546',
  'models/1180829.jpg':'8153ac5ded08987754e0a6cb02e705d9da641b9dc856feadf07572a92f1c36e4',
  'icons/4095086.png':'70340f5cd736897145a6fb225199940eba1b27bd06e24df90c11562944120dab',
  'wardrobe/index.json':'633c2267763bb540308de589e7dfe550bbd1d1895973c7344dd2cf1e46d54780',
  'wardrobe/effects/index.json':'a706f92a9afe90155477487ccdb5fec96945549f34c2927caf77320b35d5424f',
  'wardrobe/assets/custom/35-1.glb':'f9d78036a59f8d05fb035d6b477cb0d2002cc9e622ab805d432eb25f6a5fccd9',
  'wardrobe/assets/a-000000670eaa523a5bee19a776263159884ab25fbc14c581e59a0822f52dd0ff.glb':'000000670eaa523a5bee19a776263159884ab25fbc14c581e59a0822f52dd0ff',
  'wardrobe/motion/37-0.bin':'02d050fa081fcbbd128f8b19d14a9a84a2615b99f7857c8e01e08c1369795bf2'
};
// Opt-in until the split pack is released. A rollback must still pass the
// previous checks, but cannot silently pass the candidate check or vice versa.
if(options.split)Object.assign(samples,{
  'catalog.json':'998be5bd0dff138439c5221f264aa536fd90980011e463712d827c385fd91587',
  'wardrobe/effects/index.json':'1b06a2596b6ef97bcdf65859c25de00b9372de472295a317b9929a6fb59acf56',
  'wardrobe/quick/index.json':'02bc5a7972e6ecd4d396494021207959a3ebbfe112234d9575b867b1b2048547',
  'wardrobe/quick/idle.bin':'a82a822125f4a971ce85a0f4f0e10e527497820f99c416a5c28446e1118a3dd9',
  'illusions/first.json':'2d4b73bc90d39ca84c5b5f214fdb5f8fe497d455ddd3e4ffddd3744afcaf7d83'
});
// Retry transient transport failures only. Never forgive a bad content digest.
async function download(url,file) {
  const name=file||'/collection/';
  for(let attempt=1;attempt<=3;attempt++){
    try {
      const resp=await fetch(url,{redirect:'error',headers:{'Cache-Control':'no-cache'},
        signal:AbortSignal.timeout(150000)});
      if(resp.status!==200){
        await resp.body?.cancel();
        if([408,429,502,503,504].includes(resp.status))throw Error('HTTP '+resp.status);
        assert.fail(name+' '+resp.status);
      }
      return {resp,data:Buffer.from(await resp.arrayBuffer())};
    } catch(error) {
      if(error.code==='ERR_ASSERTION')throw error;
      const message=name+' 传输异常 ('+attempt+'/3) '+(error.cause?.code||error.name)+' '+error.message;
      if(attempt===3)throw new Error(message,{cause:error});
      console.warn(message);
      await new Promise(resolve=>setTimeout(resolve,attempt*1500));
    }
  }
}
async function read(file) {
  const url = new URL(file,base);
  assert.equal(url.origin,origin.origin);
  const {resp,data}=await download(url,file);
  assert(data.length,file+' empty');
  if(samples[file]) assert.equal(digest(data),samples[file],file+' release mismatch');
  if(file.endsWith('.json')){
    const hash=digest(data);
    if(review){
      const other=await fetch(new URL(file,review),{redirect:'error',signal:AbortSignal.timeout(60000)});
      assert.equal(other.status,200,'Review missing '+file);
      assert.equal(digest(Buffer.from(await other.arrayBuffer())),hash,'Review differs from release: '+file);
    }
    hashes.set(file,hash);
  }
  if(file.endsWith('.jpg')) assert.equal(data.readUInt16BE(0),0xffd8,file);
  if(file.endsWith('.png')) assert.equal(data.readUInt32BE(0),0x89504e47,file);
  if(file.endsWith('.webp')) assert.equal(data.toString('ascii',8,12),'WEBP',file);
  if(url.pathname.endsWith('.js')) assert.match(resp.headers.get('content-type')||'',/javascript/,file);
  if(url.pathname.endsWith('.css')) assert.match(resp.headers.get('content-type')||'',/text\/css/,file);
  return data;
}
async function each(files,check) {
  const queue = Array.from(files);
  async function worker() {while(queue.length) await check(queue.pop())}
  await Promise.all([worker(),worker(),worker()]);
}
const json = async file => JSON.parse(await read(file));

function checkEquipment(catalog,wardrobe,effects,files) {
  assert.equal(catalog.build,wardrobe.build);
  assert.equal(catalog.build,effects.build);
  assert.deepEqual(catalog.seasons,['S2','S1']);
  const gear = new Map(catalog.wardrobeItems.map(o=>[o.key,o]));
  const hands = new Map(effects.hands.map(o=>[o.id,o.source]));
  const bodies = new Map(wardrobe.characters.map(b=>[b.id,b]));
  assert.equal(bodies.size,52);
  assert.equal(gear.size,catalog.wardrobeItems.length);
  assert.equal(catalog.items.length,489);
  assert.equal(new Set(catalog.items.map(o=>o.id)).size,489);
  for(const [season,category,count,places,colors] of [
    ['S1','团队副本',76,4,301],['S1','地下城',170,8,170],
    ['S2','团队副本',77,3,302],['S2','地下城',166,8,166]
  ]) {
    const rows = catalog.items.filter(o=>o.season===season && o.category===category);
    assert.deepEqual([rows.length,new Set(rows.map(o=>o.raid)).size,rows.flatMap(o=>o.variants).length],
      [count,places,colors],season+' '+category);
  }
  const slots = new Set('双手 单手 头部 胸部 手部 腿部 副手物品 副手 远程 脚部 腕部 背部 腰部 肩部'.split(' '));
  const keys = new Set();
  let fits = 0;
  for(const item of catalog.items) {
    assert(slots.has(item.slot) && item.name && item.boss && item.raid && Number.isInteger(item.icon),'Non-appearance or missing source '+item.id);
    files.add('icons/'+item.icon+(item.expanded?'.png':'.webp'));
    assert.deepEqual(item.variants.map(v=>v.difficulty),item.variants.length===1?['基础']:catalog.difficulties,item.name);
    for(const {key,source,tryOn,poster,glb} of item.variants) {
      assert(tryOn && poster && key===1000000+source && !keys.has(key),item.name+' '+key);
      keys.add(key);
      files.add('models/'+key+'.jpg');
      const entry = gear.get(key);
      assert.equal(entry?.id,item.id,'Missing fitting-room key '+key);
      if(glb) assert.equal(hands.get(key),source,'Weapon '+key);
      else assert.equal(wardrobe.items[key]?.source,source,'Armor '+key);
      const available = new Set(entry.bodies || bodies.keys());
      assert(available.size>0,'No body for '+key);
      for(const id of available) {
        const body = bodies.get(id);
        assert(body && (glb || (body.equipment[key] && !body.hiddenSlots?.includes(entry.slot))),'Missing body '+id+' '+key);
      }
      fits+=available.size;
    }
  }
  assert.equal(keys.size,939);
  assert.equal(fits,48382);
  console.log('S1、S2 共 7 团本和 16 地下城，489 件、939 色、52 体型，已开放 48,382 种配色与体型组合');
}

async function checkIllusions(catalog,index,preview,files) {
  assert.equal(catalog.build,index.build);
  assert.equal(preview.weapon.id,2801);
  const key = o=>o.visualId+'-'+o.name;
  const records = new Map(index.illusions.map(o=>[o.id,o]));
  const all = [...preview.illusions,...preview.deferred];
  assert.deepEqual([preview.illusions.length,preview.deferred.length,new Set(all.map(o=>o.id)).size],[33,50,83]);
  assert.deepEqual(new Set(all.map(key)),new Set(index.illusions.map(key)));
  for(const row of index.illusions) {
    assert(!row.classMask && row.source && row.channels?.length && Number.isInteger(row.icon),row.name);
    files.add('illusions/'+row.icon+'.webp');
  }
  for(const row of all) assert.equal(key(records.get(row.id)),key(row),'Illusion '+row.id);
  for(const fx of preview.illusions) assert(fx.emitters.length && records.get(fx.id).models.includes(fx.modelId),fx.name);
  const deferred = preview.deferred.filter(o=>allFX || samples['illusions/fx-'+o.id+'.json']);
  assert.equal(deferred.length,allFX?50:2);
  await each(deferred,async head=>{
    const {build,parts,kit,textures,...identity} = await json('illusions/fx-'+head.id+'.json');
    assert.deepEqual(identity,head);
    assert.equal(build,preview.build);
    assert.deepEqual(parts.map(p=>p.modelId),head.models);
    assert(parts.length || kit,head.name);
    assert.equal(kit?.kitId||0,head.kitId);
    if(kit) assert(kit.textureIds.every(n=>textures[n]),head.name);
  });
  console.log('汉娜之刃 83 种通用幻象，33 种单模型与 50 种复合索引匹配，已校验 '+deferred.length+' 份按需文件');
}

async function checkSplit(catalog,wardrobe,effects,preview,files){
  assert.equal(catalog.quick,1);
  const quick=await json('wardrobe/quick/index.json');
  assert.equal(quick.characters.length,52);
  assert.deepEqual(quick.items,wardrobe.items);
  const bodies=wardrobe.characters.filter((c,i)=>options.full||i===0||c.id==='1-0');
  await each(bodies,async c=>{
    const header=quick.characters.find(h=>h.id===c.id);
    assert.deepEqual(header.available,Object.keys(c.equipment).map(Number));
    assert.deepEqual(await json('wardrobe/quick/'+c.id+'.json'),c);
  });
  const small=require('../design-plans/req228-collection/quick-illusions.cjs').split(preview);
  await each([...small.keys()].filter(url=>allFX||url.endsWith('/first.json')),async url=>{
    assert.deepEqual(await json(url),small.get(url),url);
  });
  const layers=new Set(),images=new Set();
  const audited=catalog.items.flatMap(item=>item.variants.map(v=>{
    const fx=effects.refs.raid[v.key];
    assert(fx,'Missing audit '+v.key);
    for(const rows of Object.values(fx.layers||{}))for(const {key} of rows)layers.add(key);
    const mats=fx.materials||[fx.material].filter(Boolean);
    for(const m of mats)for(const image of [m.env,m.emissive])if(image)images.add(image);
    return !!fx.layers||mats.some(m=>m.emissive);
  }));
  assert.equal(audited.filter(Boolean).length,457);
  if(options.full){
    await each([...layers],async key=>{
      const list=await json('wardrobe/assets/effects/'+key+'.json');
      assert(list.length);
      for(const layer of list)for(const img of layer.images)images.add(img.file);
    });
    for(const name of images)files.add('wardrobe/assets/effects/'+name);
  }
  console.log('已核对拆分数据、939 种装备配色和 457 种光效记录',bodies.length,'个体型');
}

async function checkApp() {
  const legacy=await fetch(new URL('/collection/?from=share',origin),{redirect:'manual',signal:AbortSignal.timeout(10000)});
  assert.equal(legacy.status,302);
  assert.equal(legacy.headers.get('location'),'/library/collection/?from=share');
  assert.match(legacy.headers.get('cache-control')||'',/no-store/);
  const html = (await read('/library/collection/')).toString();
  assert.match(html,/id="collection-home"[^>]*href="\/#\/home"/);
  assert.match(html,/aria-label="返回魔兽管家首页"/);
  assert.match(html,/data-library-current="collection"/);
  assert.match(html,/src="\/js\/libraryNav\.js\?v=/);
  assert.match(html,/data-scope="illusions"/);
  assert.doesNotMatch(html,/本机预览|本次体验统计|127\.0\.0\.1|全部掉落/);
  const home = (await read('/')).toString();
  assert.match(home,/id="iaLibraryLink"[^>]*href="\/library\/collection\/"/);
  assert.match(home,/data-home-module="collection"[^>]*id="homeCollectionLink"[^>]*href="\/library\/collection\/"/);
  const {modules} = await json('/api/portal/home');
  assert(Array.isArray(modules) && modules.length>=2 && modules.length<=8);
  // The card may be disabled by the administrator. The library must always be reachable.
  console.log('首页资料库入口、返回路径通过，幻化功能卡'+(modules.includes('collection')?'已启用':'未勾选'));
  const scripts = new Map();
  const version = html.match(/src="\/collection\/collection\.js\?v=([0-9.]+)"/)?.[1];
  assert(version && html.includes('src="/collection/analytics.js?v='+version+'"'));
  await each(['collection.js','analytics.js','collection.css','illusion-panel.js','illusion-panel.css','illusion-viewer.js',
    'illusion-geometry.js','illusion-surface.js','wardrobe/room.js','wardrobe/looks.js','wardrobe/game.js','wardrobe-search.js','clothes.js',...(options.split?['quick.js','display.js','wardrobe/motion.js','wardrobe/viewer.js','wardrobe/effects.js']:[])],async file=>{
    const code = (await read(file+'?v='+version)).toString();
    assert(code.length>200,file);
    scripts.set(file,code);
  });
  assert.match(scripts.get('collection.js'),/gear-season/);
  assert.match(scripts.get('collection.js'),/gear-instance/);
  assert.match(scripts.get('analytics.js'),/collection_season/);
  assert.match(scripts.get('illusion-panel.js'),/data\.deferred/);
  assert.match(scripts.get('illusion-viewer.js'),/illusions\/fx-/);
  assert.match(scripts.get('wardrobe/game.js'),/13,15,17,21,26/);
  // Check what a returning browser imports, not just the fresh version fetched above.
  if(options.split) {
    for(const [name,source] of scripts) {
      for(const [,file,v] of source.matchAll(/['"]\.\/(?:wardrobe\/)?((?:clothes|display|quick|room|viewer|motion|custom|looks)\.js)(?:\?v=([\d.]+))?['"]/g))
        assert.equal(v,version,name+' 缓存版本不一致 '+file);
    }
    const custom=await read('wardrobe/custom.js?v='+version);
    assert.match(custom.toString(),/import\.meta\.url/,'试衣间素材路径须与模块一致');
  }
  const game = scripts.get('wardrobe/room.js').match(/game\.js\?v=[0-9.]+/)?.[0];
  assert(game && scripts.get('wardrobe/looks.js').includes(game),'Incompatible game and picker modules');
  for(const file of ['release-inventory.json','preview.cjs','package-assets.cjs','seasons.cjs']) {
    const r = await fetch(new URL(file,base),{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(10000)});
    assert.equal(r.status,404,file);
  }
  console.log('图鉴页面、两季与复合幻象脚本、试衣间及私有文件边界通过');
}

async function test() {
  const files = new Set();
  const [catalog,wardrobe,effects] = await Promise.all(['catalog.json','wardrobe/index.json','wardrobe/effects/index.json'].map(json));
  checkEquipment(catalog,wardrobe,effects,files);
  const [index,preview] = await Promise.all(['illusions.json','illusion-preview.json'].map(json));
  await checkIllusions(catalog,index,preview,files);
  if(allFX){
    const shards=[...hashes].filter(([file])=>file.startsWith('illusions/fx-')).sort();
    assert.equal(shards.length,50);
    assert.equal(digest(JSON.stringify(shards)),'0191313f8e16522d63a14f8c199eb2d874fc1ff504c93599101a850a53b49c94','unexpected illusion effect data');
    if(review)console.log('预览与发布目录的 '+hashes.size+' 份索引和特效包逐一一致');
  }
  if(options.split)await checkSplit(catalog,wardrobe,effects,preview,files);
  const media = Object.keys(samples).filter(f=>!f.endsWith('.json'));
  if(options.full) media.push(...files);
  await each(new Set(media),read);
  console.log(options.full?'所有图标及 939 张外观封面通过':'装备图标、封面、模型、动作与复用资源抽样摘要通过');
  if(!options['media-only']) await checkApp();
}
test().catch(e=>{console.error(e);process.exitCode=1});
