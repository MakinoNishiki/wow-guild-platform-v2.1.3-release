'use strict';
// 仅连接本机，合成服务器及角色。设置 WB_PLAN_PORT 后运行 node test/portal/planner-character.cjs。
const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const origin='http://127.0.0.1:'+Number(process.env.WB_PLAN_PORT||55999);
const address = origin + '/#/rankings/keystone/plan';
const season = 'season-mn-2';
const realm = { name: '测试之境（模拟）', slug: 'mock-hills' };
const realms = [realm, {name: '虚构·群岛', slug: 'dummy-isles'}];
const instant = new Date().toISOString();
const pool = [588,586,249,587,399,250,584,585].map((id,i) => ({
  id, name: '测试地下城' + (i+1), timerMs: 1800000, slug: 'mock-map-' + id
}));
function overview() {
  return {
    season, seasonName:'至暗之夜 S2', archive:false, revision:'mn2-v1', stale:false,
    seasons:[{id:season,name:'至暗之夜 S2',archive:false}],
    dungeons:pool, validUntil:new Date(Date.now()+86400000).toISOString(), poolCheckedAt:instant,
    regions:[{region:'cn',cutoff:3999,cutoffRank:1234,fetchedAt:instant,updatedAt:instant,
      href:'https://raiderio.com/mock',ranksHref:'https://raiderio.com/mock'}],
    audit:{conflicts:0}
  };
}
function synthetic(name) {
  const level = name === '新角色' ? 4 : 3;
  const score = level === 4 ? 185 : 170;
  return {
    name, realm:realm.name, region:'cn', season, score:score * 8,
    ranks:{world:10001,region:1001,realm:101}, updatedAt:instant, fetchedAt:instant,
    href:'https://raiderio.com/characters/cn/'+realm.slug+'/'+encodeURIComponent(name),
    runs:pool.map(({id,timerMs})=>({id,level,score,durationMs:timerMs,timerMs,inTime:true,completedAt:instant}))
  };
}
const armory = name => 'https://wow.blizzard.cn/worldsoul/armory/#/' + realm.slug + '/' + encodeURIComponent(name);
const delayGate = () => {
  let release;
  const wait = new Promise(resolve=>{ release = resolve; });
  return {wait,release};
};
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function until(pred, label) {
  for (let i=0;i<90;i++) {
    if (pred()) return;
    await sleep(60);
  }
  throw Error(label);
}
function decodeInput(body) {
  assert.equal(body.season,season);
  const u=new URL(body.url);
  assert.equal(u.origin,'https://wow.blizzard.cn');
  const [slug,name]=decodeURIComponent(u.hash.slice(1)).split('/').filter(Boolean);
  assert.equal(slug,realm.slug);
  return name;
}
async function fixture(browser, { offline=false,width=1366 }={}) {
  const ctx = await browser.newContext({
    locale:'zh-CN', serviceWorkers:'block', viewport:{width,height:844}, acceptDownloads:false
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8500);
  const state={profiles:[],realmReads:0,failures:[],gate:delayGate(),oldDone:false};
  await ctx.route('**/*',async route=>{
    const req=route.request(), u=new URL(req.url()), p=u.pathname;
    const answer=json=>route.fulfill({status:200,json,headers:{'Cache-Control':'no-store'}});
    // Never follow a real site, SDK proxy or player lookup. Everything below is synthetic.
    if (u.origin!==origin) return route.abort('blockedbyclient');
    if (p==='/api/cn-leaderboards/realms') {
      state.realmReads++;
      return offline ? route.abort('failed') : answer({data:{realms},readAt:Date.now()});
    }
    if (p==='/api/mythic-planner/overview') return answer(overview());
    if (p==='/api/mythic-planner/profile') {
      state.profiles.push(null);
      const index=state.profiles.length-1;
      let name;
      try {
        assert.equal(req.method(),'POST');
        assert.equal(u.search,'');
        name=decodeInput(req.postDataJSON());
        assert.ok(['测试甲','旧角色','新角色','链接乙'].includes(name));
        state.profiles[index]=name;
      } catch {
        state.failures.push('invalid profile request payload');
        return route.fulfill({status:400,json:{error:'合成请求校验失败'}});
      }
      if(name==='旧角色') {
        await state.gate.wait;
        // A real cancellation is a valid way to prevent a stale response.
        try { await answer(synthetic(name)); } catch {}
        state.oldDone=true;
        return;
      }
      return answer(synthetic(name));
    }
    if (p==='/api/supabase-config') return answer({url:origin+'/fixture',anonKey:'mock-anon'});
    if (p==='/api/auth-email-config') return answer({enabled:false});
    if (p.startsWith('/fixture/')) return answer([]);
    if (p.startsWith('/api/')) return answer({});
    if (req.method()==='GET' && (p==='/' || /\.(?:js|css|woff2?|svg|ico|html)$/i.test(p))) return route.continue();
    return route.fulfill({status:204});
  });
  await page.goto(address,{waitUntil:'domcontentloaded'});
  const at=id=>page.locator('#mp'+id);
  await at('Workspace').waitFor({state:'visible'});
  await at('Url').waitFor({state:'visible'});
  assert.equal(await at('Realm').isVisible(),false,'default mode must be armory URL');
  const names=async()=>{
    await at('ByName').click();
    if (offline) return;
    await at('Realm').waitFor({state:'visible'});
    await at('Character').waitFor({state:'visible'});
    await page.waitForFunction(expected=>{
      const input=document.querySelector('#mpRealm');
      return input.list && [...input.list.options].some(o=>o.value===expected);
    },realm.name);
  };
  const submit=async(name,server=realm.name)=>{
    await at('Realm').fill(server);
    await at('Character').fill(name);
    if (await at('Load').isEnabled()) await at('Load').click();
    else await at('Character').press('Enter');
  };
  const byUrl=async(name)=>{
    await at('ByUrl').click();
    await at('Url').fill(armory(name));
    await at('Load').click();
  };
  const displayed=async(name,score)=>{
    await page.waitForFunction(([who,points])=>{
      const actor=document.querySelector('#mpActor');
      return actor && !actor.hidden && actor.innerText.includes(who) &&
        document.querySelector('#mpSummary b')?.textContent === String(points);
    },[name,score]);
    assert.equal(await at('Rows').locator('tr').count(),8);
    assert.deepEqual(state.failures,[]);
  };
  return {page,state,at,names,submit,byUrl,displayed};
}
async function layout(page) {
  const result=await page.evaluate(()=>{
    const width=document.documentElement.clientWidth;
    const issues=[];
    if (document.documentElement.scrollWidth>width+1) issues.push('document');
    const nodes = [...document.querySelectorAll('#mpProfile,#mpByName,#mpByUrl,#mpRealm,#mpCharacter,#mpUrl,#mpLoad')];
    const visible = nodes.filter(el=>el.getClientRects().length && getComputedStyle(el).visibility!=='hidden');
    for(const el of visible) {
      const r=el.getBoundingClientRect();
      if (r.left< -1 || r.right>width+1 || r.width<12) issues.push(el.id);
      if(el.id==='mpProfile' && el.scrollWidth>el.clientWidth+1) issues.push(el.id+' overflow');
    }
    const controls=visible.filter(el=>el.id!=='mpProfile');
    for(const [i,one] of controls.entries()) for(const two of controls.slice(i+1)) {
      const a=one.getBoundingClientRect(),b=two.getBoundingClientRect();
      if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
        issues.push(one.id+'/'+two.id+' overlap');
    }
    return issues;
  });
  assert.deepEqual(result,[],'name lookup controls overflow or overlap: '+result.join(', '));
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const run=async(label,opts,fn)=>{
    try {
      const f=await fixture(browser,opts);
      await fn(f);
      assert.deepEqual(f.state.failures,[]);
      console.log('PASS '+label);
    } finally {
      await Promise.all(browser.contexts().map(ctx=>ctx.close()));
    }
  };
  try {
    await run('default URL, datalist, Chinese name, unknown realm rejected',{},async({names,submit,displayed,state,at,page})=>{
      await names();
      await submit('测试甲','未登记的虚构服');
      await sleep(350);
      assert.equal(state.profiles.length,0,'unknown realm triggered a profile query');
      assert.ok(await at('Load').isDisabled() || await at('Realm').evaluate(el=>!el.validity.valid) ||
        /服|选择|有效|找不到/.test(await page.locator('#mpNotice, #mpProfile [role="alert"], #mpProfile [role="status"]').allTextContents().then(v=>v.join(' '))),'unknown realm lacks feedback');
      await submit('测试甲');
      await displayed('测试甲',1360);
      assert.deepEqual(state.profiles,['测试甲']);
    });
    await run('preserves unsent fields, accepts exact slug and rejects battletag',{},async({names,submit,state,at,displayed})=>{
      await at('Url').fill(armory('链接乙'));
      await names();
      await submit('测试#1234');
      assert.deepEqual(state.profiles,[]);
      await at('ByUrl').click();
      assert.equal(await at('Url').inputValue(),armory('链接乙'));
      await names();
      assert.equal(await at('Realm').inputValue(),realm.name);
      assert.equal(await at('Character').inputValue(),'测试#1234');
      await submit('测试甲',realm.slug);
      await displayed('测试甲',1360);
      assert.equal(await at('Character').inputValue(),'');
      assert.equal(state.realmReads,1);
    });
    await run('late name response cannot replace a newer URL result',{},async({names,submit,state,byUrl,displayed,page,at})=>{
      await names();
      await submit('旧角色');
      await until(()=>state.profiles[0]==='旧角色','missing pending name request');
      await byUrl('新角色');
      await displayed('新角色',1480);
      state.gate.release();
      await until(()=>state.oldDone,'late response not delivered');
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await displayed('新角色',1480);
      assert.ok(!(await at('Actor').innerText()).includes('旧角色'));
      assert.deepEqual(state.profiles,['旧角色','新角色']);
    });
    await run('pending armory request cancelled by mode switch alone',{},async({page,names,state,at})=>{
      await at('Url').fill(armory('旧角色'));
      await at('Load').click();
      await until(()=>state.profiles[0]==='旧角色','missing pending armory request');
      await names();
      state.gate.release();
      await until(()=>state.oldDone,'late URL response was not released');
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await sleep(150);
      assert.equal(await at('Actor').isVisible(),false,'an older armory result leaked into name mode');
      assert.equal(await at('Summary').locator('b').first().textContent(),'0');
      assert.equal(await at('Realm').isVisible(),true,'late callback switched mode');
    });
    await run('realm source offline, URL lookup still usable',{offline:true},async({names,state,byUrl,displayed})=>{
      await names();
      await until(()=>state.realmReads>0,'missing simulated realm failure');
      await byUrl('链接乙');
      await displayed('链接乙',1360);
      assert.deepEqual(state.profiles,['链接乙']);
    });
    await run('390px URL and name controls fit, result usable',{width:390},async({page,names,submit,displayed})=>{
      await layout(page);
      await names();
      await layout(page);
      await submit('测试甲');
      await displayed('测试甲',1360);
      await layout(page);
    });
  } finally { await browser.close(); }
})().catch(e=>{ console.error('FAIL verify-name-mode',String(e.message).split('\n').slice(0,3).join(' '));process.exitCode=1; });
