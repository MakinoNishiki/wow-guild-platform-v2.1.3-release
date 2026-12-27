'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {test}=require('node:test');
const {buildRows,compare,groups}=require('./catalog-reconcile.cjs');
const {makeSql,columns,validateMedia}=require('./catalog-batch.cjs');

const dir=process.env.WB_DECOR_TEST_INPUT || path.join(process.env.LOCALAPPDATA||'','WoWButler/diagnostics/decor-sync');
const available=fs.existsSync(path.join(dir,'preview.json'));
const load=name=>JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8'));
const readSql=file=>fs.readFileSync(path.join(__dirname,'../../sql',file),'utf8');

test('disjoint announcement IDs and prices, no placeholders for Winter Veil',()=>{
  const all=groups.flatMap(g=>g.offers);
  assert.equal(all.length,86);
  for(const i of [0,1])assert.equal(new Set(all.map(r=>r[i])).size,86);
  assert.equal(all.filter(r=>r.length===2).length,24);
  assert(all.filter(r=>r.length===3).every(r=>Number.isInteger(r[2])&&r[2]>0));
  assert.throws(()=>makeSql([]));
});

test('approved batch has exactly one model, verified effect metadata and patch for each ID',()=>{
  const evidence=require('./emitters-1217.json');
  const batch=groups.flatMap(g=>g.offers.map(([id])=>id)).sort((a,b)=>a-b);
  assert.equal(evidence.build,'12.1.7.71586');
  assert.deepEqual(evidence.rows.map(row=>row.record_id),batch);
  const env=vm.createContext({window:{}});
  for(const name of ['decorDict','decorIntroducedPatches','decorEffectIds','decorModelManifest','decorFacts']){
    const source=fs.readFileSync(path.join(__dirname,'../../js',name+'.js'),'utf8');
    vm.runInContext(source,env);
    if(name==='decorEffectIds')assert(source.replaceAll('\r','').endsWith(require('./scan_model_effects.cjs').supplement()));
  }
  const {DecorDict,DecorModelManifest,DecorEffectCheckedIds,DecorFacts}=env.window;
  assert.equal(DecorDict.CURRENCY_NAMES[1166],'时空扭曲徽章');
  assert.equal(DecorDict.CURRENCY_NAMES[3361],'缚银');
  for(const row of evidence.rows) {
    const id=row.record_id;
    assert.equal(DecorModelManifest[id]?.assetId,row.asset_id);
    assert.equal(DecorModelManifest[id].blendModes,undefined);
    assert(DecorEffectCheckedIds.has(id));
    assert.equal(DecorFacts.get(id).abilities.includes('effect'),row.particles>0||row.ribbons>0);
    assert.equal(DecorFacts.get(id).patch,'12.1.7');
  }
  assert.equal(evidence.rows.filter(row=>row.particles>0).length,23);
});

test('unknown, conflicting, and missing entries never replace catalog data',()=>{
  const live=[{record_id:1,item_id:11,entry_type:1,name:'one'},{record_id:2,item_id:22,entry_type:1,name:'two'}];
  const input={items:[{id:33}],houses:[{ID:3,ItemID:33,Name_lang:'new'}]};
  const {report,missing}=compare(live,input,[{record_id:1,item_id:333,category_ids:[]},{record_id:4,item_id:22,category_ids:[]}], '2026-12-20');
  assert.deepEqual(report.conflicts,[1,4]);
  assert.deepEqual(report.retain,[1,2]);
  assert.equal(report.review.length,1);
  assert.equal(missing.length,0);
  assert.throws(()=>compare(live.concat(live),input,[],'2026-12-20'));
});

