'use strict';
// node design-plans/req226-portal/verify-feature-art.cjs 55814
// Read-only loopback preview. Configuration, role, quotes and outages are per browser context.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const port=Number(process.argv[2]||55814);
assert(Number.isInteger(port)&&port>0&&port<=65535);
const base='http://127.0.0.1:'+port;
const atlas='/assets/home-cards/v2/features.webp';
const all=['trial','fonts','planner','replay','review','drops','collection','token','news','wishlist','ranks'];
const sizes=[[1920,1080],[1366,768],[1024,768],[850,900],[830,900],[820,900],[768,920],[560,920],[390,844],[320,740]];
const original=['review','drops','collection','fonts','token','ranks'];
const layouts=[
  {keys:original,real:true},
  {keys:['trial','planner','wishlist','news'],admin:true},
  {keys:['review','drops','collection','fonts','news','trial','wishlist','token']},
  {keys:['token','ranks']}
];
const visible='#homeModules > [data-home-module]:not([hidden])';

async function configure(page,state,layout){
  state.modules=layout.real?null:layout.keys;
  // Replay is inserted by drawModules for an administrator, never a saved card.
  // Mock only the local presentation check during a synchronous redraw.
  await page.evaluate(async admin=>{
    await window.PortalHome.refresh();
    const data=window.MasterData,previous=data.isSuperadmin;
    try{
      data.isSuperadmin=()=>!!admin;
      window.PortalHome.syncAccess();
    }finally{data.isSuperadmin=previous;}
  },!!layout.admin);
  const expected=layout.keys.slice();
  if(layout.admin)expected.splice(expected.indexOf('planner')+1,0,'replay');
  assert.deepEqual(await page.locator(visible).evaluateAll(nodes=>nodes.map(n=>n.dataset.homeModule)),expected);
  if(expected.includes('token'))await page.locator('#homeTokenPrice').filter({hasText:/[0-9]/}).waitFor();
  return expected;
}

async function layoutCheck(page,width,expected,issues,positions){
  const columns=width<=560?1:width<=820?2:Math.min(Math.ceil(expected.length/2),width<=1020?3:Infinity);
  const result=await page.evaluate(({selector,columns,atlas})=>{
    const errors=[],anchors=[];
    const cards=Array.from(document.querySelectorAll(selector));
    const grid=document.getElementById('homeModules').getBoundingClientRect();
    const desc=cards.map(n=>n.querySelector('.home-entry-desc'));
    const saved=desc.map(n=>n&&Array.from(n.childNodes));
    const near=(x,y)=>Math.abs(x-y)<1.5;
    function inspect(mode){
      let col=0,last;
      for(const [i,card] of cards.entries()){
        const key=card.dataset.homeModule,r=card.getBoundingClientRect();
        const fail=msg=>errors.push(mode+' '+key+' '+msg);
        const style=getComputedStyle(card,'::after');
        if(!r.width||!r.height||r.left<grid.left-1||r.right>grid.right+1||r.right>innerWidth+1||r.left<0)
          fail('卡框越界');
        if(card.scrollWidth>card.clientWidth+1 || card.scrollHeight>card.clientHeight+1)fail('卡内溢出');
        if(!col){
          if(!near(r.left,grid.left)||last&&r.top<last.bottom-1)fail('换行或左边界');
        }else if(!near(r.top,last.top)||!near(r.bottom,last.bottom)||!near(r.width,last.width)||r.left<last.right-1)fail('同排尺寸或位置');
        col=(col+1)%columns;
        if((!col||i===cards.length-1)&&!near(r.right,grid.right))fail('余行未铺满');
        last=r;
        if(mode==='原文'){
          if(style.content==='none'||style.pointerEvents!=='none'||Number(style.opacity)<=0||
              !style.backgroundImage.includes(atlas)||!style.maskImage.includes('linear-gradient(120deg')||
              parseFloat(style.width)<Math.min(180,r.width*.75)||parseFloat(style.height)<r.height-3)
            fail('斜向图层缺失或过小');
          anchors.push([key,style.backgroundPosition]);
        }
        const title=card.querySelector('.home-entry-title, #homeTokenTitle');
        if(!title?.innerText.trim())fail('标题不可见');
        for(const el of card.querySelectorAll('.home-entry-title,.home-entry-desc,.home-entry-arrow,#homeTokenMarket,#homeTokenStatus,#homeTokenPrice,summary')){
          const b=el.getBoundingClientRect();
          if(!b.width||!b.height||b.left<r.left-1||b.right>r.right+1||b.top<r.top-1||b.bottom>r.bottom+1)
            fail('文字或控件越界 '+el.className);
        }
        if(!desc[i])continue;
        if(!card.getAttribute('href')||!desc[i].innerText.trim())fail('链接或说明缺失');
        const arrow=card.querySelector('.home-entry-arrow').getBoundingClientRect();
        const d=desc[i].getBoundingClientRect();
        if(arrow.top<d.bottom-1&&arrow.left<d.right&&arrow.right>d.left)fail('箭头压字');
      }
    }
    inspect('原文');
    try{
      for(const el of desc)if(el)el.textContent='查看';
      inspect('短文');
      for(const [i,el] of desc.entries())if(el)el.textContent=saved[i].map(n=>n.textContent).join('').repeat(4);
      inspect('四倍文案');
    }finally{for(const [i,el] of desc.entries())if(el)el.replaceChildren(...saved[i]);}
    return {errors,anchors};
  },{selector:visible,columns,atlas});
  issues.push(...result.errors.map(e=>width+'px / '+expected.length+' 卡 / '+e));
  if(width===1366)for(const [key,anchor] of result.anchors)positions.set(key,anchor);
}

