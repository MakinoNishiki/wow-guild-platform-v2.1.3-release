'use strict';
// Use the exact two reviewed Chinese articles referenced by the terms catalogue.
const {sources}=require('../../lib/terms/index.cjs');
const translations=require('../../scripts/blue-news/translations.zh-CN.json');
const build=require('../../lib/blue-news/routes.cjs');
module.exports=function news(origin,accounts,body){
  const items=sources.map(({slug,date,revision})=>{
    const [,topic,id]=revision.split('-');
    const url='https://us.forums.blizzard.com/en/wow/t/'+topic+'/'+id;
    const {product,translation:{title,summary,bodyHtml}}=translations[url];
    const author='美服蓝帖';
    return {slug,product,source:author,stage:'ptr',published_at:date,title,summary,views:0,likes:0,comments:0,
      author,url,last_revised_at:date,payload:{author,date,bodyHtml}};
  }).reverse();
  const reactions=new Map(items.map(r=>[r.slug,{views:new Set(),likes:new Set(),comments:[]}]));
  async function get(query){
    const u=new URL(query,origin),table=u.pathname.split('/').pop(),p=u.searchParams;
    const key=name=>p.get(name)?.slice(3);
    if(table==='blue_news_facets')return {status:200,body:items.map(({product,source,stage})=>({product,source,stage,total:1}))};
    const state=reactions.get(key('slug'));
    if(table==='blue_news_comments')return {status:200,body:state?.comments||[]};
    if(table==='blue_news_likes')return {status:200,body:state?.likes.has(key('user_id'))?[{slug:key('slug')}]:[]};
    if(!['blue_news_feed','blue_news_public_articles'].includes(table))throw Error('Unknown table');
    let list=items;
    for(const [name,value] of p){
      if(['slug','source','stage','product'].includes(name)&&value.startsWith('eq.'))list=list.filter(x=>x[name]===value.slice(3));
      if(name==='published_at'){
        if(value.startsWith('gte.'))list=list.filter(x=>Date.parse(x.published_at)>=Date.parse(value.slice(4)));
        if(value.startsWith('lt.'))list=list.filter(x=>Date.parse(x.published_at)<Date.parse(value.slice(3)));
      }
    }
    const total=list.length,offset=Number(p.get('offset')||0),limit=Number(p.get('limit')||500);
    list=list.slice(offset,offset+limit);
    if(table==='blue_news_feed')list=list.map(({payload,...row})=>row);
    return {status:200,total,body:list};
  }
  async function write(method,path,{p_slug:slug,p_action:action,p_user:user,p_value:value}){
    const state=reactions.get(slug),row=items.find(item=>item.slug===slug);
    if(!state)return {status:404,body:{code:'P0002'}};
    if(action==='view')state.views.add(value.visitor);
    if(action==='like')state.likes[value.liked?'add':'delete'](user);
    if(action==='comment')state.comments.unshift({id:value.id,body:value.text,created_at:new Date().toISOString(),display_name:value.name,user_id:user});
    if(action==='delete'){
      if(!state.comments.some(c=>c.id===value.id&&(value.moderator||c.user_id===user)))return {status:403,body:{code:'42501'}};
      state.comments=state.comments.filter(c=>c.id!==value.id);
    }
    Object.assign(row,{views:state.views.size,likes:state.likes.size,comments:state.comments.length});
    return {status:200};
  }
  return build({origin,get,write,auth:key=>Object.hasOwn(accounts,key)?accounts[key]:null,body,signingKey:()=>'test'});
};
