'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

async function run() {
  const url = process.argv[2] || 'http://127.0.0.1:65418/raid-planner/';
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000}});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url+'?preset=practice&chapter=halls&step=clutch#view-formation');
    await page.locator('#fm-open-log').click();
    let host=page.locator('#fm-log-reference');
    const snapshot=await page.evaluate(()=>window.FormationLogSamples);
    assert.equal(new Set(snapshot.fights.map(f=>f.code+' / '+f.id)).size,snapshot.fights.length);
    const tally=(key,role,size)=>{
      const cells=new Map();
      let total=0,eligible=0,reports=0;
      for(const fight of snapshot.fights) {
        eligible+=role==='all'?Object.values(fight.roster).reduce((a,n)=>a+n,0):fight.roster[role];
        const points=(fight.samples[key]?.points||[]).filter(p=>role==='all'||p[0]===role);
        if(points.length) reports++;
        const visit=new Set();
        for(const [,x,y] of points) {
          total++;
          const ix=Math.floor(x/size)+','+Math.floor(y/size);
          const counts=cells.get(ix)||[0,0];
          counts[0]++;
          if(!visit.has(ix)) counts[1]++;
          cells.set(ix,counts);visit.add(ix);
        }
      }
      return {total,eligible,reports,cells};
    };
    async function verify(key,role,measure,size) {
      const {total,eligible,reports,cells}=tally(key,role,size);
      await host.getByLabel('职责',{exact:true}).selectOption(role);
      await host.getByLabel('着色依据').selectOption(measure);
      const label=await host.locator('.fm-log-count').innerText();
      assert(label.includes(total+' / '+eligible+' 角色人次'),label);
      assert.equal(await host.locator('.fm-log-cell').count(),cells.size);
      const best=[...cells.values()].sort((a,b)=>measure==='people'?b[0]-a[0]:b[1]-a[1]||b[0]-a[0])[0];
      const text=await host.locator('.fm-log-selection').innerText();
      assert(text.includes(best[0]+' / '+total+' 角色人次'),text);
      if(measure==='fights')assert(text.includes(best[1]+' / '+reports+' 场击杀'),text);
    }
    const saved=()=>page.locator('#fm-save').innerText();
    const initial=await saved();
    await verify('clutch','all','people',8);
    const overlay=host.getByRole('checkbox',{name:'叠到上方站位图'});
    await overlay.check();
    assert.equal(await page.locator('#fm-board [data-log-overlay] rect').count(),tally('clutch','all',8).cells.size);
    assert(await host.locator('.fm-log-chart image').count()>0);
    await overlay.uncheck();
    assert.equal(await page.locator('#fm-board [data-log-overlay]').count(),0);
    await host.locator('.fm-log-cell').last().press('Enter');
    assert.equal(await host.locator('.fm-log-active').getAttribute('aria-label'),await host.locator('.fm-log-cell').last().getAttribute('aria-label'));
    await verify('clutch','ranged','fights',8);
    await host.locator('.fm-log-sources summary').click();
    assert.equal(await host.locator('li a').count(),snapshot.fights.length);
    assert.match(await host.locator('li a').first().getAttribute('href'),/warcraftlogs\.com\/reports\/\w+\?fight=\d+&view=replay/);
    await host.locator('.fm-log-sources summary').click();
    await verify('clutch','all','people',8);
    await host.screenshot({path:path.join(__dirname,'../docs/evidence/req219-stages/wcl-halls.png')});
    assert.equal(await saved(),initial);
    await page.locator('#fm-chapter').selectOption('ascent');
    await verify('isle1','tank','fights',4);
    await host.getByLabel('机制时刻').selectOption('isle2');
    await verify('isle2','all','people',4);
    assert.equal(await page.locator('#fm-steps [aria-pressed=true]').getAttribute('data-step'),'isle1');
    await host.screenshot({path:path.join(__dirname,'../docs/evidence/req219-stages/wcl-shard.png')});
    await page.locator('#fm-steps [data-step=isle3]').click();
    assert.match(await host.locator('.fm-log-count').innerText(),/本步骤还没有/);
    assert.equal(await host.locator('.fm-log-cell').count(),0);
    await page.goto(url+'?preset=practice&chapter=ascent&step=isle2&reference=1#view-brief');
    host=page.locator('#brief-log-reference');
    await verify('isle2','heal','people',4);
    const selector=page.locator('#brief-map select');await selector.selectOption('isle4');
    assert.match(await host.locator('.fm-log-count').innerText(),/本步骤还没有/);
    // Missing events and actors must lower coverage independently from occupancy.
    const partial=await page.evaluate(()=>{
      const d=window.FormationLogSamples;
      const fake=id=>({id,code:'test',date:'test',region:'test',roster:{tank:2},samples:{}});
      const a=fake(1),b=fake(2),c=fake(3);
      a.samples.clutch={points:[['tank',1,2]]}; b.samples.clutch={points:[]};
      window.FormationLogSamples={...d,fights:[a,b,c]};
      const temp=document.createElement('div');document.body.append(temp);
      FormationLogReference.mount(temp,'halls','clutch');
      const result=[temp.querySelector('.fm-log-count').textContent,temp.querySelector('.fm-log-selection').textContent,temp.querySelector('.fm-log-sources').textContent];
      window.FormationLogSamples=d;temp.remove();return result;
    });
    assert.match(partial[0],/1 \/ 3 场有坐标 · 1 \/ 6 角色人次/);
    assert.match(partial[1],/1 \/ 1 场击杀/);
    assert.match(partial[2],/1 场缺该机制窗口，合计 5 个角色人次缺位置/);
    assert.deepEqual(errors,[]);
    console.log('PASS Chrome: real kill occupancy, role and fight denominators, cell selection, source replay links, editable and handout views, unmeasured steps and missing records.');
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
