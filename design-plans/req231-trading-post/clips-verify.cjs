// Start preview.cjs first. All pages use isolated profiles, no account or clipboard.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base='http://127.0.0.1:'+(Number(process.argv[2])||55741)+'/';
const hands=base+'#shop/2026-12?hands';
const card=id=>'#items a[href$="/'+id+'"]';
const video=id=>card(id)+' video';
const still=id=>card(id)+' .photo';
async function main() {
  const browser=await chromium.launch({channel:'chrome'});
  const errors=[];
  async function open(width=1366,height=768,mode='normal') {
    const p=await browser.newPage({viewport:{width,height},hasTouch:width<500,
      reducedMotion:mode==='reduce'?'reduce':'no-preference',timezoneId:'Asia/Shanghai'});
    const requested=[];
    p.setDefaultTimeout(8000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('popup',()=>errors.push('不应打开新标签页'));
    await p.addInitScript(save=>{
      Object.defineProperty(navigator,'clipboard',{value:{}});
      if(save)Object.defineProperty(navigator,'connection',{value:{saveData:true}});
    },mode==='saveData');
    await p.route('**/*',r=>{
      const req=r.request(),url=req.url();
      if(req.method()!=='GET'||url.endsWith('.glb'))errors.push(req.method()+' '+url);
      if(!url.startsWith(base))return r.abort();
      if(url.endsWith('.mp4'))requested.push(url);
      if(mode==='error'&&/248812\.mp4|248733(-lit\.jpg|\.mp4)$/.test(url))return r.abort();
      return r.continue();
    });
    await p.goto(hands);
    await p.waitForSelector('#catalog:not([hidden]) .good');
    assert.equal(await p.locator('#items .good').count(),13);
    assert.equal(await p.locator('#items .art video').count(),13);
    assert.equal(await p.locator('#items .art .photo.lit').count(),13);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    return {p,requested};
  }
  async function center(p,id) {
    await p.locator(card(id)).evaluate(a=>a.scrollIntoView({block:'center'}));
  }
  async function playing(p,id) {
    await p.waitForFunction(sel=>{
      const v=document.querySelector(sel);
      return v?.classList.contains('playing')&&!v.paused&&v.currentTime>.06&&getComputedStyle(v).opacity==='1';
    },video(id));
    assert(await p.locator(video(id)).evaluate(v=>v.muted&&v.loop&&v.playsInline&&v.videoWidth>0));
    assert(await p.locator('#items video').evaluateAll(vs=>vs.filter(v=>!v.paused).length<=4));
  }
  const stopped=p=>p.waitForFunction(()=>[...document.querySelectorAll('#items video')].every(v=>v.paused&&!v.classList.contains('playing')));
  const poster=(p,id,suffix='-lit.jpg')=>p.waitForFunction(([sel,path])=>{
    const img=document.querySelector(sel);return img?.naturalWidth>0&&img.currentSrc.endsWith(path);
  },[still(id),'/models/'+id+suffix]);
  try {
    const {p,requested}=await open();
    const ids=await p.locator('#items .art video').evaluateAll(vs=>vs.map(v=>Number(v.dataset.clip)));
    assert.equal(new Set(ids).size,13);
    assert(await p.isChecked('#motion'));
    for(const id of ids){
      await center(p,id);
      await p.locator(card(id)).hover();
      await playing(p,id);
      if(id===ids[0])assert(!requested.some(r=>r.endsWith('/'+ids.at(-1)+'.mp4')),'不应预载末行');
      if([248812,248733,248912,248827].includes(id)){
        const art=p.locator(card(id)+' .art'),start=await art.screenshot();
        const t=await p.locator(video(id)).evaluate(v=>v.currentTime);
        await p.waitForFunction(([s,t])=>Math.abs(document.querySelector(s).currentTime-t)>.22,[video(id),t]);
        assert(!start.equals(await art.screenshot()),'预览画面应发生变化 '+id);
      }
    }
    assert(await p.locator(video(ids[0])).evaluate(v=>v.paused));
    const top=await p.evaluate(()=>scrollY);
    await p.locator(card(ids.at(-1))+' .art').click();
    await p.waitForSelector('#detail:not([hidden]) #openModel');
    await stopped(p);
    assert.equal(await p.locator('#items video[src]').count(),0);
    await p.click('#back');
    await p.waitForSelector('#catalog:not([hidden])');
    assert.equal(await p.inputValue('#category'),'武器与副手');
    assert(Math.abs(top-await p.evaluate(()=>scrollY))<3);
    // A pointer click on Back leaves the cursor over a different card.
    // Move it back to the last item before asserting the playback priority.
    await p.hover(card(ids.at(-1)));
    await playing(p,ids.at(-1));
    await p.uncheck('#motion');await stopped(p);
    const prior=requested.length;
    await p.reload();await p.waitForSelector('#items .art video');
    assert(!await p.isChecked('#motion'));
    await center(p,248812);await poster(p,248812);await stopped(p);
    assert.equal(requested.length,prior);
    await p.check('#motion');
    await p.selectOption('#sort','asc');
    assert.equal(await p.locator('#items video').count(),0);
    assert.equal(await p.locator('#items .thumb .lit').count(),13);
    await p.close();
    console.log('13 款静音预览、首屏按需读取、最多四卡同播、四件指定商品画面变化、离屏暂停、打开详情与返回、关闭后刷新和紧凑列表通过');
    for(const mode of ['reduce','saveData']) {
      const {p,requested}=await open(390,844,mode);
      assert(!await p.isChecked('#motion'));
      await center(p,248733);await poster(p,248733);await stopped(p);
      assert.equal(requested.length,0);
      await p.check('#motion');await center(p,248733);await playing(p,248733);
      await p.tap(card(248733)+' .art');await p.waitForSelector('#detail:not([hidden]) #openModel');
      assert(p.url().endsWith('/248733'));
      await p.waitForSelector('#flat img[src="/models/248733-lit.jpg"]');
      await stopped(p);await p.close();
    }
    console.log('390×844 减少动态与省流默认不请求视频、手动开启、触屏进入对应商品通过');
    const {p:q}=await open(1366,768,'error');
    for(const id of [248812,248733]){
      await center(q,id);await q.hover(card(id));
      await q.waitForFunction(s=>!!document.querySelector(s)?.error,video(id));
      await poster(q,id,id===248733?'.jpg':'-lit.jpg');
      assert(await q.locator(video(id)).evaluate(v=>getComputedStyle(v).opacity==='0'));
    }
    await q.click(card(248733)+' .art');await q.waitForSelector('#detail:not([hidden]) #openModel');
    await q.waitForSelector('#flat img[src="/models/248733.jpg"]');
    assert.deepEqual(errors,[]);
    console.log('视频失败保留首帧、首帧失败回退原模型图、回退后点击通过，无列表模型请求、业务写请求或脚本异常');
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
