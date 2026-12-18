'use strict';
// Read-only canary. Never posts test events to live analytics.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const base='https://wow.ddctl.com/collection/';
const samples={
  'catalog.json':'bf204c18870d87cd6d1d778df78ce4de2b6bc1cc98aa05767db509785ab973a2',
  'illusions.json':'4b7510727fbb7795f8864d74e2bc2b84577e73261e990da0cd6c3129a725b836',
  'illusion-preview.json':'0b33e5e98ea98fa77f375211b7975c3a535f2de5c1df3ed4d582434b0643800c',
  'models/1311707.glb':'bb90c5fa45ac0d417c655c95ed7d4a7ecc75920b00a7f97e63d31b9c9cb530b2',
  'models/1311588-motion.webp':'bf85859b07997a94e89fb8e18fb659d74e570118a28c9c0e09969e55ba6bdd1a',
  'wardrobe/effects/index.json':'5ddcdc4d0808c37aca9b2310b471017ec51fcc0247c924cbc5c0ff7c17e136b4',
  'wardrobe/assets/custom/35-1.glb':'f9d78036a59f8d05fb035d6b477cb0d2002cc9e622ab805d432eb25f6a5fccd9',
  'wardrobe/motion/37-0.bin':'b5468fe477fea19c4e83855e20969d38ff38ea1e858cd8df4cdc77343a22a541'
};
async function read(file){
  const resp=await fetch(new URL(file,base),{redirect:'error',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(20000)});
  assert.equal(resp.status,200,file+' '+resp.status);
  const data=Buffer.from(await resp.arrayBuffer());
  if(samples[file])assert.equal(createHash('sha256').update(data).digest('hex'),samples[file],file);
  return data;
}
async function test(){
  for(const file of Object.keys(samples))await read(file);
  console.log('图鉴索引、幻象、模型、光效、动态卡片及复用资源摘要通过');
  if(process.argv.includes('--media-only'))return;
  const html=(await read('')).toString();
  assert.match(html,/返回首页/);
  assert.match(html,/src="analytics\.js\?v=/);
  assert.doesNotMatch(html,/本机预览|本次体验统计/);
  assert.match((await read('/')).toString(),/id="homeCollectionLink" href="\/collection\/"/);
  for(const file of ['collection.js','collection.css','analytics.js','illusion-viewer.js','wardrobe/room.js']){
    assert((await read(file)).length>200,file);
  }
  for(const file of ['release-inventory.json','preview.cjs','package-assets.cjs']){
    const r=await fetch(base+file,{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(10000)});
    assert.equal(r.status,404,file);
  }
  console.log('首页入口、图鉴页面、脚本与非公开文件边界通过');
}
test().catch(e=>{console.error(e);process.exitCode=1});
