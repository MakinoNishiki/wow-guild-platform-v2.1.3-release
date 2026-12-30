'use strict';

const {requireSuperadmin,fail}=require('../resources/access.cjs');
const terms=require('../terms/index.cjs');
const fs=require('node:fs'),path=require('node:path');
const make=(id,name,tag,label,href)=>({id,name,tag,label,href});
const destinations=[
  ['collection','幻化图鉴','资料库','去试穿','/library/collection/'],
  ['loot','副本掉落','资料库','查看掉落','/library/loot/'],
  ['sets','套装一览','资料库','查看套装','/library/sets/'],
  ['terms','职业与技能','资料库','查技能','/library/terms/'],
  ['trading','商栈','资料库','逛商栈','/library/trading-post/'],
  ['guide-list','职业攻略','玩家社区','看攻略','/guides/'],
  ['blue-list','官方蓝帖','资讯','读蓝帖','/blue-news/'],
  ['decor','家宅图鉴','家宅房屋','查看家具','/#/house/decor'],
  ['ranks','排行榜','排行榜','查看排行','/#/rankings'],
  ['keystone','目标分数规划器','工具','规划冲分','/#/rankings/keystone/plan'],
  ['trial','职业与专精测试','工具','开始测试','/trial/'],
  ['planner','战术规划器','工具','规划战术','/raid-planner/'],
  ['fonts','字体管理器','工具','试读字体','/font-manager/'],
  ['home','首页','魔兽管家','返回首页','/#/home'],
  ['logs','完整日志','管家更新','查看完整日志','/#/changelog']
].map(parts=>make(...parts));
const modules=new Map(destinations.map(p=>[p.id,p]));
// Read only literal IDs from the shipped changelog. Never evaluate client JS on the server.
function publicIds(){
  const source=fs.readFileSync(path.join(__dirname,'../../js/app.js'),'utf8');
  const logs=source.split('const changelogData = [')[1]?.split('function changelogRender()')[0]||'';
  return new Set([...logs.matchAll(/\bid\s*:\s*['"]([\w.-]+)['"]/g)].map(m=>m[1]).filter(id=>id!=='req224-replay'));
}
function skill(id){
  const row=terms.spellMap.get(id);
  return row?make('spell-'+id,row.name,'技能 · '+row.scope+' · '+id,'查看词条','/library/terms/spell/'+id+'/'):null;
}
const newsId=/^[a-f0-9]{32}$/,guideId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function createUpdateTargets({auth,get,write}){
  const ids=publicIds();
  const validRef=id=>ids.has(id);
  async function news(query){
    const result=await get('/rest/v1/blue_news_feed?select=slug,title&order=published_at.desc,slug.asc&'+query);
    if(![200,206].includes(result.status)||!Array.isArray(result.body))throw fail(503,'蓝帖暂时不可用');
    return result.body.filter(p=>newsId.test(p.slug)&&p.title).map(p=>make('blue-'+p.slug,p.title,'官方蓝帖','阅读蓝帖','/blue-news/post/'+p.slug+'/'));
  }
  async function guides(){
    const list=[];
    // Match the public guide projection. No author, draft or review data.
    for(let offset=0;offset<10000;offset+=100){
      const result=await write('POST','/rest/v1/rpc/guide_command',{p_actor:null,p_action:'references',p_input:{offset}});
      const rows=result.body?.rows;
      if(result.status!==200||!Array.isArray(rows))throw fail(503,'职业攻略暂时不可用');
      for(const p of rows)if(guideId.test(p.guideId)&&p.title)list.push(make('guide-'+p.guideId,p.title,'职业攻略','阅读攻略','/guides/post/'+p.guideId+'/'));
      if(rows.length<100)break;
    }
    return list;
  }
  // One lookup per resource group per request. Never retain a withdrawn article in a process cache.
  function scoped(){
    let posts,feed;
    const slugs=new Set();
    return async id=>{
      if(modules.has(id))return modules.get(id);
      if(typeof id!=='string')return null;
      if(/^spell-\d+$/.test(id))return skill(id.slice(6));
      if(id.startsWith('guide-')&&guideId.test(id.slice(6))){
        posts ||= guides();
        return (await posts).find(p=>p.id===id)||null;
      }
      if(id.startsWith('blue-')&&newsId.test(id.slice(5))){
        slugs.add(id.slice(5));
        feed ||= Promise.resolve().then(async()=>{
          const all=[...slugs],rows=[];
          for(let i=0;i<all.length;i+=50)rows.push(...await news('slug=in.('+all.slice(i,i+50).join(',')+')'));
          return rows;
        }).finally(()=>{feed=null;slugs.clear()});
        return (await feed).find(p=>p.id===id)||null;
      }
      return null;
    };
  }
  const resolveTarget=Object.assign(id=>scoped()(id),{scoped});
  async function handleTargets(req,res,cors,urlPath){
    if(urlPath!=='/api/portal/admin/update-targets')return false;
    const send=(status,data)=>{
      res.writeHead(status,{...cors,'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'});
      res.end(JSON.stringify(data));return true;
    };
    try{
      if(req.method!=='GET')throw fail(405,'请用 GET 查询');
      await requireSuperadmin(req,auth);
      const params=new URL(req.url,'http://localhost').searchParams;
      if(params.has('ids')){
        const selected=[...new Set(params.get('ids').split(',').filter(Boolean))];
        if(selected.length>20)throw fail(400,'最多查询 20 个页面');
        return send(200,{rows:(await Promise.all(selected.map(scoped()))).filter(Boolean)});
      }
      const q=(params.get('q')||'').trim().toLowerCase();
      if(q.length>80)throw fail(400,'搜索词过长');
      const matches=p=>[p.name,p.id,p.tag].some(v=>v.toLowerCase().includes(q));
      const rows=destinations.filter(matches);
      if(!q)return send(200,{rows:rows.concat(['100784','100','163201','109132','6544'].map(skill).filter(Boolean))});
      rows.push(...terms.search(q).items.filter(x=>x.ref.type==='spell').map(x=>skill(x.ref.id)).filter(Boolean));
      // PostgREST filters are composed only from literal text. Never accept raw filter syntax.
      const word=q.replace(/[^\p{L}\p{N} ]/gu,'').trim();
      const result=word?await Promise.allSettled([news('limit=12&title=ilike.*'+encodeURIComponent(word)+'*'),guides()]):[];
      for(const part of result)if(part.status==='fulfilled')rows.push(...part.value.filter(matches).slice(0,12));
      if(!rows.length&&result.some(r=>r.status==='rejected'))throw fail(503,'部分栏目暂时无法查询，请稍后重试');
      return send(200,{rows});
    }catch(err){
      return send(err.status||503,{message:err.status?err.message:'暂时无法读取跳转页面'});
    }
  }
  return {resolveTarget,validRef,handleTargets};
}
module.exports={createUpdateTargets};
