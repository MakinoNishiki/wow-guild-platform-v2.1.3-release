'use strict';
// The preview uses the anonymous RPC output from the isolated migration.
// Only artwork, class suitability, name aliases and higher-key simulations
// come from the independent preview resources. Never serve the raw export.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {check,index}=require('../../scripts/check-loot-release.cjs');
module.exports=function feed(root){
  const read=name=>JSON.parse(fs.readFileSync(path.join(root,name+'.json'),'utf8'));
  const rows=read('reconciled'),levels=read('levels'),slots=read('sockets'),catalog=read('catalog');
  const reference=JSON.parse(fs.readFileSync(index,'utf8'));
  assert.equal(reference.build,levels.build);
  assert.equal(reference.build,slots.build);
  assert.deepEqual(check(rows,reference).issues,[],'Run verify-data.cjs before preview');
  const ids=new Map(rows.map(r=>[+r.official_item_id,r]));
  assert.equal(catalog.rows.length,ids.size);
  for(const entry of catalog.rows){
    const id=levels.aliases[entry.id]||entry.id;
    const row=ids.get(id);
    assert(row && entry.source===row.source && entry.instance===row.instance_name && entry.boss===row.boss_name,'Source mismatch '+id);
    ids.delete(id);
    if(entry.id!==id){
      entry.originalId=entry.id;
      entry.id=id;
    }
    assert(entry.name===row.item_name||entry.aliases.includes(row.item_name),'Name mismatch '+id);
    assert.equal(row.fixed_sockets,slots.items[id]?.sockets||0);
    entry.icon=row.icon_id;
    entry.ilvl=row.ilvl;
    entry.effect=row.effect;
    if(!row.ilvl_tiers) continue;
    for(const kind of ['primary','secondary'])entry[kind]=Object.entries(row[kind+'_values']||{});
    const item=levels.items[id];
    assert.deepEqual(item.map(t=>t.key).sort(),Object.keys(row.ilvl_tiers).sort());
    for(const tier of item){
      tier.ilvl=row.ilvl_tiers[tier.key];
      for(const k of ['primary','secondary'])tier[k]=row[k+'_tiers']?.[tier.key]||{};
      if(row.stamina_tiers){
        slots.items[id].stamina[tier.ilvl]=row.stamina_tiers[tier.key];
        slots.items[id].effectsByLevel[tier.ilvl]=row.effect_tiers[tier.key].split('\n');
      }
    }
  }
  assert.equal(ids.size,0);
  delete slots.effects;
  return new Map([['catalog',catalog],['levels',levels],['sockets',slots]].map(([k,v])=>['/'+k+'.json',Buffer.from(JSON.stringify(v))]));
};
