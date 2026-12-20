'use strict';
// Local, data-only reference for matching the equip slot, stat type and budget weights.
const {openLocal,SRC,BUILD,OUT} = require('./build-sockets.cjs');
const {tableReader} = require('../req231-trading-post/scan-appearances.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.join(process.env.LOCALAPPDATA,'WoWButler/preview/loot-refresh');
async function load(){
  const source=await openLocal();
  const get=tableReader(source);
  const base=await get('Item');
  const Data=require(path.join(SRC,'buffer.js'));
  source.cache.getFile=async name=>{
    assert.equal(name,'ItemSparse.dbd');
    return new Data(fs.readFileSync(path.join(OUT,'room-data',name)));
  };
  const sparse=await get('ItemSparse');
  const targets=JSON.parse(fs.readFileSync(path.join(dir,'catalog.json'),'utf8')).rows.map(r=>r.id);
  targets.push(239031,239032,239033,239034,239035,239036,239037);
  const out={};
  for(const id of targets){
    const item=base.getRow(id);
    const s=sparse.getRow(id);
    assert(item&&s,'Missing item '+id);
    out[id]={name:s.Display_lang,inv:item.InventoryType,class:item.ClassID,subclass:item.SubclassID,
      quality:s.OverallQualityID,level:s.ItemLevel,
      types:s.StatModifier_bonusStat,weights:s.StatPercentEditor,socketPct:s.StatPercentageOfSocket};
  }
  assert.equal(out[268265].weights.filter(v=>v===4375).length,4);
  fs.writeFileSync(path.join(dir,'item-weights.json'),JSON.stringify(out));
  console.log(BUILD,Object.keys(out).length,'items checked',out[268265]);
}
load().catch(err=>{console.error(err);process.exitCode=1});
