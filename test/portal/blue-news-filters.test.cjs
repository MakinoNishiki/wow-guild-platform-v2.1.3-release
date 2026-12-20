'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const news=require('../../lib/blue-news/routes.cjs');
const clock=Date.parse('2027-01-01T00:02:00+08:00');
const today=Date.parse('2027-01-01T00:00:00+08:00');
const day=86400000;
const latest='/api/blue-news/latest';
function article(id,time,options={}){
  return {slug:id.toString(16).padStart(32,'0'),product:'retail',source:'美服蓝帖',stage:'ptr',
    title:'蓝帖 '+id,summary:'摘要',author:'作者',published_at:new Date(time).toISOString(),
    coverage_kind:null,views:3,likes:2,comments:1,...options};
}
async function visit(url,get,stamp=clock){
  const handler=news({get,now:()=>stamp});
  const res={writeHead(status,headers){Object.assign(this,{status,headers});},end(body){this.body=body;}};
  assert.equal(await handler({method:'GET',url},res,{},new URL(url,'http://localhost').pathname),true);
  assert.equal(res.headers['Cache-Control'],'no-store');
  return res;
}

// In-memory projection of SQL67's published feed and aggregate, no database calls.
function fixture(data){
  const calls=[];
  async function get(path,options={}){
    const {pathname,searchParams:q}=new URL(path,'http://localhost');
    calls.push({pathname,q,options});
    const visible=data.filter(r=>!r.hidden);
    if(pathname==='/rest/v1/blue_news_facets'){
      const groups=new Map();
      for(const {product,source,stage} of visible){
        const key=[product,source,stage].join('/');
        if(!groups.has(key))groups.set(key,{product,source,stage,total:0});
        groups.get(key).total++;
      }
      return {status:200,body:[...groups.values()]};
    }
    assert.equal(pathname,'/rest/v1/blue_news_feed');
    assert.equal(q.get('order'),'published_at.desc,slug.asc');
    const sorted=visible.filter(r=>['product','source','stage'].every(k=>!q.has(k)||q.get(k)==='eq.'+r[k]))
      .filter(r=>q.getAll('published_at').every(v=>{
        const t=Date.parse(r.published_at);
        return v.startsWith('gte.')?t>=Date.parse(v.slice(4)):v.startsWith('lt.')&&t<Date.parse(v.slice(3));
      }))
      .sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at)||a.slug.localeCompare(b.slug));
    const offset=Number(q.get('offset')),limit=Number(q.get('limit')),fields=q.get('select').split(',');
    const body=sorted.slice(offset,offset+limit).map(r=>Object.fromEntries(fields.map(k=>[k,r[k]])));
    return options.countExact?{status:sorted.length>limit?206:200,body,total:sorted.length}:{status:200,body};
  }
  return {calls,openGet:get,open:(url,stamp)=>visit(url,get,stamp)};
}
function tally(html,key){
  return [...html.matchAll(new RegExp('<a data-bn-filter="'+key+'" [^>]*>[^<]+<small>(\\d+)</small>','g'))].map(m=>Number(m[1]));
}

test('首页先筛全量再取前 15，计数与展示同次查询，等时按编号稳定排序',async()=>{
  const selected=Array.from({length:18},(_,i)=>article(i,today)).reverse();
  const other=Array.from({length:25},(_,i)=>article(100+i,today+5000,{product:'forever',stage:'standard'}));
  const {open,calls}=fixture([...other,...selected,article(501,today,{hidden:true}),article(502,today-8*day)]);
  const result=await open(latest+'?product=retail&stage=ptr&days=7');
  assert.equal(result.status,200);
  const {items,total}=JSON.parse(result.body);
  assert.equal(total,18);
  assert.deepEqual(items.map(r=>r.slug),selected.slice().reverse().slice(0,15).map(r=>r.slug));
  assert.equal(items[0].displayDate,'2027-01-01');
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0].options,{countExact:true});
  assert.equal(calls[0].q.get('limit'),'15');
  assert.deepEqual(calls[0].q.getAll('published_at'),['gte.2026-12-25T16:00:00.000Z','lt.2027-01-01T16:00:00.000Z']);
  assert.equal(JSON.parse((await open(latest)).body).total,44);
  assert.deepEqual(JSON.parse((await open(latest+'?product=forever&stage=ptr')).body),{items:[],total:0});
});

