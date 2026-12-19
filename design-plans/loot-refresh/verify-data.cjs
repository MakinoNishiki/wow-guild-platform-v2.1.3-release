'use strict';
// Exercise the reviewed migration using the anonymous game dictionary only.
// Never connect to an external DB. Set WB_PGLITE_PATH to a local PGlite package.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {PGlite}=require(process.env.WB_PGLITE_PATH||'@electric-sql/pglite');
const {makeIndex,index,check,journalEffect}=require('../../scripts/check-loot-release.cjs');
const dir=path.join(process.env.LOCALAPPDATA,'WoWButler/preview/loot-refresh');
const read=f=>JSON.parse(fs.readFileSync(path.join(dir,f+'.json'),'utf8'));
const sql=fs.readFileSync(path.join(__dirname,'../../sql/73_bug160_loot_reconcile.sql'),'utf8');
const ids=new Map([...read('boss_loot'),...read('dungeon_loot')].map(x=>[x.id,Number(x.official_item_id)]));
const raw=read('raw'), catalog=read('catalog').rows, levels=read('levels'), sockets=read('sockets');
const cols='id uuid PRIMARY KEY, boss_id uuid, item_name text, slot text, item_type text, icon_id int, ilvl int, primary_stats text[], secondary_stats text[], primary_values jsonb, secondary_values jsonb, primary_tiers jsonb, secondary_tiers jsonb, effect text, note text, venomcurse text';
async function seed(db) {
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE TABLE game_raids (id uuid PRIMARY KEY, season_id uuid, name text, type text);'+
   'CREATE TABLE game_dungeons (id uuid PRIMARY KEY, season_id uuid, name text); CREATE TABLE game_bosses (id uuid PRIMARY KEY, raid_id uuid, name text,boss_order int);'+
   'CREATE TABLE boss_loot ('+cols+',official_item_id int); CREATE TABLE dungeon_loot ('+cols+',official_item_id text,dungeon_id uuid, UNIQUE(dungeon_id,boss_id,item_name));'+
   'GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon,authenticated;');
  const rows=raw.rows.map(r=>({...r,official_item_id:ids.get(r.id),dungeon_id:r.instance_id}));
  for(const [table,data] of [
    ['game_raids',rows.filter(r=>r.source==='raid').map(r=>({id:r.instance_id,name:r.instance_name,type:r.instance_type,season_id:r.season_id}))],
    ['game_dungeons',rows.filter(r=>r.source==='dungeon').map(r=>({id:r.instance_id,name:r.instance_name,season_id:r.season_id}))],
    ['game_bosses',rows.map(r=>({id:r.boss_id,name:r.boss_name,raid_id:r.source==='raid'?r.instance_id:null}))],
    ['boss_loot',rows.filter(r=>r.source==='raid')],['dungeon_loot',rows.filter(r=>r.source==='dungeon')]
  ])await db.query('INSERT INTO '+table+' SELECT * FROM jsonb_populate_recordset(NULL::'+table+',$1::jsonb) ON CONFLICT(id) DO NOTHING',[JSON.stringify(data)]);
}
function compare(rows){
  assert.equal(rows.length,638);
  const evidence=JSON.parse(fs.readFileSync(process.env.WB_LOOT_EVIDENCE,'utf8'));
  assert.equal(evidence.meta.client+'.'+evidence.meta.build,'12.1.7.71586');
  assert.equal(evidence.unmatched,0);
  const observed=new Map(evidence.rows.map(e=>[Number(e.official_item_id),e]));
  const all=[...catalog,{id:271681,name:'恒常冰封护符',season:'S2',icon:7431122}];
  const checked=check(evidence.rows,makeIndex(rows,{current:raw.seasons.find(x=>x.name==='S2').id,previous:raw.seasons.find(x=>x.name==='S1').id},'12.1.7.71586'),{...evidence.meta,unmatched:evidence.unmatched});
  assert.deepEqual(checked.issues,[]);
  assert.deepEqual(checked.uncovered,{effects:0,stamina:0});
  const index=new Map(rows.map(x=>[+x.official_item_id,x]));
  assert.equal(index.size,638);
  const counts={S1:0,S2:0,tiers:0,sockets:0};
  for(const item of all){
    const id=levels.aliases[item.id]||item.id,x=index.get(id);
    assert.ok(x,'Missing '+id);
    assert.equal(x.item_name,item.name,'zhCN client item name '+id);
    if(id===270170){
      assert.equal(x.item_name,'维克苏尔的涌流腺体');
      assert.equal(x.id,'80cf5054-cfa0-487c-9c68-bd2e454f5e6a');
      assert(item.aliases.includes('维克斯胡尔的涌流腺体'));
    }
    assert.equal(x.icon_id,item.icon);
    assert.equal(x.fixed_sockets,sockets.items[id]?.sockets||0);
    counts[item.season]++;
    if(x.fixed_sockets)counts.sockets++;
    if(item.season==='S1'){
      const old=raw.rows.find(y=>y.id===x.id);
      for(const key of Object.keys(old))if(key!=='icon_id')assert.deepEqual(x[key],old[key],id+' '+key);
      assert.equal(x.ilvl_tiers,null);
      continue;
    }
    const tiers=levels.items[id];
    const current=observed.get(id);
    assert.deepEqual(x.ilvl_tiers,current.ilvl_tiers,id+' ilvl');
    assert.deepEqual(x.stamina_tiers,current.stamina_tiers??null,id+' stamina');
    assert.deepEqual(x.effect_tiers,Object.fromEntries(Object.entries(current.effect_tiers).map(([k,v])=>[k,journalEffect(id,v)])));
    assert.equal(x.effect,x.effect_tiers.mythic||null);
    counts.tiers+=Object.keys(current.ilvl_tiers).length;
    for(const t of tiers||[]){
      assert.equal(x.ilvl_tiers[t.key],t.ilvl);
      for(const k of ['primary','secondary']){
        assert.deepEqual(x[k+'_tiers']?.[t.key]||{},t[k],id+' '+t.key+' '+k);
        if(t.key==='mythic'){
          assert.equal(x.ilvl,t.ilvl);
          assert.deepEqual(x[k+'_values']||{},t[k]);
          assert.deepEqual((x[k+'_stats']||[]).sort(),Object.keys(t[k]).sort());
        }
      }
    }
  }
  assert.equal(counts.tiers,1070);
  const neck=index.get(268265);
  assert.equal(neck.fixed_sockets,2);
  assert.equal(neck.effect_tiers.lfr.split('\n').length,1);
  for(const [k,up,down] of [['normal',337,56],['heroic',367,61],['mythic',433,73]]) {
    assert.ok(neck.effect_tiers[k].includes('提高'+up)&&neck.effect_tiers[k].includes('降低'+down));
  }
  console.log('Client / journal check',counts);
}
async function run(){
 const db=new PGlite();
 const query=async q=>(await db.query(q)).rows[0];
 const rpc=async()=>(await query('select public.get_public_loot_detail() as feed')).feed;
 try{
  await seed(db);
  // A new consumer of the duplicate must stop the migration, before any deletion.
  await db.exec('CREATE TABLE saved_drop (drop_id uuid REFERENCES dungeon_loot(id) ON DELETE CASCADE)');
  await db.exec("INSERT INTO saved_drop VALUES ('e9945a64-33c4-489b-9468-6e272c67af66')");
  await assert.rejects(db.exec(sql),/Review new dungeon_loot references/);
  await db.exec('ROLLBACK');
  assert.equal((await query('SELECT count(*)::int AS n FROM saved_drop')).n,1);
  await db.exec('DROP TABLE saved_drop');
  await db.exec(sql);
  await db.exec('SET ROLE anon');
  const after=await rpc();
  await assert.rejects(db.exec('DELETE FROM public.dungeon_loot'),/permission denied/i);
  await db.exec('RESET ROLE');
  compare(after);
  // Exercise write/readback with a deliberately narrow role in the fixture only.
  await db.exec('BEGIN; CREATE ROLE fixture_editor; GRANT SELECT ON ALL TABLES IN SCHEMA public TO fixture_editor; '+
    'GRANT UPDATE (note) ON public.boss_loot TO fixture_editor; SET LOCAL ROLE fixture_editor');
  await db.exec("UPDATE boss_loot SET note='已复核' WHERE official_item_id=268265");
  await db.exec('SET LOCAL ROLE authenticated');
  assert.equal((await rpc()).find(r=>Number(r.official_item_id)===268265).note,'已复核');
  await db.exec('ROLLBACK');
  assert.deepEqual(await rpc(),after);
  await db.exec(sql);
  assert.deepEqual(await rpc(),after);
  for(const change of [
    "UPDATE dungeon_loot SET secondary_values='{\"精通\":5,\"全能\":4}' WHERE official_item_id='273793'",
    "UPDATE boss_loot SET ilvl_tiers=NULL WHERE official_item_id=268265",
    "UPDATE boss_loot SET secondary_tiers=secondary_tiers-'heroic' WHERE official_item_id=268265",
    "UPDATE dungeon_loot SET primary_tiers=primary_tiers-'normal' WHERE official_item_id='273778'",
    "UPDATE boss_loot SET effect='装备：仅第一条' WHERE official_item_id=268265",
    "UPDATE boss_loot SET fixed_sockets=NULL WHERE official_item_id=268265",
    "UPDATE boss_loot SET fixed_sockets=1 WHERE official_item_id=268265",
    "UPDATE boss_loot SET effect='装备：少了一条',effect_tiers=effect_tiers || '{\"mythic\":\"装备：少了一条\"}' WHERE official_item_id=268265",
    "UPDATE boss_loot SET official_item_id=NULL WHERE official_item_id=268265",
    "UPDATE boss_loot SET secondary_stats=ARRAY['爆击'] WHERE official_item_id=268265",
    "UPDATE boss_loot SET ilvl=318 WHERE official_item_id=268265"
  ])await assert.rejects(db.exec(change),/Loot (tier mismatch|evidence loss)/i);
  await assert.rejects(db.exec("INSERT INTO dungeon_loot(id,dungeon_id,boss_id,item_name,official_item_id) SELECT gen_random_uuid(),dungeon_id,boss_id,'另一个译名',official_item_id FROM dungeon_loot WHERE official_item_id='273778'"),/Duplicate dungeon drop/);
  await db.exec("UPDATE boss_loot SET primary_stats=primary_stats WHERE ilvl_tiers IS NOT NULL; UPDATE dungeon_loot SET secondary_stats=secondary_stats WHERE ilvl_tiers IS NOT NULL");
  await db.exec("UPDATE boss_loot SET note='new note' WHERE official_item_id=268265");
  await assert.rejects(db.exec(sql),/unexpected pre-migration snapshot/);
  await db.exec('ROLLBACK');
  assert.equal((await query('select note from boss_loot where official_item_id=268265')).note,'new note');
  console.log('PASS isolated DB, anonymous read, denied writes, idempotency, stale-import and changed-snapshot rollback');
  const scope={current:raw.seasons.find(x=>x.name==='S2').id,previous:raw.seasons.find(x=>x.name==='S1').id};
  const ref=makeIndex(after,scope,'12.1.7.71586');
  if(process.argv.includes('--write-reviewed-index')){
    fs.writeFileSync(index,JSON.stringify(ref).replace(/,"(\d+)":\{"public":/g,',\n"$1":{"public":')+'\n');
  }
  assert.deepEqual(JSON.parse(fs.readFileSync(index,'utf8')),ref);
  assert.deepEqual(check(after,ref).issues,[]);
  const before=check(raw.rows.map(r=>({...r,official_item_id:ids.get(r.id)})),ref);
  assert.ok(before.issues.some(x=>x.id===268265&&x.reason.includes('特效')));
  assert.ok(before.issues.some(x=>x.id===273793&&x.reason.includes('展示值')));
  assert.ok(before.issues.some(x=>x.id===273778&&x.reason.includes('重复')));
  console.log('PASS release reference and pre-migration negative cases');
  fs.writeFileSync(path.join(dir,'reviewed-B.json'),JSON.stringify(after));
 }finally{await db.close()}
}
module.exports={PGlite,seed,sql};
if(require.main===module)run().catch(e=>{console.error(e.message,e.where||'',e.position||'');process.exitCode=1});
