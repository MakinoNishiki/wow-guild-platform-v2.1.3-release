'use strict';
// 执行前先启动同目录 preview.cjs。仅打开回环地址，外部 WCL 只检查链接，不访问。
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {nov,dec}=require('./samples.cjs');
const url='http://127.0.0.1:55856/';
const originals={nov:nov(),dec:dec(),tonight:require('./wcl.cjs').latest()};
const expected={
  nov:{p2:9, links:34, all:33, gaps:{20:[11533,490,12023],28:[265,1219,1484],33:[5227,1310,6537]},excluded:['17-1','20-2','22-1','33-2']},
  dec:{p2:10, links:54, all:26, gaps:{9:[1001,4604,5605],10:[260,515,775],13:[282,944,1226],18:[348,769,1117],21:[90,1154,1244],22:[436,510,946],23:[229,739,968],25:[150,1361,1511]},excluded:['19-1']}
};
const pass=s=>console.log('PASS',s);
const shots=process.env.WB_VERIFY_OUTPUT;
const shot=(page,file)=>shots?page.screenshot({path:path.join(shots,file+'.png')}):null;
const selectRound=(p,id)=>p.click('[data-id="'+id+'"]');
const date=async(p,key)=>{
  await p.click('[data-date='+key+']');
  await p.locator('#round .muted').first().filter({hasText:originals[key].date}).waitFor();
};
const stat=async p=>(await p.locator('#stats b').allTextContents()).map(Number);
const settled=p=>p.locator('#work:not([hidden])').waitFor();
const errors=[];
async function open(b,width,height,query=''){
  const p=await b.newPage({viewport:{width,height}});
  p.setDefaultTimeout(4500);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  await p.goto(url+query);
  await settled(p);
  return p;
}
async function verifyNight(p,key){
  const sample=originals[key],spec=expected[key];
  await date(p,key);
  const total=Object.keys(spec.gaps).length;
  assert.deepEqual(await stat(p),[spec.all,spec.p2,total+spec.excluded.length,total]);
  assert.ok(!sample.pulls.some(f=>f.incomplete));
  await p.click('#compare');
  const diffs=await p.locator('[data-jump]').evaluateAll(bs=>bs.map(b=>[b.dataset.jump,[...b.children].slice(1).map(x=>Math.round(Number(x.innerText)*1000))]));
  assert.equal(diffs.length,total);
  for(const [id,nums] of diffs)assert.deepEqual(nums,spec.gaps[id.split('-')[0]]);
  await p.click('[data-jump="'+(key==='nov'?'28-1':'10-1')+'"]');
  assert.equal(await p.getAttribute('#pulls [aria-pressed=true]','data-id'),key==='nov'?'28-1':'10-1');
  await p.selectOption('#range','other');
  assert.deepEqual(await p.locator('[data-id]').evaluateAll(bs=>bs.map(b=>b.dataset.id)),spec.excluded);
  await p.selectOption('#range','rounds');
  let count=0;
  for(const f of sample.pulls){
    for(const r of f.rounds){
      const id=f.id+'-'+r.n;
      await selectRound(p,id);
      const rows=[...r.rows].sort((a,b)=>a.end-b.end||a.offLine-b.offLine);
      assert.equal(await p.locator('button.row').count(),rows.length);
      assert.equal(await p.locator('.near').count(),rows.filter(a=>a.near).length);
      assert.equal(await p.locator('.warn').count(),Number(spec.excluded.includes(id)));
      assert.equal(await p.getAttribute('.ext','href'),key==='nov'?sample.url+'?fight='+f.id:sample.url);
      for(const [i,member] of rows.entries()){
        const line=p.locator('button.row').nth(i);
        await line.click();
        assert.equal(await line.getAttribute('data-person'),member.name);
        const detail=await p.textContent('.details');
        assert.ok(detail.includes(String(member.onLine)) && detail.includes(String(member.offLine)));
        if(key==='dec'){
          assert.equal(await p.locator('tbody tr').count(),member.events.length);
          assert.equal(await p.textContent('tr.mark td:last-child'),String(member.offLine));
          assert.ok(member.events.every(e=>Math.abs(e.t-member.end)<=5000));
        }else{
          assert.match(await p.innerText('#proof'),/缺少完整伤害/);
          assert.equal(await p.locator('[data-death]').count(),0);
        }
        count++;
      }
    }
  }
  assert.equal(count,spec.links);
  await p.selectOption('#range','all');
  assert.equal(await p.locator('[data-id]').count(),spec.all+(key==='nov'?2:0));
  await selectRound(p,'1-0');
  assert.match(await p.innerText('#round'),/未进入 P2/);
  await p.selectOption('#range','p2');
  await selectRound(p,key==='nov'?'4-0':'20-0');
  assert.match(await p.innerText('#round'),/无挂链记录/);
  assert.equal(await p.locator('button.row').count(),0);
  pass(key+' 全晚范围、时间对照、排除原因和 '+count+' 对挂链/移除原始行');
}
async function verifyTonight(b){
  const p=await open(b,1366,900,'?night=tonight');
  assert.deepEqual(await stat(p),[25,17,14,13]);
  assert.match(await p.innerText('#round h2'),/第 22 把/);
  await shot(p,'wcl22');
  assert.deepEqual(await p.locator('.elapsed').allInnerTexts(),['+0.000 秒','+0.000 秒','+0.238 秒','+0.364 秒','+0.367 秒']);
  await p.click('#zoom');
  assert.equal(await p.locator('button.row>.track').count(),6);
  await p.click('#zoom');
  await p.click('#compare');
  await shot(p,'wcl-compare');
  const times=await p.locator('[data-jump]').evaluateAll(rows=>rows.map(row=>[row.dataset.jump,row.children[2].textContent]));
  assert.deepEqual(times,[['4-1','1.999'],['7-1','1.496'],['11-1','0.989'],['12-1','1.940'],['13-1','0.967'],['15-1','1.246'],['16-1','0.767'],['18-1','1.494'],['19-1','0.762'],['20-1','1.471'],['22-1','0.367'],['24-1','0.990'],['25-1','0.999']]);
  await p.click('[data-jump="4-1"]');
  assert.match(await p.innerText('.callout'),/1.999 秒.*0.999 秒/);
  const d=originals.tonight;
  assert.deepEqual(d.pulls.filter(f=>f.p2&&!f.rounds.length).map(f=>f.id),[5,6,17]);
  assert.ok(!d.pulls.some(f=>f.incomplete));
  const counts={};
  let checked=0;
  for(const f of d.pulls.filter(f=>f.rounds.length)){
    const r=f.rounds[0];
    await selectRound(p,f.id+'-1');
    assert.equal(await p.getAttribute('.ext','href'),d.url+'?fight='+f.id);
    if(f.id===3){
      assert.equal(await p.locator('.near').count(),5);
      assert.ok(await p.isHidden('#zoom'));
      assert.ok(await p.isHidden('.wave'));
    }else{
      assert.equal(r.died,0);
      assert.equal(r.stack5,f.id===22?19:20);
      assert.equal(r.cleared,r.stack5);
      counts[r.rows[0].name]=(counts[r.rows[0].name]||0)+1;
      assert.equal(await p.locator('.elapsed').count(),5);
    }
    for(const [i,member] of r.rows.entries()){
      await p.locator('button.row').nth(i).click();
      assert.ok((await p.textContent('#proof h2')).includes(member.name));
      assert.equal(await p.textContent('.mark td:last-child'),'1311611');
      assert.match(await p.innerText('.mark'),/移除光环.*攫取毒牙/);
      assert.ok(!/原始行|死亡记录行|行 undefined/.test(await p.innerText('#proof')));
      assert.equal(await p.locator('tbody tr').count(),member.events.length);
      assert.ok(member.events.every(e=>Math.abs(e.t-member.end)<=5000));
      checked++;
    }
    await p.click('[data-death]');
    assert.equal(await p.textContent('.mark td:nth-child(2)'),'死亡');
  }
  assert.deepEqual(counts,{'队员 18':9,'队员 08':3,'队员 07':1});
  assert.equal(checked,84);
  await p.click('#locate');await p.fill('#address',d.url+'?fight=24');await p.press('#address','Enter');
  await p.locator('#match').filter({hasText:'第 24 把'}).waitFor();
  assert.match(await p.innerText('#round h2'),/第 24 把/);
  await p.close();
  pass('12 月 13 日 25 把，14 轮 84 对记录，13 轮按一人先断、五人同步比较，首死回查与场次定位');
}
async function verifyChrome(b){
  const p=await open(b,1366,900);
  await shot(p,'nov');
  await p.click('#help');await p.keyboard.press('Escape');
  assert.equal(await p.isVisible('#rules'),false);
  await p.check('#permit');
  assert.deepEqual(await stat(p),[33,9,7,2]);
  assert.match(await p.innerText('.warn'),/允许提前/);
  await p.selectOption('#range','eligible');
  assert.equal(await p.locator('[data-id="20-1"]').count(),0);
  await p.selectOption('#range','rounds');await selectRound(p,'20-1');
  await p.uncheck('#permit');assert.equal((await stat(p))[3],3);
  const who=await p.getAttribute('[data-person]','data-person');
  await p.selectOption('#who',who);
  assert.equal(await p.locator('[data-person]').count(),6);
  assert.equal(await p.getAttribute('[data-person][aria-pressed=true]','data-person'),who);
  for(const id of await p.locator('[data-id]').evaluateAll(bs=>bs.map(b=>b.dataset.id))){
    await selectRound(p,id);
    assert.equal(await p.getAttribute('[data-person][aria-pressed=true]','data-person'),who);
  }
  pass('允许提前断的本轮单独排除、撤销、成员下钻与同轮对照');
  await verifyNight(p,'nov');await verifyNight(p,'dec');
  await p.selectOption('#range','rounds');await selectRound(p,'10-1');
  await p.click('[data-death]');
  assert.match(await p.innerText('.first'),/3:39.731.*队员 11/);
  assert.match(await p.innerText('.first'),/不在本轮/);
  assert.equal(await p.textContent('.fatal td:last-child'),'1137075');
  assert.equal(await p.textContent('.mark td:last-child'),'1137103');
  await shot(p,'first');
  for(const kind of ['伤害','治疗','施法','光环','死亡','all']){
    await p.selectOption('#type',kind);
    const n=await p.locator('tbody tr').count();
    if(kind==='死亡')assert.equal(n,1);
    if(kind==='治疗'||kind==='伤害')assert.ok(n>0);
  }
  await selectRound(p,'19-1');
  assert.equal(await p.locator('.near').count(),3);
  await p.locator('.near').first().click();
  assert.match(await p.innerText('#proof'),/死亡记录行/);
  await selectRound(p,'22-1');
  const ends=await p.locator('.end').allInnerTexts();
  assert.equal(ends.filter(v=>v==='3:36.191').length,2);
  pass('首死前三毫秒的伤害、按类筛查、同刻死亡及同毫秒多目标');
  await p.click('#locate');
  const find=async link=>{
    await p.fill('#address',link);await p.press('#address','Enter');
    await p.locator('#match:not(:empty)').waitFor();
  };
  await find(originals.nov.url+'#fight=28');
  assert.match(await p.innerText('#round'),/1.484 秒/);
  await find(originals.dec.url+'?fight=10');
  assert.match(await p.innerText('#match'),/仍显示.*11 月 28 日.*28 把/);
  await find(originals.nov.url+'?fight=last');
  assert.match(await p.innerText('#round h2'),/33 把/);
  await find('https://www.warcraftlogs.com/reports/example');
  assert.match(await p.innerText('#match'),/未收录.*仍显示/);
  await find(originals.dec.url);
  assert.match(await p.innerText('#round h2'),/本地第 10 把/);
  await p.click('#locate');
  pass('链接定位、last、未收录提示，本地序号不拼接 WCL 场次');
  await p.route('**/data/nov',r=>r.fulfill({status:503,body:''}),{times:1});
  await p.reload();await p.waitForSelector('#retry');assert.ok(await p.isHidden('#work'));
  await p.click('#retry');await settled(p);
  assert.deepEqual(await stat(p),[33,9,7,3]);
  await p.route('**/data/dec',r=>{
    const partial=structuredClone(originals.dec);
    partial.pulls[9]={id:10,p2:true,rounds:[],incomplete:true};
    return r.fulfill({json:partial});
  },{times:1});
  await date(p,'dec');
  assert.match(await p.innerText('#stats'),/1 把缺数据/);
  assert.match(await p.innerText('#round'),/资料不全/);
  assert.equal(await p.locator('button.row').count(),0);
  pass('读取失败、重试和模拟单场缺失均不展示旧轮次数据');
  await p.close();
}
async function layout(b,width,height){
  const p=await open(b,width,height,'?night=dec');
  for (const key of ['dec','nov','tonight']){
    await date(p,key);
    await p.click('#compare');
    assert.ok(await p.locator('#comparison').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await p.keyboard.press('Escape');
    if(key==='dec')await p.click('[data-death]');
    const sizes=await p.evaluate(()=>['main','#work','#round','#proof','.graph','.row','.first'].map(s=>{
      const el=document.querySelector(s);
      return el?[s,el.scrollWidth-el.clientWidth]:[s,0];
    }));
    assert.deepEqual(sizes.filter(s=>s[1]>1),[]);
    await p.locator('#round').evaluate(el=>el.scrollIntoView());
    await shot(p,key+width);
  }
  await p.close();pass(width+'×'+height+' 核对主要区域和对照弹窗无溢出');
}
(async()=>{
  const chrome=await chromium.launch({channel:'chrome'});
  try{
    await verifyChrome(chrome);
    await verifyTonight(chrome);
    await layout(chrome,1100,820);
    await layout(chrome,390,844);
  }finally{await chrome.close();}
  const edge=await chromium.launch({channel:'msedge'});
  try{await layout(edge,1920,1080);}finally{await edge.close();}
  assert.deepEqual(errors,[]);
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