test('跨年北京时间零点，两端开闭边界、补译和未来日期，首页和归档一致',async()=>{
  const data=[article(1,today),article(2,today-1),article(3,today-2*day),article(4,today-2*day-1),
    article(5,today-6*day),article(6,today-6*day-1),article(7,today-29*day),article(8,today-29*day-1,
      {last_revised_at:new Date(clock).toISOString()}),article(9,today+day)];
  const {open}=fixture(data);
  for(const [days,total] of [[1,1],[3,3],[7,5],[30,7]]){
    const home=JSON.parse((await open(latest+'?days='+days)).body);
    const archive=await open('/blue-news/?days='+days);
    assert.equal(home.total,total);
    assert.equal(archive.status,200);
    assert.deepEqual([...archive.body.matchAll(/<article data-item="([^"]+)"/g)].map(m=>m[1]),home.items.map(r=>r.slug));
    assert.deepEqual(tally(archive.body,'days'),[9,1,3,5,7]);
  }
  const a=JSON.parse((await open(latest+'?days=1',today-1)).body);
  const b=JSON.parse((await open(latest+'?days=1',today)).body);
  assert.deepEqual([a.items[0].title,b.items[0].title],['蓝帖 2','蓝帖 1']);
});

test('归档四组互相约束，同路由翻页、清除与空态，保留可直接访问的无脚本链接',async()=>{
  const data=Array.from({length:36},(_,i)=>article(i,today-day));
  data.push(article(101,today,{product:'forever'}),article(102,today,{source:'国服公告',stage:'standard'}),
    article(103,today,{stage:'standard'}),article(104,today-15*day),article(105,today-60*day));
  const {open}=fixture(data);
  const path='/blue-news/retail/?source=us&stage=ptr&days=7';
  const first=await open(path);
  assert.match(first.body,/<span>36 篇<\/span>/);
  assert.match(first.body,/data-bn-filter="page" href="\/blue-news\/retail\/\?source=us&amp;stage=ptr&amp;days=7&amp;page=2">下一页/);
  assert.doesNotMatch(first.body,/data-bn-empty/);
  const second=await open(path+'&page=2');
  assert.deepEqual(tally(second.body,'product'),[37,36,1]);
  assert.deepEqual(tally(second.body,'source'),[36,0,36]);
  assert.deepEqual(tally(second.body,'stage'),[37,36,1]);
  assert.deepEqual(tally(second.body,'days'),[38,0,36,36,37]);
  assert.equal(second.body.match(/<article data-item=/g).length,6);
  assert.match(second.body,/data-bn-filter="page" href="\/blue-news\/retail\/\?source=us&amp;stage=ptr&amp;days=7">上一页/);
  assert.match(second.body,/data-bn-filter="days" href="\/blue-news\/retail\/\?source=us&amp;stage=ptr&amp;days=3">近3天/);
  assert.equal(second.body.match(/aria-current="true"/g).length,4);
  const none=await open(path.replace('days=7','days=1'));
  assert.match(none.body,/<body class="wb-news" data-bn-empty="1">/);
  assert.match(none.body,/href="\/blue-news\/retail\/\?source=us&amp;stage=ptr">不限时间查看 38 篇/);
  assert.match(none.body,/data-bn-filter="reset" href="\/blue-news\/">清除筛选/);
  assert.doesNotMatch(none.body,/supabase-js|cloud\.js|data-item=/);
  for(const row of data.slice(30,36))row.hidden=true;
  const stale=await open(path+'&page=2');
  assert.equal(stale.status,302);
  assert.equal(stale.headers.Location,path);
  assert.match((await open(path)).body,/<span>30 篇<\/span>/);
});

test('超过单次上限的归档元数据按 500 条分页，不重复读取正文或互动数',async()=>{
  const {open,calls}=fixture(Array.from({length:1001},(_,i)=>article(i,today)));
  const result=await open('/blue-news/?days=1');
  assert.deepEqual(tally(result.body,'days'),Array(5).fill(1001));
  assert.equal(result.body.match(/<article data-item=/g).length,30);
  assert.deepEqual(calls.filter(c=>c.q.get('select')==='slug,product,source,stage,published_at').map(c=>c.q.get('offset')),['0','500','1000']);
  assert.equal(calls.filter(c=>c.q.get('select').includes('summary')).length,1);
});

test('未知值保持旧接口的忽略行为，不能拼接数据库条件或带入链接；错误不冒充零篇',async()=>{
  const {open,calls}=fixture([article(1,today)]);
  const query='?days=2&stage=ptr%26slug%3Deq.fake&product=__proto__&source=%3Cscript%3E&offset=12&limit=300';
  assert.equal(JSON.parse((await open(latest+query)).body).total,1);
  for(const key of ['product','stage','source','slug','published_at','offset'])assert(!calls[0].q.has(key));
  assert.equal(calls[0].q.get('limit'),'15');
  const archive=await open('/blue-news/'+query);
  assert.doesNotMatch(archive.body,/days=2|__proto__|eq.fake|%3Cscript/);
  const fail=async()=>({status:500,body:null});
  const broken=await visit('/blue-news/?days=1',fail);
  assert.equal(broken.status,503);
  assert.match(broken.body,/重试/);
  assert.doesNotMatch(broken.body,/data-bn-empty/);
  assert.equal((await visit(latest,fail)).status,503);
  assert.equal((await visit(latest,async()=>({status:206,body:[article(1,today)],total:18}))).status,503);
});

test('服务端从 Content-Range 读取命中总数，普通请求不附加计数，响应头缺失时回读归档计数',async()=>{
  const server=require('node:fs').readFileSync(require.resolve('../../server.js'),'utf8');
  const start=server.indexOf('function supabaseRestGet(');
  const source=server.slice(start,server.indexOf('return attempt(false);',start)+'return attempt(false);'.length)+'\n}';
  let header,range='0-14/21';
  const get=require('node:vm').runInNewContext('('+source+')',{proxyToSupabase(method,path,headers,body,done){
    header=headers.prefer;
    done({statusCode:206,headers:{'content-range':range},body:'[]'});
  }});
  assert.equal((await get('/rest/v1/blue_news_feed')).total,undefined);
  assert.equal(header,undefined);
  assert.equal((await get('/rest/v1/blue_news_feed',{countExact:true})).total,21);
  assert.equal(header,'count=exact');
  range='*/0';
  assert.equal((await get('/rest/v1/blue_news_feed',{countExact:true})).total,0);
  range='0-14/*';
  assert.equal((await get('/rest/v1/blue_news_feed',{countExact:true})).total,undefined);
  const data=fixture(Array.from({length:21},(_,i)=>article(i,today-(i>=18?day:0))));
  const response=await visit(latest+'?days=1&stage=ptr',url=>data.openGet(url));
  assert.equal(JSON.parse(response.body).total,18);
  const all=await visit(latest,url=>data.openGet(url));
  assert.equal(JSON.parse(all.body).total,21);
});
