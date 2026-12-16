'use strict';
const {createReplayScheduler,token,digest,fail}=require('./scheduler.cjs');
const {analyzer,RULE_VERSION,ALGORITHM_VERSION}=require('./engine.cjs');
const {codeFrom}=require('../wclTankEvents.cjs');
const {setTimeout:delay}=require('node:timers/promises');
const meta='visibility revision segments endTime';
const fields=meta+' startTime region{slug} masterData{gameVersion actors(type:"Player"){id name server}} fights{id name startTime endTime difficulty encounterID kill inProgress keystoneLevel friendlyPlayers}';
const revision=r=>[r.revision,r.segments,r.endTime].join('/');
function parse(value){
  try{
    const u=new URL(value);
    if(!/^(?:(?:www|cn|tw|ko|kr|de|fr|es|ru|ja|pt)\.)?warcraftlogs\.com$/.test(u.hostname)||u.username||u.password||u.port)fail('LINK');
    const fight=u.searchParams.get('fight')||new URLSearchParams(u.hash.slice(1)).get('fight');
    if(fight&&!/^(last|[1-9]\d{0,5})$/.test(fight))fail('LINK');
    return {code:codeFrom(value),fight};
  }catch{fail('LINK')}
}
function createReplayRoutes({query,readBody,auth,get,paused=()=>false,enabled=()=>true,retail=1}){
  const pending=new Map(),rates=new Map();
  let reset=0;
  function limit(key,max){
    const now=Date.now();
    for(const [k,v] of rates)if(v.end<=now)rates.delete(k);
    const r=rates.get(key)||{end:now+60000,n:0};
    if(++r.n>max||rates.size>=4096)fail('RATE');
    rates.set(key,r);
  }
  async function ask(q,variables,signal){
    if(Date.now()<reset)fail('RATE');
    signal?.throwIfAborted();
    try{
      const data=await query(q,variables,false,signal||AbortSignal.timeout(12000));
      const quota=data?.rateLimitData;
      if(quota?.pointsSpentThisHour>=quota?.limitPerHour-5)reset=Date.now()+quota.pointsResetIn*1000;
      return data;
    }catch(e){
      if(e.wclStatus===429){reset=Date.now()+30000;fail('RATE')}
      fail('NETWORK');
    }
  }
  async function read(code,selection,signal){
    const data=await ask('query($code:String!){rateLimitData{pointsSpentThisHour limitPerHour pointsResetIn} reportData{report(code:$code){'+selection+'}}}',{code},signal);
    const r=data?.reportData?.report;
    if(r?.visibility!=='public'||!Number.isInteger(r.revision))fail('DENIED');
    return r;
  }
  function report(code){
    if(pending.has(code))return pending.get(code);
    if(pending.size>=6)fail('RATE');
    const p=read(code,fields).finally(()=>pending.delete(code));
    pending.set(code,p);return p;
  }
  function raids(r){
    if(r.masterData?.gameVersion!==retail)fail('SCOPE');
    return r.fights.filter(f=>f.encounterID>0&&[3,4,5].includes(f.difficulty)&&!f.keystoneLevel&&f.endTime>f.startTime);
  }
  function summary(code,r,f){
    const {id,name,startTime,endTime,encounterID,difficulty,kill,inProgress}=f;
    return {code,id,name,encounterID,difficulty,kill,inProgress,start:r.startTime+startTime,duration:endTime-startTime,region:r.region?.slug,revision:revision(r)};
  }
  function select(r,id){
    const f=raids(r).find(x=>x.id===id);
    if(!f)fail('SCOPE');
    if(f.inProgress)fail('UPLOAD');
    if(!f.friendlyPlayers?.length||new Set(f.friendlyPlayers).size!==f.friendlyPlayers.length)fail('ROSTER');
    return f;
  }
  async function execute({code,fight,rev},signal){
    const a=analyzer(fight),names=new Map();
    function finish(){
      const result=a.finish();
      for(const h of result.findings)h.name=names.get(h.spell)||null;
      return result;
    }
    let cursor=fight.startTime,total=0,bytes=0;
    for(let page=0;page<24;page++){
      const table=page===0?' masterData(translate:false){abilities{gameID name}} d:table(dataType:Deaths,translate:false,fightIDs:['+fight.id+'])':'';
      const selection=meta+table+' events(fightIDs:['+fight.id+'],startTime:'+cursor+',endTime:'+fight.endTime+',limit:2500,dataType:DamageTaken){data nextPageTimestamp}';
      let r;
      try{r=await read(code,selection,signal)}
      catch(e){
        if(e.code!=='NETWORK')throw e;
        await delay(300,null,{signal});r=await read(code,selection,signal);
      }
      if(revision(r)!==rev)fail('UPDATED');
      if(page===0){
        for(const skill of r.masterData?.abilities||[])names.set(skill.gameID,skill.name);
        if(!a.loadDeaths(r.d?.data?.entries,names))fail('DEATHS');
      }
      if(!Array.isArray(r.events?.data))break;
      bytes+=Buffer.byteLength(JSON.stringify(r.events.data));
      total+=r.events.data.length;
      if(total>60000||bytes>16777216)break;
      for(const event of r.events.data)if(event.type==='damage')a.consume(event);
      const next=r.events.nextPageTimestamp;
      if(next===null)return finish();
      if(!Number.isFinite(next)||next<=cursor||next>fight.endTime)break;
      cursor=next;
    }
    return {...finish(),partial:true};
  }
  const scheduler=createReplayScheduler({execute,paused});
  async function personal(uid,b){
    if(!uid)fail('DENIED');
    const rows=await get('/rest/v1/user_characters?user_id=eq.'+encodeURIComponent(uid)+'&source=eq.wcl&server_region=eq.CN&wcl_verification=eq.verified&select=wcl_character_id,character_name,server_name');
    if(!Array.isArray(rows.body))fail('NETWORK');
    const chars=rows.body.map(c=>({id:Number(c.wcl_character_id),name:c.character_name,server:c.server_name}));
    if(!b.character)return {chars};
    const c=chars.find(x=>x.id===b.character);
    if(!c)fail('DENIED');
    const data=await ask('query($id:Int!){characterData{character(id:$id){id name server{name region{slug}} recentReports(limit:5){data{code '+fields+'}}}}}',{id:c.id});
    const x=data?.characterData?.character;
    if(x?.id!==c.id||x.server.region.slug!=='CN'||x.name!==c.name||x.server.name!==c.server)fail('ROSTER');
    const list=new Map();
    for(const r of x.recentReports.data){
      if(r.visibility!=='public'||r.region?.slug!=='CN'||r.masterData?.gameVersion!==retail)continue;
      const actors=r.masterData.actors.filter(a=>a.name===c.name&&a.server===c.server);
      if(actors.length!==1)continue;
      const actor=actors[0].id;
      for(const f of raids(r))if(f.friendlyPlayers?.includes(actor))
        list.set(r.code+'/'+f.id,{...summary(r.code,r,f),actor});
    }
    return {fights:[...list.values()].sort((a,b)=>b.start-a.start)};
  }
  const history=new Map();
  function compare(owner,code,f,result,rev){
    if(result.partial)return [];
    const key=digest([owner,code,rev,f.encounterID,f.difficulty,RULE_VERSION,ALGORITHM_VERSION].join('/'));
    const records=history.get(key)||new Map();
    for(const [id,r] of records)if(r.until<Date.now())records.delete(id);
    const prior=[...records.values()].filter(r=>r.id!==f.id);
    records.set(f.id,{id:f.id,first:result.firstMs,count:result.deaths.length,until:Date.now()+1800000});
    if(records.size>30)records.delete(records.keys().next().value);
    history.set(key,records);
    if(history.size>500)history.delete(history.keys().next().value);
    return prior;
  }
  async function route(action,b,owner,uid){
    if(action==='personal')return personal(uid,b);
    if(action==='cancel'){scheduler.cancel(owner,b.id);return {}}
    if(action==='status'){
      const j=scheduler.get(owner,b.id);
      const s=scheduler.status(owner,b.id);
      if(!s.result)return s;
      const {code,fight,rev}=j.input;
      const r=await report(code);
      if(revision(r)!==rev)fail('UPDATED');
      const f=select(r,fight.id);
      const actors=r.masterData.actors.filter(a=>f.friendlyPlayers.includes(a.id));
      return {...scheduler.status(owner,b.id),prior:compare(owner,code,f,s.result,rev),actors,fight:summary(code,r,f),ruleVersion:RULE_VERSION,algorithmVersion:ALGORITHM_VERSION};
    }
    const {code,fight}=parse(b.url);
    const r=await report(code);
    if(action==='summary'){
      const fights=raids(r).map(f=>summary(code,r,f));
      return {fights,region:r.region?.slug,selected:fight==='last'?fights.at(-1)?.id:Number(fight)};
    }
    const f=select(r,b.fightId),rev=revision(r);
    if(b.revision!==rev)fail('UPDATED');
    const key=['public','raid',code,f.id,rev,RULE_VERSION,ALGORITHM_VERSION].join(':');
    return scheduler.submit(owner,key,{code,rev,fight:{id:f.id,startTime:f.startTime,endTime:f.endTime,friendlyPlayers:f.friendlyPlayers}},uid?digest(uid):owner);
  }
  async function handle(req,res,action){
    res.setHeader('Content-Type','application/json');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Accel-Buffering','no');
    try{
      if(!enabled())fail('OFF');
      if(!req.headers['content-type']?.startsWith('application/json')||req.headers['sec-fetch-site']==='cross-site')fail('DENIED');
      limit('ip'+req.socket.remoteAddress,600);
      const cookie=/(?:^|;\s*)replay=([a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
      const sid=cookie||token();
      if(!cookie)res.setHeader('Set-Cookie','replay='+sid+'; Path=/api/replay; HttpOnly; SameSite=Strict; Max-Age=86400'+(/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host)?'':'; Secure'));
      // 全站超管内测。每次重新核验，公会权限不参与。
      const bearer=/^Bearer (\S+)$/i.exec(req.headers.authorization||'');
      const user=bearer && await auth(bearer[1]);
      if(!user?.id||user.app_metadata?.role!=='superadmin'){
        res.statusCode=403;
        return res.end(JSON.stringify({error:'ADMIN_ONLY'}));
      }
      const uid=user.id;
      if(action==='access')return res.end('{}');
      const owner=digest(sid+'/'+(uid||''));
      limit(owner,100);if(uid)limit('user'+uid,100);
      const b=JSON.parse(await readBody(req));
      res.end(JSON.stringify(await route(action,b,owner,uid)));
    }catch(e){
      const code=['LINK','UPDATED','EXPIRED','NETWORK','SCOPE','UPLOAD','DENIED','RATE','ROSTER','BUSY','FULL','OFF'].includes(e.code)?e.code:'NETWORK';
      res.statusCode=['FULL','RATE'].includes(code)?429:code==='DENIED'?403:422;
      res.end(JSON.stringify({error:code}));
    }
  }
  return {handle,scheduler,route};
}
module.exports={createReplayRoutes,parse};
