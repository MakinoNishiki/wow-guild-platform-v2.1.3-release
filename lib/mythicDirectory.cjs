'use strict';

// REQ-257. Names and realm slugs support discovery only, never account ownership.
const classes=['战士','圣骑士','猎人','潜行者','牧师','死亡骑士','萨满','法师','术士','武僧','德鲁伊','恶魔猎手','唤魔师'];
const english=['Warrior','Paladin','Hunter','Rogue','Priest','Death Knight','Shaman','Mage','Warlock','Monk','Druid','Demon Hunter','Evoker'];
const types=new Map(english.map((v,i)=>[v,classes[i]]));
for(const label of classes)types.set(label,label);
types.set('萨满祭司','萨满');
types.set('盗贼','潜行者');
const className=label=>types.get(label)||null;
const valid=s=>typeof s==='string'&&/^\p{L}[\p{L}\p{M}]{0,23}$/u.test(s);
const LIMIT=30;
const seasons=require('./mythicSeasons.cjs');
function parseSearch(body){
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['name','cls','offset'].includes(k))||
      !valid(body.name)||(body.cls!==undefined&&!classes.includes(body.cls))||
      (body.offset!==undefined&&(!Number.isSafeInteger(body.offset)||body.offset<0||body.offset>100000||body.offset%LIMIT)))
    throw Object.assign(Error('请检查角色名、职业或页码。'),{status:400,code:'BAD_NAME'});
  return {name:body.name,...(body.cls?{cls:body.cls}:{}),offset:body.offset||0};
}

function lookup(db,query,{now=Date.now(),partial=false,config=seasons.byId(seasons.live)}={}){
  const {MAX_AGE,BUILD_TTL,normalize}=require('./roleDirectorySync.cjs');
  const unavailable=()=>Object.assign(Error('国服角色榜单正在更新，请补填服务器精查。'),{status:503,code:'DIRECTORY_UNAVAILABLE'});
  if(now<Date.parse(config.start)||now>=Date.parse(config.until))throw unavailable();
  const {name,cls='',offset}=parseSearch(query),word=normalize(name);
  // A snapshot read prevents mixed counts/pagination during atomic replacement.
  db.exec('BEGIN');
  try{
    const batch=db.prepare(`SELECT * FROM batches WHERE season=? AND started>? AND updated<=?
      AND (status='ready' OR (?=1 AND status='building' AND started>?))
      ORDER BY status='ready' DESC,updated DESC LIMIT 1`).get(config.id,now-MAX_AGE,now,Number(partial),now-BUILD_TTL);
    if(!batch)throw unavailable();
    const id=batch.id;
    const state=db.prepare('SELECT next_at,locked_until FROM schedule WHERE id=1').get();
    const retryAt=state.next_at>now&&state.locked_until<=now&&
      (batch.status!=='ready'||db.prepare("SELECT 1 FROM batches WHERE status='building'").get())?state.next_at:null;
    const summary=db.prepare('SELECT COUNT(*) pagesDone,COUNT(DISTINCT dungeon) boardsDone FROM pages WHERE batch=?').get(id);
    if(!summary.pagesDone)throw unavailable();
    const totals=db.prepare('SELECT COUNT(*) players,COUNT(DISTINCT slug) servers FROM roles WHERE batch=? AND cls IS NOT NULL').get(id);
    const filtered=db.prepare(`SELECT cls,COUNT(*) n FROM roles WHERE batch=? AND cls IS NOT NULL AND instr(keyword,?)>0 GROUP BY cls`).all(id,word);
    const total=filtered.reduce((n,x)=>n+(!cls||cls===x.cls?x.n:0),0);
    const rows=db.prepare(`SELECT name,realm,slug,cls,'board' AS source FROM roles
      WHERE batch=? AND cls IS NOT NULL AND instr(keyword,?)>0 AND (?='' OR cls=?)
      ORDER BY CASE WHEN keyword=? THEN 0 WHEN instr(keyword,?)=1 THEN 1 ELSE 2 END,
        keyword,realm,slug LIMIT ? OFFSET ?`).all(id,word,cls,cls,word,word,LIMIT,offset);
    return {rows,total,retryAt,limit:LIMIT,offset,classes:classes.filter(c=>filtered.some(x=>x.cls===c)),
      ...summary,...totals,boardsTotal:config.dungeons.length,pagesTotal:batch.expected,
      complete:batch.status==='ready',asOf:batch.finished||batch.updated,seasonName:config.name};
  }finally{db.exec('ROLLBACK');}
}
module.exports={className,valid,parseSearch,lookup};
