'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const news = require('../../lib/blue-news/routes.cjs');

const article = {
  slug:'a'.repeat(32), source:'美服蓝帖', product:'retail', title:'套装测试', summary:'测试改动',
  url:'https://us.forums.blizzard.com/en/wow/t/123/1', published_at:'2026-11-25T15:00:00Z',
  views:0, likes:0, comments:0, stage:'ptr', coverage_topic:'season-3-sets', author:'Kaivax',
  payload:{author:'Kaivax',stage:'ptr',coverageTopic:'season-3-sets', bodyHtml:'<p>Original</p>',
    translation:{title:'套装测试',summary:'测试改动',bodyHtml:'<p>测试说明</p>'}}
};
const facets = [
  {product:'retail',source:'美服蓝帖',stage:'ptr',total:35},
  {product:'retail',source:'国服公告',stage:'standard',total:2},
  {product:'forever',source:'美服蓝帖',stage:'standard',total:1}
];

async function visit(url,get,total) {
  const handler=news({get:async (path,options)=>({status:200,body:await get(new URL(path,'http://localhost')),
    total:options?.countExact?total:undefined})});
  const res={writeHead(status){this.status=status;},end(body){this.body=body;}};
  await handler({method:'GET',url},res,{},new URL(url,'http://localhost').pathname);
  return res;
}

