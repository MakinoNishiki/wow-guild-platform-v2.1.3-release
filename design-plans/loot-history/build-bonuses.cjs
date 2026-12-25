'use strict';
// Local CN client, read only. Private snapshots from WoWDBDefs and SimulationCraft
// are intentionally kept outside Git. See bonus-data.md for versions and evidence.
const fs = require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {client,db,SRC}=require('./build-archive.cjs');
const root=path.join(process.env.LOCALAPPDATA,'WoWButler','preview','loot-history');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const json=file=>JSON.parse(read(file+'.json'));
function write(name,data) {
  const file=path.join(root,name+'.json'),text=JSON.stringify(data);
  if(fs.existsSync(file)&&fs.readFileSync(file,'utf8')===text)return;
  const temp=file+'.'+process.pid+'.part';
  fs.writeFileSync(temp,text,{flag:'wx'});
  fs.renameSync(temp,file);
}
const media='11.2.7.64772';
function historical(){
  const tww=read('simc-thewarwithin-tier.inc'),traits=read('simc-trait_data.inc');
  assert(tww.split('\n')[0].includes(media) && traits.split('\n')[0].includes(media));
  const heroes=new Map();
  for(const line of traits.split('\n')){
    const hero=line.match(/^\s*\{\s*3,\s*(\d+),.*"\s*,\s*\{([\d,\s]+)\},\s*\{[\d,\s]+\},\s*(\d+),/);
    if(!hero) continue;
    const id=+hero[3],p=heroes.get(id)||new Set();
    hero[2].split(',').map(Number).filter(Boolean).forEach(k=>p.add(k));
    heroes.set(id,p);
  }
  // Blizzard specifies Chronowarden for Augmentation and Preservation. The
  // historical SimC trait generator omitted Augmentation from that subtree.
  assert(heroes.get(38).has(1468));heroes.get(38).add(1473);
  const links=[];
  for(const line of tww.split('\n')){
    if(!line.includes('"TWW3"'))continue;
    const [n,set,threshold,cls,spec,hero,spell]=line.split('"TWW3"')[1].split('{')[0].split(',').slice(1).map(Number);
    assert.equal(n,30);assert.equal(spec,-1);assert(hero>0&&spell>0);
    links.push({ItemSetID:set,Threshold:threshold,ClassID:cls,TraitSubTreeID:hero,SpellID:spell,specs:[...heroes.get(hero)]});
  }
  assert.equal(links.length,78);return links;
}
async function extract() {
  const source=await client(),version=source.build.Version;
  assert.equal(version,'12.1.7.71586');
  const WDC=require(path.join(SRC,'db/WDCReader.js')),R=require(path.join(SRC,'buffer.js'));
  const ids=new Map(require(path.join(db,'manifest.json')).map(r=>[r.tableName,r.db2FileDataID]));
  source.getVirtualFileByName=name=>source.getFile(ids.get(path.basename(name,'.db2')),true,true,false);
  source.cache.getFile=async name=>{
    assert(/^\w+\.dbd$/.test(name));
    return new R(fs.readFileSync(path.join(name==='SpellName.dbd'?db:root,name)));
  };
  async function load(name) {
    const table=new WDC('DBFilesClient/'+name+'.db2');await table.parse();return table;
  }
  const tierIds=new Set(json('sets').map(s=>s.id));
  const data={version,spells:{},specs:{},heroes:{}};
  data.tiers=[...(await load('ItemSetSpell')).getAllRows().values()].filter(r=>tierIds.has(r.ItemSetID));
  for(const s of (await load('ChrSpecialization')).getAllRows().values())data.specs[s.ID]=s;
  for(const s of (await load('TraitSubTree')).getAllRows().values())data.heroes[s.ID]=s.Name_lang;
  const spell=await load('Spell'),names=await load('SpellName');
  const misc=await load('SpellMisc'),duration=await load('SpellDuration'),effect=await load('SpellEffect');
  const radius=await load('SpellRadius'),aura=await load('SpellAuraOptions');
  const spellIds=new Set([...data.tiers,...historical()].map(r=>r.SpellID));
  // A full preload would allocate over a million unrelated rows. Resolve the
  // same foreign-key entries from each section's index without inflating it.
  for(const reader of [misc,aura,effect])for(const section of reader.sections) {
    if(section.isEncrypted || !section.relationshipMap) continue;
    for(const [i,fk] of section.relationshipMap) reader.relationshipLookup.get(fk).push(section.idList[i]);
  }
  const base=(t,id)=>t.getRelationRows(id).filter(r=>!r.DifficultyID);
  for(const id of spellIds) {
    const text=spell.getRow(id)?.Description_lang||'',name=names.getRow(id)?.Name_lang;
    const m=base(misc,id)[0], a=base(aura,id)[0];
    const d=duration.getRow(m?.DurationIndex)?.Duration;
    const list=base(effect,id).map(e=>({i:e.EffectIndex,v:e.EffectBasePointsF,coef:e.Coefficient,
      bonus:e.EffectBonusCoefficient,ap:e.BonusCoefficientFromAP,scale:e.ScalingClass,period:e.EffectAuraPeriod,
      chain:e.EffectChainTargets,rad:e.EffectRadiusIndex.map(n=>radius.getRow(n)?.Radius),type:e.Effect}));
    data.spells[id]={name,text,d,stacks:a?.CumulativeAura,chance:a?.ProcChance,list};
    if(spellIds.size<2600)for(const match of text.matchAll(/\$(?:@spelldesc|@spellname)?(\d+)[a-zA-Z]?/g))spellIds.add(Number(match[1]));
  }
  write('bonus-proof',data);
  console.log({tier:data.tiers.length,spells:spellIds.size,version});
}

const crypto=require('node:crypto');
const dfCommit='e455ac57441bd332c8b5467c5df097774f86233a';
const twwCommit='4588b135617254cc4d32fcbfe934b73b33087c36';
const schemaCommit='8121761b42268d411e6bc2a3c9294e0c93c609e3';
const simc={
 'simc-thewarwithin-tier':'9d56f1d3f920e643dcbe6d7fcd71a8fc598ecd2f26902633f361dbdcae6ec467',
 'simc-trait_data':'a6f164e40b05aa48e443567db5b6ef70717fbb904ed7524bd0ee4ea6268a7530',
 'simc-sc_spell_data':'4355a3ff80059a5ef7c2d9ff5c8667e1a746a73d7e4400225465bc5d9ff3798d',
 'simc-spelltext_data':'0ce5f166f2e80fda9bf8f671b136b10681a7b18d7ed463f9034bfb13c8f8e325',
 'simc-df-item_set_bonus':'d1b71de16b31ba94f4d35905a480fdda6d4225a87305a2e3824a32f488b34e0a',
 'simc-df-sc_spell_data':'864662ab8594b2ed5f95d22179a82e4a2df0c3a3109be593089dbf8676223333',
 'simc-df-spelltext_data':'122dd6e3040cfb3d2cb2e0b3e88a6a41762e51b0fcc4cf12996b82389179ce48'
};
async function inputs(fetchMissing,cache){
 const sources=[];
 for(const [base,digest] of Object.entries(simc)){
   const file=base.replace(/^simc-(df-)?/,'').replace('thewarwithin-tier','item_set_bonus')+'.inc';
   const version=base.includes('-df-')?dfCommit:twwCommit;
   sources.push([base+'.inc','simulationcraft/simc/'+version+'/engine/dbc/generated/'+file,digest]);
 }
 if(!cache)for(const key of ['ItemSetSpell','ChrSpecialization','TraitSubTree','Spell','SpellEffect','SpellMisc','SpellDuration','SpellRadius','SpellAuraOptions']){
   sources.push([key+'.dbd','wowdev/WoWDBDefs/'+schemaCommit+'/definitions/'+key+'.dbd']);
 }
 const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
 for(const [name,src,digest] of sources){
   const file=path.join(root,name);
   if(!fs.existsSync(file)&&fetchMissing){
     const resp=await fetch('https://raw.githubusercontent.com/'+src,{signal:AbortSignal.timeout(45000)});
     assert(resp.ok,name+' HTTP '+resp.status);
     const bytes=Buffer.from(await resp.arrayBuffer());
     if(digest)assert.equal(hash(bytes),digest,name);
     fs.writeFileSync(file,bytes,{flag:'wx'});
   }
   assert(fs.existsSync(file),'Missing '+name+' (use --prepare)');
   if(digest)assert.equal(hash(fs.readFileSync(file)),digest,name);
 }
}

function archives(){
  const records = new Map(), spells={df:{},tww:{}};
  for (const era of ['df','tww']) {
    const df=era==='df';
    const sets=read(df?'simc-df-item_set_bonus.inc':'simc-thewarwithin-tier.inc');
    const values=read(df?'simc-df-sc_spell_data.inc':'simc-sc_spell_data.inc');
    for(const data of [sets,values])assert(data.split('\n')[0].includes(df?'10.2.7.55261':media));
    for (const line of sets.split('\n')) {
      const fields=line.match(/"(?:T29|T30|T31|DF4|TWW1|TWW2)"\s*,([-\d,\s]+)\{/);
      if(!fields||!df&&line.includes('"DF4"'))continue;
      const keys=fields[1].split(',').map(Number);
      const [,set,pieces,cls,spec]=keys;
      records.set([set,spec,pieces].join('/'),{cls,spell:keys[df?5:6]});
    }
    const table=spells[era];
    for(const line of values.split('\n')){
      if(line.startsWith('// Spell powers'))break;
      if(line.includes('"')){
        const match=line.match(/"\s*,\s*(\d+),\s*([^{]+)\{/);
        if(!match)continue;
        const id=Number(match[1]),v=[id,...match[2].split(',').map(Number)],i=df?21:25;
        table[id]={range:v[df?12:14],targets:v[i-1],d:v[i],stacks:v[i+1],chance:v[i+2],list:[]};
      } else if (/^\s*\{\s*\d+,\s*\d+,\s*\d+,/.test(line)) {
        const pieces=line.split('{')[1].split(',').map(Number);
        const [,id,i,type]=pieces,p=df?14:15;
        if(!table[id])continue;
        table[id].list[i]={i,type,v:pieces[p],period:pieces[p-3],bonus:pieces[p-5],rad:pieces.slice(p-2,p)};
      }
    }
  }
  return {records,spells};
}
function plan(){
  const p=json('bonus-proof'), bySet=new Map(json('sets').map(s=>[s.id,s])),snap=archives();
  const links=[],changed=[];
  for(const row of p.tiers){
    const season=bySet.get(row.ItemSetID).season;
    if(season.startsWith('mid')||season==='tww3'||(season==='df1'&&row.ChrSpecID===1473))continue;
    const ref=snap.records.get([row.ItemSetID,row.ChrSpecID,row.Threshold].join('/'));
    assert.equal(ref.cls,bySet.get(row.ItemSetID).classId);
    if(ref.spell!==row.SpellID) {
      assert.equal(season,'df4');changed.push(row.ChrSpecID);
    }
    links.push({...row,SpellID:ref.spell});
  }
  for(const row of historical()){
    assert.equal(bySet.get(row.ItemSetID).classId,row.ClassID);
    for(const ChrSpecID of row.specs) links.push({...row,ChrSpecID});
  }
  assert.deepEqual([...new Set(changed)].sort((a,b)=>a-b),[62,63,252,264,265,266,270,1468]);
  assert.equal(changed.length,16);assert.equal(links.length,622);
  return {p,bySet,links,snap};
}

function arithmetic(formula) {
  const s=formula.replace(/\s/g,'');
  const seq=s.match(/abs|\d+(?:\.\d+)?|[-+*()/]/g)||[];
  assert.equal(seq.join(''),s);
  let i=0;
  function atom() {
    const c=seq[i++];
    if(c==='-')return -atom();
    if(c==='abs')return Math.abs(atom());
    if(c==='('){const value=sum();assert.equal(seq[i++],')');return value}
    assert(Number.isFinite(Number(c)),s);return Number(c);
  }
  function multiply() {
    let n=atom();
    while(['*','/'].includes(seq[i])) n=seq[i++]==='*'?n*atom():n/atom();
    return n;
  }
  function sum() {
    let n=multiply();
    while(['+','-'].includes(seq[i])) n=seq[i++]==='+'?n+multiply():n-multiply();
    return n;
  }
  const result=sum();assert(i===seq.length && Number.isFinite(result));return result;
}
const specAuras={137036:260,137037:259,137032:256,137039:264,137043:265,137044:266,212613:581,403631:1473};
function conditional(text,id,spec){
  text=text.replace(/\$\?s53595\[正义之锤\]\?s204019\[祝福之锤\]\[十字军打击\]/g,
    spec.ID===65?'十字军打击':'正义之锤、祝福之锤或十字军打击')
    .replace(/\$\?s322507\[天神酒\]\?s1241059\[天神灌注\]\[雷光聚神茶\]/g,spec.ID===268?'天神酒或天神灌注':'雷光聚神茶')
    .replace(/\$\?s263642\[破裂\]\?a212613\[裂魂\]\[混乱打击\]/g,spec.ID===581?'破裂或裂魂':'混乱打击');
  if(id===1236383||id===1236384){
    // Multiple mutually exclusive modifiers are expressed as a range without assuming talents.
    const magnitude=id===1236383?'$s2/1000':'$s2';
    const variant=id===1236383?'$s5/1000':'$s5';
    const extra=id===1236383?'$s4/1000':'$s4';
    const expr=expr=>'$'+'{'+expr+'}';
    const options=[expr(magnitude+'-'+variant),expr(magnitude)];
    if(spec.ID===70)options.push(expr(magnitude+'+'+extra));
    text=text.replace(/\$\?s216331.+\]/,'（依天赋）'+options.join(' 或 '));
  }
  if(id===1236403)text=spec.ID===260?'拥有幸运的命运硬币会使冲动的冷却时间缩短{A}秒，鬼魅攻击的冷却时间缩短{C}秒。':
    '拥有幸运的命运硬币会使死亡印记的冷却时间缩短{B}秒，君王之灾的冷却时间缩短{D}秒。';
  if(id===1215611)text='施放涌动图腾时，范围内的$s1名盟友获得「保险！」。改用治疗之雨时，$s2名盟友获得该效果。效果被消耗后，下一次治疗链、治疗之涌或治疗波的效果提高$1219323s1%。';
  return text.replace(/\$\?([csa])(\d+)\??\[([^\]]*)\]\[([^\]]*)\]/gi,(_,kind,num,a,b)=>{
    if(kind==='c')return spec.OrderIndex+1===Number(num)?a:b;
    if(specAuras[num])return spec.ID===specAuras[num]?a:b;
    if(a===b)return a;
    if(!b)return a+'（如已选择）';
    if(num==='364675')return b+'%（选择死亡迫临时为'+a+'%）';
    return (a.startsWith('、')?'、':'')+a.replace(/^、/,'')+'或'+b.replace(/^、/,'');
  });
}
function render(id,spec,p,table){
  let text=conditional(p.spells[id].text,id,spec);
  if(id===1236403)text=text.replace(/\{([ABCD])\}/g,(_,k)=>String(-table[id].list['ABCD'.indexOf(k)].v/1000));
  // The old localized tooltip points at an absent effect slot in these two
  // spells. Verify against the archived effect, the 12.x row and tooltip notes.
  if(id===422912){
    assert.equal(table[id].list[0].v,10);assert.equal(p.spells[id].list[0].v,10);
    text=text.replace('$426577s1','$s1');
  }
  if(id===411375){
    assert.equal(table[411376].list[0].v,50);assert.equal(p.spells[411376].list[0].v,50);
    text=text.replace('$411376s2','$411376s1');
  }
  if(id===422919||id===422920)text=text.replace(/，或对单个敌人造成.+点暗影伤害。/,'。仅命中一个敌人时，伤害提高$s2%。');
  if(id===1215611)assert.equal(table[1219323].list[0].v,table[1219323].list[1].v);
  text=text.replace(/\$@spelldesc(\d+)/g,(_,n)=>render(+n,spec,p,table));
  text=text.replace(/\|c[\da-f]{8}([^|]+)\|r/gi,'「$1」').replace(/[\r\n]+/g,'').trim();
  const marker=/\$(\d*)(bc|[sdturihxamo])(\d*)/gi;
  function value(raw,ref,code,i) {
    const n=Number(ref)||id,k=code.toLowerCase(),idx=Number(i||1)-1;
    const s=table[n],e=s?.list[idx],local=p.spells[n]?.list.find(t=>t.i===idx);
    const map={s:e?.v,m:e?.v,bc:e?.bonus,d:(s?.d||0)/1000,h:s?.chance,u:s?.stacks,t:(e?.period||0)/1000,
      r:s?.range,i:s?.targets,x:local?.chain,a:e?.rad?.find(Boolean),o:e?.period?e.v*s.d/e.period:null};
    const v=map[k];
    if(!Number.isFinite(v)||!v) {
      assert(['s','o'].includes(k), 'Unknown stat '+id+' '+raw);
      return 'DYNAMIC';
    }
    return String(v);
  }
  function num(n){return String(Number(Math.abs(n).toFixed(4)))}
  text=text.replace(/\$\{([^}]+)\}(?:\.(\d))?/g,(_,formula,precision)=>{
    if(/versadmg|\$AP|\$mas|\$<damage>/.test(formula))return 'DYNAMIC';
    const f=formula.replace(/\$abs/g,'abs').replace(marker,value);
    if(f.includes('DYNAMIC'))return 'DYNAMIC';
    return num(arithmetic(f));
  }).replace(marker,(...args)=>{
    const v=value(...args);
    return v==='DYNAMIC'?v:num(+v)+(args[2].toLowerCase()==='d'?'秒':'');
  });
  text=text.replace(/\$<(?:cap|damage)>/g,'DYNAMIC');
  return text.replace(/DYNAMIC点/g,'一定量的').replace(/提高DYNAMIC%/g,'提高（数值随角色属性变化）').replace(/DYNAMIC/g,'待核').replace(/%）%/g,'%）').replace(/秒秒/g,'秒')
    .replace(/分别提高(\d+)%或\1%/g,'提高$1%').replace(/最(多|高)一定量的，/g,'上限随角色属性变化，')
    .replace(/「头奖！」$/,'「头奖！」。').replace(/([\d%])$/,'$1。').trim();
}

function validateEnglish(audit,spells){
 const result=[];
 for(const era of ['df','tww']){
  const file=read(era==='df'?'simc-df-spelltext_data.inc':'simc-spelltext_data.inc');
  const en=new Map();
  for(const l of file.split('// Spell description variables')[0].split('\n')){
    const m=l.match(/^\s*\{\s*(\d+),\s*"([^"]*)"/);
    if(m&&!en.has(+m[1]))en.set(+m[1],m[2]);
  }
  const ids=[...new Set(audit.filter(x=>x[0].startsWith(era)).map(x=>x[5]))];
  const s=spells;
  const markers=str=>(str.match(/\$\d*(?:bc\d+|[sdumohrixt]\d*|@spelldesc\d+)/gi)||[]).map(m=>m.toLowerCase()).sort().join('/');
  for(const id of ids){
    assert(s[id]?.text&&en.get(id),'Missing description '+id);
    const a=markers(s[id].text),b=markers(en.get(id));
    if(a!==b)result.push({era,id,a,b,text:en.get(id),zh:s[id]?.text});
  }
 }
 assert.deepEqual(result.map(t=>t.id),[1236403]);
 assert.equal(result[0].b,'$s1/$s2/$s3/$s4');
}

function compose(){
  const {p,bySet,links,snap}=plan(),raw=json('../loot-refresh/raw');
  const cls=['','warrior','paladin','hunter','rogue','priest','dk','shaman','mage','warlock','monk','druid','dh','evoker'];
  const groups=new Map(),audit=[];
  for(const link of links){
    const {ItemSetID:setId,ChrSpecID:specId,SpellID:id,Threshold:n,TraitSubTreeID:hero}=link;
    const set=bySet.get(setId),spec=p.specs[specId],{season,classId}=set;
    assert.equal(spec.ClassID,classId);assert(n===2||n===4);
    const c=raw.classes.find(r=>r.name_en===cls[classId]);
    const name=spec.ID===259?'刺杀':spec.Name_lang;
    const spec_id=raw.specs.find(s=>s.class_id===c.id&&s.name_zh===name)?.id;
    assert(spec_id,'Spec '+name+' not found');
    const key=season+'/'+spec_id;
    if(!groups.has(key))groups.set(key,{season,classId,setId,class_id:c.id,spec_id,set_name:set.name,
      spellIds:{2:[],4:[]},specId,heroes:[]});
    const group=groups.get(key);
    let target=group;
    if(hero){
      target=group.heroes.find(x=>x.id===hero);
      if(!target){target={id:hero,name:p.heroes[hero],spellIds:{2:[],4:[]}};group.heroes.push(target)}
      group.spellIds[n].push(id);
    }
    assert(!target['bonus_'+n]);
    const table=snap.spells[season.startsWith('df')?'df':'tww'];
    const text=render(id,spec,p,table);
    target.spellIds[n].push(id);
    target['bonus_'+n]=text;
    audit.push([season,classId,name,hero?p.heroes[hero]:'',n,id,text]);
  }
  for(const g of groups.values()){
    if(g.season==='tww3'){
      assert.equal(g.heroes.length,2);
      for(const n of [2,4])g['bonus_'+n]=g.heroes.map(h=>h.name+'：'+h['bonus_'+n]).join('\n');
    }
  }
  assert.equal(groups.size,272);assert.equal(audit.length,622);
  assert.equal(new Set(audit.map(a=>a[5])).size,466);
  const rows=[...groups.values()];
  assert.equal(new Set(rows.map(r=>r.setId)).size,91);
  assert.equal(new Set(rows.flatMap(r=>r.heroes.map(h=>h.id))).size,39);
  for(const season of ['df1','df2','df3','df4','tww1','tww2','tww3']){
    const list=rows.filter(g=>g.season===season);
    assert.equal(list.length,season==='df1'?38:39);
    assert.equal(new Set(list.map(g=>g.classId)).size,13);
    for(const g of list){
      assert(g.specId!==1480);
      for(const n of [2,4])assert.equal(g.spellIds[n].length,season==='tww3'?2:1);
      for(const h of g.heroes){
        assert(h.name && h.bonus_2 && h.bonus_4);
        for(const n of [2,4])assert.equal(h.spellIds[n].length,1);
      }
    }
  }
  const origins={df1:0,df2:0,df3:0};
  for(const row of rows.filter(g=>g.season==='df4')){
    const old=rows.filter(x=>Object.hasOwn(origins,x.season)&&x.specId===row.specId&&
      [2,4].every(n=>x.spellIds[n][0]===row.spellIds[n][0]));
    assert.equal(old.length,1);
    origins[old[0].season]++;
    assert.equal(row.bonus_2,old[0].bonus_2);
    assert.equal(row.bonus_4,old[0].bonus_4);
  }
  assert.deepEqual(origins,{df1:8,df2:8,df3:23});
  validateEnglish(audit,p.spells);
  console.log({specRows:groups.size, bonuses:audit.length, distinctSpells:466,
    conditionalAmounts:audit.filter(a=>/一定量的|随角色属性变化/.test(a[6])).length,origins});
  for(const [season,cls,spec,hero,n,id,text] of audit) {
    assert(text.length>=5 && !/[A-Za-z$|{}\[\]@<>]|秒秒|待核|%%|。\s*。|[^.\d]0%|[^.\d]0秒/.test(text),season+' #'+id+' '+text);
  }
  write('bonus-audit',audit);
  write('bonuses',rows);
}

async function run(){
  const cache=process.argv.includes('--cached');
  await inputs(process.argv.includes('--prepare'),cache);
  if(!cache)await extract();
  compose();
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
module.exports={arithmetic,conditional,historical};
