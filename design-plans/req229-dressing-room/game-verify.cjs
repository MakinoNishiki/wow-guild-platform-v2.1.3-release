// node design-plans/req229-dressing-room/game-verify.cjs [--client] [--browser]
// Read-only client check. Optional Chrome check uses the loopback preview and
// an isolated clipboard substitute, never the operator's clipboard or game.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const month = require('../req231-trading-post/data/2026-12.json');
const rows = [...month.rewards,...month.items]
  .flatMap(p => p.pieces ? p.pieces.map(v=>v.itemId) : ['宠物','坐骑'].includes(p.type) ? [] : [p.id]);

// Independent fixtures from the CN 12.1.7 client and Blizzard_TransmogShared.
const sample = '/customset v1 7019,7017,0,0,7022,0,0,7015,7020,7016,7018,7021,70216,0,0,0,0';
const winter = '/customset v1 296299,296300,0,296306,296301,0,0,0,296305,296302,296303,296304,295661,-1,0,313082,0';
const slots = {头部:249737,肩部:249738,背部:249744,胸部:249739,手部:249743,腰部:249740,腿部:249741,
  脚部:249742,主手:248733,副手:282273};

function verify({importGame,exportGame,setHandSources}) {
  assert.equal(new Set(rows).size,59);
  assert.deepEqual(importGame(winter), {slots,warnings:[]});
  assert.equal(exportGame(slots).code,winter);
  assert.deepEqual(importGame('  '+winter.slice(11)+'  ').slots,slots);
  assert.deepEqual(importGame(winter.replace('customset','outfit')).slots,slots);
  assert.throws(()=>importGame(sample),/没有当前可试穿/);
  const partial=importGame(sample.replace('7019,','311077,'));
  assert.deepEqual(partial.slots,{头部:279429});
  assert.match(partial.warnings.join(''),/肩部.*手腕.*主手/);
  const alt=importGame(winter.replace('296299','305026').replace('296300,0','296300,296330'));
  assert.equal(alt.slots.头部,270280);
  assert.match(alt.warnings.join(''),/同款.*另一侧肩部/);
  const conflict=importGame(winter.replace('295661','317175'));
  assert.equal(conflict.slots.主手,285956);
  assert.equal(conflict.slots.副手,undefined);
  assert.match(conflict.warnings.join(''),/副手/);
  assert.throws(()=>exportGame({...slots,主手:285956}),/副手/);
  assert.throws(()=>exportGame({胸部:302540}),/位置/); // source instead of item
  assert.throws(()=>exportGame({胸部:123508}),/位置/); // visual instead of item
  assert.throws(()=>exportGame({手部:249737}),/位置/);
  assert.throws(()=>exportGame({}),/请先试穿/);
  const bad=['',null,{},'x'.repeat(300),'/outfit 1', '/run print(1)', winter+'\n/run print(1)',
    winter.replace('296299','1e2'),winter.replace('296299','-1'),winter.replace('296299','2147483648'),
    winter.replace('v1','v2'),winter.replace('v1','v1\n'),winter.slice(0,-2),winter+',0',winter+'|r'];
  for(const payload of bad) assert.throws(()=>importGame(payload),/游戏/);
  const archive=[
    {id:229816,source:227682,inv:26,type:'魔杖'},
    {id:251964,source:298451,inv:26,type:'枪械'},
    {id:251972,source:298455,inv:14,type:'盾牌'}
  ];
  const pair={主手:229816,副手:251972};
  setHandSources([{id:248733,inv:13},...archive]);
  const pairCode=exportGame(pair).code;
  assert.match(pairCode,/,227682,-1,0,298455,0$/);
  assert.deepEqual(importGame(pairCode),{slots:pair,warnings:[]});
  assert.throws(()=>exportGame({主手:251972}),/位置/);
  assert.throws(()=>exportGame({副手:251964}),/位置/);
  assert.throws(()=>exportGame({...pair,主手:251964}),/副手/);
  const ranged=importGame(pairCode.replace('227682','298451'));
  assert.deepEqual(ranged.slots,{主手:251964});
  assert.match(ranged.warnings.join(''),/副手/);
  assert.throws(()=>setHandSources([{...archive[0],source:295661}]),/来源/);
  assert.equal(exportGame(pair).code,pairCode);
  assert.deepEqual(importGame(winter),{slots,warnings:[]});
  setHandSources([]);
  assert.throws(()=>exportGame(pair),/位置/);
  assert.equal(exportGame(slots).code,winter);
  console.log('固定套装、客户端样例、旧码、同款、缺项提示、冲突拦截及 '+bad.length+' 种异常输入通过。');
}

