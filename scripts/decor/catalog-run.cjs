'use strict';
// REQ-240. Six-hour local job. Public GET requests, local CN client files,
// atomic private output and an explicit hand-off for release. No DB writes.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {buildRows,compare,plain,groups}=require('./catalog-reconcile.cjs');
const {capture,fingerprint,hash}=require('./catalog-client.cjs');
const {makeSql,validateMedia,columns}=require('./catalog-batch.cjs');
const {isDeepStrictEqual}=require('node:util');

const output=path.join(process.env.LOCALAPPDATA||'','WoWButler/diagnostics/decor-sync');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
function save(file,value){
  const tmp=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,typeof value==='string'?value:JSON.stringify(value),{flag:'wx'});
  fs.renameSync(tmp,file);
}
function gameOpen(){
  const list=execFileSync(path.join(process.env.SystemRoot,'System32/tasklist.exe'),
    ['/FI','IMAGENAME eq Wow*','/FO','CSV','/NH'],{windowsHide:true,timeout:15000,encoding:'utf8'});
  return /^"Wow[^"]*\.exe"/im.test(list);
}
function get(url) {
  assert(/^https:\/\/wow\.blizzard\.cn\/news\/(?:[\d/]*(?:index(?:_\d+)?|\d+_\d+)\.html)?$/.test(url));
  return execFileSync(path.join(process.env.SystemRoot,'System32/curl.exe'),['-q','-fsS','--max-time','15','--retry','1',url],
    {windowsHide:true,maxBuffer:4*1024*1024,timeout:40000,encoding:'utf8'});
}
function announcements(dir){
  const articles={};
  for(const n of new Set(groups.map(x=>x.news))){
    const html=get('https://wow.blizzard.cn/news/'+n+'/index.html');
    assert(html.length>5000);
    articles[n]=html;
    save(path.join(dir,n+'.html'),html);
  }
  // Never fetch a URL from page text outside the official CN news paths.
  const found=new Map();
  for(const suffix of ['','index_2.html']){
    const listing=get('https://wow.blizzard.cn/news/'+suffix);
    for(const m of listing.matchAll(/<a\b[^>]*href="(https:\/\/wow\.blizzard\.cn\/news\/[\d/]+(?:index|\d+_\d+)\.html)"[^>]*>([\s\S]*?)<\/a>/g)){
      const name=m[2].match(/class="list-title">([\s\S]*?)<\/div>/)?.[1];
      if(!name) continue;
      const title=plain(name);
      const id=m[1].match(/\/(\d+)\/index\.html$/)?.[1];
      if(Object.hasOwn(articles,id))continue;
      found.set(m[1],{url:m[1],title,stamp:m[2].match(/data-time="([\d-]+)"/)?.[1]});
    }
  }
  assert(found.size,'CN listing format changed');
  const state=path.join(dir,'mentions.json');
  const seen=fs.existsSync(state)?read(state):{};
  const mentions=[],errors=[];
  for(const page of found.values()){
    const {url}=page;
    try{
      if(!seen[url]||seen[url].stamp!==page.stamp||/在线修正|住宅|家具|家宅|装饰/.test(page.title)){
        const html=get(url);
        const body=plain(html.slice(html.indexOf('<body')));
        if(body.length<100)throw Error('No content');
        seen[url]={stamp:page.stamp,body:/家宅|房屋|住宅|家具|装饰品|装饰物/.test(body)?body:''};
      }
      if(seen[url].body)mentions.push({...page,body:seen[url].body});
    }catch{errors.push(url)}
  }
  save(state,Object.fromEntries([...found.keys()].filter(k=>seen[k]).map(k=>[k,seen[k]])));
  return {articles,mentions,errors,checked:found.size};
}

async function liveCatalog() {
  const {chromium}=require('playwright');
  const browser=await chromium.launch({channel:'chrome'});
  const origin='https://wow.ddctl.com';
  try {
    const ctx=await browser.newContext({serviceWorkers:'block'});
    const page=await ctx.newPage();
    const pages=new Map(), managed=[];
    const extra='run_id,client_version,asset_id,first_acquisition_bonus,model_scene_id';
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.pathname==='/api/track')return route.fulfill({status:204});
      if(!['GET','OPTIONS'].includes(req.method())||['image','media','font'].includes(req.resourceType()))
        return route.abort();
      if(url.pathname==='/rest/v1/decor_catalog'&&req.method()==='GET'){
        const sel=url.searchParams.get('select');
        if(sel&&sel.includes('record_id')&&url.searchParams.get('order')==='record_id.asc'){
          url.searchParams.set('select',sel+','+extra);
          const response=await route.fetch({url:url.href,maxRedirects:0});
          if(response.ok())pages.set(Number(url.searchParams.get('offset')),await response.json());
          return route.fulfill({response});
        }
      }
      if(url.origin===origin&&url.pathname==='/api/resources/catalog'){
        const response=await route.fetch({maxRedirects:0});
        const catalog=await response.json();
        if(catalog.managed)managed.push(...catalog.entries.filter(x=>x.kind==='decor').map(x=>x.data));
        return route.fulfill({response});
      }
      return route.continue();
    });
    await page.goto(origin+'/#/house/decor',{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForSelector('.dh-card[data-rid]',{timeout:45000});
    const live=[];
    if(managed.length)live.push(...managed);
    else for(let i=0;;i+=1000){
      const chunk=pages.get(i);
      if(!Array.isArray(chunk))throw Error('public page missing '+i);
      live.push(...chunk);
      if(chunk.length<1000)break;
    }
    if(live.length<2335||live.some((x,i)=>!x.name||(!managed.length&&i&&x.record_id<=live[i-1].record_id)))
      throw Error('public catalog incomplete');
    return {live,managed:!!managed.length};
  } finally {await browser.close()}
}

