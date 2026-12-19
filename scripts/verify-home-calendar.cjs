// REQ-233. Run with the loopback-only scripts/preview-req231.cjs server and checked media.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const site='http://127.0.0.1:'+Number(process.argv[2]||55757);
async function verify(browser){
  const errors=[];
  async function open(width,height,url,init){
    const p=await browser.newPage({viewport:{width,height},timezoneId:'America/New_York',hasTouch:width<500});
    p.setDefaultTimeout(5000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>new URL(r.request().url()).origin===site?r.continue():r.abort());
    if(init)await init(p);
    await p.goto(site+url,{waitUntil:'domcontentloaded'});
    await p.locator('#calendarToggle').waitFor();
    return p;
  }
  const p=await open(1440,900,'/#/home',p=>p.clock.setFixedTime(new Date('2026-12-16T08:00:00+08:00')));
  assert.equal(await p.locator('#feastReview,#feastSet,.hc-review,[src*="/festivals/"],[href*="/festivals/"]').count(),0);
  const panel=p.locator('#calendarPanel'),button=p.locator('#calendarToggle');
  const theme=()=>p.locator('.home-hero').getAttribute('data-feast');
  const label=p.locator('#calendarFeast');
  const tagged=panel.locator('.hc-theme-label');
  const assertTheme=async name=>{
    if(!name){
      assert(await label.isHidden());
      assert.equal(await tagged.count(),0);
      assert.equal(await button.innerText(),'活动日历');
      return;
    }
    assert.equal(await label.innerText(),'游戏内节日 · '+name);
    assert.equal(await tagged.count(),1);
    assert.equal(await panel.locator('li').first().locator('strong').textContent(),name+'首页主题');
    assert.equal(await panel.locator('li').first().locator('small').innerText(),'进行中');
  };
  const tick=async t=>{
    await p.clock.setFixedTime(new Date(t+'+08:00'));
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  };
  assert.equal(await theme(),'winter');
  await p.locator('.hc-curtain').evaluateAll(async imgs=>{
    if(imgs.length!==1 || !imgs[0].src.startsWith('data:image/svg+xml') || !imgs[0].matches('.hc-left.hc-brand.hc-long'))throw Error('Expected a single long left banner');
    await Promise.all(imgs.map(i=>i.decode()));
  });
  async function checkSignature(tab,width){
    await tab.setViewportSize({width,height:900});
    const fits=await tab.locator('.home-hero').evaluate(hero=>{
      const mark=hero.querySelector('.home-signature');
      const wb=mark.getBoundingClientRect(),area=hero.getBoundingClientRect();
      const flags=[...hero.querySelectorAll('.hc-curtain')].filter(i=>i.getBoundingClientRect().width);
      if(flags.length!==1 || !flags[0].classList.contains('hc-left') || flags[0].getBoundingClientRect().right>=area.x+area.width/2)return false;
      if(!mark.querySelector('use').getBBox().width || !wb.width || !wb.height || wb.right>area.right || wb.left<area.x+area.width/2 || wb.bottom>area.bottom)return false;
      const style=getComputedStyle(mark);
      if(innerWidth>=769){
        const frame=getComputedStyle(hero,'::after');
        const rightGap=area.right-parseFloat(frame.right)-wb.right;
        const bottomGap=area.bottom-parseFloat(frame.bottom)-wb.bottom;
        if(Math.abs(rightGap-14)>1 || Math.abs(bottomGap-14)>1 || !style.filter.includes('drop-shadow'))return false;
        if(wb.width!==80 || wb.height!==70 || style.opacity!=='0.5')return false;
      }else if(Math.abs(wb.top-area.top-19)>1 || style.filter!=='none')return false;
      const free=x=>x.bottom<=wb.top || x.top>=wb.bottom || x.left>=wb.right || x.right<=wb.left;
      return free(hero.querySelector('#calendarToggle').getBoundingClientRect()) &&
        [...hero.querySelectorAll('.home-kicker,.home-hero-title,.home-hero-sub p')].every(el=>{
          const range=document.createRange();range.selectNodeContents(el);
          return [...range.getClientRects()].every(free);
        });
    });
    assert(fits,'single flag and visible WB clear of text and calendar at '+width);
  }
  await p.waitForFunction(()=>document.querySelector('.home-hero .home-signature use').getBBox().width>0);
  for(const width of [320,390,740,768,769,800,801,821,1024,1160,1161,1440])await checkSignature(p,width);
  await button.hover();
  await panel.waitFor();
  await panel.locator('strong').first().hover();
  await p.waitForTimeout(300);
  assert(await panel.isVisible());
  await assertTheme('冬幕节');
  assert.match(await panel.locator('li').first().innerText(),/12月15日 10:00 – 1月2日 10:00/);
  assert.equal(await panel.locator('li').count(),11);
  assert.match(await panel.innerText(),/二十二周年/);
  assert.equal(await panel.locator('.hc-live').count(),3);
  assert.match(await panel.innerText(),/时空漫游 · 暗影国度/);
  assert.match(await panel.innerText(),/12月6日 00:00 – 12月13日 00:00/);
  // BUG-157: measure from the text to the track, not to the outer panel.
  async function statusColumn(sheet) {
    const layout=await sheet.locator('.hc-events').evaluate(list=>{
      const edge=list.getBoundingClientRect().left+list.clientWidth;
      const status=[...list.querySelectorAll('li small')].map(s=>s.getBoundingClientRect());
      return {
        gap:Math.min(...status.map(box=>edge-box.right)),
        right:status[0].right,
        aligned:status.every(box=>Math.abs(box.right-status[0].right)<1 && box.height<24),
        overflow:list.scrollWidth>list.clientWidth
      };
    });
    assert(layout.aligned && !layout.overflow && layout.gap>=10,JSON.stringify(layout));
    return layout.right;
  }
  const decemberRight=await statusColumn(panel);
  const list=panel.locator('.hc-events');
  await list.evaluate(el=>el.style.scrollbarWidth='none');
  const overlayRight=await statusColumn(panel);
  await list.evaluate(el=>el.style.removeProperty('scrollbar-width'));
  assert(Math.abs(overlayRight-decemberRight)<2,'status shifted without a scrollbar track');
  await p.mouse.move(6,6);
  await panel.waitFor({state:'hidden'});
  await button.focus();await p.keyboard.press('Enter');
  await panel.waitFor();
  for(const year of ['2026','2027']){
    await panel.locator('select').selectOption(year);
    for(let i=1;i<=12;i++){
      const month=String(i).padStart(2,'0');
      await panel.locator('[data-month="'+month+'"]').click();
      const right=await statusColumn(panel);
      assert(Math.abs(right-decemberRight)<1,'status moved in '+year+'-'+month);
      assert.equal(await panel.locator('[aria-pressed=true]').getAttribute('data-month'),month);
      assert.equal(await panel.locator('li').filter({hasText:'暗月马戏团'}).count(),1);
      await panel.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
      assert.equal(await panel.locator('li .hc-mark').count(),0);
    }
  }
  assert.match(await panel.innerText(),/时空漫游已收录至 2027/);
  await panel.locator('[data-today]').click();
  assert.equal(await panel.locator('select').inputValue(),'2026');
  await tick('2027-01-01T13:00:00');
  assert.equal(await panel.locator('select').inputValue(),'2027');
  assert.equal(await panel.locator('[aria-pressed=true]').getAttribute('data-month'),'01');
  assert.equal(await theme(),'winter');
  await tick('2027-01-02T10:00:00');
  assert.equal(await theme(),null);
  assert.equal(await p.locator('.hc-curtain').count(),0);
  await assertTheme(null);
  await tick('2026-02-16T10:00:00');
  await assertTheme('春节');
  assert.match(await panel.innerText(),/情人节/);
  await panel.locator('[data-month="11"]').click();
  assert.equal(await tagged.count(),0);
  assert.equal(await label.innerText(),'游戏内节日 · 春节');
  await panel.locator('[data-today]').click();
  await assertTheme('春节');
  await p.keyboard.press('Escape');
  assert(await panel.isHidden());
  assert(await button.evaluate(b=>document.activeElement===b));
  for(const [date,expect] of [['02-10','love'],['02-16','lunar'],['02-23','lunar'],['03-02',null],['04-06','spring'],['04-13',null],['04-27','children'],['06-21','fire'],['09-21','brew'],['10-20','hallow']]){
    await tick('2026-'+date+'T10:00:00');
    assert.equal(await theme(),expect,date);
  }
  const geometry=await p.evaluate(()=>{
    document.getElementById('portalAdminEntry').hidden=false;
    return ['[data-ia-tab="changelog"]','#portalAdminEntry','#feedbackBtn'].map(selector=>{
      const e=document.querySelector(selector),b=e.getBoundingClientRect(),css=getComputedStyle(e);
      return [css.fontSize,css.lineHeight,b.y+b.height/2];
    });
  });
  assert(geometry.every(([size,line,center])=>size==='13px'&&line===geometry[0][1]&&Math.abs(center-geometry[0][2])<=1),JSON.stringify(geometry));
  await p.locator('#feedbackBtn').click();
  await p.locator('#feedbackCard').waitFor();

  const clock=await open(1366,820,'/#/home',async tab=>{
    await tab.clock.install({time:new Date('2026-04-13T09:58:00+08:00')});
    await tab.clock.pauseAt(new Date('2026-04-13T09:59:58+08:00'));
  });
  assert.equal(await clock.locator('.home-hero').getAttribute('data-feast'),'spring');
  await clock.clock.fastForward(2100);
  assert.equal(await clock.locator('.home-hero').getAttribute('data-feast'),null);
  assert.equal(await clock.locator('.hc-curtain').count(),0);
  assert(await clock.locator('#calendarFeast').isHidden());
  await clock.close();

  const a=await open(1366,820,'/index.html?festivals=brand&compare=1#/home');
  const tile=a.locator('#feastSet button');
  assert.equal(await tile.count(),8);
  await tile.filter({hasText:'万圣节'}).click();
  assert.equal(await a.locator('.home-hero').getAttribute('data-feast'),'hallow');
  const select=a.locator('#feastReview select');
  for(const value of await select.locator('option').evaluateAll(xs=>xs.map(o=>o.value))){
    await select.selectOption(value);
    for(const mode of ['original','brand','long','plain']){
      await a.locator('[data-mode="'+mode+'"]').click();
      const pics=a.locator('.hc-review');
      assert.equal(await pics.count(),mode==='plain'?0:1);
      await pics.evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
      assert.equal(await a.locator('.home-hero').getAttribute('data-feast'),mode==='plain'?null:value);
    }
  }
  await a.locator('[data-mode="long"]').click();
  const starts=await p.evaluate(()=>Object.fromEntries(window.WBHolidayDates.events
    .filter(row=>row[5] && row[0].startsWith('2026-')).map(row=>[row[5],row[0]+':00:00'])));
  assert.equal(Object.keys(starts).length,8);
  for(const width of [1440,1161,1160,1024,821,801,800,769,768,740,390,320]){
    await checkSignature(a,width);
    await checkSignature(p,width);
    await a.locator('#feastCompare').click();
    const tiles=await tile.evaluateAll(async nodes=>{
      const imgs=nodes.flatMap(n=>[...n.querySelectorAll('img')]);
      await Promise.all(imgs.map(i=>i.decode()));
      return nodes.every(n=>n.scrollWidth<=n.clientWidth+1 && n.getBoundingClientRect().right<=innerWidth);
    });
    assert(tiles,'gallery fits at '+width);
    await a.locator('#feastCompare').click();
    for(const value of await select.locator('option').evaluateAll(xs=>xs.map(o=>o.value))){
      await select.selectOption(value);
      await tick(starts[value]);
      assert.equal(await theme(),value);
      const inspect=tab=>tab.locator('.hc-long:visible').evaluate(async img=>{
        await img.decode();
        const hero=img.closest('.home-hero'), area=hero.getBoundingClientRect(), f=img.getBoundingClientRect();
        const svg=new DOMParser().parseFromString(decodeURIComponent(img.src.split(',')[1]),'image/svg+xml').documentElement;
        const units=Number(svg.getAttribute('viewBox').split(' ')[3]);
        if(Math.abs(f.height- f.width*units/128)>.5 || img.dataset.holiday!==hero.dataset.feast)return false;
        if(innerWidth>=769){
          const range=document.createRange();
          range.selectNodeContents(hero.querySelector('.home-hero-sub p:last-child'));
          const line=Array.from(range.getClientRects()).at(-1);
          const tip=f.bottom-4*f.width/128;
          if(f.width!==94 || Math.abs(f.left-area.left+2)>1 || Math.abs(f.top-area.top+4)>1 ||
            Math.abs(area.height-f.height-34)>1 || Math.abs(line.bottom-tip)>2)return false;
        }else if(f.width!==46 || units!==208)return false;
        const style=getComputedStyle(img);
        if(style.filter.split('drop-shadow').length!==3)return false;
        const clear=[...hero.querySelectorAll('.home-kicker,.home-hero-title,.home-hero-sub p,#calendarToggle,.home-signature')].every(el=>{
          const r=el.getBoundingClientRect();
          return f.right<=r.left || f.bottom<=r.top || f.top>=r.bottom;
        });
        return clear && {src:img.src,layout:[f.left-area.left,f.top-area.top,f.width,f.height,style.filter,style.clipPath]};
      });
      const [actual,preview]=await Promise.all([inspect(p),inspect(a)]);
      assert(actual && preview,'long banner at '+width+' for '+value+' on '+(!actual?'home':'preview'));
      assert(actual.src===preview.src,'different art at '+width+' for '+value);
      assert.deepEqual(actual.layout,preview.layout,'different layout at '+width+' for '+value);
      if(width===801){
        const hero=await a.locator('.home-hero').boundingBox();
        // Capture the viewport before cropping: Chrome can re-dither a clipped gradient.
        const withShadow=await a.screenshot();
        const noShadow=await a.addStyleTag({content:'#page-home .hc-long {filter:none!important}'});
        const withoutShadow=await a.screenshot();
        await noShadow.evaluate(el=>el.remove());
        const changes=await a.evaluate(async ({hero,shots})=>{
          const canvas=document.createElement('canvas');
          canvas.width=hero.width;canvas.height=hero.height;
          const ctx=canvas.getContext('2d',{willReadFrequently:true});
          const pixels=[];
          for(const shot of shots){
            const img=new Image();
            img.src='data:image/png;base64,'+shot;await img.decode();
            ctx.drawImage(img,-hero.x,-hero.y);
            pixels.push(new Uint32Array(ctx.getImageData(0,0,canvas.width,canvas.height).data.buffer));
          }
          const changed={flag:0,copy:0};
          pixels[0].forEach((px,i)=>{
            if(px!==pixels[1][i])changed[i%canvas.width<96?'flag':'copy']++;
          });
          return changed;
        },{hero,shots:[withShadow,withoutShadow].map(b=>b.toString('base64'))});
        assert(changes.flag>0 && changes.copy===0,'shadow pixels for '+value+': '+JSON.stringify(changes));
      }
    }
  }
  await p.close();
  await a.locator('[data-mode="brand"]').click();
  await select.selectOption('fire');
  for(const width of [1440,1161,1160,1024,821,801,800,769,768,740,390,320]){
    await checkSignature(a,width);
    const fits=await a.locator('.hc-review').evaluateAll(imgs=>imgs.every(el=>{
      const rect=el.getBoundingClientRect();
      const text=document.querySelector('.home-kicker').getBoundingClientRect();
      return rect.x>=0 && rect.right<=innerWidth && (rect.right<=text.x||rect.left>=text.right||rect.bottom<=text.top);
    }));
    assert(fits,'Overlap at '+width);
    const link=a.locator('#calendarToggle');
    assert.equal(await link.locator('#calendarFeast').innerText(),'游戏内节日 · 仲夏火焰节');
    assert(await link.evaluate(b=>{
      const r=b.getBoundingClientRect();
      return [...document.querySelectorAll('.hc-review,.home-kicker')].every(el=>{
        const range=document.createRange();
        range.selectNodeContents(el);
        const x=el.tagName==='IMG'?el.getBoundingClientRect():range.getBoundingClientRect();
        return x.bottom<=r.top||x.top>=r.bottom||x.left>=r.right||x.right<=r.left;
      });
    }),'calendar with long title at '+width);
  }
  await a.close();
  for(const width of [390,320]){
    const phone=await open(width,700,'/#/home');
    const sheet=phone.locator('#calendarPanel');
    await phone.locator('#calendarToggle').tap();await sheet.waitFor();
    await statusColumn(sheet);
    await sheet.locator('[data-month="02"]').tap();
    await statusColumn(sheet);
    assert(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=window.innerWidth && el.getBoundingClientRect().bottom<=window.innerHeight-82));
    await sheet.locator('button[data-hide]').tap();assert(await sheet.isHidden());
    await phone.close();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS | 24 months, keyboard/hover/touch, dates and exact scheduled expiry, eight comparisons, 8 x 12 matching home and preview flag layouts and SVGs, 8 shadow on/off text comparisons, left flag + WB in 12 widths, desktop shadow and frame offsets, feedback',geometry);
}
(async()=>{const browser=await chromium.launch({channel:'chrome',ignoreDefaultArgs:['--hide-scrollbars']});try{await verify(browser)}finally{await browser.close()}})()
  .catch(e=>{console.error(e);process.exitCode=1;});