async function verifyCN({importGame,exportGame,setHandSources}) {
  const {openLocal,SRC,BUILD}=require('../req231-trading-post/check-client.cjs');
  assert.equal(BUILD,'12.1.7.71423');
  const source=await openLocal();
  const WDC=require(path.join(SRC,'db/WDCReader.js'));
  const BufferWrapper=require(path.join(SRC,'buffer.js'));
  const db=path.resolve(__dirname,'../../scripts/decor/out/room-data');
  const ids=new Map(require(path.join(db,'manifest.json')).map(t=>[t.tableName,t.db2FileDataID]));
  source.getVirtualFileByName=n=>source.getFile(ids.get(path.basename(n,'.db2')),true,true,false);
  source.cache.getFile=async name=>new BufferWrapper(fs.readFileSync(path.join(db,name)));
  async function read(name) {
    const wdc=new WDC('DBFilesClient/'+name+'.db2');
    await wdc.parse();
    return wdc.getAllRows();
  }
  const modified=await read('ItemModifiedAppearance'), items=await read('Item');
  const {folder}=require('../req231-trading-post/models.cjs');
  const ext=require(path.resolve(folder,'../../req229',BUILD,'public/effects/index.json'));
  assert.equal(ext.build,BUILD);
  const archive=ext.hands.filter(h=>h.archive);
  assert.equal(archive.length,183);
  const catalog=new Set([...rows,...archive.map(h=>h.id)]);
  assert.equal(catalog.size,242);
  for(const h of ext.hands) {
    const item=items.get(h.id);
    assert.equal(item.InventoryType,h.inv);
    assert.equal(modified.get(h.source).ItemID,h.id);
    if(h.inv===26) assert.equal(['枪械','弩'].includes(h.type),[3,18].includes(item.SubclassID));
  }
  setHandSources(ext.hands);
  const checked=new Set();
  // Indices in Blizzard's numeric payload (1-based) and inventory types from Item.
  const indices={1:[1],3:[2],16:[4],5:[5],10:[9],6:[10],7:[11],8:[12],13:[13,16],14:[16],15:[13],17:[13],23:[16],26:[13]};
  const labels={1:'头部',2:'肩部',4:'背部',5:'胸部',9:'手部',10:'腰部',11:'腿部',12:'脚部',13:'主手',16:'副手'};
  let checks=0;
  for(const row of modified.values()){
    if(!catalog.has(row.ItemID)||row.ItemAppearanceModifierID!==0) continue;
    assert(!checked.has(row.ItemID),'Duplicate default source');
    checked.add(row.ItemID);
    const allowed=indices[items.get(row.ItemID).InventoryType];
    if(allowed.includes(13)) {
      const item=items.get(row.ItemID);
      const both=[15,17].includes(item.InventoryType)||(item.InventoryType===26&&[3,18].includes(item.SubclassID));
      const pair={主手:row.ItemID,副手:251972};
      if(both) assert.throws(()=>exportGame(pair),/副手/);
      else assert.deepEqual(importGame(exportGame(pair).code),{slots:pair,warnings:[]});
    }
    for(const pos of allowed) {
      const outfit={[labels[pos]]:row.ItemID};
      const raw=Array(17).fill(0);
      raw[pos-1]=row.ID;
      if(pos===13) raw[13]=-1;
      const code='/customset v1 '+raw.join(',');
      assert.equal(exportGame(outfit).code,code);
      assert.deepEqual(importGame(code),{slots:outfit,warnings:[]});
      checks++;
    }
  }
  assert.deepEqual(checked,catalog);
  for (const src of [292482,305026]) {
    const alt=importGame(winter.replace('296299',String(src)));
    const back=Number(exportGame(alt.slots).code.split(' ')[2].split(',')[0]);
    assert.equal(modified.get(back).ItemAppearanceID,modified.get(src).ItemAppearanceID);
  }
  const fixture=sample.split(' ')[2].split(',').map(Number);
  assert.deepEqual(fixture.map(id=>id?items.get(modified.get(id).ItemID).InventoryType:0),
    [1,3,0,0,5,0,0,9,10,6,7,8,17,0,0,0,0]);
  console.log('国服 '+BUILD+' 核对 '+checked.size+' 件外观、'+checks+' 个佩戴位置、2 个同款来源及客户端参考样例通过。');
}

