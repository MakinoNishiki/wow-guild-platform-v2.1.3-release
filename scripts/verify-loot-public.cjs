'use strict';
// Read-only. Sample the application and all three independent loot asset groups.
const assert = require('node:assert/strict');
const origin = 'https://wow.ddctl.com';
const sha = data=>require('node:crypto').createHash('sha256').update(data).digest('hex');
const samples = {
  "/assets/loot-art/v1/608210.png": "406243a241752d7c34f50564ebb090149071803f05aeebd6d280174e5ce60ff7",
  "/assets/loot-art/v1/8039535.png": "1c40a8acf4ced5707ce0e901103f606d76b6dd9651bcd3fc5d138da10a70d5ca",
  "/assets/loot-art/v1/8280898.png": "d0d5e3a75841faed56dfe9b753b8c7b774fc219a458c2bafbf6fab7f84cf0e17",
  "/assets/loot-currency/v1/280562.png": "ed2265dda0c27161e6d3f8bc7809ac1ed12d5fbb7f6bb7136ee7d6f8649fdcb1",
  "/assets/loot-currency/v1/3418.png": "e4a158c47abee96792f8d2d73fcc7c4158bab84c17a2c15d3af8c812081dbb70",
  "/assets/loot-currency/v1/3442.png": "8f0c22d2a45db2cf737842e2cae95b834f20f3a1cea5f9d9e711bd5115bc2fce",
  "/assets/loot-currency/v1/3443.png": "9f0b1ea87a9ca70e56a466e60f0080720f20bd10ca965e26fe986c64fdb54dae",
  "/assets/loot-currency/v1/3444.png": "7de4f2f56b5ee3972bab14181ec9e7b998b85aaf2eb1d0e941c09c3303d206d4",
  "/assets/loot-currency/v1/3445.png": "2b2e950425ae02f25c81a99b19230275dc92696b41469e3a9fb515076bb56d7e",
  "/assets/loot-currency/v1/3446.png": "0d2d32f98edc262c72e58720dd30a0db95b96fb8833bdaa416ac2561d31d5a45",
  "/assets/loot-currency/v1/gold.png": "8124e075bcfc524226c23c6fbd7c032baa104b5a971b06307c01de5d57eb6209",
  "/loot-appearance/appearance.json": "71c14454945537a423a3d5738b8e9c4c7c676373ba553476569dc7754e67dd5c",
  "/loot-appearance/gear.json": "c401d4fb48433f77a8f907292cb1baa253edf888819f8387380aff093cae3d0b",
  "/loot-appearance/mannequin/1-0.json": "9b5eac7a13523bfbfa23a84a0ded6d1c058971f8e686a403ddf1555a60d2c5a3",
  "/loot-appearance/models/1304329.glb": "7f23e51b0bd52916318659f60de864cdcceab63f5473d8e27b484a0aa244ab1a",
  "/loot-appearance/wardrobe/assets/a-000000670eaa523a5bee19a776263159884ab25fbc14c581e59a0822f52dd0ff.glb": "000000670eaa523a5bee19a776263159884ab25fbc14c581e59a0822f52dd0ff",
  "/loot-appearance/wardrobe/assets/custom/35-1.glb": "f9d78036a59f8d05fb035d6b477cb0d2002cc9e622ab805d432eb25f6a5fccd9",
  "/loot-appearance/wardrobe/effects/index.json": "f30c86cb123beed49dc47903b6cce768aacb0d607aab6a752d8fd1baf4bffbd2",
  "/loot-appearance/wardrobe/index.json": "5d784286dd439018ea5c5b4c1fe39287cb4a22cd9f4c0512e686afee994b8396",
  "/loot-appearance/wardrobe/motion/1-0.bin": "b2f788752228e79e6d6212eef151c0b7a61c17822311bf43f6c4a09740839afc"
};
async function get(path) {
  const r=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(35000)});
  assert.equal(r.status,200,path+' '+r.status);
  if(path.startsWith('/loot-appearance/') && /\.js(?:\?|$)/.test(path))
    assert.match(r.headers.get('content-type')||'',/javascript/i,path);
  const bytes=Buffer.from(await r.arrayBuffer());
  if(samples[path])assert.equal(sha(bytes),samples[path],path);
  return bytes;
}
async function checkEntries(){
  const {page,redirect}=require('./verify-library-page.cjs')(origin);
  const item='?item=281056&difficulty=heroic&from=share';
  await redirect('/data.html'+item,'/library/loot/'+item);
  await redirect('/data.html?view=sets&from=share','/library/sets/?view=sets&from=share');
  for(const section of ['loot','sets']){
    const html=await page(section,{
      '/js/lootExplorer.js':/\/library\/collection\/#\/item\//,
      '/js/publicSearchPages.js':/\/library\/sets\//,
      '/css/loot-explorer.css':/\.dp-explorer\b/
    });
    assert.ok(html.includes('rel="canonical" href="'+origin+'/library/'+section+'/"'),section+' 主地址错误');
    assert.match(html,/<div\b(?=[^>]*id="page-lootdrop")(?=[^>]*class="[^"]*\bactive\b)/,section+' 未激活掉落查询');
    assert.equal(html.match(/<h1\b[^>]*>([^<]*)<\/h1>/)?.[1],section==='sets'?'套装一览':'副本掉落',section+' 首屏标题错误');
    for(const [tag] of html.matchAll(/<div\b[^>]*class="dp-(?:season|filterbar)"[^>]*>/g))
      assert.match(tag,/\bhidden\b/,section+' 首屏暴露了旧版筛选');
  }
}
async function verifyMedia(){
  const paths=Object.keys(samples);
  const worker=async()=>{while(paths.length)await get(paths.shift());};
  await Promise.all([worker(),worker(),worker()]);
  console.log('掉落配图、八种货币、试衣间索引、动作和模型校验通过');
}
// Loot and the gallery share script sources, not a single version number.
// Only read checkout files during entry validation, never in the media container.
function lootImports() {
  const source=file=>require('node:fs').readFileSync(require('node:path').join(__dirname,'../design-plans',file),'utf8').replace(/\r\n/g,'\n');
  const gallery=file=>source('req228-collection/'+file);
  const html=gallery('index.html');
  const ui=html.match(/src="collection\.js\?v=(\d{8}\.\d+)"/)?.[1];
  const model=html.match(/href="wardrobe\/quick\/[^"]*catalog\.json\?v=(\d{8}\.\d+)"/)?.[1];
  assert.ok(ui && model,'图鉴脚本或模型版本缺失');
  const viewer=source('loot-refresh/appearance.viewer.js');
  const clothes=gallery('clothes.js');
  const quick=gallery('quick.js');
  const clothing=viewer.match(/import\(['"]\.\/clothes\.js\?v=(\d{8}\.\d+)['"]\)/)?.[1];
  assert.ok(clothing,'缺少掉落护甲预览入口');
  assert.equal(clothes.match(/from\s*['"]\.\/quick\.js\?v=([\d.]+)['"]/)?.[1],ui,
    '掉落护甲与共享预览脚本版本不一致');
  const display=gallery('preview-renderer/display.js');
  const effects=gallery('raid-effects.js');
  const shader=gallery('shader191/layer.js');
  const entry=viewer.match(/import\(['"]\.\/display\.js\?v=(\d{8}\.\d+)['"]\)/)?.[1];
  assert.ok(entry,'缺少掉落武器预览入口');
  assert.equal(display.match(/from\s*['"]\.\/wardrobe\/effects\.js\?v=([\d.]+)['"]/)?.[1],ui,
    '掉落装备光效模块与图鉴脚本版本不一致');
  assert.equal(effects.match(/from\s*['"]\.\/shader191\.js\?v=([\d.]+)['"]/)?.[1],model,
    '掉落着色脚本与模型版本不一致');
  assert.match(effects,/export\s+async\s+function\s+makeEffects\b/);
  assert.match(shader,/export\s+function\s+bindLayerShader\b/);
  return [
    ['appearance.viewer.js',viewer],['clothes.js?v='+clothing,clothes],['quick.js?v='+ui,quick],
    ['display.js?v='+entry,display],
    ['wardrobe/effects.js?v='+ui,effects],['wardrobe/shader191.js?v='+model,shader]
  ];
}
async function verifyLootImports(read) {
  for(const [file,expected] of lootImports()) {
    const published=(await read('/loot-appearance/'+file)).toString().replace(/\r\n/g,'\n');
    assert.equal(sha(published),sha(expected),file+' 与发布版本内容不一致');
  }
}
async function verify(){
  const entryOnly=process.argv.includes('--entry-only');
  assert(!(entryOnly && process.argv.includes('--media-only')));
  if(!entryOnly)await verifyMedia();
  if(process.argv.includes('--media-only'))return;
  await checkEntries();
  const nine=JSON.parse(await get('/hist/archive.json'));
  assert.equal(nine.sets.length,117);
  assert.equal(nine.tokens.length,715);
  assert.equal(nine.bonuses.length+Object.keys(nine.origin).length,352);
  for(const k of ['df1','df2','df3','df4','tww1','tww2','tww3','mid1','mid2']){
    const set=nine.sets.find(s=>s.season===k);
    const table=JSON.parse(await get('/hist/values/'+k+'.json'));
    assert.equal(table.season,k);
    assert.ok(table.items[set.pieces[0].id]);
    assert.ok((await get('/hist/pieces/'+set.pieces[0].icon+'.png')).length>400);
  }
  assert.ok((await get('/hist/artwork/71.webp')).length>400);
  const html=(await get('/')).toString();
  assert.match(html,/data-home-module="drops"[^>]*href="\/library\/loot\/"/);
  assert.match(html,/href="\/library\/trading-post\/"[^>]*data-shop-entry="all"/);
  for(const file of ['js/lootHistory.js','css/loot-history.css','js/lootUpgrades.js','js/lootUpgradeStats.js','js/lootUpgradeEffects.js','js/lootRewards.js',
    'js/lootExplorer.js','css/loot-explorer.css','/loot-appearance/appearance.js','/loot-appearance/appearance.css']){
    assert.ok(html.includes('"'+file+'?v='),file);
    assert.ok((await get('/'+file.replace(/^\//,''))).length>300,file);
  }
  assert.match((await get('/loot-appearance/appearance.html')).toString(),/appearance\.viewer\.js/);
  assert.match((await get('/loot-appearance/wardrobe/looks.js')).toString(),/wb\.loot\.wardrobe\.v1/);
  assert.match((await get('/loot-appearance/wardrobe/game.js')).toString(),/13,15,17,21,26/);
  // Shared gallery modules resolve relative to the loot URL. Check the actual
  // static dependency after the app rollout, outside the media-only preflight.
  await verifyLootImports(get);
  console.log('正式主壳和试穿脚本已接通');
}
module.exports={lootImports,verifyLootImports};
if(require.main===module)verify().catch(e=>{console.error(e);process.exitCode=1;});
