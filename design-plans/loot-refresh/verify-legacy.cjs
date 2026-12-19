'use strict';
// B 批兼容性。Chrome 只读真实主站模板和脚本，所有响应由本机匿名快照提供。
const assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '../..');
const dir = path.join(process.env.LOCALAPPDATA, 'WoWButler/preview/loot-refresh');
const read = name => JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8'));
const raw = read('raw'), rows = read('reviewed-B');
const origin = 'http://127.0.0.1:55890';
const template = fs.readFileSync(path.join(root,'index.html'),'utf8');
const start = template.indexOf('<div class="page" id="page-lootdrop">');
const end = template.indexOf('<!-- 任务书 #51（REQ-137 一期）',start);
assert.ok(start>0 && end>start);
const markup = '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/css/main.css">'+
  '<link rel="stylesheet" href="/css/data-public.css">'+template.slice(start,end).replace('class="page"','class="page active"')+
  '<script src="/js/lootTaxonomy.js"></script><script src="/js/dataPublic.js"></script>'+
  '<script>DPLootDrop.mount(document.getElementById("page-lootdrop"))</script>';
const api = { game_seasons:raw.seasons,game_raids:raw.raids,game_bosses:raw.bosses,
  game_dungeons:raw.dungeons,game_classes:raw.classes,game_specs:raw.specs,tier_sets:raw.tierSets,
  tier_set_pieces:raw.pieces,'rpc/get_public_loot_detail':rows };