async function verifyBrowser() {
  const {chromium}=require('playwright');
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
    await page.route('https://**/*',route=>route.abort());
    page.setDefaultTimeout(12000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',
      {value:{writeText:async text=>window.lastCustomSet=text}}));
    const port=Number(process.env.WB_PREVIEW_PORT)||55741;
    await page.goto('http://127.0.0.1:'+port+'/#shop/2026-12/249745?try');
    const ready=()=>page.waitForSelector('#wardrobe[data-state=ready]');
    const inspect=async text=>{
      await page.fill('[data-input]',text);
      await page.click('[data-inspect]');
      return page.innerText('.wr-import-note');
    };
    const copy=async()=>{
      await page.click('[data-pane="3"]');
      await page.click('[data-share=game]');
      return page.evaluate(()=>window.lastCustomSet);
    };
    await ready();
    const set=await copy();
    assert.equal(set,winter.replace('295661,-1,0,313082,0','0,0,0,0,0'));
    const partial=set.replace('296299','305026').replace('296300,0','296300,296330');
    assert.match(await inspect(partial),/同款.*另一侧肩部/);
    assert(await page.isVisible('[data-apply]'));
    await inspect(set+'\n/run print(1)');
    assert(!await page.isVisible('[data-apply]'));
    const full=winter.replace('296299','311077');
    await inspect(full);
    await page.click('[data-apply]');
    await ready();
    for(const [slot,id] of Object.entries({...slots,头部:279429})) {
      assert.equal(await page.inputValue('[data-slot="'+slot+'"]'),String(id));
    }
    assert.equal(await copy(),full);
    const shield=full.replace('295661,-1,0,313082','227682,-1,0,298455');
    assert.match(await inspect(shield),/天空女巫的空灵魔杖.*蓝玉圣甲虫壁障/);
    await page.click('[data-apply]');await ready();
    assert.equal(await page.inputValue('[data-slot=副手]'),'251972');
    assert.equal(await copy(),shield);
    const gun=shield.replace('227682','298451');
    assert.match(await inspect(gun),/跳过暂不支持的副手/);
    await page.click('[data-apply]');await ready();
    assert(await page.isDisabled('[data-slot=副手]'));
    assert.equal(await copy(),gun.replace('298455','0'));
    assert.deepEqual(errors,[]);
    console.log('Chrome 生成与应用十部位代码、往期魔杖与盾牌、枪械冲突提示、拒绝宏与重新导出通过。');
  } finally {await browser.close()}
}

(async()=>{
  const source=fs.readFileSync(path.join(__dirname,'game.js'));
  const mod=await import('data:text/javascript;base64,'+source.toString('base64'));
  verify(mod);
  if(process.argv.includes('--client')) await verifyCN(mod);
  if(process.argv.includes('--browser')) await verifyBrowser();
})().catch(err=>{console.error(err);process.exitCode=1;});
