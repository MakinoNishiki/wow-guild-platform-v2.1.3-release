'use strict';
// REQ-257. Read-only diagnostic for the opt-in local cache. No player identifiers.
const {DatabaseSync}=require('node:sqlite');
const {dbFile,MAX_AGE}=require('../lib/roleDirectorySync.cjs');
const catalog=require('../lib/mythicSeasons.cjs');
const dir=require('../lib/roleDirectoryPath.cjs').directoryPath();
if(!dir||!require('node:path').isAbsolute(dir))throw Error('请指定 WB_CN_DIRECTORY 缓存目录。');
const db=new DatabaseSync(dbFile(dir),{readOnly:true});
const now=Date.now(),config=catalog.byId(catalog.live);
const time=ms=>ms?new Date(ms).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hourCycle:'h23'}):null;
try{
  db.exec('PRAGMA busy_timeout=2000; BEGIN');
  const state=db.prepare('SELECT locked_until,next_at FROM schedule WHERE id=1').get();
  const rounds=db.prepare('SELECT * FROM batches WHERE season=? ORDER BY id DESC').all(config.id);
  console.log(JSON.stringify({
    season:config.name,now:time(now),updating:state.locked_until>now,next:time(state.next_at),
    cache:rounds.map(b=>({
      status:b.status,started:time(b.started),updated:time(b.updated),expires:time(b.started+MAX_AGE),
      pagesTotal:b.expected,skippedRows:b.rejected,
      ...db.prepare('SELECT count(*) pages,count(distinct dungeon) dungeons,sum(teams) teamEntries FROM pages WHERE batch=?').get(b.id),
      ...db.prepare('SELECT count(*) players,count(distinct slug) realms,count(distinct cls) classes FROM roles WHERE batch=? AND cls IS NOT NULL').get(b.id),
      conflicts:db.prepare('SELECT count(*) n FROM roles WHERE batch=? AND cls IS NULL').get(b.id).n
    }))
  },null,2));
}finally{db.close()}
