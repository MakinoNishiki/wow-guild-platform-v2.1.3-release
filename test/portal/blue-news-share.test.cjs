'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const news=require('../../lib/blue-news/routes.cjs');
const {meta}=require('../../lib/article-share.cjs');
const article={
 slug:'a'.repeat(32),source:'美服蓝帖',product:'retail',stage:'ptr',
 title:'套装 <测试> & "技能"',summary:'摘要"><meta name="secret" content="bad">\n第二行',
 url:'https://us.forums.blizzard.com/en/wow/t/123/1',published_at:'2026-12-22T20:05:29Z',
 payload:{author:'作者 & 发布者',bodyHtml:'<p>Original</p>',translation:{bodyHtml:'<p>正文内容</p>'}}
};
async function visit(visible,method='GET'){
 const handle=news({get:async path=>{
   assert.match(path,/blue_news_public_articles/);
   return {status:200,body:visible?[article]:[]};
 }});
 const path='/blue-news/post/'+article.slug+'/';
 const res={writeHead(status,headers){Object.assign(this,{status,headers})},end(text){this.text=text}};
 await handle({method,url:path+'?from=share&redirect=private',headers:{host:'untrusted.invalid'}},res,{},path);
 return res;
}
test('公开蓝帖直接输出可抓取的文章标题、摘要和同源站标，来源和评论操作保留',async()=>{
 const {status,text,headers}=await visit(true);
 assert.equal(status,200);
 assert.match(headers['Cache-Control'],/no-store/);
 const head=text.split('</head>')[0];
 assert.match(head,/property="og:title" content="套装 &lt;测试&gt; &amp; &quot;技能&quot;"/);
 assert.match(head,/property="og:description" content="摘要&quot;&gt;&lt;meta.*第二行"/);
 assert.match(head,/property="og:image" content="https:\/\/wow\.ddctl\.com\/assets\/brand\/logo_B_256.png"/);
 assert.ok(head.includes('property="og:url" content="https://wow.ddctl.com/blue-news/post/'+article.slug+'/"'));
 assert.match(head,/property="article:section" content="PTR 测试中 · 美服蓝帖"/);
 assert.match(head,/name="twitter:card" content="summary"/);
 assert.doesNotMatch(head,/untrusted|redirect=|from=share|<meta name="secret"|正文内容/);
 assert.equal(text.match(/data-article-share/g).length,2);
 assert.ok(text.indexOf('qrcode.js')<text.indexOf('articleShare.js')&&text.indexOf('articleShare.js')<text.indexOf('blueNews.js'));
 assert.match(text,/北京时间">2026-12-23/);
 assert.match(text,/id="comments"/);
});
test('撤稿后不再输出可分享内容',async()=>{
 const {status,text}=await visit(false);
 assert.equal(status,404);assert.doesNotMatch(text,/property="og:|data-article-share|articleShare\.js/);
});
test('分享元数据拒绝跨域图片和错误协议',()=>{
 assert.throws(()=>meta({url:'https://wow.ddctl.com/',image:'https://other.invalid/image.png'}));
 assert.throws(()=>meta({url:'ftp://wow.ddctl.com/page'}));
});
