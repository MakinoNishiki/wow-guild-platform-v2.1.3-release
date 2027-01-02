'use strict';
// 隔离 Chrome 读取本地仓库的完整首页。包含新标签页在内的请求都由测试接管。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
module.exports = async function navigationClicks(browser) {
  const origin='http://127.0.0.1:56255';
  const context=await browser.newContext({locale:'zh-CN',timezoneId:'Asia/Shanghai',viewport:{width:1366,height:900},serviceWorkers:'block'});
  try {
    const page=await context.newPage(), seen=[], errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(6000);
    await context.route('**/*',async route=>{
      const {origin:host,pathname}=new URL(route.request().url());
      if(host!==origin)return route.abort();
      if(pathname==='/api/track')errors.push('本机不应向统计接口发请求');
      if(pathname.startsWith('/api/'))return route.fulfill({json:{}});
      const file=path.resolve(root,pathname.slice(1)||'index.html');
      if(file.startsWith(root+path.sep) && /\.(html|js|css|svg|png|ico)$/.test(file) && fs.existsSync(file))return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    });
    await page.exposeFunction('__wbTrackTestSink',r=>seen.push(r));

    await page.goto(origin+'/#/home');
    await page.waitForSelector('#page-home.active');
    await page.click('[data-ia-tab="team"]');
    await page.waitForSelector('#page-team-guide.active');
    await page.click('[data-ia-tab="home"]');
    await page.waitForSelector('#page-home.active');
    await page.evaluate(()=>{
      CloudSync.getCachedUser=()=>({id:'isolated-user',user_metadata:{}});
      CloudSync.getCurrentGuild=CloudSync.getCurrentMembership=()=>null;
    });
    await page.click('[data-ia-tab="personal"]');
    await page.click('[data-ia-key="characters"]');
    await page.click('[data-ia-key="personal"]');
    await page.click('[data-ia-tab="house"]');
    await page.click('[data-ia-key="decor-plan"]');
    await page.waitForSelector('#page-decor-plan.active');
    await page.evaluate(()=>WBTrack.event('tab_click',{level:2,key:'home'}));
    await page.evaluate(()=>WBTrack.event('tab_click',{level:1,key:'analytics'}));
    assert.deepEqual(errors,[]);
    const rows=seen.filter(r=>r.event==='tab_click');
    assert.deepEqual(rows.map(({page,props})=>[page,props.level,props.key]),[
      ['index:home',1,'team'],['index:team-guide',1,'home'],
      ['index:home',1,'personal'],['index:personal',2,'characters'],
      ['index:characters',2,'personal'],['index:personal',1,'house'],
      ['index:decor',2,'decor-plan']
    ]);
    return rows;
  }finally{await context.close()}
};
