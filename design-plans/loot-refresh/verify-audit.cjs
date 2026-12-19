'use strict';
// Positive case is a synthetic rescan, not a claim to have opened the game.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {check,index,live,makeIndex}=require('../../scripts/check-loot-release.cjs');
// --portable verifies the checker without any workstation, game or DB files.
// It never writes a baseline and is NOT a replacement for the reviewed snapshot.
const portable=process.argv.includes('--portable');
const root=portable?null:path.join(process.env.LOCALAPPDATA,'WoWButler/preview/loot-refresh');
const approved=require(index);
function fixtures(){
  const {scope,build,entries}=approved;
  const rows=Object.entries(entries).map(([key,entry])=>{
    const id=Number(key);
    const row={id,official_item_id:id,icon_id:id,season_id:entry.item?scope.current:scope.previous};
    if(!entry.item)return row;
    const tiers=entry.tiers||(id===281239?['normal','mythic']:['mythic']);
    const tiered=value=>Object.fromEntries(tiers.map(k=>[k,value]));
    const secondary={急速:1},effect=entry.tiers?'first\nsecond':'';
    return {...row,boss_id:'fixture',source:'raid',ilvl:1,ilvl_tiers:tiered(1),secondary_stats:['急速'],
      secondary_values:secondary,secondary_tiers:tiered(secondary),effect,fixed_sockets:entry.sockets,
      effect_tiers:entry.tiers?tiered(effect):null,stamina_tiers:entry.stamina?tiered(1):null};
  });
  return {post:rows,ref:makeIndex(rows,scope,build)};
}
const {ref,post}=portable?fixtures():{ref:approved,post:require(path.join(root,'reviewed-B.json'))};
const raw=post.filter(r=>r.season_id===ref.scope.current);
const [client,build]=[ref.build.slice(0,ref.build.lastIndexOf('.')),ref.build.split('.').at(-1)];
const meta={addon:'1.0.29',type:'all',client,build,run_id:'20000101-000000',unmatched:0,
  loot_scan:'tier-union-v1',tier_channel:'ej-link',dungeon_tier_channel:'ej-link'};
const scan=raw.map(r=>{
  const it={...r,dungeon_id:r.instance_id,effect_tiers:{},socket_tiers:{}};
  delete it.instance_id;
  for(const k of Object.keys(r.ilvl_tiers)){
    it.socket_tiers[k]=r.fixed_sockets;
    it.effect_tiers[k]=r.effect_tiers?.[k]??(k==='mythic'?r.effect||'':'');
  }
  delete it.fixed_sockets;
  return it;
});
const scanned=check(scan,ref,meta);
assert.deepEqual(scanned.issues,[]);
assert.equal(scanned.required,scanned.seen);
assert.equal(scanned.uncovered.effects,0);
assert.deepEqual(check(post,ref).issues,[]);
let n=0;
function rejected(id,change,reason,live=false){
  const rows=structuredClone(live?post:scan);
  const row=rows.find(x=>+x.official_item_id===id);
  change(row,rows);
  const issues=check(rows,ref,live?null:meta).issues;
  assert(issues.some(e=>reason.test(e.reason)),JSON.stringify(issues.slice(0,3)));
  n++;
}
rejected(268265,r=>r.secondary_tiers.lfr.急速++,/手册/);
rejected(268265,r=>r.secondary_values={爆击:428},/展示/);
rejected(268265,r=>r.socket_tiers.normal=1,/实见/);
rejected(268265,r=>r.fixed_sockets=1,/固定/,true);
rejected(268265,r=>r.effect_tiers.heroic=r.effect_tiers.heroic.split('\n')[0],/特效/);
rejected(268265,r=>delete r.ilvl_tiers.normal,/手册/);
rejected(268265,r=>r.stamina_tiers.heroic++,/耐力/);
rejected(273778,(r,rows)=>rows.push({...r,item_name:'别名'}),/重复/);
rejected(273793,r=>r.primary_values={智力:24,敏捷:5},/展示/);
rejected(273793,r=>r.boss_id='wrong',/来源/);
rejected(270170,r=>r.item_name='维克斯胡尔的涌流腺体',/名称/);
rejected(273793,r=>r.icon_id=null,/图标/,true);
rejected(239031,r=>r.official_item_id=159254,/旧编号/);
rejected(271680,(r,rows)=>rows.splice(rows.indexOf(r),1),/缺少/);
rejected(268265,r=>r.ilvl=302,/装等/);
rejected(268265,r=>r.secondary_stats=['爆击'],/名称/);
rejected(193714,r=>r.icon_id=null,/往期/,true);
const previous=post.find(r=>r.season_id===ref.scope.previous).official_item_id;
rejected(268265,(r,rows)=>rows.push({...r,official_item_id:previous}),/往期编号/);
rejected(268265,(r,rows)=>rows.push({...r,official_item_id:previous,season_id:'unknown'}),/未核实的赛季/);
rejected(268265,(r,rows)=>rows.push({...r,season_id:ref.scope.previous}),/往期来源/);
rejected(268265,r=>r.official_item_id=[268265],/有效物品编号/,true);
rejected(268265,r=>r.effect_tiers.future='unexpected',/每档效果/);
rejected(268265,r=>r.socket_tiers.future=2,/实见插槽/);
assert.ok(check(scan,ref,{...meta,build:'next'}).issues.some(x=>x.reason.includes('版本')));
assert.ok(check(scan,ref,{...meta,partial:true}).issues.some(x=>x.reason.includes('范围')));
for(const field of ['loot_scan','tier_channel','dungeon_tier_channel'])
  assert.ok(check(scan,ref,{...meta,[field]:undefined}).issues.some(x=>x.reason.includes('并集')));
