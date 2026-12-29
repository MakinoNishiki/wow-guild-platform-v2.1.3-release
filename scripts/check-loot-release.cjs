'use strict';
// BUG-160. A verdict checks an approved reference; the live endpoint and the
// current import can never bless themselves. This file has no database writer.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
// CI 只取此脚本和基准，手册版本与编号规则必须保留在独立检查器内。
// 1.0.29 只写手动表，1.0.30 开始独立写自动表。
const JOURNAL_ADDONS = Object.freeze(['1.0.29','1.0.30','1.0.31','1.0.32','1.0.33','1.0.34']);
function acceptsJournal(addon, automatic) {
  return (automatic === undefined || typeof automatic === 'boolean') &&
    JOURNAL_ADDONS.indexOf(addon) >= (automatic ? 1 : 0);
}
// 插件使用 date("%Y%m%d-%H%M%S")。验证日历时间后才能直接按字典序比较。
function validRunId(run) {
  if (typeof run !== 'string' || !/^\d{8}-\d{6}$/.test(run)) return false;
  const stamp = new Date(Date.UTC(+run.slice(0,4), +run.slice(4,6)-1, +run.slice(6,8),
    +run.slice(9,11), +run.slice(11,13), +run.slice(13,15)));
  return stamp.toISOString().slice(0,19).replace(/[-:]/g,'').replace('T','-') === run;
}
const index=path.resolve(__dirname,'../data/loot-checks-s2.json');
const approved={both:638,current:330};
const primary=['primary','secondary'];
const text=s=>String(s??'').replace(/\s+/gu,'');
const sortKeys=o=>Array.isArray(o)?o.map(sortKeys):o && typeof o==='object'?
  Object.fromEntries(Object.keys(o).sort().map(k=>[k,sortKeys(o[k])])):o;
