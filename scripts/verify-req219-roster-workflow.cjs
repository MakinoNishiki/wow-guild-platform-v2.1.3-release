'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.argv[2] || 'http://127.0.0.1:65381/raid-planner/';
async function main(){
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:1080}});
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    page.on('requestfailed',r=>{if(r.url().includes('roster-ocr')) console.error('OCR asset',new URL(r.url()).pathname, r.failure());});
    const el=id=>page.locator('#'+id);
    const tab=name=>page.locator('[data-view="'+name+'"]').click();
    await page.goto(base);await el('team-start').waitFor();
    assert.equal(await el('preset').inputValue(),'team');
    await el('team-start').click();
    const names=Array.from({length:20},(_,i)=>'Raid'+String.fromCharCode(65+i));
    await el('raw').fill(names.join('\n'));await el('import-summary').filter({hasText:'20 人专精待确认'}).waitFor();
    await el('apply-roster').click();await el('formation').waitFor();
    await tab('roster');assert.equal(await page.locator('[data-member-spec]').count(),20);
    const spec=page.locator('[data-member-spec="0"]');await spec.selectOption('战士·防护');
    await page.reload();await spec.waitFor();assert.equal(await spec.inputValue(),'战士·防护');
    const roles=await page.evaluate(()=>TacticsData.roster(false).map(p=>p.spec));
    await el('import-roster').click();await el('raw').fill(names.map((n,i)=>n+' '+roles[i]).join('\n'));
    await el('import-summary').filter({hasText:'0 人专精待确认'}).waitFor();await el('apply-roster').click();
    await el('team-position').click();await el('formation').waitFor();
    const assignments=await page.evaluate(()=>TacticsFormation.read('team').assigned);
    assert.equal(new Set(Object.values(assignments)).size,20);
    assert.ok(Object.values(assignments).every(n=>names.includes(n)));
    await tab('plan');await el('tank-lineup').locator(':scope > summary').click();assert.equal(await el('in').locator('option').count(),0);
    await el('manage-bench').click();await el('bench-name').fill('真实替补');await el('bench-spec').selectOption('圣骑士·神圣');
    await el('bench-add').locator('button').click();await el('bench-members').locator(':scope > details > summary').click();
    const reserveSkill=el('bench-members').locator('[data-bench-skill][data-spell="6940"]');
    if(!await reserveSkill.isVisible()) await reserveSkill.locator('xpath=ancestor::details[1]/summary').click();
    await reserveSkill.check();
    const fileWait=page.waitForEvent('download');await el('save-roster').click();
    const file=await fileWait;
    const saved=JSON.parse(await require('node:fs/promises').readFile(await file.path(),'utf8'));
    assert.equal(saved.bench[0].name,'真实替补');assert.ok(saved.bench[0].load.some(s=>s.id===6940));
    await el('import-roster').click();await el('roster-file').setInputFiles(await file.path());
    await el('import-summary').filter({hasText:'魔兽管家配置'}).waitFor();await el('apply-roster').click();
    await tab('plan');
    assert.deepEqual(await el('in').locator('option').allTextContents(),['真实替补 · 圣骑士·神圣']);
    const out=await el('out').inputValue();await el('replace').click();await page.reload();await el('in').waitFor({state:'attached'});
    assert.ok((await el('in').locator('option').allTextContents()).some(t=>t.startsWith(out)));
    await tab('roster');assert.match(await el('members').innerText(),/真实替补/);
    await el('preset').selectOption('practice');await tab('plan');assert.ok((await el('in').locator('option').allTextContents()).some(n=>n.startsWith('溪桥')));
    await el('preset').selectOption('team');await tab('roster');await el('import-roster').click();
    const fixture=await page.evaluate(()=>{
      const cvs=document.createElement('canvas');cvs.width=360;cvs.height=190;
      const cx=cvs.getContext('2d');cx.fillStyle='#11171c';cx.fillRect(0,0,cvs.width,cvs.height);cx.font='bold 32px "Microsoft YaHei", Arial';
      ['Atlas','Ocean','星河'].forEach((n,i)=>{cx.fillStyle=i===0?IconMap.classColor('法师'):'#fff';cx.fillText(n,12,50+60*i);});return cvs.toDataURL('image/png').split(',')[1];
    });
    const assetUrls=new Set();page.on('request',r=>{const u=new URL(r.url()); if(u.pathname.includes('roster-ocr')){assert.equal(u.origin,new URL(base).origin); assetUrls.add(u.pathname);}});
    await el('raw').fill(names.slice(0,17).join('\n'));
    await el('roster-image').setInputFiles({name:'名单.png',mimeType:'image/png',buffer:Buffer.from(fixture,'base64')});
    await el('roster-image-status').filter({hasText:/已识别/}).waitFor({timeout:90000});
    assert.match(await el('raw').inputValue(),/Atlas/i);assert.match(await el('raw').inputValue(),/Ocean/i);
    assert.match((await el('raw').inputValue()).replace(/\s/g,''),/星河/);
    await el('import-preview').getByText('截图职业色候选 · 法师').waitFor();
    assert.equal(await el('import-preview').getByText(/截图职业色候选/).count(),1);
    assert.equal(await el('import-preview').getByRole('combobox',{name:'Atlas的专精'}).inputValue(),'待确认');
    await el('import-preview').getByRole('combobox',{name:'Atlas的专精'}).selectOption('战士·防护');
    assert.ok([...assetUrls].some(u=>u.includes('chi_sim')));
    await el('raw').fill('');await page.evaluate(async base64=>{
      const data=new DataTransfer(); data.items.add(new File([await (await fetch('data:image/png;base64,'+base64)).blob()],'截图.png',{type:'image/png'}));
      document.getElementById('raw').dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
    },fixture);
    await page.waitForFunction(()=>/Atlas/i.test(document.getElementById('raw').value),{},{timeout:60000});
    if(process.argv[3]){
      await el('raw').fill('');await el('roster-image').setInputFiles(process.argv[3]);
      await el('roster-image-status').filter({hasText:/已识别/}).waitFor({timeout:90000});
      assert.ok((await el('raw').inputValue()).trim().length);
      console.log('真实 DFT 截图完成本机识别，已显示可修订文字；省略的角色名须人工核对。');
    }
    assert.deepEqual(errors,[]);console.log('Chrome 通过：默认空团队 / 20 姓名 / 补专精 / 自动站位 / 真实替补换人、刷新 / 示例隔离 / 同源中文英文图片上传与剪贴板识别。');
  } finally{await browser.close();}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
