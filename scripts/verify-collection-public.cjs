'use strict';
// Read-only. Use --origin http://127.0.0.1:PORT for a local production replica.
// --media-only checks the resource mount independently. --split checks the
// approved nine seasons, including every illusion. --full also reads every
// outfit shard, cover, icon, weapon, motion and equipment FX layer/texture.
// Use --legacy-split for the previous 489-item split pack. Never posts analytics.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {parseArgs} = require('node:util');

const {values: options} = parseArgs({options:{
  origin:{type:'string',default:'https://wow.ddctl.com'},
  'entry-only':{type:'boolean'}, full:{type:'boolean'}, split:{type:'boolean'}, 'legacy-split':{type:'boolean'}, 'media-only':{type:'boolean'},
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
assert(!(options.split&&options['legacy-split']), 'Choose exactly one release');
const nine=!!options.split;
const split=nine||options['legacy-split'];
const assetVersion='20261227.5';
const allFX=!!(split||review||options.full||options['all-effects']);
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
// Select a release explicitly. Never infer a rollback from the response.
if(split)Object.assign(samples,{
  'catalog.json':'998be5bd0dff138439c5221f264aa536fd90980011e463712d827c385fd91587',
  'wardrobe/effects/index.json':'1b06a2596b6ef97bcdf65859c25de00b9372de472295a317b9929a6fb59acf56',
  'wardrobe/quick/index.json':'02bc5a7972e6ecd4d396494021207959a3ebbfe112234d9575b867b1b2048547',
  'wardrobe/quick/idle.bin':'a82a822125f4a971ce85a0f4f0e10e527497820f99c416a5c28446e1118a3dd9',
  'illusions/first.json':'2d4b73bc90d39ca84c5b5f214fdb5f8fe497d455ddd3e4ffddd3744afcaf7d83'
});
// Nine-season indexes and model/FX pairs for the individual raid tiers.
// The final drape manifest includes all eight regenerated weapon animations.
if(nine)Object.assign(samples,{
  'wardrobe/motion/7-0.bin':'e33ac7672dd06b328f165276d6e94e8d50b19b9edb82864e81a533bbbca01da3',
  'wardrobe/assets/effects/4479149-915188426.json':'e7c1ca72d6957d7d7b86328fdbe273499f8935a180a7e82a41c89ea6afe4ca61',
  'wardrobe/assets/effects/8946820-1059639.json':'6dfdfb25931c8c19ec3ad0acca428cb33d4811a92849dae09acef63496b52b19',
  'wardrobe/assets/effects/91816793-1084352.json':'fa10d2e4d04cd7720fa4f45c5982b490d92cd5747192ce11e32287adf5ef77a3',
  'wardrobe/assets/effects/t-464199.webp':'e66abe6efa503081844f53f1cfc1270bb93731cdfafa72c26f943a8af4301e50',
  'wardrobe/assets/a-d276b29f3896f8983e1f446db9e55ed1978a6bdb0f7383c2bcfffbe1bcbca5f3.glb':'d276b29f3896f8983e1f446db9e55ed1978a6bdb0f7383c2bcfffbe1bcbca5f3',
  'catalog.json':'0f358475e8824a4ae866deb511d6dc10e375e58c01fa68872934974db200610f',
  'wardrobe/index.json':'c93443052bf97f90e27fdedcb994bcabdf2975dd7bd7be11305e7f63079de469',
  'wardrobe/effects/index.json':'80539a9653329bc15a1dbf4fcf838d3a4b1166e20efecfab684e6598b3d57578',
  'wardrobe/quick/index.json':'0c71efe1710482bf27afa7ae77918c52b8d2aa5b4eb20ff4d9771e0758cb2992',
  'wardrobe/quick/idle.bin':'7cc839fb8f43fdc02b1f67a30b64869f8ec75dba6f2405e9ddd37bd51cd2cc91',
  'wardrobe/motion/37-0.bin':'232f8805571412511ba6a85a4a11be5d9ad70a0321018e5d9788667cc60049f8',
  'models/1311707.glb':'d1f16ea8fd91feb59d6bcb9f824f41116c07279b61d5567f65706c7333abd708',
  'models/1311585-motion.webp':'66ba1cd52076afd8cf7052a4b2f94b8a12d38e936b492c20b7ca2d54c0972f2e',
  'models/1311586-motion.webp':'e54dfb0edcdc8e9fea564261fe036be08b28eab6488d03765da797e4a4b9c99d',
  'models/1311587-motion.webp':'4b429fabf6f7d767fafe6c7239f278b8f79ec5688f7c305fb8326b592818897a',
  'models/1311588-motion.webp':'4c4e5e8a5d478bd4595f316da39b9ea20bd320b7ff3a0899a15494ad3af76e07',
  'models/1311704-motion.webp':'96e41a07cd9dfabfd05ac17df7da8d7fef7a1dcaff7f47bdb93167b74849af02',
  'models/1311705-motion.webp':'453a052c219cd86331a1dce7a6fb01770f50b82176b18bc25f8d2336e1a9350e',
  'models/1311706-motion.webp':'cf7b34793f606a32a64d7395087aad2429a983e0d35577d4892452b500fe1e49',
  'models/1311707-motion.webp':'f0324de9dd65ff075f4bf9048e92a50fb7419a6f3b037e7ff62e1f52d3a47c53',
  'icons/4510280.png':'01f9f7cde5fcff20365a13590599bed0258f916aa92315c57e4b9da3d00335b7',
  'models/1182641.jpg':'cae84fa178c0f400952d209ad239c6bdce29a7e9cdc3c53ac34f132f9651303d',
  'wardrobe/assets/a-a27a40bf379c843bfa6f716d975376413e189e1047a11d6159ca2755c9ed684d.glb':'a27a40bf379c843bfa6f716d975376413e189e1047a11d6159ca2755c9ed684d',
  'wardrobe/assets/effects/4507980-1182641.json':'fecf599febc81707d4bf6874850a86a73101d9b81caba85a119e49a9d725be47',
  'wardrobe/assets/effects/4507980-1198982.json':'fecf599febc81707d4bf6874850a86a73101d9b81caba85a119e49a9d725be47',
  'wardrobe/assets/effects/7133440-7456172.json':'fc6d2938187750ce3507bd9b9ed2df9c70c522fd8c1832fa2331465570a27656',
  'wardrobe/assets/effects/5425162-1194521.json':'7a57562e0a078739dd2023b629fc7673fd78887992f1f9c7a384ef23c7f75d35',
  'wardrobe/assets/effects/t-7456178.webp':'ee641c7836589fcd70484bdda3e962edf5e073fd2434fa26d9f3b00f1e3108a4',
  'models/1096084.glb':'d7e647e2d4579390c14980a535de863bbb72081ed9892404756112591e7b45d5',
  'models/1303911.glb':'2da81c601f192902c16f9f24481486ff0cc79605297eb4013b137f51f5fc48a6',
  'wardrobe/assets/effects/7133429-1303911.json':'2c3397c8893e121dcc9d890b66ec5597ffa7677cc3aa803f77679e6cb2b8ae11',
  'models/1293127.glb':'adfc64ac600c55ba1a54f2b951df5f77142ef2e5f423215f7118cc38e2c4dc8c',
  'wardrobe/assets/effects/6214702-1293127.json':'ee5a48da06394dc81cd48d0a64706a86b6b415643fdf866358b0529970d25c28',
  'models/1293149.glb':'1f90e4cf9f26cf48f238bde9d15c70c5d31f2ea5bea2c4dbdb4fd67a3e683c5b',
  'wardrobe/assets/effects/6214710-1293149.json':'25ea43a8f82a5bb96886ae65d7257621b492cbc4bb655cc9ffb0b3b98ac62140',
  'models/1293155.glb':'a0abf931bc610dbd34211485e78920fef16600766e9acca78804fead5f650075',
  'wardrobe/assets/effects/6214697-1293155.json':'c12d08d69fc77eade62464650f95add34bb9b55e89e08c346ba7ccdce194c11e',
  'models/1293125.glb':'08d1cc3a0e0606b292d04d60ebd1962e9f6c768110c850ae7754a06ec306fe32',
  'wardrobe/assets/effects/6214701-1293125.json':'4d19f5f0e90aa362574de44c61dfb43586769365947ca5d38d7ff825ee53b04c',
  'models/1230520.glb':'80887573698d60d3ac77045b1402e782a0d835f885c26e2bb702923d3d66eff7',
  'wardrobe/assets/effects/5676866-1230520.json':'b30b615a4f678b278235b3463bcabd38879003dba9eef0dac920691efcdbfaba',
  'models/1221174.glb':'4ef98b2c9a095fb2b87020ca11f1c7095e350959cc6e692275d8fa2e3d4deecd',
  'wardrobe/assets/effects/5242002-1221174.json':'9dd9a7fa9c296d8509898eb8f70540294f432d0b54c50f4a40dbf02e1763887a',
  'models/1183388.glb':'a53dd939a5ccba28ad5fa9565b4800ee53ca8ba0c708e4c62c4a92d817a3db03',
  'wardrobe/assets/effects/4529661-1183388.json':'067c6dc68936eb1805047e2bbc6bcef69696ddd79cc23a0eeefb8a8bed7cef27',
  'models/1191034.glb':'d199c566d9aa2a93d879be53007e169e668bebee4afa8ba89e841ac77b92e6c1',
  'wardrobe/assets/effects/4993931-1191034.json':'65359ed4345a9b5fe77e142ff125ff7f14ce8688f115fb819da9d9b0e30682c2',
  'models/1185494.glb':'9c051859ad147205edd6f9ff823ef9d76ca91644ecb250c477bae8132c692803',
  'wardrobe/assets/effects/4674088-1185494.json':'026f537389c1ae7a8734e3fb8e730bb9022d074544663f0e4339492b132a29b7'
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
  if(nine&&url.pathname.startsWith(base.pathname)&&!url.search)url.searchParams.set('v',assetVersion);
  const {resp,data}=await download(url,file);
  assert(data.length,file+' empty');
  if(samples[file]) assert.equal(digest(data),samples[file],file+' release mismatch');
  if(file.endsWith('.json')||nine&&options.full)hashes.set(file,digest(data));
  if(file.endsWith('.json')){
    if(review){
      const other=await fetch(new URL(file,nine?new URL('/collection/',review):review),{redirect:'error',signal:AbortSignal.timeout(60000)});
      assert.equal(other.status,200,'Review missing '+file);
      assert.equal(digest(Buffer.from(await other.arrayBuffer())),hashes.get(file),'Review differs from release: '+file);
    }
  }
  if(file.endsWith('.jpg')) assert.equal(data.readUInt16BE(0),0xffd8,file);
  if(file.endsWith('.png')) assert.equal(data.readUInt32BE(0),0x89504e47,file);
  if(file.endsWith('.webp')) assert.equal(data.toString('ascii',8,12),'WEBP',file);
  if(file.endsWith('.glb')){
    assert.equal(data.toString('ascii',0,4),'glTF',file);
    assert.equal(data.readUInt32LE(8),data.length,file);
  }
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

// Counts are per season/category. A reused drop has multiple locations but
// must appear only once in the distinct equipment/appearance indexes.
const seasons=[
  ['mid2',142,3,562,168],['mid1',142,4,565,171],
  ['tww3',136,1,538,156],['tww2',134,1,529,173],['tww1',132,1,525,174],
  ['df4',257,3,1022,148],['df3',134,1,533,169],['df2',133,1,532,162],['df1',120,1,477,184]
];

function checkEquipment(catalog,wardrobe,effects,files) {
  assert.equal(catalog.build,wardrobe.build);
  assert.equal(catalog.build,effects.build);
  assert.deepEqual(catalog.seasons,nine?seasons.map(r=>r[0]):['S2','S1']);
  if(nine)assert.equal(catalog.gearBuild,'12.1.7.71586');
  const gear = new Map(catalog.wardrobeItems.map(o=>[o.key,o]));
  const hands = new Map(effects.hands.map(o=>[o.id,o.source]));
  const bodies = new Map(wardrobe.characters.map(b=>[b.id,b]));
  assert.equal(bodies.size,52);
  assert.equal(gear.size,catalog.wardrobeItems.length);
  assert.equal(catalog.items.length,nine?2393:489);
  assert.equal(new Set(catalog.items.map(o=>o.id)).size,catalog.items.length);
  const counts=nine?seasons.flatMap(([s,n,r,v,d])=>[[s,'团队副本',n,r,v],[s,'地下城',d,8,d]]):[
    ['S1','团队副本',76,4,301],['S1','地下城',170,8,170],
    ['S2','团队副本',77,3,302],['S2','地下城',166,8,166]
  ];
  const locations=o=>nine?o.locations:[o];
  for(const [season,category,count,places,colors] of counts) {
    const match=l=>l.season===season && l.category===category;
    const rows=catalog.items.filter(o=>locations(o).some(match));
    const raids=new Set(rows.flatMap(locations).filter(match).map(o=>o.raid));
    assert.deepEqual([rows.length,raids.size,rows.flatMap(o=>o.variants).length],
      [count,places,colors],season+' '+category);
  }
  const slots = new Set('双手 单手 头部 胸部 手部 腿部 副手物品 副手 远程 脚部 腕部 背部 腰部 肩部'.split(' '));
  const keys = new Set(), appearances=new Set();
  let fits = 0;
  for(const item of catalog.items) {
    assert(slots.has(item.slot) && item.name && locations(item).length && locations(item).every(l=>
      l.boss && l.raid && catalog.seasons.includes(l.season) && ['团队副本','地下城'].includes(l.category)) &&
      Number.isInteger(item.icon),'Non-appearance or missing source '+item.id);
    files.add('icons/'+item.icon+(item.expanded?'.png':'.webp'));
    const difficulties=nine&&item.id===228844?['普通','英雄','史诗']:catalog.difficulties;
    assert.deepEqual(item.variants.map(v=>v.difficulty),item.variants.length===1?['基础']:difficulties,item.name);
    for(const {key,source,tryOn,poster,glb,motion,plain,lit,cloth,appearance,bodyCount} of item.variants) {
      assert(tryOn && poster && key===1000000+source && !keys.has(key),item.name+' '+key);
      keys.add(key);
      files.add('models/'+key+'.jpg');
      if(nine){
        assert(Number.isInteger(appearance)&&appearance>0,item.name);
        appearances.add(appearance);
        if(glb)files.add('models/'+key+'.glb');
        if(motion)files.add('models/'+key+'-motion.webp');
        if(plain)files.add('models/'+key+'-plain.jpg');
        if(lit&&!cloth)files.add('models/'+key+'-lit.jpg');
      }
      const entry = gear.get(key);
      assert.equal(entry?.id,item.id,'Missing fitting-room key '+key);
      if(glb) assert.equal(hands.get(key),source,'Weapon '+key);
      else assert.equal(wardrobe.items[key]?.source,source,'Armor '+key);
      const available = new Set(entry.bodies || bodies.keys());
      if(nine)assert.equal(available.size,bodyCount,'Body count '+key);
      assert(available.size>0,'No body for '+key);
      for(const id of available) {
        const body = bodies.get(id);
        assert(body && (glb || (body.equipment[key] && !body.hiddenSlots?.includes(entry.slot))),'Missing body '+id+' '+key);
      }
      fits+=available.size;
    }
  }
  assert.equal(keys.size,nine?5776:939);
  assert.equal(fits,nine?297518:48382);
  if(nine)assert.equal(appearances.size,4283);
  console.log(catalog.seasons.length+' 季，'+catalog.items.length+' 件、'+keys.size+' 色、52 体型，已开放 '+fits+' 种配色与体型组合');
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
  for(const key of ['items','build','defaults','offers'])assert.deepEqual(quick[key],wardrobe[key]);
  for(const c of wardrobe.characters){
    const header=quick.characters.find(h=>h.id===c.id);
    assert.deepEqual(header.available,Object.keys(c.equipment).map(Number));
    if(nine)files.add('wardrobe/motion/'+c.id+'.bin');
  }
  const bodies=wardrobe.characters.filter((c,i)=>options.full||i===0||c.id==='1-0'||nine&&['7-0','37-0'].includes(c.id));
  await each(bodies,async c=>{
    assert.deepEqual(await json('wardrobe/quick/'+c.id+'.json'),c);
  });
  const small=require('../design-plans/req228-collection/quick-illusions.cjs').split(preview);
  await each([...small.keys()].filter(url=>allFX||url.endsWith('/first.json')),async url=>{
    assert.deepEqual(await json(url),small.get(url),url);
  });
  assert.equal([...hashes.keys()].filter(f=>f.startsWith('illusions/fx-')).length,82);
  console.log('83 款幻象的首包与 82 个分片全部通过');
  const layers=new Set(),skins=new Map(),particles=new Set(),images=new Set();
  const audited=catalog.items.flatMap(item=>item.variants.map(v=>{
    const fx=effects.refs.raid[v.key];
    assert(fx,'Missing audit '+v.key);
    for(const rows of Object.values(fx.layers||{}))for(const {key} of rows)layers.add(key);
    if(fx.skin)for(const key of new Set(Object.values(fx.skin.b))){
      if(!skins.has(key))skins.set(key,[]);
      skins.get(key).push(fx.skin);
    }
    for(const {file} of fx.particles||[])particles.add(file);
    const mats=fx.materials||[fx.material].filter(Boolean);
    for(const m of mats)for(const image of [m.env,m.emissive])if(image)images.add(image);
    return !!fx.layers||!!fx.skin||!!fx.particles?.length||mats.some(m=>m.emissive);
  }));
  const lit=audited.filter(Boolean).length;
  assert.equal(lit,nine?3033:457);
  if(nine){
    assert.deepEqual([layers.size,skins.size,particles.size],[21476,2552,1565]);
    // Repaired belts must be present and resolvable in both gnome body shards.
    const meshes=new Set();
    for(const id of ['7-0','37-0']){
      const {equipment}=wardrobe.characters.find(c=>c.id===id);
      for(const key of [1224963,1224964,1224965,1224966,1225329,1225334,1225335,1225336,
        1225377,1225382,1225383,1225384,...(id==='7-0'?[1225353,1225358,1225359,1225360]:[])]){
        const mesh=equipment[key]?.mesh;
        assert.match(mesh,/^a-[a-f0-9]{64}\.glb$/,id+' '+key);
        meshes.add('wardrobe/assets/'+mesh);
      }
    }
    assert.equal(meshes.size,16);
    for(const mesh of meshes)files.add(mesh);
  }
  const keys=new Set([...layers,...skins.keys(),...particles]);
  const layerFiles=[...keys].map(key=>'wardrobe/assets/effects/'+key+'.json');
  if(nine)assert.equal(layerFiles.length,25593);
  await each(layerFiles.filter(f=>options.full||samples[f]),async f=>{
    const key=f.split('/').pop().slice(0,-5),list=await json(f);
    if(particles.has(key)){
      assert(list.emitters.length||list.ribbons.length,f);
      for(const id of list.textures)images.add('t-'+id+'.webp');
      return;
    }
    assert(list.length,f);
    if(skins.has(key)){
      for(const skin of skins.get(key))for(const layer of list){
        if(!skin.g.includes(layer.geo))continue;
        for(const img of layer.images)images.add('t-'+(img.direct||skin.t[img.kind])+'.webp');
      }
    }else for(const layer of list)for(const img of layer.images)images.add(img.file);
  });
  for(const f of Object.keys(samples))if(f.startsWith('wardrobe/assets/effects/')&&f.endsWith('.json'))
    assert(hashes.has(f),'Not referenced by equipment: '+f);
  if(options.full){
    if(nine){
      assert.equal(images.size,2508);
      assert.equal(aggregate(layerFiles),'6f693963fe55ce7e55adfa6c625ad84378fd462eca0529a49a6f507d6d4f2a7f','equipment effect content changed');
    }
    for(const name of images)files.add('wardrobe/assets/effects/'+name);
  }
  console.log('已核对拆分数据、'+audited.length+' 种装备配色和 '+lit+' 种光效记录，体型分片 '+bodies.length+' 个，光效层文件 '+layerFiles.filter(f=>hashes.has(f)).length+' 个');
}

function aggregate(files) {
  return digest(JSON.stringify(Array.from(files,f=>[f,hashes.get(f)]).sort()));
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
  // Interface changes can ship independently of the immutable model pack.
  // Keep strict checks on both the UI entry point and every model loader.
  const modelVersion=nine?assetVersion:version;
  const preview=file=>nine&&/^(?:clothes|skin-data|display|effects|quick|room|viewer|motion|illusion-panel|illusion-viewer)\.js$/.test(file.split('/').pop());
  if(nine){
    assert.equal(version,'20270102.1','Unexpected gallery interface version');
    for(const file of ['js/catalogRecent.js','css/catalogRecent.css']){
      const url='/'+file+'?v='+version;
      assert(html.includes(url+'"'),file+' interface version');
      assert((await read(url)).toString().includes('wb-recent'),file+' missing catalog control');
    }
  }
  await each(['collection.js','analytics.js','collection.css','illusion-panel.js','illusion-panel.css','illusion-viewer.js',
    'illusion-geometry.js','illusion-surface.js','wardrobe/room.js','wardrobe/looks.js','wardrobe/game.js','wardrobe-search.js','clothes.js',
    ...(split?['quick.js','display.js','wardrobe/motion.js','wardrobe/viewer.js','wardrobe/effects.js']:[]),
    ...(nine?['skin-data.js','wardrobe/store-effects.js','wardrobe/monk-eyes.js','wardrobe/omega.js','wardrobe/monk-ribbons.js',
      'wardrobe/head-trims.js','wardrobe/armor-trims.js','wardrobe/weapon-drape.js',
      'wardrobe/skin191.js','wardrobe/shader191.js','wardrobe/particles191.js']:[])],async file=>{
    const rev=['collection.js','analytics.js'].includes(file)||preview(file)?version:modelVersion;
    const code = (await read(file+'?v='+rev)).toString();
    assert(code.length>200,file);
    scripts.set(file,code);
  });
  assert.match(scripts.get('collection.js'),/gear-season/);
  assert.match(scripts.get('collection.js'),/gear-instance/);
  if(nine){
    for(const file of ['illusion-viewer.js','wardrobe/particles191.js'])
      assert(scripts.get(file).includes('/illusion-geometry.js?v='+modelVersion),file+' geometry version');
    assert(scripts.get('quick.js').includes('?v='+assetVersion),'Collection must request versioned assets');
    for(const [owner,module,fn] of [
      ['effects','shader191','bindLayerShader'],['effects','skin191','prepareSkin'],
      ['effects','particles191','prepareParticles'],['effects','monk-eyes','addMonkEyes'],['effects','omega','addOmega'],['effects','omega','bindOmegaRing'],
      ['viewer','monk-ribbons','bindRibbons'],['viewer','head-trims','bindCrest'],
      ['viewer','armor-trims','bindTrims'],['viewer','weapon-drape','bindWeaponDrape']
    ]){
      const source=scripts.get('wardrobe/'+owner+'.js');
      assert(source.includes('./'+module+'.js?v='+modelVersion)&&source.includes(fn+'('),'Missing effect hook '+fn);
      assert(scripts.get('wardrobe/'+module+'.js').replace('export async function','export function').includes('export function '+fn+'('),'Missing export '+fn);
    }
  }
  assert.match(scripts.get('analytics.js'),/collection_season/);
  assert.match(scripts.get('illusion-panel.js'),/data\.deferred/);
  assert.match(scripts.get('illusion-viewer.js'),/illusions\/fx-/);
  assert.match(scripts.get('wardrobe/game.js'),/13,15,17,21,26/);
  // Check what a returning browser imports, not just the fresh version fetched above.
  if(split) {
    const imports=nine
      ? /['"]\.\/(?:wardrobe\/)?((?:clothes|display|quick|room|viewer|motion|custom|looks|effects|skin-data|illusion-panel|illusion-viewer|store-effects|monk-eyes|omega|monk-ribbons|head-trims|armor-trims|weapon-drape|skin191|shader191|particles191|illusion-geometry)\.js)(?:\?v=([\d.]+))?['"]/g
      : /['"]\.\/(?:wardrobe\/)?((?:clothes|display|quick|room|viewer|motion|custom|looks)\.js)(?:\?v=([\d.]+))?['"]/g;
    for(const [name,source] of scripts) {
      for(const [,file,v] of source.matchAll(imports))
        assert.equal(v,preview(file)?version:modelVersion,name+' 缓存版本不一致 '+file);
    }
    const custom=await read('wardrobe/custom.js?v='+modelVersion);
    assert.match(custom.toString(),/import\.meta\.url/,'试衣间素材路径须与模块一致');
  }
  const game = scripts.get('wardrobe/room.js').match(/game\.js\?v=[0-9.]+/)?.[0];
  assert(game && scripts.get('wardrobe/looks.js').includes(game),'Incompatible game and picker modules');
  for(const file of ['release-inventory.json','preview.cjs','package-assets.cjs','seasons.cjs']) {
    const r = await fetch(new URL(file,base),{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(10000)});
    assert.equal(r.status,404,file);
  }
  console.log('图鉴页面、赛季与复合幻象脚本、试衣间及私有文件边界通过');
}

async function test() {
  if(options['entry-only']){
    assert(nine && !options.full && !options['media-only'] && !review);
    return checkApp();
  }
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
  if(split)await checkSplit(catalog,wardrobe,effects,preview,files);
  const media = Object.keys(samples).filter(f=>!f.endsWith('.json'));
  if(options.full) media.push(...files);
  await each(new Set(media),read);
  if(nine&&options.full){
    assert.equal(files.size,11074);
    assert.equal(aggregate(files),'43f76d4f1366c623176b737decd3d29d5f6d191c9b533803681caa9f815a847f','equipment media content changed');
  }
  console.log(options.full?'全部图标、封面及关联媒体通过，共 '+files.size+' 份':'装备图标、封面、模型、动作与复用资源抽样摘要通过');
  if(!options['media-only']) await checkApp();
}
test().catch(e=>{console.error(e);process.exitCode=1});