test('PTR 可独立及与版本、来源组合筛选，分页链接保留已选条件',async()=>{
  for(const [path,stageQuery] of [
    ['/blue-news/?stage=ptr','eq.ptr'],
    ['/blue-news/retail/?source=us&stage=ptr&page=2','eq.ptr'],
    ['/blue-news/?stage=standard','eq.standard'],
    ['/blue-news/?stage=unexpected',null]]) {
    const res=await visit(path,u=>{
      if(u.pathname.endsWith('/blue_news_facets'))return facets;
      if(u.searchParams.get('select')==='slug,product,source,stage,published_at')return [];
      assert.equal(u.searchParams.get('stage'),stageQuery);
      if(path.includes('page=2')){
        assert.equal(u.searchParams.get('product'),'eq.retail');
        assert.equal(u.searchParams.get('source'),'eq.美服蓝帖');
        assert.equal(u.searchParams.get('offset'),'30');
      }
      return Array(31).fill(article);
    });
    assert.equal(res.status,200);
    if(path.includes('page=2')){
      assert.match(res.body,/source=us&amp;stage=ptr&amp;page=3">下一页/);
      assert.match(res.body,/source=us&amp;stage=ptr">上一页/);
      assert.match(res.body,/PTR 测试前瞻 <small>35<\/small>/);
      assert.match(res.body,/其他蓝帖 <small>0<\/small>/);
    }
  }
  const latest=await visit('/api/blue-news/latest',u=>{
    assert.match(u.searchParams.get('select'),/stage/);
    return [article,{...article,stage:undefined,payload:{},slug:'b'.repeat(32)}];
  });
  assert.deepEqual(JSON.parse(latest.body).items.map(i=>i.stage),['ptr','standard']);
  const overnight=await visit('/api/blue-news/latest',()=>[{...article,published_at:'2026-12-03T18:00:42Z'}]);
  assert.equal(JSON.parse(overnight.body).items[0].displayDate,'2026-12-04');
});

test('首页按发布时间展示最近 15 条公开蓝帖，数量不足时全部展示',async()=>{
  for (const available of [0, 8, 15, 16]) {
    const feed = Array.from({length: available}, (_, index) => ({
      ...article, slug: index.toString(16).padStart(32, '0')
    }));
    const response = await visit('/api/blue-news/latest', url => {
      assert.equal(url.pathname, '/rest/v1/blue_news_feed');
      assert.equal(url.searchParams.get('order'), 'published_at.desc,slug.asc');
      return feed.slice(0, Number(url.searchParams.get('limit')));
    },available);
    assert.equal(response.status, 200);
    assert.equal(JSON.parse(response.body).total,available);
    assert.deepEqual(JSON.parse(response.body).items.map(item => item.href),
      feed.slice(0, 15).map(item => '/blue-news/post/' + item.slug + '/'));
  }
});

test('蓝帖正文单独加载词条，列表和错误页无词条依赖',async()=>{
  const detail=await visit('/blue-news/post/'+article.slug+'/',()=>[{...article,coverage_topic:null}]);
  assert.equal(detail.status,200);
  assert.match(detail.body,/<link rel="stylesheet" href="\/css\/wb-terms\.css\?v=[\d.]+">/);
  assert.match(detail.body,/\/js\/track\.js\?v=[\d.]+[^]*<script defer src="\/js\/wbTerms\.js\?v=[\d.]+"><\/script>/);
  const archive=await visit('/blue-news/',()=>[]);
  const missing=await visit('/blue-news/post/'+article.slug+'/',()=>[]);
  assert.equal(archive.status,200);
  assert.equal(missing.status,404);
  for(const page of [archive,missing])assert.doesNotMatch(page.body,/wb-terms\.css|wbTerms\.js/);
});

test('详情只从已公开文章中联查已确认的同产品、同主题报道，显示各自日期',async()=>{
  const related=['preview','release'].map((coverage_kind,i)=>({...article,slug:String(i).repeat(32),
    title:i?'实装说明':'版本预览',stage:'standard',source:'国服公告',coverage_kind,
    published_at:i?'2026-12-03T06:00:00Z':'2026-11-29T08:00:00Z',release_date:i?'2026-12-04':null}));
  const detail='/blue-news/post/'+article.slug+'/';
  const res=await visit(detail,u=>{
    if(u.pathname.endsWith('/blue_news_public_articles'))return [article];
    assert.equal(u.pathname,'/rest/v1/blue_news_feed');
    assert.equal(u.searchParams.get('product'),'eq.retail');
    assert.equal(u.searchParams.get('coverage_topic'),'eq.season-3-sets');
    assert.equal(u.searchParams.get('slug'),'neq.'+article.slug);
    return related;
  });
  assert.equal(res.status,200);
  for(const text of ['PTR 测试中','测试说明','国服版本预览','国服实装公告','2026-11-29','2026-12-03','国服生效 2026-12-04'])assert.ok(res.body.includes(text),text);
  const pending=await visit(detail,()=>[]);assert.equal(pending.status,404);
  const unlinked=await visit(detail,u=>{
    assert.equal(u.pathname,'/rest/v1/blue_news_public_articles');
    return [{...article,coverage_topic:null,payload:{...article.payload,coverageTopic:undefined}}];
  });
  assert.equal(unlinked.status,200);assert.doesNotMatch(unlinked.body,/相关官方公告/);
  const preview=await visit('/blue-news/post/'+related[0].slug+'/',u=>
    u.pathname.endsWith('/blue_news_public_articles')?[related[0]]:[article]);
  assert.equal(preview.status,200);assert.match(preview.body,/PTR 测试前瞻/);
  assert.match(preview.body,new RegExp('/blue-news/post/'+article.slug+'/'));
  assert.doesNotMatch(preview.body,/国服生效日期/);
});

test('职业单独占行的 PTR 正文使用可定位标题，保留其它段落和原文',async()=>{
  const markup='<h3>套装效果</h3>\n\n死亡骑士\n<ul><li>套装</li></ul>\n恶魔猎手\n<ul><li>效果</li></ul>\n补充说明\n<ul><li>说明</li></ul>';
  const res=await visit('/blue-news/post/'+article.slug+'/',()=>[{...article,coverage_topic:null,
    payload:{...article.payload,translation:{...article.payload.translation,bodyHtml:markup}}}]);
  assert.match(res.body,/<h3 id="section-2">死亡骑士<\/h3>/);
  assert.match(res.body,/<a href="#section-3">恶魔猎手<\/a>/);
  assert.doesNotMatch(res.body,/>补充说明<\/h3>/);
  assert.match(res.body,/<div lang="en"><p>Original<\/p><\/div>/);
});

test('SQL67 可重复执行，旧中文文章及互动保留，待译、残缺译文和草稿不公开',
  {skip:!process.env.WB_PGLITE_PATH && '设置 WB_PGLITE_PATH 运行隔离 PostgreSQL'}, async()=>{
  const {PGlite}=require(process.env.WB_PGLITE_PATH);
  const db=new PGlite();
  const rows=async(sql,args=[])=>(await db.query(sql,args)).rows;
  const migration=name=>readFileSync(join(__dirname,'../../sql',name),'utf8');
  try {
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key)');
    await db.exec(migration('65_req225_blue_news.sql'));
    const insert=(n,source,payload,published=true)=>rows(`insert into blue_news_articles
      (slug,url,product,source,published_at,title,summary,payload,published)
      values($1,$2,'retail',$3,now(),$4,$4,$5,$6)`,[n.repeat(32),'https://example.test/'+n,source,
        source==='国服公告'?'原有公告':'Original',JSON.stringify(payload),published]);
    const zh=article.payload.translation;
    await insert('a','美服蓝帖',article.payload);
    await insert('b','美服蓝帖',{stage:'ptr'});
    await insert('c','美服蓝帖',{translation:{...zh,bodyHtml:'<div title="中文">English</div>'}});
    await insert('d','国服公告',{coverageTopic:'season-3-sets',coverageKind:'release',coverageReleaseDate:'2026-12-04'});
    await insert('e','国服公告',{stage:'ptr'},false);
    await insert('f','美服蓝帖',{translation:zh,coverageKind:'release'});
    const view=(id)=>rows("select blue_news_react($1,'view',null,$2)",[id.repeat(32),JSON.stringify({visitor:'local-test'})]);
    await view('b');
    const patch=migration('67_req225_ptr_news.sql');await db.exec(patch);await db.exec(patch);
    const visible=await rows('select left(slug,1) as id,title,stage,coverage_kind,release_date from blue_news_feed order by slug');
    assert.deepEqual(visible.map(r=>r.id),['a','d','f']);
    assert.equal(visible[0].title,'套装测试');
    assert.equal(visible[0].stage,'ptr');
    assert.deepEqual([visible[1].stage,visible[1].coverage_kind,visible[1].release_date],['standard','release','2026-12-04']);
    assert.equal(visible[2].coverage_kind,null);
    assert.deepEqual((await rows('select stage,sum(total)::int as total from blue_news_facets group by stage order by stage')),[{stage:'ptr',total:1},{stage:'standard',total:2}]);
    assert.equal((await rows('select count(*)::int as n from blue_news_public_articles'))[0].n,3);
    await assert.rejects(view('b'),{code:'P0002'});await assert.rejects(view('e'),{code:'P0002'});
    await rows("update blue_news_articles set payload=payload||jsonb_build_object('translation',$1::jsonb) where slug=$2",[JSON.stringify(zh),'b'.repeat(32)]);
    await view('b');
    assert.deepEqual((await rows('select title,views::int as views from blue_news_feed where slug=$1',['b'.repeat(32)]))[0],{title:'套装测试',views:1});
    await db.exec('set role anon');
    await assert.rejects(rows('select * from blue_news_public_articles'),{code:'42501'});
    await assert.rejects(view('a'),{code:'42501'});
  } finally {await db.close();}
});
