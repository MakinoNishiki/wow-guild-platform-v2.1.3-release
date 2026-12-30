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
async function fixture(browser, { offline=false,width=1366,realmList=realms }={}) {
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
      return offline ? route.abort('failed') : answer({data:{realms:realmList},readAt:Date.now()});
    }
    if (p==='/api/mythic-planner/overview') return answer(overview());
    if (p==='/api/mythic-planner/search') {
      const {name}=req.postDataJSON();
      state.words??=[];
      state.words.push(name);
      if (name==='榜单'||name==='遗漏') {
        const {cls,offset=0}=req.postDataJSON();
        state.searches??=[];
        state.searches.push({...req.postDataJSON(),query:u.search});
        if(state.failPage&&offset>0)return route.abort('failed');
        const rows=Array.from({length:name==='榜单'?31:0},(_,i)=>({
          name:'榜单'+(i?'':'LongCharacterName')+String.fromCodePoint(0x4e00+i),
          realm:'这是一个非常长的服务器名称',slug:'fake-'+i,source:'board',cls:i<30?'战士':'唤魔师'
        })).filter(r=>!cls||cls===r.cls);
        return answer({rows:rows.slice(offset,offset+30),total:rows.length,limit:30,offset,
          classes:name==='榜单'?['战士','唤魔师']:[],players:2345,servers:23,boardsDone:7,boardsTotal:8,seasonName:'测试赛季',
          asOf:Date.UTC(2026,11,29,17,35),complete:false,
          ...(name==='榜单'?{pagesDone:64,pagesTotal:808,retryAt:Date.now()+60000}:{})});
      }
      if(name==='旧数据')return answer({rows:[{name:'旧数据',slug:'faked',cls:'战士',source:'sample'}]});
      if (name==='离线') return route.abort('failed');
      if (name==='旧结果') {
        await state.gate.wait;
        try { await answer({rows:[]}); } catch {}
        state.oldDone=true;
        return;
      }
      return answer({players:2,servers:2,total:2,rows:realms.map((r,i)=>({
        name:'测试甲',realm:r.name,slug:r.slug,cls:i?'法师':'战士',source:'board'
      }))});
    }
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
    await page.waitForSelector('#mpRealm[data-ready="true"]');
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
    const boundaryNames=['瓦里安','希尔瓦娜斯','藏宝海湾','巴尔古恩','阿古斯','恶魔之魂','金色平原','迦拉克隆','翡翠梦境','熵魔','艾萨拉'];
    const realmList=boundaryNames.map((name,i)=>({name,slug:'mock-'+i}));
    await run('pinyin boundaries and bounded list, with an unchanged official server name',{realmList},async({names,at,page,state})=>{
      await names();
      await at('Realm').click();
      const panel=at('RealmPicker');
      const groups=await panel.locator('.mp-realm-group').evaluateAll(nodes=>Object.fromEntries(nodes.map(group=>[
        group.getAttribute('aria-label'),Array.from(group.querySelectorAll('[role=option]'),row=>row.textContent)
      ])));
      assert.deepEqual(groups,{A:['阿古斯','艾萨拉'],B:['巴尔古恩'],C:['藏宝海湾'],E:['恶魔之魂'],F:['翡翠梦境'],
        J:['迦拉克隆','金色平原'],S:['熵魔'],W:['瓦里安'],X:['希尔瓦娜斯']});
      assert.ok(await at('Realms').evaluate(n=>n.scrollHeight>n.clientHeight));
      for(const [width,height] of [[1366,844],[1024,600],[390,844]]){
        await page.setViewportSize({width,height});
        await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
        const box=await panel.boundingBox(),field=await at('Realm').boundingBox();
        assert.ok(box.height<=304 && box.y>=0 && box.y+box.height<=height && box.x>=0 && box.x+box.width<=width);
        assert.ok(box.y>=field.y+field.height||box.y+box.height<=field.y);
      }
      await panel.locator('[data-mp-letter=J]').click();
      await panel.getByRole('option',{name:'金色平原'}).click();
      assert.equal(await at('Realm').inputValue(),'金色平原');
      assert.equal(state.profiles.length,0);
    });
    await run('realm initials, filter, keyboard, dismissed state and no accidental submits',{},async({names,at,page,state})=>{
      await names();
      const input=at('Realm'),panel=at('RealmPicker'),rows=panel.locator('[role=option]');
      await input.click();
      assert.deepEqual(await at('Letters').locator('button').allTextContents(),['全部','C','X']);
      await panel.locator('[data-mp-letter=X]').click();
      assert.deepEqual(await rows.allTextContents(),[realms[1].name]);
      await input.press('ArrowDown');
      assert.equal(await input.getAttribute('aria-activedescendant'),'mpRealm-dummy-isles');
      await input.press('Enter');
      assert.equal(await input.inputValue(),realms[1].name);
      assert.equal(await input.getAttribute('aria-expanded'),'false');
      await input.click();
      await panel.locator('[data-mp-letter=""]').click();
      assert.equal(await rows.count(),2);
      await input.press('Escape');
      assert.ok(await panel.isHidden());
      assert.equal(await input.inputValue(),realms[1].name);
      await input.fill('不存在');
      assert.ok(await at('NoRealm').isVisible());
      await input.fill('测试之境(模拟)');
      assert.deepEqual(await rows.allTextContents(),[realm.name]);
      await input.press('Tab');
      assert.ok(await panel.isHidden());
      await input.fill('c');
      assert.deepEqual(await rows.allTextContents(),[realm.name]);
      await input.press('ArrowUp');
      await input.dispatchEvent('keydown',{key:'Enter',isComposing:true});
      assert.equal(await input.inputValue(),'c');
      await rows.first().click();
      assert.equal(await input.inputValue(),realm.name);
      await input.click();
      await at('Character').click();
      assert.ok(await panel.isHidden());
      await input.click();
      await at('ByUrl').click();
      assert.ok(await panel.isHidden());
      assert.equal(state.profiles.length,0);
      assert.equal(state.realmReads,1);
    });
    await run('default URL, realm picker, Chinese name, unknown realm rejected',{},async({names,submit,displayed,state,at,page})=>{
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
    await run('recent list stays local, deduplicates, limits to five and respects opt out',{},async({page,byUrl,names,submit,displayed,at})=>{
      await page.evaluate(()=>{
        const key='wb:keystone:recent:v1:'+(window.CloudSync?.getCachedUser?.()?.id||'guest');
        const items=['甲','乙','丙','丁','戊'].map(name=>({region:'cn',slug:'mock-hills',name,realm:'Mock'}));
        localStorage.setItem(key,JSON.stringify({items:[{name:'<bad>'},...items]}));
      });
      await byUrl('链接乙');await displayed('链接乙',1360);
      await names();await submit('链接乙');await displayed('链接乙',1360);
      await at('RecentSummary').click();
      await at('RecentList').locator('.mp-recall').first().waitFor();
      assert.deepEqual(await at('RecentList').locator('.mp-recall strong').allTextContents(),['链接乙','甲','乙','丙','丁']);
      const data=await page.evaluate(()=>Object.entries(localStorage).find(([k])=>k.startsWith('wb:keystone:recent:v1:'))[1]);
      assert.doesNotMatch(data,/url|score|https|ranks|runs|bad/i);
      await at('RecentToggle').uncheck();
      await byUrl('新角色');await displayed('新角色',1480);
      await page.reload();await at('RecentSummary').click();
      assert.equal(await at('RecentToggle').isChecked(),false);
      assert.equal(await at('RecentList').locator('button').count(),0);
    });
    await run('storage unavailable does not prevent profile lookup',{},async({page,byUrl,displayed,at})=>{
      await page.evaluate(()=>{
        const read=Storage.prototype.getItem;
        Storage.prototype.getItem=function(key){
          if(String(key).startsWith('wb:keystone:recent:v1:'))throw new DOMException('Denied','SecurityError');
          return read.call(this,key);
        };
      });
      await byUrl('新角色');await displayed('新角色',1480);
      await at('RecentSummary').click();await at('RecentWarn').filter({hasText:'未允许'}).waitFor();
      assert(await at('RecentToggle').isDisabled());
    });
    await run('partial names, stale search, class filter, keyboard pick, failed search and exact fallback',{},async({at,state,names,submit,displayed})=>{
      await names();
      const input=at('Character'), picks=at('People').locator('button');
      await input.dispatchEvent('compositionstart');
      await input.fill('未完成');
      await sleep(550);
      assert.equal(state.words,undefined);
      await input.dispatchEvent('compositionend');
      await input.fill('旧结果');
      await until(()=>state.words?.includes('旧结果'),'first search');
      await input.fill('测试');
      await picks.nth(1).waitFor();
      state.gate.release();
      await until(()=>state.oldDone,'stale search complete');
      assert.deepEqual(state.words,['旧结果','测试']);
      assert.equal(await picks.count(),2);
      assert.deepEqual(state.profiles,[]);
      await at('ClassFilter').selectOption('战士');
      assert.equal(await picks.count(),1);
      assert.ok((await picks.first().innerText()).includes(realm.name));
      await input.press('ArrowDown');
      assert(await picks.first().evaluate(e=>e===document.activeElement));
      await picks.first().press('Enter');
      await displayed('测试甲',1360);
      assert.deepEqual(state.profiles,['测试甲']);
      await input.fill('离线');
      await at('MatchHelp').waitFor();
      assert.match(await at('MatchHelp').innerText(),/暂不可用/);
      await at('FillRealm').click();
      assert.equal(await input.inputValue(),'离线');
      await submit('测试甲');
      await until(()=>state.profiles.length===2,'exact fallback');
      assert.deepEqual(state.profiles,['测试甲','测试甲']);
      assert.deepEqual(state.words,['旧结果','测试','离线']);
    });
    await run('server pagination, global class filter, coverage, errors, keyboard and long names',{},async({page,at,state,names})=>{
      await names();
      const input=at('Character'),picks=at('People').locator('button'),filter=at('ClassFilter');
      await input.fill('榜单');await input.press('Enter');
      await picks.nth(29).waitFor();
      assert.match(await at('MatchCount').innerText(),/31/);
      const coverage=await at('Coverage').innerText();
      for(const part of ['Raider.IO','2,345','23 个服','7/8','12/30 01:35','64/808 页','自动重试','仍可搜索','2,020'])assert.ok(coverage.includes(part),part);
      assert.equal(await at('PrevPeople').isDisabled(),true);
      assert.equal(await at('NextPeople').isDisabled(),false);
      assert.equal(await filter.locator('option').count(),3);
      assert.equal(await picks.filter({hasText:'唤魔师'}).count(),0);
      for (const width of [1366,390,320,1121]) {
        await page.setViewportSize({width,height:844});
        const overflow=await page.evaluate(()=>[...document.querySelectorAll('#mpDirectory,#mpPeople,#mpDirectory .mp-pick,#mpPeoplePage,#mpPeoplePager,#mpCoverage,.mp-caption')].some(el=>el.scrollWidth>el.clientWidth+2));
        assert.equal(overflow,false,'candidate layout overflow at '+width);
      }
      await picks.first().hover();
      const bg=await picks.first().evaluate(n=>getComputedStyle(n).backgroundColor);
      assert.equal(bg,'rgb(37, 51, 73)');
      await page.mouse.down();
      assert.notEqual(await picks.first().evaluate(n=>getComputedStyle(n).transform),'none');
      await at('MatchCount').hover();await page.mouse.up();
      await input.press('ArrowDown');
      assert.equal(await picks.first().evaluate(n=>getComputedStyle(n).outlineStyle),'solid');
      state.failPage=true;
      await at('NextPeople').click();
      await at('MatchHelp').filter({hasText:'保留'}).waitFor();
      assert.equal(await picks.count(),30);
      state.failPage=false;
      await at('NextPeople').click();
      await at('PeoplePage').filter({hasText:'2 / 2'}).waitFor();
      assert.equal(await picks.count(),1);
      assert.equal(await at('NextPeople').isDisabled(),true);
      assert.equal(await at('PrevPeople').isDisabled(),false);
      assert.match(await picks.first().innerText(),/唤魔师/);
      await filter.selectOption('战士');
      await picks.nth(29).waitFor();
      assert.equal(await at('PeoplePager').isVisible(),false);
      await filter.selectOption('唤魔师');
      await picks.first().filter({hasText:'唤魔师'}).waitFor();
      assert.equal(await picks.count(),1);
      await filter.selectOption('');
      await at('PeoplePage').filter({hasText:'1 / 2'}).waitFor();
      assert.deepEqual(state.searches,[
        {name:'榜单',query:''},{name:'榜单',offset:30,query:''},{name:'榜单',offset:30,query:''},
        {name:'榜单',cls:'战士',query:''},{name:'榜单',cls:'唤魔师',query:''},{name:'榜单',query:''}
      ]);
      await input.press('Escape');
      assert.equal(await at('Directory').isVisible(),false);
      await input.fill('遗漏');
      await at('MatchHelp').filter({hasText:'补填服务器'}).waitFor();
      assert.equal(await picks.count(),0);
      assert.match(await at('Coverage').innerText(),/部分榜单待更新/);
      assert.doesNotMatch(await at('Coverage').innerText(),/自动重试/);
      await input.fill('旧数据');
      await at('MatchCount').filter({hasText:'暂未匹配'}).waitFor();
      assert.equal(await picks.count(),0);
      assert.deepEqual(state.profiles,[]);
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
