'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'../..');
const pack=process.env.WB_COLLECTION_LOOKS_ROOT;
const script=path.join(root,'design-plans/req228-collection/quick.js');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const index=read('scripts/collection-looks.cjs').match(/const INDEX='([0-9a-f]{64})'/)[1];
const folder='look-'+index.slice(0,12);

test('首件加速资料与前端、资源服务同版，发布切换前后均保留完整资源检查',()=>{
  const phases=read('.github/workflows/deploy.yml').split(/\n      - name: Deploy\r?\n/);
  assert.equal(phases.length,2);
  for(const phase of phases)for(const file of ['collection-looks','collection-skins']){
    assert.ok(phase.includes('scripts/release/public-fetch.cjs scripts/'+file+'.cjs public'));
    assert.ok(phase.includes('scripts/release/media.cjs'));
  }
  assert.ok(fs.readFileSync(script,'utf8').includes("const LOOK='"+index+"'"));
  assert.ok(read('scripts/resources/collection-looks.caddy').includes('/'+folder+'/'));
});
const needsPack={skip:!pack&&'设置 WB_COLLECTION_LOOKS_ROOT 核对实际首件预览包'};
async function fixture(t,fail){
  const calls=[],unexpected=[];
  t.mock.method(globalThis,'fetch',async url=>{
    const {pathname,search}=new URL(url),name=path.basename(pathname);
    if(!pathname.endsWith('/wardrobe/quick/'+folder+'/'+name)||search!=='?v=20261227.5'){
      unexpected.push(pathname);
      throw Error('禁止访问其他资源');
    }
    calls.push(name);
    return new Response(fail?.(name,calls)?'corrupt':fs.readFileSync(path.join(pack,name)));
  });
  t.after(()=>assert.deepEqual(unexpected,[]));
  const quick=await import(pathToFileURL(script).href+'?case='+encodeURIComponent(t.name));
  const {items}=await quick.catalogData();
  quick.registerGear(items);
  return {quick,calls,items};
}

test('图鉴每个唯一配色均能取到特效，穿戴件包含装备和基础内衬，无整包回退',needsPack,async t=>{
  const {quick,calls,items}=await fixture(t);
  const all=new Map(items.flatMap(i=>i.variants.map(v=>[v.key,v])));
  assert.equal(all.size,5776);
  for(const [key,v] of [...all].sort(([a],[b])=>a%32-b%32)){
    const pending=quick.warmLook(key);
    const part=await quick.itemEffects(key,pending);
    assert.ok(part.refs.raid[key],String(key));
    if(v.glb||!v.tryOn)continue;
    const [menu,effects,human]=await quick.garmentData(()=>assert.fail('unexpected full load '+key),key,pending);
    assert.equal(effects,part);
    for(const id of [key,part.defaults.shirt,part.defaults.pants]){
      assert.ok(menu.items[id]&&human.equipment[id],String(id));
      assert.equal(human.equipment[id].slot,menu.items[id].slot);
    }
  }
  assert.equal(calls.length,34);
  assert.equal(new Set(calls).size,34);
});
test('仅复用通过校验的体型字节，渲染实例各自持有副本，切换时仍可取消',needsPack,async t=>{
  const {quick,calls}=await fixture(t);
  const ctrl=new AbortController();
  const first=await quick.mannequin(ctrl.signal);
  new Uint8Array(first).fill(0);
  const next=await quick.mannequin(ctrl.signal);
  assert.deepEqual(Buffer.from(next),fs.readFileSync(path.join(pack,'1-0.glb')));
  ctrl.abort();
  await assert.rejects(quick.mannequin(ctrl.signal),{name:'AbortError'});
  assert.deepEqual(calls,['catalog.json','1-0.glb']);
});
test('同一分片并发读取只有一次请求，损坏不缓存，下次选择可重试',needsPack,async t=>{
  const {quick,calls,items}=await fixture(t,(name,list)=>name.startsWith('part-')&&list.length===3);
  const key=items[0].variants[0].key;
  assert.deepEqual(await Promise.all([quick.warmLook(key),quick.warmLook(key)]),[null,null]);
  assert.ok((await quick.warmLook(key)).refs.raid[key]);
  const name='part-'+(key%32)+'.json';
  assert.deepEqual(calls,['catalog.json','index.json',name,name]);
});
