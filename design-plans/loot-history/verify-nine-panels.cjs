// Local acceptance for all nine season lists, deep links and known special cases.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin='http://127.0.0.1:'+Number(process.argv[2]||55968);
const samples=[
  ['df1',91,224,195490],['df2',108,201,202557],['df3',108,208,207794],['df4',308,185,195490],
  ['tww1',106,215,212388],['tww2',110,213,231268],['tww3',112,190,221150],['mid1',124,204,258525],['mid2',123,207,281056]
];
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  const page=await browser.newPage({viewport:{width:1366,height:940}});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.pathname==='/api/track') errors.push('tracking left preview');
    if(u.origin!==origin)return r.abort();
    return r.continue();
  });
  try{
    let total=0,mechanics=0,parts=0,gear=0,levels=0,extras=0;
    for(const [k,raid,keys,weapon] of samples){
      const response=await page.request.get(origin+'/hist/values/'+k+'.json');
      const data=await response.json();
      assert.equal(data.season,k);
      for(const t of Object.values(data.items)){
        if(t.effects)for(const e of t.effects){
          assert(e.id>0 && e.name && e.text && !/[<>$]/.test(e.text));
          mechanics++;
        }
        gear++;
        levels+=Object.keys(t.values).length;
      }
      await page.goto(origin+'/library/loot/?era='+k);
      await page.waitForSelector('#dpx-info .cover');
      for(const [source,num] of [['raid',raid],['dungeon',keys]]){
        await page.click('#dpx-sources [data-source='+source+']');
        await page.waitForFunction(()=>!document.querySelector('#dpx-history [role=status]'));
        const list=page.locator('#dpx-rows .loot');
        assert.equal(await list.count(),num,k+' '+source);
        total+=num;
        const ids=await list.evaluateAll(rows=>rows.map(n=>n.dataset.id));
        const check=await page.evaluate(async()=>{
          const imgs=[...document.querySelectorAll('#dpx-instances img.sketch,#dpx-rows .loot img')];
          for(const img of imgs)img.loading='eager';
          await Promise.all(imgs.map(img=>img.decode()));
          return imgs.filter(x=>!x.naturalWidth || x.hidden).map(x=>x.src);
        });
        assert.deepEqual(check,[],k+' '+source);
        await page.waitForSelector('#dpx-instances .sketch');
        assert.equal(await page.locator('#dpx-instances button:not(:has(.sketch))').count(),0);
        if(ids.includes(String(weapon))){
          await page.locator('.loot[data-id="'+weapon+'"]').first().click();
          await page.waitForSelector('#dpx-info .hx-extra');
          const label=await page.locator('#dpx-info .hx-extra').innerText();
          assert.match(label,/武器伤害.*攻击速度.*每秒伤害/s,k+' '+label);
          const picker=page.locator('#dpx-history [data-history=ilvl]');
          if(k!=='mid2'){
            await picker.selectOption({index:0});
            const low=await page.locator('#dpx-info .hx-extra').innerText();
            await picker.selectOption({index:await picker.locator('option').count()-1});
            assert.notEqual(await page.locator('#dpx-info .hx-extra').innerText(),low);
          }
          extras++;
        }
        for(const id of ids.filter(id=>data.items[id]?.reason==='no_base')){
          await page.locator('.loot[data-id="'+id+'"]').first().click();
          const info=await page.locator('#dpx-info').textContent();
          if(data.items[id].effects)assert(info.includes(data.items[id].effects[0].text),id);
          else assert(info.includes('外观物品'),id);
          parts++;
        }
      }
      await page.click('[data-library-link=sets]:visible');
      await page.waitForSelector('.hx-evidence');
      assert.equal(new URL(page.url()).searchParams.get('era'),k);
      await page.click('.hx-evidence summary');
      assert.match(await page.locator('.hx-evidence').innerText(),/2 件套法术 ID \d+.*4 件套法术 ID \d+/s);
      const labels=page.locator('.hx-piece .hx-line').first();
      await page.waitForSelector('.hx-piece .attr');
      assert((await labels.innerText()).includes('护甲'));
      const level=page.locator('.hx-comparison [data-history=ilvl]');
      await level.selectOption({index:0});
      const low=await labels.innerText();
      await level.selectOption({index:await level.locator('option').count()-1});
      assert.notEqual(await labels.innerText(),low,k);
      console.log(k,'rows',raid+keys);
    }
    await page.goto(origin+'/library/sets/?era=mid2&spec=105');
    await page.waitForSelector('.hx-bonuses');
    assert.match(await page.locator('.hx-bonuses').innerText(),/自然迅捷.*英文档案/);
    await page.goto(origin+'/library/loot/?era=tww1&item=220305');
    await page.waitForSelector('.hx-effects');
    await page.reload();
    await page.waitForSelector('.hx-effects');
    assert.match(await page.locator('#dpx-info').innerText(),/欧维纳克斯的嬗变之卵.*暂停孵化/s);
    await page.click('[data-library-link=sets]:visible');
    await page.waitForSelector('.hx-classes');
    assert.equal(new URL(page.url()).searchParams.has('item'),false);
    await page.click('[data-library-link=loot]:visible');
    await page.waitForSelector('#dpx-season');
    assert.equal(await page.inputValue('#dpx-season'),'tww1');
    assert.deepEqual(errors,[]);
    assert.deepEqual({total,mechanics,gear,levels,parts,extras},{total:3037,mechanics:524,gear:3392,levels:81392,parts:13,extras:9});
    console.log('Verified', {total,mechanics,gear,levels,parts,extras});
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
