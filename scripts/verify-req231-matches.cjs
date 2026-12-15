'use strict';
// Checks the actual article images too. Use on a connected loopback preview.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const port=process.argv[2]||'55756';
assert(/^\d+$/.test(port)&&+port>0&&+port<=65535);
const origin='http://127.0.0.1:'+port;
const shop=origin+'/trading-post/';
const label=name=>name.replace(/^(套装|军械)：/,'');
const originalKey=i=>i.id||[i.shop||'常规',i.type,i.name].join('-');
async function main(){
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const errors=[];
  const p=await browser.newPage({viewport:{width:1366,height:890}});
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(origin))errors.push(r.url())});
  try{
    const index=await (await p.request.get(shop+'models.json')).json();
    assert.equal(index.clientRows.length,24);
    assert.equal(index.clientRows.filter(r=>r[3]!==r[4]).length,22);
    const wardrobe=await (await p.request.get(shop+'wardrobe/index.json')).json();
    const src=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../design-plans/req229-dressing-room/game.js'));
    const game=await import('data:text/javascript;base64,'+src.toString('base64'));
    game.setHandSources([],wardrobe.items);
    for(const gear of Object.values(wardrobe.items)){
      if(gear.base)continue;
      const slots={[gear.slot]:gear.id};
      assert.deepEqual(game.importGame(game.exportGame(slots).code),{slots,warnings:[]});
    }
    assert.equal(wardrobe.characters.length,52);
    for(const id of [190428,190857])assert(wardrobe.characters.every(c=>c.equipment[id]));
    const uses=new Map(index.toys);
    const list=[];
    const catalog=new Map();
    for(const key of ['2026-09','2026-02','archive-2024','archive-2025','archive-2026']){
      for(const d of [require('../design-plans/req231-trading-post/data/'+key+'.json')].flat()){
        catalog.set(d.month,d);
        for(const [i,r] of d.items.entries()){
          const match=index.matches.find(([m,j])=>m===d.month&&j===i);
          const id=r.id||match?.[2];
          const isMissing=match&&match[3]!==match[4]&&id!==190909;
          if(isMissing||uses.has(id)||[210883,238438,238947,271450,271594].includes(id)){
            list.push({m:d.month,r,id,isMissing,clientName:match?.[4]||r.name});
          }
        }
      }
    }
    assert.equal(list.length,53);
    assert.equal(list.filter(i=>i.isMissing).length,17);
    assert.equal(list.filter(i=>uses.has(i.id)).length,29);
    const drawn=new Set(),dims={};
    const open=async(m,key,title)=>{
      await p.goto(shop+'#shop/'+m+'/'+encodeURIComponent(key),{waitUntil:'domcontentloaded'});
      await p.waitForFunction(([name,month])=>{
        const d=document.querySelector('#detail:not([hidden])');
        return d?.querySelector('h1')?.textContent===name&&d.querySelector('small').textContent.startsWith(month);
      },[title,m.slice(0,4)+' 年 '+Number(m.slice(5))+' 月']);
    };
    for(const {m,r,id,isMissing,clientName} of list){
      await open(m,originalKey(r),label(clientName));
      const dim=await p.locator('#flat .photo').evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]});
      dims[dim.join('x')]=(dims[dim.join('x')]||0)+1;
      if(!isMissing)assert(dim[0]>=1280&&dim[1]>=720,id+' '+dim);
      assert.equal(await p.innerText('#detail .value .price'),String(r.price));
      if(uses.has(id)){
        const use=p.locator('.toy-use');
        assert.equal(await use.textContent(),'使用：'+uses.get(id));
        assert.equal(await use.evaluate(e=>getComputedStyle(e).color),'rgb(0, 255, 0)');
      }
      if(isMissing){
        assert.equal(await p.locator('#tryOn').count(),1);
        assert((await p.innerText('.facts')).includes('原资料名称为「'+r.name+'」'));
      }
      if(!drawn.has(id)){
        await p.click('#flat .full');
        await p.waitForSelector('#photoViewer[open]');
        await p.keyboard.press('Escape');
        if(id===206268){
          await p.click('.toy-demo summary');
          await p.locator('.toy-demo video').evaluate(v=>v.play());
          await p.waitForFunction(()=>document.querySelector('.toy-demo video').currentTime>.1);
        }
        if(await p.locator('#openModel').count()){
          await p.click('#openModel');
          await p.waitForSelector('#model canvas');
          await p.waitForFunction(()=>document.querySelector('#openModel').getAttribute('aria-pressed')==='true');
          await p.click('#modelTools [data-restore]');
          await p.click('#openModel');
          drawn.add(id);
        }
      }
    }
    console.log('Original links and pictures',list.length,dims,'3D previews',drawn.size);
    assert.equal(drawn.size,25);
    for(const [m,i,id,original,name,type] of index.clientRows){
      const d=catalog.get(m);
      const row=i<0?d.rewards[-1-i]:d.items[i];
      assert.equal(row.name,original);
      await open(m,originalKey(row),label(name));
      assert((await p.textContent('.sources')).includes('物品编号 '+id));
      if(type)assert((await p.innerText('#detail .facts small')).endsWith(type));
      if(name!==original)assert((await p.innerText('.facts')).includes('原资料名称为「'+original+'」'));
      if(i<0)continue;
      await p.goto(shop+'#shop/'+m);
      await p.waitForSelector('#items .good');
      for(const query of new Set([original,name,String(id)])){
        await p.fill('#search',query);
        const card=p.locator('#items .good[href="#shop/'+m+'/'+id+'"]');
        assert.equal(await card.locator('.name strong').innerText(),label(name),m+' '+query);
        assert.equal(await card.locator('.price').innerText(),String(row.price));
      }
    }
    console.log('24 client rows, old links, original/client name and ID search OK');
    await p.goto(shop+'#shop/2026-09');
    await p.waitForSelector('#items .good');
    for(const q of ['君主战袍','王室战争披风','190428']){
      await p.fill('#search',q);
      assert.equal(await p.locator('#items .good').count(),1);
      assert.equal(await p.locator('#items .good').getAttribute('href'),'#shop/2026-09/190428');
    }
    await p.click('#items .good');
    await p.click('#tryOn');
    const canvas='#wardrobe[open][data-state="ready"] .wr-model canvas';
    await p.waitForSelector(canvas);
    await p.selectOption('#wr-race','10');
    await p.click('#wardrobe [data-sex="1"]');
    await p.waitForFunction(sel=>{
      const c=document.querySelector(sel);
      return c?.dataset.character==='10-1'&&c.dataset.equipment.split(',').includes('190428');
    },canvas);
    await p.click('#wardrobe [data-exit]');
    console.log('Name lookup and cape fitting OK');
    await p.goto(origin+'/season/');
    await p.waitForSelector('#homeTradingPost .tp-shelf');
    const widths=[1366,1092,901,809,800,799,621,590,589,390,320];
    for(const width of widths){
      await p.setViewportSize({width,height:844});
      await p.evaluate(async()=>{
        const grid=document.querySelector('#sheet');
        const dates=grid.querySelectorAll('.version button');
        if(dates.length!==16||grid.scrollWidth>grid.clientWidth+1)throw Error('date grid '+innerWidth);
        for(const b of dates){
          b.click();
          if(b.getAttribute('aria-pressed')!=='true'||document.querySelector('#choose').value!==b.dataset.month)throw Error('date button');
        }
        const row=document.querySelector('#homeTradingPost');
        const shelf=row.querySelector('.tp-shelf');
        const top=shelf.getBoundingClientRect().top;
        const modes=document.querySelectorAll('#styles button');
        if(modes.length!==4)throw Error('missing variants');
        document.querySelector('#guides').click();
        for(const [i,b] of [...modes].entries()){
          const before=document.querySelector('#choose').value;
          b.click();
          const sel=document.querySelector('#choose');
          if(sel.value!==before||!row.querySelector('.stamp.s'+i))throw Error('same month comparison');
          for(let m=1;m<=12;m++){
            sel.value=String(m);sel.dispatchEvent(new Event('change'));
            const stamp=document.querySelector('.tp-month .stamp');
            const title=document.querySelector('#homeTradingPost h2');
            const season=m>=3&&m<=5?'spring':m>=6&&m<=8?'summer':m>=9&&m<=11?'autumn':'winter';
            if(!stamp.classList.contains(season)||stamp.innerText!=='2026 年 '+m+' 月'||getComputedStyle(title).fontSize!==getComputedStyle(stamp).fontSize)throw Error(stamp.outerHTML.slice(0,130));
            const h=title.getBoundingClientRect(), d=stamp.getBoundingClientRect();
            if(Math.abs(h.top-d.top)>.5||Math.abs(h.bottom-d.bottom)>.5||
                Math.abs(top-shelf.getBoundingClientRect().top)>.5||top-h.bottom<10)
              throw Error('title or shelf moved '+innerWidth+' '+stamp.className+' '+m);
            for(const el of stamp.querySelectorAll('svg')){
              const box=el.getBoundingClientRect();
              if(box.height&&(box.top<h.top-.5||box.bottom>h.bottom+.5))throw Error('decoration outside title '+el.getAttribute('class'));
            }
            if(row.scrollWidth>row.clientWidth+1||document.documentElement.scrollWidth>innerWidth)throw Error('overflow '+innerWidth+' '+stamp.className+' '+m);
          }
        }
      });
    }
    assert.deepEqual(errors,[]);
    console.log('4 date variants × 12 months ×',widths.length,'viewports aligned');
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