const hash=o=>createHash('sha256').update(JSON.stringify(sortKeys(o))).digest('base64url');
const same=(a,b)=>hash(a??null)===hash(b??null);
function signature(row){
  const r={...row,official_item_id:Number(row.official_item_id)};
  for(const k of primary)r[k+'_stats']=r[k+'_stats']?.slice().sort()||null;
  return hash(r);
}
function equipment(r,scan){
  const id=Number(r.official_item_id);
  let {slot,item_type,item_name}=r;
  // These tokens are trash in the raw journal. Their curated equipment category
  // must not be lost when comparing the collection and the source.
  if(scan && !slot && id>=270909 && id<=270929 && ['垃圾','环境对应兑换物'].includes(item_type))
    slot=item_type='套装兑换物';
  if(scan && id===268209 && slot==='主手')slot='单手'; // inventory type 21 remains main-hand only
  const {source,season_id,boss_id,icon_id,venomcurse}=r;
  return hash([source,season_id,boss_id,source==='dungeon'?(r.instance_id||r.dungeon_id):null,
    id,item_name,item_type,slot,icon_id,venomcurse]);
}
function quantities(r){
  return hash([r.ilvl_tiers,...primary.map(k=>r[k+'_tiers'])]);
}
// Two tank trinkets show the current character's primary stat in the journal.
// Keep their class-neutral wording on the public page. Do not generalize to other items.
function journalEffect(id,value){
  if(!value || ![270174,270175].includes(Number(id)))return value;
  return value.replace(/力量或敏捷|力量|敏捷/g,'力量或敏捷').replace(/秒秒/g,'秒');
}
function effects(r,review){
  const normalized=s=>text(journalEffect(r.official_item_id,s));
  return hash([normalized(r.effect),...review.map(k=>normalized(r.effect_tiers?.[k]))]);
}
// Only called by the isolated verification harness after checking the journal,
// SQL output, provenance, rerun safety and rejection of corrupt writes.
function makeIndex(rows,scope,build){
  const entries={};
  for(const r of rows){
    const id=Number(r.official_item_id);
    assert(!entries[id] && id>0);
    const record={public:signature(r)};
    if(r.season_id===scope.current){
      const tiers=Object.keys(r.effect_tiers||{}).sort();
      Object.assign(record,{item:equipment(r,false),stats:quantities(r),fx:effects(r,tiers),
        sockets:r.fixed_sockets});
      if(tiers.length)record.tiers=tiers;
      if(r.stamina_tiers)record.stamina=hash(r.stamina_tiers);
    }else assert.equal(r.season_id,scope.previous);
    entries[id]=record;
  }
  assert.equal(Object.keys(entries).length,approved.both);
  assert.equal(Object.values(entries).filter(x=>x.item).length,approved.current);
  return {scope,build,entries};
}
function check(rows,ref,meta=null){
  const issues=[],seen=new Set(),scan=meta!==null;
  const flag=(id,s)=>issues.push({id,reason:s});
  const needed=Object.keys(ref.entries).filter(id=>!scan||ref.entries[id].item);
  assert.equal(needed.length,scan?approved.current:approved.both,'审核基准条数不符');
  assert(Array.isArray(rows),'掉落结果必须为数组');
  const uncovered={effects:0,stamina:0};
  if(scan){
    if(!acceptsJournal(meta.addon,meta.automatic))flag(0,'导出器版本与本次核对协议不符');
    if(meta.loot_scan!=='tier-union-v1'||meta.tier_channel!=='ej-link'||meta.dungeon_tier_channel!=='ej-link')
      flag(0,'缺少团本或地下城的逐档物品并集扫描证据');
    if(!validRunId(meta.run_id) || meta.type!=='all' || meta.partial || meta.abnormal || meta.smoke || meta.unmatched!==0)
      flag(0,'采集范围不完整或有未匹配记录');
    if(meta.client+'.'+meta.build!==ref.build)flag(0,'客户端版本不同，须复核变动');
  }
  for(const r of rows){
    const raw=r?.official_item_id;
    const id=typeof raw==='string'&&/^[1-9]\d*$/.test(raw)?Number(raw):raw;
    if(!Number.isSafeInteger(id)||id<1){flag(0,'缺少有效物品编号');continue;}
    const item=ref.entries[id];
    if(scan){
      if(r.season_id===ref.scope.previous){
        if(item?.item)flag(id,'当前赛季编号出现在往期来源');
        continue;
      }
      if(r.season_id!==ref.scope.current){flag(id,'未核实的赛季');continue;}
      // S1 references hold only a public RPC signature. They cannot approve
      // a new S2 source, even if the item number already exists in the index.
      if(item&&!item.item){flag(id,'往期编号出现在当前赛季，须复核来源');continue;}
    }
    if(scan && !item){
      if(r.item_type==='装饰品'||r.item_type==='幻化'||r.slot==='杂项'||(!r.slot&&
        ['装饰','宠物小伙伴','垃圾','制皮','裁缝','附魔','锻造','珠宝加工'].includes(r.item_type)))continue;
      // SQL 29 excludes the normal-only glove and cosmetic unlock, not any future mythic entries.
      if(!r.ilvl_tiers?.mythic && ((id===159437&&r.boss_id==='7d5eecf5-61ad-4e53-a3b6-04d79160c7e0')
         ||(id===258045&&r.boss_id==='db1f94a8-aa1a-4a48-b1b8-bb7089f66eb9')))continue;
    }
    if(seen.has(id))flag(id,'重复编号或多来源待复核');
    seen.add(id);
    if(!item){flag(id,'新增或旧编号待核实');continue;}
    const n=issues.length;
    if(item.item){
      if(equipment(r,scan)!==item.item)flag(id,'来源、编号、名称、部位、图标或毒咒变化');
      if(quantities(r)!==item.stats)flag(id,'装等或各档主副属性与手册不符');
      if(!r.ilvl||r.ilvl!==r.ilvl_tiers?.mythic)flag(id,'装等未取史诗档');
      for(const k of primary){
        const v=r[k+'_values'],label=k==='primary'?'主属性':'副属性';
        if(!same(v,r[k+'_tiers']?.mythic))flag(id,label+'展示值与史诗档不符');
        if(!same(Object.keys(v||{}).sort(),[...(r[k+'_stats']||[])].sort()))flag(id,label+'名称与数值不符');
      }
      if(effects(r,item.tiers||[])!==item.fx)flag(id,'特效变化、缺行或缺档');
      if(item.stamina && hash(r.stamina_tiers||null)!==item.stamina)flag(id,'耐力档位变化');
      if(scan){
        const keys=Object.keys(r.ilvl_tiers||{});
        if(keys.length!==Object.keys(r.effect_tiers||{}).length||
           keys.some(k=>typeof r.effect_tiers?.[k]!=='string')||text(r.effect)!==text(r.effect_tiers?.mythic))
          flag(id,'采集未提供每档效果或史诗效果不符');
        // An unpinned non-mythic effect or observed stamina is new evidence,
        // not a verified match and not by itself a change to an approved value.
        uncovered.effects+=keys.filter(k=>k!=='mythic'&&!item.tiers?.includes(k)).length;
        if(!item.stamina)uncovered.stamina+=Object.keys(r.stamina_tiers||{}).length;
        // An observed socket count is evidence to review, not permission to
        // silently promote a random or added socket to a guaranteed socket.
        if(keys.length!==Object.keys(r.socket_tiers||{}).length||
           keys.some(k=>r.socket_tiers?.[k]!==item.sockets))flag(id,'实见插槽与固定槽证据不符或缺失');
      }else if(r.fixed_sockets!==item.sockets)flag(id,'固定插槽数量不符');
    }
    if(!scan && n===issues.length && signature(r)!==item.public)flag(id,item.item?'公开字段发生变化':'往期资料变动，未重算属性');
  }
  for(const id of needed)if(!seen.has(+id))flag(+id,'缺少已收录物品');
  return {required:needed.length,seen:seen.size,issues,...(scan?{uncovered}:{})};
}
async function live(ref,request=fetch){
  const get=async(url,opts={})=>{
    const res=await request(url,{...opts,signal:AbortSignal.timeout(20000),redirect:'error'});
    if(!res.ok)throw Error('Public lookup HTTP '+res.status);
    return res.json();
  };
  const c=await get('https://wow.ddctl.com/api/supabase-config');
  assert.equal(new URL(c.url||c.supabaseUrl).origin,'https://api.ddctl.com');
  const anon=c.anonKey||c.supabaseAnonKey;
  assert.ok(anon);
  const headers={apikey:anon,Authorization:'Bearer '+anon,'Content-Type':'application/json'};
  const api='https://api.ddctl.com/rest/v1/';
  const [rows,current]=await Promise.all([
    get(api+'rpc/get_public_loot_detail',{headers,method:'POST',body:'{}'}),
    get(api+'game_seasons?select=id&is_current=eq.true',{headers})
  ]);
  if(!Array.isArray(current)||current.length!==1||current[0]?.id!==ref.scope.current){
    throw Object.assign(new Error('当前赛季与审核基准不符，请核对唯一当前赛季及基准版本。'),{exitCode:2});
  }
  // Check exactly what the anonymous RPC returned. Backfilling from the base
  // tables would conceal a regression in the public API after SQL 73.
  if(Array.isArray(rows)&&rows.length&&rows.every(r=>!Object.hasOwn(r||{},'official_item_id'))){
    throw Object.assign(new Error('公开掉落接口返回 '+rows.length+' 行，全部缺少 official_item_id 列。请核对 SQL 73 和接口版本，无法按编号对账。'),{exitCode:2});
  }
  return rows;
}
// Audit the public bytes, including fallback responses, without publishing images.
// Digest of sorted [FileDataID, SHA256] pairs from the independently reviewed pack.
async function checkImages(rows,request=fetch){
  const ids=[...new Set(rows.map(r=>Number(r.icon_id)))].sort((a,b)=>a-b);
  assert(ids.length===509 && ids.every(id=>Number.isSafeInteger(id)&&id>0),'图标编号集合变化');
  const pairs=[];
  let cursor=0;
  async function worker(){
    while(cursor<ids.length){
      const id=ids[cursor++];
      const res=await request('https://wow.ddctl.com/assets/icons/items/'+id+'.jpg?v=f57853ef4e18',
        {redirect:'error',signal:AbortSignal.timeout(15000)});
      if(!res.ok || res.headers.get('content-type')?.split(';')[0]!=='image/png')
        throw Error('图标 '+id+' 返回异常 '+res.status);
      const data=Buffer.from(await res.arrayBuffer());
      pairs.push([id,createHash('sha256').update(data).digest('hex')]);
    }
  }
  const jobs=await Promise.allSettled(Array.from({length:4},worker));
  const error=jobs.find(r=>r.status==='rejected');
  if(error)throw error.reason;
  const digest=createHash('sha256').update(JSON.stringify(pairs.sort((a,b)=>a[0]-b[0]))).digest('hex');
  if(digest!=='491d0980b962c00bbeb4fe91df701a16305075d61ae7d4deb7371f81e89dd965')
    throw Object.assign(Error('图标文件与核准资源不一致'),{exitCode:2});
  console.log('正式路径图标内容与审核包一致，共 '+pairs.length+' 张。');
}
function report(result){
  const {required,seen,issues}=result;
  const ids=new Set(issues.map(x=>x.id).filter(Boolean));
  const missing=new Set(issues.filter(x=>x.reason==='缺少已收录物品').map(x=>x.id));
  console.log('核对编号 '+seen+' / 基准 '+required+'，待核编号 '+(ids.size-missing.size)+'，缺失编号 '+missing.size+'，检查项差异 '+issues.length);
  if(result.uncovered){
    const {effects,stamina}=result.uncovered;
    if(effects||stamina)console.log('未建立逐档基准，未核对数值：非史诗效果 '+effects+' 档，实见耐力 '+stamina+' 档。');
  }
  const counts=new Map();
  for(const x of issues)counts.set(x.reason,(counts.get(x.reason)||0)+1);
  for(const [reason,n] of counts)console.log(reason+' × '+n);
  for(const id of ids)console.log(id+' '+issues.filter(x=>x.id===id).map(x=>x.reason).join('、'));
  if(issues.length)process.exitCode=2;
}
async function main(args){
  const ref=JSON.parse(fs.readFileSync(index,'utf8'));
  if(args[0]==='--live' && (args.length===1 || (args.length===2&&args[1]==='--images'))){
    const rows=await live(ref);
    const result=check(rows,ref);
    report(result);
    if(!result.issues.length && args[1]==='--images')await checkImages(rows);
    return;
  }
  if(args.length!==2||!['--evidence','--snapshot'].includes(args[0]))throw Error('Expected --live, --snapshot <RPC JSON> or --evidence <JSON>');
  const input=JSON.parse(fs.readFileSync(args[1],'utf8'));
  if(args[0]==='--snapshot')return report(check(input,ref));
  return report(check(input.rows,ref,{...input.meta,unmatched:input.unmatched}));
}
module.exports={check,makeIndex,index,live,journalEffect,checkImages,JOURNAL_ADDONS,acceptsJournal,validRunId};
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=e.exitCode===2?2:1});
