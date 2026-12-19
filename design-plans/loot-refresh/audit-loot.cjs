'use strict';
// BUG-160. Read-only comparison of the S2 release and the client-backed reference.
// Default is offline. --live reads the same public feed as the site. --check
// exits nonzero on unresolved S2 rows. --before-73 only compares the legacy
// input snapshot. It can never attest to an upgraded RPC or authorize a write.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.join(process.env.LOCALAPPDATA,'WoWButler/preview/loot-refresh');
const read=name=>JSON.parse(fs.readFileSync(path.join(root,name+'.json'),'utf8'));
const live=process.argv.includes('--live');
async function source(before) {
  if(!live) return [read('raw').rows,read('boss_loot'),read('dungeon_loot')];
  async function json(url,opts={}) {
    const res=await fetch(url,{...opts,signal:AbortSignal.timeout(15000),redirect:'error'});
    if(!res.ok) throw Error('Public lookup failed: '+res.status);
    return res.json();
  }
  const config=await json('https://wow.ddctl.com/api/supabase-config');
  const base=config.url||config.supabaseUrl;
  assert.equal(new URL(base).origin,'https://api.ddctl.com');
  const anon=config.anonKey||config.supabaseAnonKey;
  assert.ok(anon);
  const headers={apikey:anon,Authorization:'Bearer '+anon,'Content-Type':'application/json'};
  const api=base.replace(/\/$/,'')+'/rest/v1/';
  return Promise.all([
    json(api+'rpc/get_public_loot_detail',{headers,method:'POST',body:'{}'}),
    json(api+'boss_loot?select=id,official_item_id',{headers}),
    json(api+'dungeon_loot?select=id,official_item_id',{headers}),
    ...(before?[json(api+'game_seasons?select=id&is_current=eq.true',{headers})]:[])
  ]);
}
const canonical=values=>Object.entries(values||{}).map(([k,n])=>[k.replace('暴击','爆击'),n])
  .sort(([a],[b])=>a.localeCompare(b,'zh-CN')).map(([name,n])=>name+' '+n).join('、');
const csv=s=>'"'+String(s??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';
async function run(){
  const before=process.argv.includes('--before-73');
  if(before&&(!live||process.argv.includes('--check')))throw Error('Use --live --before-73 without --check');
  const [rows,raid,dungeon,current]=await source(before);
  if(before){
    const raw=read('raw');
    const sorted=arr=>arr.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id),'en'));
    const compare=(a,b)=>require('node:util').isDeepStrictEqual(sorted(a),sorted(b));
    const sameIds=(arr,source)=>{
      const ids=new Set(raw.rows.filter(l=>l.source===source).map(l=>l.id));
      const select=list=>list.filter(r=>ids.has(r.id));
      const got=select(arr);
      return got.length===ids.size && new Set(got.map(r=>r.id)).size===ids.size &&
        compare(got,select(read(source==='raid'?'boss_loot':'dungeon_loot')));
    };
    const checks=[
      ['当前赛季',compare(current,raw.seasons.filter(s=>s.is_current).map(({id})=>({id})))&&current.length===1],
      ['公开记录',rows.length===638&&compare(rows,raw.rows)],
      ['团本编号',sameIds(raid,'raid')],
      ['地下城编号',sameIds(dungeon,'dungeon')]
    ];
    const failed=checks.filter(([,ok])=>!ok).map(([name])=>name);
    if(failed.length){
      console.error('SQL 73 前置数据有变化，须重新核验：'+failed.join('、'));
      process.exitCode=2;
    }else console.log('SQL 73 前置核对通过。当前赛季、638 行公开数据及编号与原始快照一致。未执行迁移。');
    return;
  }
  const dictionary={raid:new Map(raid.map(x=>[x.id,+x.official_item_id])),dungeon:new Map(dungeon.map(x=>[x.id,+x.official_item_id]))};
  const ref=read('levels'), fixed=read('sockets'), original=read('raw');
  assert.equal(ref.build,fixed.build);
  const seasons=new Map(original.seasons.map(s=>[s.id,s.name]));
  const out=[['赛季','类型','副本','首领','线上物品 ID','核对物品 ID','名称','检查结果','线上装等','手册参考档','线上主属性','参考主属性','线上副属性','参考副属性','同一行史诗档副属性','固定槽参考','附加检查','参考依据']];
  const counts={},issues=[],seen=new Set();
  const keys=rows.map(r=>[r.season_id,r.source,r.instance_id,r.boss_id,dictionary[r.source].get(r.id)].join('/'));
  const frequencies=keys.reduce((m,k)=>m.set(k,(m.get(k)||0)+1),new Map());
  const stats=['primary','secondary'];
  for (const [i,row] of rows.entries()) {
    const id=dictionary[row.source].get(row.id);
    assert.ok(id,'Unknown item mapping. Refresh the public feed and reference index.');
    const season=seasons.get(row.season_id);
    assert.ok(season,'New season needs its own baseline');
    const target=season==='S2'?(ref.aliases[id]||id):id;
    const t=season==='S2'?ref.items[target]?.find(x=>x.key==='mythic'):null;
    const matches=key=>canonical(row[key+'_values'])===canonical(t?.[key]);
    const tiers=key=>canonical(row[key+'_tiers']?.mythic)===canonical(t?.[key]);
    const flags=[];
    if(frequencies.get(keys[i])>1)flags.push('同副本同首领同 ID 重复');
    if(fixed.effects?.[target] && row.effect?.trim()!==fixed.effects[target].text.trim())flags.push('特效需复核');
    if(fixed.items[target]?.effectsByLevel && (row.effect?.match(/装备：/g)||[]).length<2)flags.push('第二条装备效果缺失');
    let result;
    if(season==='S1')result='往期缺分档基准';
    else if(!t)result='参考档缺失';
    else if(id!==target)result='返场 ID 待核对';
    else if(!row.ilvl)result='装等缺失';
    else if(row.ilvl!==t.ilvl)result='装等冲突';
    else if(!stats.every(tiers))result=stats.some(k=>row[k+'_tiers']?.mythic)?'史诗档与参考不符':'史诗档缺失';
    else if(!stats.every(matches))result='展示值与本行史诗档不符';
    else result='主副属性比对一致';
    counts[result]=(counts[result]||0)+1;
    if(season==='S2'){
      seen.add(target);
      if(result!=='主副属性比对一致'||flags.length)issues.push(id);
    }
    out.push([season,row.source==='raid'?'团本':'大秘境',row.instance_name,row.boss_name,id,target,row.item_name,result,
      row.ilvl,t?.ilvl,canonical(row.primary_values),canonical(t?.primary),canonical(row.secondary_values),
      canonical(t?.secondary),canonical(row.secondary_tiers?.mythic),fixed.items[target]?.sockets||'',flags.join('、'),t?.source]);
  }
  const missing=read('catalog').rows.filter(r=>r.season==='S2'&&!seen.has(ref.aliases[r.id]||r.id));
  const name=live?'公开掉落核对.csv':'快照掉落核对.csv';
  fs.writeFileSync(path.join(root,name),'\uFEFF'+out.map(line=>line.map(csv).join(',')).join('\r\n'));
  console.log({mode:live?'live':'snapshot',rows:rows.length,S2:seen.size,counts,missing:missing.map(x=>x.id)});
  if(process.argv.includes('--check')&&(issues.length||missing.length))process.exitCode=2;
}
run().catch(err=>{console.error(err.message);process.exitCode=1});
