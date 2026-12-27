'use strict';
// SQL is an output for an independently backed-up, reviewed import. No database
// URL, production credentials or automatic execution path in this worker.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {hash}=require('./catalog-client.cjs');

const columns=['record_id','entry_type','item_id','name','icon_file_id','asset_id','model_scene_id',
  'quality','size','placement_cost','category_ids','subcategory_ids','source_text','tags','indoors',
  'outdoors','can_customize','first_acquisition_bonus','client_version','run_id','sources'];

function validateMedia(directory,target) {
  const manifest=JSON.parse(fs.readFileSync(path.join(directory,'manifest.json'),'utf8'));
  const images=new Map(manifest.files.map(f=>[f.path,f]));
  const rows=new Map(manifest.rows.map(r=>[r.record_id,r]));
  assert.equal(manifest.build,'12.1.7.71586');
  assert.equal(rows.size,target.length);assert.equal(rows.size,manifest.rows.length);
  assert.equal(images.size,manifest.files.length);
  const checked=new Set();
  for(const row of target){
    const meta=rows.get(row.record_id);
    for(const key of ['item_id','icon_file_id','asset_id','name'])assert.equal(meta?.[key],row[key],'Media mismatch '+row.record_id+' '+key);
    for(const name of ['assets/decor-icons/'+row.icon_file_id+'.png','assets/decor-models/catalog/'+row.asset_id+'.glb']){
      if(checked.has(name))continue;
      const f=images.get(name);
      assert(f,'Missing '+name);
      const bytes=fs.readFileSync(path.join(directory,name));
      assert.equal(bytes.length,f.bytes);assert.equal(hash(bytes),f.sha256);
      if(name.endsWith('.glb')){
        assert.equal(bytes.toString('ascii',0,4),'glTF');
        assert.equal(bytes.readUInt32LE(4),2);
        assert.equal(bytes.readUInt32LE(8),bytes.length);
      }else{
        assert.equal(bytes.toString('ascii',1,4),'PNG');
        assert(bytes.readUInt32BE(16)>=256&&bytes.readUInt32BE(20)>=256);
      }
      checked.add(name);
    }
  }
  return {files:checked.size,manifest:hash(fs.readFileSync(path.join(directory,'manifest.json')))};
}

function makeSql(rows){
  assert(rows.length>0&&rows.length<=86);
  for(const row of rows)assert.deepEqual(Object.keys(row).sort(),[...columns].sort());
  const payload=JSON.stringify(rows).replaceAll("'","''");
  const keys=columns.join(',');
  const mismatch=columns.map(k=>'d.'+k+' IS DISTINCT FROM e.'+k).join(' OR\n    ');
  return [
    '-- REQ-240, inserts only. Back up decor_catalog and verify matching image/model assets before applying.',
    'BEGIN;',
    "SET LOCAL lock_timeout='5s';",
    "SET LOCAL statement_timeout='60s';",
    'SET LOCAL standard_conforming_strings=on;',
    'LOCK TABLE public.decor_catalog IN SHARE ROW EXCLUSIVE MODE;',
    'CREATE TEMP TABLE decor240 ON COMMIT DROP AS',
    'SELECT '+keys+' FROM jsonb_populate_recordset(NULL::public.decor_catalog,',
    "'"+payload+"'::jsonb);",
    'ALTER TABLE decor240 ADD PRIMARY KEY(record_id), ADD UNIQUE(item_id), ADD UNIQUE(name);',
    'DO $guard$ BEGIN',
    ' IF (SELECT count(*) FROM decor240) <> '+rows.length+' OR EXISTS (SELECT 1 FROM decor240 WHERE entry_type IS DISTINCT FROM 1 OR',
    "    run_id IS DISTINCT FROM 'req240-71586-01' OR item_id IS NULL OR icon_file_id IS NULL OR asset_id IS NULL OR",
    "    jsonb_array_length(sources) < 2 OR sources IS NULL) THEN RAISE EXCEPTION 'Unexpected import'; END IF;",
    ' IF EXISTS (SELECT 1 FROM public.decor_catalog d JOIN decor240 e ON (d.item_id=e.item_id OR d.name=e.name)',
    "    WHERE d.record_id<>e.record_id AND d.entry_type=1) THEN RAISE EXCEPTION 'Duplicate décor identity'; END IF;",
    'END $guard$;',
    'INSERT INTO public.decor_catalog ('+keys+') SELECT '+keys+' FROM decor240',
    'ON CONFLICT (record_id) DO NOTHING;',
    'DO $verify$ BEGIN',
    ' IF EXISTS (SELECT 1 FROM decor240 e LEFT JOIN public.decor_catalog d USING(record_id) WHERE',
    '    '+mismatch+") THEN RAISE EXCEPTION 'Release record drift, rolling back'; END IF;",
    'END $verify$;',
    'SELECT count(*) AS verified_rows FROM public.decor_catalog d JOIN decor240 e USING(record_id);',
    'COMMIT;',''
  ].join('\n');
}

module.exports={validateMedia,makeSql,columns};
