'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const {importTeam}=require('./req219-browser-team-fixture.cjs');
const url=process.argv[2]||'http://127.0.0.1:65418/raid-planner/';
async function run(){
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const ctx=await browser.newContext({viewport:{width:1366,height:900},acceptDownloads:true,permissions:['clipboard-read','clipboard-write']});
    const page=await ctx.newPage(),errors=[];
    page.setDefaultTimeout(7000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.accept());
    const el=id=>page.locator('#'+id);
    const chapter=k=>el('fm-chapter').selectOption(k);
    const step=k=>el('fm-steps').locator('[data-step="'+k+'"]').click();
    const xy=id=>el('fm-board').locator('[data-unit="'+id+'"]').getAttribute('transform');
    const unitPoint=async id=>(await xy(id)).match(/-?[\d.]+/g).map(Number);
    const unit=async id=>{await el('fm-unit').selectOption(id);await el('fm-board').focus();};
    const nudge=async(id,key)=>{await unit(id);await page.keyboard.press(key);};
    const targetPlayers=key=>el('fm-board').locator('line[data-target="'+key+'"]');
    async function follows(target){
      const id=await targetPlayers(target).first().getAttribute('data-assignment');
      const before=await unitPoint(id);
      await nudge(target,'Shift+ArrowRight');
      const after=await unitPoint(id);
      assert.ok(Math.abs(after[0]-before[0]-10)<.11 && Math.abs(after[1]-before[1])<.11,target+' follows x/y');
      await nudge(id,'Shift+ArrowDown');
      const override=await unitPoint(id);
      await nudge(target,'Shift+ArrowLeft');
      assert.deepEqual(await unitPoint(id),override);
      await unit(id);await page.getByRole('button',{name:'恢复跟随目标'}).click();
      assert.deepEqual(await unitPoint(id),before);
    }
    const download=async id=>{
      const pending=page.waitForEvent('download');await el(id).click();
      const f=await pending;return fs.readFile(await f.path());
    };
    await page.goto(url+'?preset=practice&chapter=halls#view-formation');
    assert.equal(await el('fm-chapter').inputValue(),'halls');
    for(const roster of ['practice','team']){
      if(roster==='team')await importTeam(page,'formation');
      for(const [key,count] of Object.entries({opening:7,repeat:5,halls:6,slams:9,ascent:4})){
        await chapter(key);
        const buttons=el('fm-steps').locator('button');
        assert.equal(await buttons.count(),count);
        for(let i=0;i<count;i++){
          await buttons.nth(i).click();
          assert.equal(await el('fm-board').locator('[data-unit^=p]:visible').count(),20);
        }
      }
      await chapter('slams');await step('slam1');
      for(const [key,expected] of [['star','星星'],['cross','叉子'],['triangle','三角']]){
        await el('fm-variant').selectOption(key);assert.ok((await el('fm-order').innerText()).includes(expected));
      }
      await chapter('ascent');await step('isle2');
      await follows('shardBite1');
      const occupants=await el('fm-board').evaluate(svg=>{
        const circle=svg.querySelector('[data-ring=bubble]');
        const x=Number(circle.getAttribute('cx')),y=Number(circle.getAttribute('cy')),r=Number(circle.getAttribute('r'));
        return [...svg.querySelectorAll('[data-unit^="p"]')].filter(node=>{
          const [px,py]=node.getAttribute('transform').match(/-?[\d.]+/g).map(Number);
          return Math.hypot(px-x,py-y)<=r;
        }).length;
      });
      assert.equal(occupants,20,'第二块碎台接毒者、坦克与大团均能进罩');
      await step('isle3');
      assert.equal(await el('fm-board').locator('[data-unit^=shriek]:visible').count(),2);
      assert.equal(await el('fm-board').locator('[data-unit^=shardBite]:visible').count(),0);
      await follows('shriekA');
      const original=await xy('p9');
      await el('fm-variant').selectOption('ne');assert.notEqual(await xy('p9'),original);
      await el('fm-skins').locator('[data-skin=tactical]').click();
      assert.equal(await el('fm-terrain').locator('image').count(),0);
      await el('fm-skins').locator('[data-skin=game]').click();
      await chapter('halls');await step('clutch');
      assert.equal(await el('fm-board').locator('[data-unit^=westEgg]:visible').count(),7);
      assert.equal(await el('fm-board').locator('[data-unit^=eastEgg]:visible').count(),8);
      for(const [prefix,total] of [['west',7],['east',8]]){
        for(let i=1;i<=total;i++) assert.ok(await targetPlayers(prefix+'Egg'+i).count(),prefix+' egg '+i);
      }
      await follows('westEgg2');
      await step('pot');assert.equal(await el('fm-board').locator('[data-stage-carry]:visible').count(),15);
      assert.equal(await el('fm-board').locator('[data-unit^=westEgg]:visible,[data-unit^=eastEgg]:visible').count(),0);
      await step('nextEggs');
      assert.equal(await el('fm-board').locator('[data-unit^=westReturn]:visible,[data-unit^=eastReturn]:visible').count(),4);
      const bigEggs=el('fm-board').locator('[data-unit=westNear]:visible,[data-unit=westFar]:visible,[data-unit=eastNear]:visible,[data-unit=eastFar]:visible');
      await step('deliver');
      assert.equal(await el('fm-board').locator('[data-stage-carry]:visible').count(),4);
      assert.equal(await bigEggs.count(),0);
      await step('large');assert.equal(await bigEggs.count(),4);
      for(const key of ['westFar','westNear','eastFar','eastNear'])assert.equal(await targetPlayers(key).count(),1);
    }
    const bindings=el('fm-unit').locator('optgroup').first().locator('option');
    const near=bindings.filter({hasText:'左廊 · 近蛋'}),far=bindings.filter({hasText:'右廊 · 远蛋'});
    const id=await near.getAttribute('value'),partner=await far.getAttribute('value');
    await el('fm-unit').selectOption(id);
    await el('fm-stage-partner').selectOption(partner);await page.getByRole('button',{name:'对调本阶段分工'}).click();
    assert.match(await el('fm-detail').innerText(),/右廊 · 远蛋/);
    await el('fm-board').focus();await page.keyboard.press('Shift+ArrowUp');
    const moved=await xy(id);
    await el('fm-save').click();
    const plan=JSON.parse(await download('fm-share'));
    assert.equal(plan.template.version,6);
    const name=plan.assigned[id];assert.ok(plan.template.frames.large.positions[id]);
    await page.reload();await chapter('halls');await step('large');assert.equal(await xy(id),moved);
    await page.locator('[data-view=brief]').click();
    assert.equal(await el('brief-chapter').inputValue(),'halls');
    await el('brief-member').selectOption(name);
    await el('brief-copy').click();
    const text=await page.evaluate(()=>navigator.clipboard.readText());
    assert.match(text,/右廊 · 远蛋[^\n]*手调落点/);
    assert.equal(await el('brief-map').locator('select').inputValue(),'large');
    assert.equal(await el('brief-map').locator('[data-brief-unit="'+id+'"]').getAttribute('transform'),moved);
    for(const key of ['halls','slams','ascent']){
      await el('brief-chapter').selectOption(key);
      const png=await download('brief-png');assert.equal(png.toString('ascii',1,4),'PNG');assert.equal(png.readUInt32BE(16),1540);
    }
    // Change a confirmed carrier through the normal import UI.
    await page.locator('[data-view=roster]').click();await el('import-roster').click();
    const people=plan.roster.map(p=>({...p,name:p.name===name?'新搬蛋人-测试服':p.name}));
    await el('raw').fill(JSON.stringify({format:'wowbutler-roster',version:1,roster:people}));await el('apply-roster').click();
    await page.locator('[data-view=formation]').click();await chapter('halls');await step('large');
    assert.ok((await el('formation-roster-update').innerText()).includes('右廊远蛋 '+name+' → 新搬蛋人-测试服'));
    const changed=JSON.parse(await download('fm-share'));
    assert.equal(changed.assigned[id],'新搬蛋人-测试服');assert.equal(await xy(id),moved);
    await page.locator('[data-view=brief]').click();await el('brief-member').selectOption('新搬蛋人-测试服');
    assert.match(await el('brief-personal').innerText(),/右廊 · 远蛋[^\n]*手调落点/);
    const fresh=await ctx.newPage();await fresh.goto(url+'#view-formation');await fresh.locator('#fm-files summary').click();
    fresh.on('dialog',d=>d.accept());
    await fresh.locator('#fm-file').setInputFiles({name:'本团.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(plan))});
    await fresh.locator('#fm-status').filter({hasText:'已载入完整出团方案'}).waitFor();
    await fresh.selectOption('#fm-chapter','halls');await fresh.click('[data-step=large]');
    assert.equal(await fresh.locator('#fm-board [data-unit="'+id+'"]').getAttribute('transform'),moved);
    const legacy=structuredClone(plan);legacy.template.version=5;
    for(const key of Object.keys(legacy.template.pieces)){
      if(/^(?:east|west)(?:Return|Egg)\d+$/.test(key)||key.startsWith('shard')) delete legacy.template.pieces[key];
    }
    // An actual v5 document contains no saved positions for v6-only pieces.
    for(const frame of Object.values(legacy.template.frames)){
      for(const records of [frame.positions,frame.facings])for(const key of Object.keys(records)){
        if(!/^p\d+$/.test(key)&&!legacy.template.pieces[key])delete records[key];
      }
    }
    delete legacy.template.pieces.westFar;
    await fresh.locator('#fm-file').setInputFiles({name:'旧版.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
    await fresh.click('[data-step=clutch]');await fresh.locator('#fm-board [data-unit=eastEgg8]:visible').waitFor();
    await fresh.click('[data-step=large]');assert.equal(await fresh.locator('#fm-board [data-unit="'+id+'"]').getAttribute('transform'),moved);
    assert.equal(await fresh.locator('#fm-board [data-unit=westFar]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS Chrome · 两套20人各31步，左右廊逐蛋7/8、地蛋/持蛋/入锅，碎台接毒、20人进罩、双尖啸者，目标移动跟随/手调/恢复、v5迁移、换人复制、长图与整案回读。');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