async function checkHistory(page){
  // Mount the shared wishlist/allocation picker with no guild or player records.
  const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
  const take=(a,b)=>{
    const i=app.indexOf(a), j=app.indexOf(b,i+1);
    assert.ok(i>=0&&j>i,a);
    return app.slice(i,j);
  };
  const item=rows.find(r=>Number(r.official_item_id)===270170);
  const old='维克斯胡尔的涌流腺体';
  const modal=template.slice(template.indexOf('<div class="modal-overlay" id="itemDbModal">'),
    template.indexOf('<div class="modal-overlay" id="guildSwitcherModal">'));
  await page.evaluate(({modal,raw,rows})=>{
    document.body.insertAdjacentHTML('beforeend',modal);
    document.querySelector('#itemDbModal').classList.add('show');
    window.MasterData={isLoaded:()=>true,getRaids:()=>raw.raids,getBosses:id=>raw.bosses.filter(b=>b.raid_id===id),
      getCurrentSeason:()=>raw.seasons.find(s=>s.is_current),getLoot:id=>rows.filter(r=>r.boss_id===id)};
  },{modal,raw,rows});
  await page.addScriptTag({content:[
    'let selectedDbItem=null,itemDbHistoryOpen=false,itemDbTierPieces=[];',
    'const itemDbOpenExchangeGroups=new Set(),primaryStatColorMap={},secondaryStatColorMap={};',
    'function buildRaidSeasonOptions(){return ""}',
    take('let itemIconIdxCache = null;', 'function itemIconImgHtml('),
    take('const MD_PICKER_MASTER_ONLY =', 'function updateItemDbBossFilter('),
    take('function renderPrimaryStat(', 'function confirmItemDbSelection(')
  ].join('\n')});
  const historical=await page.evaluate(({old,item})=>[old,item.item_name].map(name=>
    getItemIconId(name,item.instance_name,item.boss_name)),{old,item});
  assert.deepEqual(historical,[String(item.icon_id),String(item.icon_id)]);
  await page.fill('#itemDbSearch',old);
  assert.deepEqual(await page.locator('#itemDbList .item-card-name').allTextContents(),[item.item_name]);
  await page.locator('#itemDbList .item-card').click();
  assert.equal(await page.evaluate(()=>selectedDbItem.id),item.id);
  assert.equal(await page.locator('#itemDbConfirmBtn').isEnabled(),true);
  assert.equal(await page.evaluate(row=>LootTaxonomy.priorLootName({...row,official_item_id:268215}),item),'');
  console.log('PASS 心愿单和分配共用的选择器按旧名检索，选中原记录 ID，旧名与新名图标相同');
}
(async () => {
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
    const errors=[], icons=new Set();
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.route('**/*',route=>{
      const url = new URL(route.request().url()), p=url.pathname;
      if(url.origin!==origin) return route.abort();
      if(p==='/') return route.fulfill({body:markup,contentType:'text/html;charset=utf-8'});
      if(p==='/api/supabase-config') return route.fulfill({json:{url:origin,anonKey:'fixture'}});
      if(p.startsWith('/rest/v1/')){
        const key=p.slice('/rest/v1/'.length);
        if(!Object.hasOwn(api,key)) errors.push(p);
        return route.fulfill({json:api[key]||[]});
      }
      if(['/css/main.css','/css/data-public.css','/js/lootTaxonomy.js','/js/dataPublic.js'].includes(p))
        return route.fulfill({path:path.join(root,p)});
      const icon=p.match(/^\/assets\/icons\/items\/(\d+)\.jpg$/);
      if(icon){
        icons.add(icon[1]);
        return route.fulfill({path:path.join(process.env.WB_LOOT_ICON_DIR||path.join(dir,'icons'),icon[1]+'.png'),contentType:'image/png'});
      }
      if(p.endsWith('_placeholder.png')) errors.push(p);
      return route.abort();
    });
    await page.goto(origin);
    const season=page.locator('#dpSeasonSelect'), search=page.locator('#dpSearch');
    const cards=page.locator('#dpMain .dp-item');
    await page.waitForFunction(()=>document.querySelector('#dpSeasonSelect')?.value);
    const current=raw.seasons.find(x=>x.is_current).id;
    assert.equal(await season.inputValue(),current);
    async function find(name,expected){
      await search.fill(name);
      assert.deepEqual(await cards.locator('.dp-item-name').allTextContents(),[expected]);
      await cards.scrollIntoViewIfNeeded();
      await cards.locator('img.dp-item-icon').evaluate(el=>el.decode());
      return cards.textContent();
    }
    const n='亚基克星藏骨匣';
    const text=await find(n,n);
    assert.match(text,/344/);
    assert.match(text,/提高433.*降低73/);
    await find('恒常冰封护符','恒常冰封护符');
    for(const stat of ['全能','急速','爆击','精通']) assert.ok(text.includes(stat+' +107'),stat);
    assert.equal((text.match(/装备：/g)||[]).length,2);
    for(const [before,after] of [['抛光的光木引导杖','抛光的光木引导匕首'],['维克斯胡尔的涌流腺体','维克苏尔的涌流腺体']]){
      await find(before,after); await find(after,after);
    }
    await page.locator('#dpSearchClear').click();
    for(const s of raw.seasons){
      await season.selectOption(s.id);
      assert.equal(await search.inputValue(),'');
      const pool=rows.filter(r=>r.season_id===s.id);
      assert.equal(pool.length,s.is_current?330:308);
      const item=pool.find(r=>r.source==='dungeon'&&pool.filter(t=>t.item_name.includes(r.item_name)).length===1);
      await find(item.item_name,item.item_name);
      await page.locator('#dpSearchClear').click();
      // Respond with the same sanitized result as the reviewed SQL. Check every
      // card (including collapsed groups) through the shared public renderer.
      const result=await page.evaluate(pool=>pool.map(row=>{
        const t=document.createElement('template');
        t.innerHTML=DPLootDrop.renderItemCard(row);
        return [t.content.querySelector('.dp-item-name').textContent,t.content.querySelector('.dp-item-icon')?.getAttribute('src')];
      }),pool);
      assert.deepEqual(result,pool.map(row=>[row.item_name,'/assets/icons/items/'+row.icon_id+'.jpg?v=f57853ef4e18']));
    }
    await checkHistory(page);
    assert.deepEqual(errors,[]);
    console.log('PASS Chrome 旧掉落页 S1/S2 切换、搜索和清空，2 个旧名与现名、藏骨匣四个 107 与两条效果，638 件名称及图标地址，已请求图标 '+icons.size+' 张');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
