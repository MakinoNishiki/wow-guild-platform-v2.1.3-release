'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {gunzipSync}=require('node:zlib');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'../..');
const pack=process.env.WB_COLLECTION_SKINS_ROOT;
const script=path.join(root,'design-plans/req228-collection/skin-data.js');
const cli=path.join(root,'scripts/collection-skins.cjs');

test('预览分片保留原整包校验，切换前和切换后各做一次独立核验',()=>{
  const workflow=fs.readFileSync(path.join(root,'.github/workflows/deploy.yml'),'utf8');
  const phases=workflow.split(/\n      - name: Deploy\r?\n/);
  assert.equal(phases.length,2);
  for(const section of phases){
    assert.match(section,/scripts\/release\/public-fetch\.cjs scripts\/collection-skins\.cjs public/);
    assert.match(section,/scripts\/release\/media\.cjs/);
  }
  const client=fs.readFileSync(script,'utf8');
  const verifier=fs.readFileSync(cli,'utf8');
  for(const constant of ['INDEX','SOURCE']){
    const pin=verifier.match(new RegExp("const "+constant+"='([a-f0-9]{64})'"))[1];
    assert(client.includes(pin));
  }
});

test('同一顶点在动作表中重复时保留原顺序，主体与装备共用的顶点只保留一份',()=>{
  const {skinRows}=require('../../scripts/collection-skins-source.cjs');
  const bytes=Buffer.alloc(4+18*4);
  [27,4,27,35].forEach((id,i)=>{
    bytes.writeUInt32LE(id,4+i*18);
    bytes[4+i*18+5]=i+1;
  });
  const table=skinRows(bytes);
  const actor=new Set([27]);
  const base=table.select(actor);
  assert.deepEqual([base.length,base[5],base[23]],[36,1,3]);
  assert.throws(()=>table.complete(),/Unassigned/);
  const part=table.select(new Set([35,27,4]),actor);
  assert.deepEqual([part.length,part[5],part[23]],[36,2,4]);
  table.complete();
  assert.throws(()=>skinRows(bytes.subarray(0,-1)),/Invalid/);
});

test('用真实预览模块重组所有装备，拒绝损坏的索引、菜单、主体和分片，允许恢复后重试',
  {skip:!pack},async t=>{
  const info=require(cli).verify(pack);
  assert.equal(info.files,406);
  const read=name=>fs.readFileSync(path.join(pack,name));
  const index=JSON.parse(read('index.json'));
  const base=gunzipSync(read('base.bin'));
  const url=pathToFileURL(script);
  const hits=new Map(),seen=new Set();
  let corrupt;
  t.mock.method(globalThis,'fetch',async input=>{
    const name=new URL(input).pathname.split('/').pop();
    assert.match(name,/^(?:(?:index|menu)\.json|base\.bin|skin-[a-f0-9]{64}\.bin)$/);
    assert.equal(input,new URL('wardrobe/quick/skin-v1/'+name+'?v=20261227.5',url).href);
    const bytes=read(name);
    if(name===corrupt)bytes[bytes.length>>1]^=128;
    hits.set(name,(hits.get(name)||0)+1);
    return new Response(bytes);
  });
  const {previewMenu,previewMotion}=await import(url.href);
  assert.deepEqual(await previewMenu(),JSON.parse(read('menu.json')));
  const signal=new AbortController().signal;
  let sample;
  for(const [key,hash] of Object.entries(index.models)){
    const result=Buffer.from(await previewMotion(Number(key),signal));
    assert(result.subarray(0,base.length).equals(base));
    if(!hash){assert.equal(result.length,base.length);continue}
    const file='skin-'+hash+'.bin';
    assert(result.subarray(base.length).equals(gunzipSync(read(file))));
    sample ||= {key,file};
    seen.add(file);
  }
  assert.equal(seen.size,403);
  for(const k of ['menu.json','index.json','base.bin'])assert.equal(hits.get(k),1);
  assert.equal(hits.size,406);
  await assert.rejects(previewMotion(9999999,signal),/完整动作/);
  await assert.rejects(previewMotion(sample.key,AbortSignal.abort()),e=>e.name==='AbortError');
  for(const name of ['index.json','menu.json','base.bin',sample.file]){
    const mod=await import(url.href+'?case='+name);
    const run=()=>name.endsWith('.bin')?mod.previewMotion(sample.key,signal):mod.previewMenu();
    corrupt=name;await assert.rejects(run(),/校验/);
    corrupt=null;await run();
  }
});