async function checkLinks(page,seen){
  await page.mouse.move(1,1);
  for(const link of await page.locator(visible+'[href]').all()){
    const key=await link.getAttribute('data-home-module');
    await link.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    const read=()=>link.evaluate(el=>{
      const s=getComputedStyle(el),after=getComputedStyle(el,'::after');
      return {border:s.borderTopColor,alpha:Number(after.opacity),focus:el.matches(':focus-visible')&&s.outlineStyle!=='none',
        pressed:el.matches(':active'),transform:s.transform};
    });
    const settle=()=>link.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
    await page.mouse.move(1,1);await settle();
    const initial=await read();
    await link.hover();await settle();
    const hovered=await read();
    assert(hovered.alpha>initial.alpha&&hovered.border!==initial.border,key+' 悬停无变化');
    await page.mouse.down();await settle();
    const down=await read();
    // Cancel navigation by releasing away from the link.
    await page.mouse.move(1,1);await page.mouse.up();
    assert(down.pressed&&down.transform!==hovered.transform,key+' 按下无反馈');
    await link.focus();await page.keyboard.press('Shift+Tab');await page.keyboard.press('Tab');await settle();
    const focused=await read();
    assert(focused.focus&&focused.alpha>initial.alpha,key+' 键盘焦点不可见');
    await link.evaluate(el=>el.blur());await settle();
    seen.add(key);
  }
}

async function checkTrend(page,width){
  const trigger=page.locator('#tokenMenu summary'),menu=page.locator('#tokenMenu');
  const panel=menu.locator('.home-token');
  await page.mouse.move(1,1);
  await trigger.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  if(width>465){
    await trigger.hover();
    await panel.waitFor();
    await trigger.click(); // pin the hover panel before crossing to its buttons
  }else{
    await trigger.focus();await page.keyboard.press('Enter');
  }
  await menu.locator('#topTokenPrice').filter({hasText:/[0-9]/}).waitFor();
  const geometry=await panel.evaluate(el=>{
    const r=el.getBoundingClientRect(),card=el.closest('[data-home-module]').getBoundingClientRect();
    const inside=r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;
    const exposed=[.08,.5,.92].every(x=>[.08,.5,.92].every(y=>
      el.contains(document.elementFromPoint(r.left+x*r.width,r.top+y*r.height))));
    const extendsCard=r.left<card.left||r.right>card.right||r.bottom>card.bottom||r.top<card.top;
    return {inside,exposed,extendsCard,rect:r.toJSON()};
  });
  assert(geometry.inside&&geometry.exposed&&geometry.extendsCard,width+'px 时光徽章浮层被裁切或遮挡 '+JSON.stringify(geometry));
  await menu.locator('[data-market="wow_classictrr"]').click();
  await menu.locator('#topTokenPrice').filter({hasText:'15,000'}).waitFor();
  await menu.locator('[data-hours="24"]').click();
  assert.equal(await menu.locator('[data-hours="24"]').getAttribute('aria-pressed'),'true');
  if(width<=465)await menu.locator('.token-sheet-close').click();
  else await page.keyboard.press('Escape');
  await panel.waitFor({state:'hidden'});
  await page.mouse.move(1,1);
}

