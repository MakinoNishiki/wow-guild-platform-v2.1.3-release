'use strict';
// Exercise the main site's own login wake-up and one-shot return without any account.
const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../../js/app.js'),'utf8');
const start=src.indexOf('function validPublicReturn('),end=src.indexOf('// 登出落地',start);
assert.ok(start>=0&&end>start);
const id='00000000-0000-4000-9000-000000000001';
const blue='/blue-news/post/'+'a'.repeat(32)+'/';
const accepted=[blue,blue+'#comments','/guides/',...['editor','mine','drafts','guides','guides/251','guides/c-250','author/42','search','review',
 'post/'+id,'inspect/'+id,'editor/'+id,'post/'+id+'/ref/echo/4'].map(s=>'/guides/#'+s)];
const rejected=['','//example.org','https://example.org/guides/','/guides/../','/guides/#editor/1','/guides/#editor?to=//example.org','/guides/#post/'+id+'/ref/echo/0',
 '/guides/#post/'+id+'/ref/%2f/1','/guides/#editor%0a','/guides/#editor ','/guides/#editor\\x',blue+'#other'];
for(const logged of [true,false])for(const path of accepted.concat(rejected)){
 const moved=[],opened=[],cleaned=[];
 const ctx={
   location:{search:'?auth=login&returnTo='+encodeURIComponent(path),pathname:'/',hash:'#/home',replace:p=>moved.push(p)},
   history:{replaceState:(s,t,p)=>cleaned.push(p)},URLSearchParams,
   iaIsLoggedIn:()=>logged,iaOpenAuth:()=>opened.push('login')
 };
 require('node:vm').runInNewContext(src.slice(start,end),ctx);
 ctx.iaAuthWakeCheck();
 const ok=accepted.includes(path);
 assert.equal(opened.length,logged?0:1);
 assert.equal(cleaned.length,logged&&ok?0:1);
 assert.deepEqual(moved,logged&&ok?[path]:[]);
 if(!logged)ctx.returnToPublicEntry();
 assert.deepEqual(moved,ok?[path]:[]);
 assert.equal(ctx.returnToPublicEntry(),false);
}
console.log('Verified one-shot returns for both session states:',accepted.length,'accepted and',rejected.length,'rejected.');
