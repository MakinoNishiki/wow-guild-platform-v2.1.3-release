// Generate outside the checkout. No DB connection. Test against a disposable PGlite twice.
'use strict';
const path=require('node:path'), fs=require('node:fs'), assert=require('node:assert/strict');
const base=path.join(process.env.LOCALAPPDATA,'WoWButler');
const raw=require(path.join(base,'preview/loot-refresh/raw.json'));
const earlier=fs.readFileSync(path.join(base,'diagnostics/loot-s1-20261220/s1-reviewed.sql'),'utf8');
const rows=require('./bonus-check.cjs').load().tierSets.map(t=>{
  const {id,season_id,class_id,spec_id,set_name,bonus_2,bonus_4}=t;
  const old=raw.tierSets.find(x=>x.id===id);
  assert(old && old.class_id===class_id && old.season_id===season_id && old.spec_id===spec_id && old.set_name===set_name);
  return {id,season_id,class_id,spec_id,set_name,bonus_2,bonus_4,before2:old.bonus_2,before4:old.bonus_4};
});
assert.equal(rows.length,80);
const json=a=>"'"+JSON.stringify(a).replaceAll("'","''")+"'::jsonb";
const patch=earlier.trim().replace(/COMMIT;$/, '')+`
-- BUG-188. Reject conflicting changes to descriptions.
LOCK TABLE public.tier_sets IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE desired_bonuses ON COMMIT DROP AS
SELECT * FROM jsonb_to_recordset(${json(rows)})
AS b(id uuid,season_id uuid,class_id uuid,spec_id uuid,set_name text,bonus_2 text,bonus_4 text,before2 text,before4 text);
DO $two$
BEGIN
 IF (SELECT count(*) FROM desired_bonuses d JOIN public.tier_sets t
    USING (id,season_id,class_id,spec_id,set_name)
    WHERE (t.bonus_2,t.bonus_4)=(d.before2,d.before4) OR (t.bonus_2,t.bonus_4)=(d.bonus_2,d.bonus_4))<>80
 THEN RAISE EXCEPTION 'season or spec changed, check revised text'; END IF;
 UPDATE public.tier_sets t SET bonus_2=d.bonus_2,bonus_4=d.bonus_4,updated_at=now()
 FROM desired_bonuses d WHERE t.id=d.id AND (t.bonus_2,t.bonus_4) IS DISTINCT FROM (d.bonus_2,d.bonus_4);
 IF (SELECT count(*) FROM desired_bonuses JOIN public.tier_sets USING (id,season_id,class_id,spec_id,bonus_2,bonus_4))<>80
 THEN RAISE EXCEPTION 'unexpected tier changes'; END IF;
END;
$two$;
COMMIT;
`;
async function test(){
 const {PGlite}=require(process.env.WB_PGLITE_PATH);
 const db=new PGlite();
 for(const [table,items,schema] of [
   ['game_seasons',raw.seasons,'id uuid,name text,start_date date,is_current boolean,patch_id uuid'],
   ['game_specs',raw.specs,'id uuid,class_id uuid'],['game_classes',raw.classes,'id uuid,name_en text'],
   ['tier_sets',raw.tierSets,'id uuid,season_id uuid,spec_id uuid,class_id uuid,set_name text,bonus_2 text,bonus_4 text,updated_at timestamptz'],
   ['tier_set_pieces',raw.pieces,'tier_set_id uuid,season_id uuid,slot text,item_name text,official_item_id bigint,armor_type text']]){
   await db.exec('CREATE TABLE '+table+' AS SELECT * FROM jsonb_to_recordset('+json(items)+') AS data('+schema+');');
 }
 await db.exec('ALTER TABLE tier_set_pieces ADD UNIQUE(season_id,tier_set_id,slot);');
 for (let i=0;i<2;i++){
   await db.exec(patch);
   const results=(await db.query('select * from tier_sets')).rows;
   assert.equal((await db.query('select count(*)::int n from tier_set_pieces')).rows[0].n,400);
   assert(rows.every(d=>results.some(r=>r.id===d.id&&r.bonus_2===d.bonus_2&&r.bonus_4===d.bonus_4)));
 }
 await db.exec("update tier_sets set bonus_2='revision' where id='"+rows[0].id+"';");
 await assert.rejects(db.exec(patch),/season or spec changed/);
 await db.close();
 const out=path.resolve(process.argv[2]);
 assert(!out.toLowerCase().startsWith(path.resolve(__dirname,'../..').toLowerCase()));
 fs.writeFileSync(out,patch);
 console.log('Validated twice, drift rejected, 400 associations, 80 effects, changed',rows.filter(t=>t.before2!==t.bonus_2||t.before4!==t.bonus_4).length);
}
test().catch(err=>{console.error(err.message);process.exitCode=1;});