console.log('PASS '+(portable?'synthetic contract':'reconciled public feed')+', synthetic scan, '+n+' mutations, new build, partial scan');
const old=root&&path.join(root,'wjdc-1017/loot-evidence.json');
if(old&&fs.existsSync(old)){
  const e=require(old),result=check(e.rows,ref,{...e.meta,unmatched:e.unmatched});
  assert.equal(result.issues.filter(x=>x.reason.includes('旧编号')).length,7);
  assert.equal(result.issues.filter(x=>x.reason.includes('缺少已收录')).length,9);
  assert.ok(result.issues.some(x=>x.id===268265&&x.reason.includes('特效')));
  console.log('PASS real October export rejected, old IDs and missing effects identified');
}
// Only the anonymous RPC and the season selector may supply a live verdict.
// Exercise the identical request path with an in-memory transport, never fetch.
async function verifyTransport(){
  let rows=post,seasons=[{id:ref.scope.current}],calls=0;
  const request=async (url,opts)=>{
    calls++;
    assert.equal(opts.redirect,'error');
    const route=new URL(url).pathname;
    let body;
    if(route==='/api/supabase-config')body={url:'https://api.ddctl.com',anonKey:'fixture'};
    else if(route==='/rest/v1/rpc/get_public_loot_detail'){
      assert.equal(opts.method,'POST');assert.equal(opts.body,'{}');body=rows;
    }else if(route==='/rest/v1/game_seasons')body=seasons;
    else assert.fail('Unexpected endpoint '+route);
    return {ok:true,json:async()=>structuredClone(body)};
  };
  assert.deepEqual(check(await live(ref,request),ref).issues,[]);
  assert.equal(calls,3);
  rows=post.map(({official_item_id,...rest})=>rest);
  await assert.rejects(live(ref,request),{exitCode:2,message:/638 行.*official_item_id/});
  assert.equal(calls,6);
  rows=[rows[0],...post.slice(1)];
  const invalid=check(await live(ref,request),ref);
  assert.equal(invalid.seen,post.length-1);
  assert.equal(invalid.issues.filter(x=>x.reason==='缺少已收录物品').length,1);
  assert.equal(invalid.issues.filter(x=>x.reason==='缺少有效物品编号').length,1);
  rows=post;
  for(seasons of [[],[{id:ref.scope.previous}],[{id:ref.scope.current},{id:ref.scope.previous}]]){
    await assert.rejects(live(ref,request),{exitCode:2});
  }
  await assert.rejects(live(ref,async()=>({ok:false,status:503})),/HTTP 503/);
  console.log('PASS mock live RPC, missing ID column, changed/missing/duplicate season, HTTP error');
}
verifyTransport().catch(err=>{console.error(err);process.exitCode=1});
