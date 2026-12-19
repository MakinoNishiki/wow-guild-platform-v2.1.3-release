'use strict';
// Real editor callbacks and SQL 73, isolated transport. No accounts, no remote DB.
const { PGlite, seed, sql } = require('./verify-data.cjs');
const { chromium } = require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read = file => fs.readFileSync(path.resolve(__dirname,'../..',file),'utf8');
const slice = (s,a,b)=>{
  const i=s.indexOf(a),j=s.indexOf(b,i+1);
  assert.ok(i>=0&&j>i,a);
  return s.slice(i,j);
};
async function main(){
  const db=new PGlite();
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    await seed(db);
    await db.exec(sql);
    const rpc=async()=> (await db.query('SELECT public.get_public_loot_detail() AS result')).rows[0].result;
    const feed=await rpc();
    const page=await browser.newPage();
    page.setDefaultTimeout(4000);
    const errors=[], saved=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.accept());
    await page.route('**/*',r=>r.abort());
    await page.setContent(slice(read('index.html'),'<div class="modal-overlay" id="mdEditorModal">','<!-- 认证遮罩层'));
    await page.addStyleTag({content:read('css/main.css')});
    const app=read('js/app.js');
    await page.addScriptTag({content:read('js/lootTaxonomy.js')});
    await page.addScriptTag({content:[
      slice(app,'let mdEditorCtx = null;', 'async function mdDeleteRow('),
      slice(app,'const MD_ARMOR_TYPES =', 'let mdLootBatchRows ='),
      slice(app,'let mdDungeonLootNav =', 'let mdDungeonLootBatchRows =')
    ].join('\n')});
    await page.exposeFunction('saveFixture',async(table,values,filter)=>{
      assert.ok(['boss_loot','dungeon_loot'].includes(table));
      assert.match(filter,/^id=eq\.[a-f0-9-]+$/);
      const keys=Object.keys(values);
      assert.ok(keys.every(k=>['item_name','slot','item_type','icon_id','venomcurse','effect'].includes(k)));
      const q=keys.map((key,i)=>key+'=$'+(i+1)).join(',');
      const result=await db.query('UPDATE '+table+' SET '+q+' WHERE id=$'+(keys.length+1)+' RETURNING id',
        [...Object.values(values),filter.slice(6)]);
      assert.equal(result.rows.length,1);
      saved.push(table);
    });
    await page.exposeFunction('readFixture',rpc);
    await page.evaluate(rows=>{
      window.mdLootNav={bossId:rows.find(row=>Number(row.official_item_id)===268265).boss_id};
      window.showToast=t=>{window.toast=t;};
      window.renderDatacenter=()=>{};
      window.openModal=id=>document.getElementById(id).classList.add('show');
      window.closeModal=id=>document.getElementById(id).classList.remove('show');
      window.MasterData={getLoot:()=>rows.filter(x=>x.source==='raid'),getDungeonLoot:()=>rows.filter(x=>x.source==='dungeon'),
        mdUpdate:saveFixture,refresh:async()=>{rows=await readFixture();}};
    },feed);
    for(const [id,fn] of [[268265,'mdEditLootItem'],[273778,'mdEditDungeonLootItem']]){
      const row=feed.find(r=>Number(r.official_item_id)===id);
      const open=()=>page.evaluate(([fn,id])=>window[fn](id),[fn,row.id]);
      await open();
      const n=saved.length;
      await page.fill('#mdField_ilvl','5');
      await page.click('#mdEditorSaveBtn');
      assert.match(await page.evaluate(()=>toast),/物品等级已按难度核对/);
      assert.equal(saved.length,n);
      await page.fill('#mdField_ilvl',String(row.ilvl));
      if(id===268265){
        await page.fill('#mdField_effect','装备：仅一条');
        await page.click('#mdEditorSaveBtn');
        assert.match(await page.evaluate(()=>toast),/特效已按难度核对/);
        assert.equal(saved.length,n);
        await page.fill('#mdField_effect',row.effect);
      }
      const edited=row.item_name+'（隔离验证）';
      await page.fill('#mdField_item_name',edited);
      await page.click('#mdEditorSaveBtn');
      await page.locator('#mdEditorModal').waitFor({state:'hidden'});
      await open();
      assert.equal(await page.inputValue('#mdField_item_name'),edited);
      assert.deepEqual((await rpc()).find(x=>x.id===row.id),{...row,item_name:edited});
      await page.fill('#mdField_item_name',row.item_name);
      await page.click('#mdEditorSaveBtn');
      await page.locator('#mdEditorModal').waitFor({state:'hidden'});
    }
    assert.deepEqual(await rpc(),feed);
    assert.deepEqual(saved,['boss_loot','boss_loot','dungeon_loot','dungeon_loot']);
    assert.deepEqual(errors,[]);
    console.log('PASS Chrome 团本与地城编辑器、旧单档更改拦截、隔离库保存回读及还原，638 行复核一致');
  }finally{await browser.close();await db.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