async function run(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1366,height:768},reducedMotion:'no-preference'});
  page.setDefaultTimeout(5500);
  const state={modules:null,failConfig:false,noArt:false,blockedArt:0};
  const issues=[],seen=new Set(),positions=new Map();
  page.on('pageerror',err=>issues.push(err.message));
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.method()!=='GET'||url.origin!==base||url.pathname==='/api/track')return route.abort();
    if(url.pathname===atlas&&state.noArt){state.blockedArt++;return route.fulfill({status:404,body:''});}
    if(url.pathname==='/api/portal/home'){
      if(state.failConfig)return route.fulfill({status:503,json:{}});
      if(state.modules)return route.fulfill({json:{modules:state.modules,banners:[]}});
    }
    if(url.pathname==='/api/wow-token/cn'){
      const market=url.searchParams.get('market'),sourceAt=Date.now()-120000;
      const gold=market==='wow_mainline'?699900:market==='wow_classictrr'?15000:23000;
      const samples=Array.from({length:37},(_,i)=>({at:sourceAt-(36-i)*600000,gold:gold+i-36}));
      return route.fulfill({json:{market,gold,sourceAt,readAt:Date.now(),source:'official',samples}});
    }
    if(url.pathname==='/api/blue-news/latest')return route.fulfill({json:{items:[],total:0}});
    return route.continue();
  });
  try{
    await page.goto(base+'/#/home',{waitUntil:'domcontentloaded'});
    await page.locator('#homeModules').waitFor();
    const sprite=await page.evaluate(async path=>{
      const img=new Image();img.src=path;await img.decode();
      return [img.naturalWidth,img.naturalHeight];
    },atlas);
    assert.deepEqual(sprite,[1448,1086],'图集尺寸或分辨率变更，须复核定位');
    for(const layout of layouts){
      await page.setViewportSize({width:1366,height:768});
      const expected=await configure(page,state,layout);
      if(layout.real||layout.admin)await checkLinks(page,seen);
      for(const [width,height] of sizes){
        await page.setViewportSize({width,height});
        await layoutCheck(page,width,expected,issues,positions);
        if(layout.real)await checkTrend(page,width);
      }
      console.log(expected.join(' / '),sizes.length+' 档，原文、短文、四倍说明');
    }
    assert.deepEqual([...seen].sort(),all.filter(k=>k!=='token').sort());
    assert.deepEqual([...positions.keys()].sort(),all.slice().sort());
    assert.equal(new Set(positions.values()).size,all.length,'图集位置重复');

    // A fresh document must stay usable without the image or initial configuration.
    await page.setViewportSize({width:1366,height:768});
    state.modules=null;state.failConfig=true;state.noArt=true;
    await page.reload({waitUntil:'domcontentloaded'});
    const retry=page.getByRole('button',{name:'重新读取首页功能卡'});
    await retry.waitFor();
    assert(await page.locator('#homeModules').isHidden());
    state.failConfig=false;
    await retry.click();
    await page.locator('#homeModules').waitFor();
    for(const layout of layouts.slice(0,2)){
      const expected=await configure(page,state,layout);
      await layoutCheck(page,1366,expected,issues,positions);
      if(layout.real){
        await page.locator('#homeTokenMarket').selectOption('wow_classic');
        await page.locator('#homeTokenPrice').filter({hasText:'23,000'}).waitFor();
        await checkTrend(page,1366);
      }
    }
    assert(state.blockedArt>0,'未触发缺图降级');
    assert.deepEqual(issues,[]);
    console.log('通过，图集 '+sprite.join('×')+'，11 张独立背景，10 个链接悬停/按下/键盘焦点，10 档时光徽章浮层，503 重试与图片 404。');
  }catch(error){
    if(issues.length)console.error(issues.slice(0,20));
    throw error;
  }finally{await browser.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