function writeReview(dir,live,managed,input,news,date,mediaDir=path.join(dir,'media')){
  const rows=buildRows({...input,articles:news.articles});
  const {report,missing,preview}=compare(live,input,rows,date);
  report.news={checked:news.checked,failed:news.errors,mentions:news.mentions.map(({body,...post})=>({
    ...post,matches:report.review.filter(row=>body.includes(row.name)).map(row=>row.record_id)
  }))};
  report.managed=managed;
  report.hotfixes=input.hotfixes;
  const online=new Map(live.map(row=>[row.record_id,row]));
  report.changed=rows.filter(row=>online.has(row.record_id)).flatMap(row=>{
    const before=online.get(row.record_id);
    const fields=columns.filter(key=>!isDeepStrictEqual(row[key],before[key]));
    return fields.length?[{id:row.record_id,fields}]:[];
  });
  if(!managed&&!report.conflicts.length&&!report.changed.length){
    try {
      report.media=validateMedia(mediaDir,rows);
      if(missing.length){
        const sql=makeSql(missing);
        save(path.join(dir,'apply.sql'),sql);
        report.sqlSha256=hash(sql);
      }
    }catch(e){report.mediaError=e.message.slice(0,120)}
  }
  const changed=report.changed.length+report.conflicts.length;
  report.result=managed||changed||!report.media?'blocked':missing.length?'review':'matched';
  const pending=report.news.mentions.filter(x=>x.matches.length);
  const summary=[
    '# 家宅图鉴自动对账 · '+date,'',
    '正式目录 '+live.length+' 条，客户端 '+input.build+'，有效热修 '+input.hotfixes+' 条。',
    '已核定目录 '+rows.length+' 件，待添加 '+missing.length+' 件，冲突或已变更 '+changed+' 件。',
    report.sqlSha256?'待审核文件 apply.sql，未执行。校验值 '+report.sqlSha256:
      report.result==='matched'?'已核定的条目和现有目录一致，无需导入。':'待复核，未生成可发布批次。',
    '候选 '+report.review.length+' 件，现有字段差异 '+report.drift.length+' 处，保留未匹配 '+report.retain.length+' 件。',
    '检查国服新闻 '+news.checked+' 篇，读取失败 '+news.errors.length+' 篇，命中待核家具的文章 '+pending.length+' 篇。',
    ...pending.map(x=>'- ['+x.title+']('+x.url+') · 装饰编号 '+x.matches.join('、')),
    '', '## 本轮来源','',
    ...report.windows.map(w=>'- '+w.tag+' · '+w.total+' 件 · '+w.window+(w.from?' · '+w.from+' 至 '+w.to:'')),
    '','候选和字段差异详见 report.json。未自动改动生产数据或上线未核实的家具。',''
  ].join('\n');
  save(path.join(dir,'new.json'),missing);
  save(path.join(dir,'preview.json'),preview);
  save(path.join(dir,'report.json'),report);
  save(path.join(dir,'核对结果.md'),summary);
  return report;
}

async function run(dir) {
  assert(process.env.LOCALAPPDATA && process.platform==='win32');
  fs.mkdirSync(dir,{recursive:true});
  const status=path.join(dir,'latest.json');
  const now=new Date(),date=new Date(+now+8*3600000).toISOString().slice(0,10);
  const start={started:now.toISOString(),date};
  if(gameOpen()){
    save(status,{...start,result:'skipped-game-open'});
    return;
  }
  // A former pending SQL can never pass as the output of a failed or no-op run.
  const old=path.join(dir,'apply.sql');
  if(fs.existsSync(old))fs.renameSync(old,path.join(dir,'previous.sql'));
  let stage='public';
  try{
    const {live,managed}=await liveCatalog();
    stage='announcements';
    const news=announcements(dir);
    stage='local data';
    if(gameOpen()){save(status,{...start,result:'skipped-game-open'});return}
    const cached=path.join(dir,'client.json');
    let input=fs.existsSync(cached)?read(cached):null;
    const refresh=!input||input.fingerprint!==fingerprint()||process.argv.includes('--rescan');
    if(refresh){
      input=await capture(path.join(output,'definitions'));
      save(cached,input);
    }
    stage='verify';
    const report=writeReview(dir,live,managed,input,news,date,path.join(output,'media'));
    const result={...start,at:new Date().toISOString(),result:report.result,live:live.length,
      missing:report.missing,review:report.review.length,newsChecked:news.checked,newsFailed:news.errors.length,
      refreshed:refresh,sqlSha256:report.sqlSha256};
    save(status,result);
    console.log(JSON.stringify(result));
    if(report.result==='blocked'||news.errors.length)process.exitCode=2;
  }catch(err){
    const statusInfo={...start,result:'failed',stage};
    save(status,statusInfo);
    console.error('Catalog check failed at '+stage+': '+err.message.split('\n')[0].slice(0,140));
    process.exitCode=1;
  }
}
if(require.main===module){
  run(process.argv.includes('--scheduled')?path.join(output,'automatic'):output).catch(e=>{
    console.error('Catalog unavailable: '+e.name);
    process.exitCode=1;
  });
}
module.exports={writeReview,liveCatalog,announcements,run};
