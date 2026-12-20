'use strict';
// Only read the addon's adventure journal snapshot. Never execute SavedVariables
// or export account identifiers, character information or paths.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(process.env.LOCALAPPDATA, 'WoWButler/preview/loot-refresh');
const stats = new Set(['力量', '智力', '敏捷', '爆击', '暴击', '急速', '精通', '全能']);
const tiers = {lfr:'随机', normal:'普通', heroic:'英雄', mythic:'史诗'};
const scan = '20261017-160750';
const source = 'WoWButlerExporter 1.0.28 · 12.1.5.70448 · 2026-10-17';
// Midnight 12.1.7 source table, split end-of-run vs vault. The +10
// reward levels apply to all higher keys in this season.
const guide = 'https://www.wowhead.com/guide/midnight/mythic-plus-season-overview';
const gun = 'https://nether.wowhead.com/tooltip/item/271680?dataEnv=1&locale=0&ilvl=292';
const keystones = [[2,295,305],[3,295,305],[4,298,308],[5,302,308],[6,305,311],
  [7,305,315],[8,308,315],[9,308,315],[10,311,318]].map(([level,drop,vault])=>({level,drop,vault}));

function snapshot() {
  const base = 'C:/Azeroth/World of Warcraft/_retail_/WTF/Account';
  const files = process.argv[2] ? [process.argv[2]] : fs.readdirSync(base).map(name=>
    path.join(base,name,'SavedVariables','WoWButlerExporter.lua'));
  for(const file of files) {
    if(!fs.existsSync(file)) continue;
    const text=fs.readFileSync(file,'utf8');
    if(text.includes('["run_id"] = "'+scan+'"') && text.includes('["build"] = "70448"')) return text;
  }
  throw Error('Expected 12.1.5.70448 scan not present. Supply the original WoWButlerExporter.lua file.');
}

function journal(text) {
  const found = [];
  const stack = [];
  for(const l of text.split(/\r?\n/)) {
    const s=l.trim();
    if(/^(?:[\w]+ = |\[(?:"[^"]+"|\d+)\] = )?\{$/.test(s)) {
      const key=s.match(/^\["([^"]+)"\]/)?.[1];
      const obj=Object.create(null);
      if(key&&stack.length) stack.at(-1)[key]=obj;
      stack.push(obj);
    }else if(s==='},'||s==='}') {
      const obj=stack.pop();
      if(obj?.id && obj.ilvl_tiers) found.push(obj);
    }else if(stack.length) {
      const m=s.match(/^\["([^"]+)"\] = (\d+),$/);
      if(m) stack.at(-1)[m[1]]=Number(m[2]);
    }
  }
  assert.equal(found.length,366,'Unexpected journal size');
  return found;
}

function statBag(raw) {
  return Object.fromEntries(Object.entries(raw||{}).filter(([stat,value]) =>
    stats.has(stat)&&Number.isSafeInteger(value)&&value>0));
}

function build() {
  const catalog=JSON.parse(fs.readFileSync(path.join(dir,'catalog.json'),'utf8'));
  const ids=new Map(catalog.rows.filter(r=>r.season==='S2').map(r=>[r.id,r]));
  const items={};
  for(const row of journal(snapshot())) {
    const item=ids.get(row.id);
    if(!item) continue;
    const records=[];
    for(const [key,label] of Object.entries(tiers)){
      const ilvl=row.ilvl_tiers[key];
      if(!Number.isSafeInteger(ilvl)||ilvl<=0) continue;
      const primary=statBag(row.primary_tiers?.[key]);
      const secondary=statBag(row.secondary_tiers?.[key]);
      records.push({key,label,ilvl,primary,secondary,source:'手册实测'});
    }
    if(!records.length) continue;
    if(items[row.id]) assert.deepEqual(items[row.id],records,'Conflicting difficulties '+row.id);
    items[row.id]=records;
  }
  assert.deepEqual(items[268265].map(t=>t.ilvl),[289,302,315,344]);
  assert.deepEqual(items[268265].map(t=>Object.values(t.secondary)),[76,83,91,107].map(n=>[n,n,n,n]));
  // The original scan retained the old normal-only stat lines for seven pieces.
  // Never apply their level-63 values to the alternate versions. The current
  // lookup uses the actual 292 tooltip evidence transcribed in migration 29.
  const aliases={159254:239031,159257:239032,159318:239033,159370:239034,
    159374:239035,159424:239036,159439:239037};
  const evidence=fs.readFileSync(path.resolve(__dirname,'../../sql/29_s2_temple_remnant_fix.sql'),'utf8');
  for(const [oldID,newID] of Object.entries(aliases)){
    const old=ids.get(Number(oldID));
    assert.equal(old.instance,'塞塔里斯神庙');
    assert.deepEqual(items[oldID].map(r=>r.ilvl),[63]);
    const clause=evidence.split("UPDATE public.dungeon_loot SET official_item_id='"+newID+"',")[1]?.split(';')[0];
    assert(clause?.includes("WHERE item_name='"+old.name+"'"),'Equipment mismatch '+newID);
    const primary=JSON.parse(clause.match(/primary_values='([^']+)'/)[1]);
    const secondary=JSON.parse(clause.match(/secondary_values='([^']+)'/)[1]);
    items[newID]=[{key:'mythic',label:'史诗',ilvl:292,primary,secondary,source:'手册截图 · SQL 29'}];
  }
  // The gun is present in the current journal at difficulties 2 and 23 but was
  // absent in the old scan. Check the specified item level, not the base stats.
  assert.equal(ids.get(271680).name,'罪炽连发枪');
  assert.equal(ids.get(271680).ilvl,292);
  assert(!items[271680]);
  items[271680]=[{key:'mythic',label:'史诗',ilvl:292,primary:{敏捷:128},
    secondary:{爆击:109,全能:58},source:'Wowhead · 装等 292'}];
  const summary={};
  for(const row of ids.values()){
    const records=items[aliases[row.id]||row.id]||[];
    const key=row.source+' '+records.map(t=>t.ilvl).join(',');
    summary[key]=(summary[key]||0)+1;
  }
  console.log({items:Object.keys(items).length,summary});
  fs.writeFileSync(path.join(dir,'journal.json'),JSON.stringify({source,guide,gun,keystones,aliases,items}));
}
if(require.main===module)build();
