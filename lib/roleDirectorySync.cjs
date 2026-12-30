'use strict';
// REQ-257. Local, opt-in cache of public results. No accounts, private API, user credentials or run history.
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs');
const path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const seasons=require('./mythicSeasons.cjs');
const {className,valid}=require('./mythicDirectory.cjs');
const HOUR=3600000, REFRESH=24*HOUR, MAX_AGE=36*HOUR, BUILD_TTL=12*HOUR, PAGES=101;
const dbFile=dir=>path.join(dir,'cn-directory.sqlite');
const normalize=s=>s.normalize('NFKC').toLowerCase();
function openDatabase(dir){
  if(!dir||!path.isAbsolute(dir))throw Error('请选择仓库外的绝对缓存目录');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  if(fs.lstatSync(dir).isSymbolicLink())throw Error('缓存目录不能使用符号链接');
  const folder=fs.realpathSync(dir),rel=path.relative(fs.realpathSync(path.resolve(__dirname,'..')),folder);
  if(!rel||(rel!=='..'&&!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel)))throw Error('缓存目录不能位于代码仓库');
  if(fs.existsSync(dbFile(folder))&&fs.lstatSync(dbFile(folder)).isSymbolicLink())throw Error('不能使用符号链接');

  const db=new DatabaseSync(dbFile(folder));
  db.exec(`PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS batches(
      id INTEGER PRIMARY KEY, season TEXT NOT NULL, started INTEGER NOT NULL, updated INTEGER NOT NULL,
      finished INTEGER, status TEXT NOT NULL, expected INTEGER NOT NULL, rejected INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS pages(
      batch INTEGER REFERENCES batches ON DELETE CASCADE,dungeon TEXT,page INTEGER,teams INTEGER,seen INTEGER,
      PRIMARY KEY(batch,dungeon,page)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS roles(
      batch INTEGER REFERENCES batches ON DELETE CASCADE,slug TEXT,keyword TEXT,name TEXT,realm TEXT,cls TEXT,
      PRIMARY KEY(batch,slug,keyword)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS by_keyword ON roles(batch,keyword);
    CREATE TABLE IF NOT EXISTS schedule(id INTEGER PRIMARY KEY CHECK(id=1),owner TEXT,locked_until INTEGER,next_at INTEGER);
    INSERT OR IGNORE INTO schedule VALUES(1,'',0,0);`);
  return db;
}
// Privacy fields can be attached to a roster member or its character.
function privacyFlag(key,value,nested=false){
  const label=key.replace(/[_-]/g,'').toLowerCase();
  const disabled=value===false||value===0||(typeof value==='string'&&/^(0|false)$/i.test(value));
  if(/^(?:is)?(?:public|visible)$/.test(label))return disabled;
  if(label==='visibility'||label==='privacy')return /^(private|hidden|anonymous|anonymi[sz]ed)$/i.test(value);
  if(!value||disabled)return false;
  if(nested)return /private|anon|hidden|hide/.test(label);
  return /^(?:is)?(?:private|hidden|anonymous|anon|anonymi[sz]ed|hide.*)$/.test(label);
}
function withheld(record){
  if(Object.entries(record).some(([k,v])=>privacyFlag(k,v)))return true;
  const flags=record.flags;
  if(Array.isArray(flags))return flags.some(k=>typeof k==='string'&&privacyFlag(k,true,true));
  return Object.entries(flags||{}).some(([k,v])=>privacyFlag(k,v,true));
}
function projectPage(body,{dungeon,season,page}){
  const p=body?.params;
  if(!p||p.season!==season||p.region!=='cn'||p.dungeon!==dungeon||Number(p.page)!==page||
     !Array.isArray(body.rankings)||body.rankings.length>20)throw Error('WRONG_BOARD');
  const rows=[];
  let rejected=0;
  for(const {run} of body.rankings){
    if(run?.season!==season||run?.dungeon?.slug!==dungeon||!Array.isArray(run.roster))throw Error('WRONG_RUN');
    if(run.status!=='finished'||run.deleted_at)continue;
    for(const item of run.roster){
      const c=item?.character,slug=c?.realm?.slug,realm=c?.realm?.altName,cls=className(c?.class?.name);
      if(!c||!cls||c.region?.slug!=='cn'||!valid(c.name)||/^(anonymous|hidden|匿名|匿名玩家)$/i.test(c.name)||
        withheld(c)||withheld(item)||
        typeof realm!=='string'||!realm||realm.length>60||typeof slug!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)){
        rejected++;continue;
      }
      rows.push([slug,normalize(c.name),c.name,realm,cls]);
    }
  }
  return {teams:body.rankings.length,rows,rejected};
}
async function getPage(job,signal){
  const timeout=AbortSignal.timeout(14000);
  const url=new URL('https://raider.io/api/v1/mythic-plus/runs');
  url.search=new URLSearchParams({season:job.season,region:'cn',dungeon:job.dungeon,page:String(job.page)});
  const res=await fetch(url,{headers:{Accept:'application/json','User-Agent':'WoWButler/1.0 (+https://wow.ddctl.com)'},redirect:'error',signal:signal?AbortSignal.any([timeout,signal]):timeout});
  if(!res.ok){
    await res.body?.cancel();
    const h=res.headers.get('retry-after'), seconds=h&&/^\d+$/.test(h)?Number(h):0;
    const reset=res.status===429?Number(res.headers.get('x-ratelimit-reset')):0;
    const retry=Math.max(60000,seconds*1000,(!seconds&&Date.parse(h)-Date.now())||0,
      Number.isFinite(reset)?reset*1000-Date.now():0);
    throw Object.assign(Error('HTTP_'+res.status),{status:res.status,retry});
  }
  return projectPage(await res.json(),job);
}
function jobList(config){
  return Array.from({length:PAGES},(_,page)=>config.dungeons.map(d=>({dungeon:d.slug,season:config.id,page}))).flat();
}
function begin(db,config,now,total){
  db.prepare("DELETE FROM batches WHERE season<>? OR started<? OR (status<>'ready' AND started<?)").run(config.id,now-MAX_AGE,now-BUILD_TTL);
  const batch=db.prepare("SELECT * FROM batches WHERE status='building' AND season=? AND expected=? ORDER BY id DESC LIMIT 1").get(config.id,total);
  if(batch)return batch.id;
  return db.prepare("INSERT INTO batches(season,started,updated,status,expected) VALUES (?,?,?,'building',?)").run(config.id,now,now,total).lastInsertRowid;
}
function savePage(db,batch,job,projection,now){
  const write=db.prepare(`INSERT INTO roles VALUES (?,?,?,?,?,?)
    ON CONFLICT(batch,slug,keyword) DO UPDATE SET cls=NULL WHERE roles.cls<>excluded.cls OR roles.realm<>excluded.realm`);
  db.exec('BEGIN IMMEDIATE');
  try{
    db.prepare('INSERT INTO pages VALUES(?,?,?,?,?)').run(batch,job.dungeon,job.page,projection.teams,now);
    for(const row of projection.rows)write.run(batch,...row);
    db.prepare('UPDATE batches SET updated=?,rejected=rejected+? WHERE id=?').run(now,projection.rejected,batch);
    db.exec('COMMIT');
  }catch(err){db.exec('ROLLBACK');throw err}
}
function publish(db,batch,now,jobs){
  const row=db.prepare('SELECT expected,started,season FROM batches WHERE id=?').get(batch);
  const counts=new Map(db.prepare('SELECT dungeon,page,teams FROM pages WHERE batch=?').all(batch)
    .map(r=>[r.dungeon+'/'+r.page,r.teams]));
  const pages=counts.size;
  // Empty trailing pages and anonymous teams are normal. Check actual board
  // keys too: a resumed batch may have the right page count but a stale pool.
  const invalid=jobs.some(({dungeon,page})=>{
    const teams=counts.get(dungeon+'/'+page);
    return teams===undefined||(teams>0&&page>0&&counts.get(dungeon+'/'+(page-1))===0);
  });
  const stats=db.prepare('SELECT count(*) players,count(distinct slug) servers FROM roles WHERE batch=? AND cls IS NOT NULL').get(batch);
  const last=db.prepare("SELECT id FROM batches WHERE season=? AND status='ready' AND started>? ORDER BY finished DESC LIMIT 1")
    .get(row.season,now-MAX_AGE);
  let degraded=false;
  if(last){
    // Compare only against a still-valid snapshot of this season. A new
    // season has no minimum population. Never retain the old snapshot past TTL.
    const previous=db.prepare('SELECT count(*) n FROM roles WHERE batch=? AND cls IS NOT NULL').get(last.id);
    const heads=db.prepare('SELECT dungeon FROM pages WHERE batch=? AND page=0 AND teams>0').all(last.id);
    const lostMostPlayers=stats.players<previous.n/4;
    degraded=lostMostPlayers||heads.some(r=>counts.get(r.dungeon+'/0')===0);
  }
  if(invalid||degraded||pages!==row.expected||!stats.players||now-row.started>BUILD_TTL){
    db.prepare('DELETE FROM batches WHERE id=?').run(batch);
    throw Error('INCOMPLETE');
  }
  db.exec('BEGIN IMMEDIATE');
  try{
    db.prepare("UPDATE batches SET finished=?,status='ready' WHERE id=?").run(now,batch);
    db.prepare('DELETE FROM batches WHERE id<>?').run(batch);
    db.exec('COMMIT');
  }catch(err){db.exec('ROLLBACK');throw err}
  return {...stats,pages};
}
async function refresh(db,{
  now=Date.now,config=seasons.byId(seasons.live),read=getPage,log=()=>{},
  sleep=delay,pace=10000,jobs=jobList(config),signal
}={}){
  const start=now(),owner=crypto.randomUUID();
  const got=db.prepare(`UPDATE schedule SET owner=?,locked_until=?
    WHERE id=1 AND locked_until<=? AND next_at<=?`).run(owner,start+90000,start,start);
  if(!got.changes)return {skipped:true};
  let next=start+15*60000;
  try{
    const until=Date.parse(config.until);
    if(start<Date.parse(config.start)||start>=until)throw Error('CHECK_SEASON');
    const batch=begin(db,config,start,jobs.length);
    const done=new Set(db.prepare('SELECT dungeon,page FROM pages WHERE batch=?').all(batch).map(r=>r.dungeon+'/'+r.page));
    const queue=jobs.filter(j=>!done.has(j.dungeon+'/'+j.page));
    const lease=db.prepare('UPDATE schedule SET locked_until=? WHERE owner=?');
    let count=done.size;
    // A single request at a time. Never continue other dungeon pages past a rate limit.
    for(let i=0;i<queue.length;i++){
      if(i&&pace)await sleep(pace,undefined,{signal});
      signal?.throwIfAborted();
      if(now()>=until)throw Error('CHECK_SEASON');
      if(!lease.run(now()+90000,owner).changes)throw Error('LEASE_LOST');
      const job=queue[i];
      let projection;
      try{
        projection=await read(job,signal);
      }catch(err){
        if(signal?.aborted||err.status===429||err.retry>60000||
            (err.status>=400&&err.status<500)||/^WRONG_/.test(err.message))throw err;
        if((job.attempt||0)>=2)throw err;
        queue.push({...job,attempt:(job.attempt||0)+1});
        continue;
      }
      if(now()>=until)throw Error('CHECK_SEASON');
      if(!lease.run(now()+90000,owner).changes)throw Error('LEASE_LOST');
      savePage(db,batch,job,projection,now());
      if(++count%40===0)log('pages',count,jobs.length);
    }
    const result=publish(db,batch,now(),jobs);
    next=start+REFRESH;
    return result;
  }catch(err){
    next=signal?.aborted?now():now()+Math.max(15*60000,err.retry||0);
    if([400,401,403,404].includes(err.status)||/^WRONG_|^CHECK_SEASON/.test(err.message))
      next=Math.max(next,now()+REFRESH);
    log('next',next);
    throw err;
  }finally{
    db.prepare("UPDATE schedule SET owner='',locked_until=0,next_at=? WHERE owner=?").run(next,owner);
  }
}
// Timer checks only the local queue. Outbound requests require a due job and a lease.
function startDirectory(dir,options={}){
  const db=openDatabase(dir);
  const {lookup}=require('./mythicDirectory.cjs');
  const controller=new AbortController();
  let busy=false,stopped=false,timer,job;
  const tick=async()=>{
    if(stopped||busy)return;
    busy=true;
    try{
      const now=Date.now();
      db.prepare('DELETE FROM batches WHERE started<=?').run(now-MAX_AGE);
      const state=db.prepare('SELECT * FROM schedule WHERE id=1').get();
      if(state.next_at<=now && state.locked_until<=now){
        job=refresh(db,{...options,signal:controller.signal});
        const result=await job;
        if(!result.skipped)options.log?.('ready',result);
      }
    }catch(e){options.log?.('paused',e.status||'check-source')}
    finally{
      busy=false;
      if(!stopped)timer=setTimeout(tick,30000).unref();
    }
  };
  if(options.auto!==false)void tick();
  return {
    search:input=>lookup(db,input,{partial:!!options.partial}),
    async close(){stopped=true;controller.abort();clearTimeout(timer);await job?.catch(()=>{});db.close()}
  };
}
module.exports={openDatabase,projectPage,refresh,dbFile,jobList,MAX_AGE,BUILD_TTL,REFRESH,PAGES,normalize,startDirectory};