test('real batch, client IDs and facets, news amounts, media, replay and window transitions',
  {skip:!available&&'Run catalog-run.cjs locally first'},()=>{
  const input=load('client');
  input.articles=Object.fromEntries([...new Set(groups.map(g=>g.news))].map(n=>[n,fs.readFileSync(path.join(dir,n+'.html'),'utf8')]));
  const rows=buildRows(input);
  const live=load('preview');
  validateMedia(path.join(dir,'media'),rows);
  const models=new Map(require('./emitters-1217.json').rows.map(r=>[r.record_id,r.asset_id]));
  assert.deepEqual(rows.filter(r=>!r.category_ids.length).map(r=>r.record_id),[31620,31622,31623,31626,31627,31824,31825]);
  for(const row of rows){
    assert.equal(models.get(row.record_id),row.asset_id);
    assert.deepEqual(live.find(x=>x.record_id===row.record_id),row);
    assert(row.tags[row.size] && row.indoors && row.outdoors);
    assert(row.sources.some(x=>x.type==='vendor') && row.sources.some(x=>x.type==='event'));
  }
  const list=rows.map(r=>r.sources[0].price?.[0].currency_id);
  assert.equal(list.filter(id=>id===1166).length,36);
  assert.equal(list.filter(id=>id===3361).length,26);
  assert.equal(list.filter(id=>!id).length,24);
  const winter=compare(live,input,rows,'2026-12-20');
  assert.equal(winter.report.missing,0);
  assert.equal(winter.report.windows.find(r=>r.tag==='经典旧世').window,'待开放');
  assert.equal(compare(live,input,rows,'2026-12-25').report.windows.find(r=>r.tag==='经典旧世').window,'公告期间');
  assert.equal(compare(live,input,rows,'2027-01-03').report.windows[0].window,'该期已过');
  input.articles[24317867]=input.articles[24317867].replaceAll('800','805');
  assert.throws(()=>buildRows(input),/Price changed/);
});

test('Postgres migration adds 86 once, preserves existing rows, rejects collisions and rolls back every change',
  {skip:(!available||!process.env.WB_PGLITE_PATH)&&'Requires private snapshot and WB_PGLITE_PATH'},async()=>{
  const {PGlite}=require(process.env.WB_PGLITE_PATH);
  const db=new PGlite();
  try{
    const preview=load('preview'), live=preview.filter(x=>x.run_id!=='req240-71586-01');
    const rows=preview.filter(x=>x.run_id==='req240-71586-01');
    assert.equal(rows.length,86);
    assert(live.length>=2335);
    const sql=makeSql(rows);
    assert.equal(sql,fs.readFileSync(path.join(dir,'apply.sql'),'utf8'));
    const schema=readSql('30_task049_decor_catalog.sql').match(/CREATE TABLE IF NOT EXISTS decor_catalog \([\s\S]*?\n\);/)[0];
    const extra=readSql('31_task050_decor_sources.sql').match(/ALTER TABLE decor_catalog ADD COLUMN IF NOT EXISTS sources jsonb;/)[0];
    await db.exec(schema+'\n'+extra);
    const cols=columns.join(',');
    await db.query('INSERT INTO decor_catalog ('+cols+') SELECT '+cols+' FROM jsonb_populate_recordset(NULL::decor_catalog,$1::jsonb)',[JSON.stringify(live)]);
    const state=async()=>(await db.query('SELECT * FROM decor_catalog ORDER BY record_id')).rows;
    const before=await state();
    await db.exec(sql);
    const after=await state();
    assert.equal(after.length,before.length+86);
    assert.deepEqual(after.filter(x=>x.run_id!=='req240-71586-01'),before);
    assert.deepEqual(after.filter(x=>x.run_id==='req240-71586-01').map(({collected_at,...row})=>row),rows);
    await db.exec(sql);
    assert.deepEqual(await state(),after);
    const next=structuredClone(rows);
    next[0].record_id=900000;
    next[0].item_id=900001;
    next[0].name="testing O'Brian's '\" $$";
    next.at(-1).item_id=900002;
    await assert.rejects(db.exec(makeSql(next)),/drift/);
    await db.exec('ROLLBACK');
    assert.deepEqual(await state(),after);
    next[0].item_id=rows[0].item_id;
    await assert.rejects(db.exec(makeSql(next)),/Duplicate/);
    await db.exec('ROLLBACK');
    assert.deepEqual(await state(),after);
  }finally{await db.close()}
});
