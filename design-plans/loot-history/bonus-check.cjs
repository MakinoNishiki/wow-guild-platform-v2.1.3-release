'use strict';
// Offline local review only. The generated pack and snapshot inputs stay outside Git.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const base = path.join(process.env.LOCALAPPDATA, 'WoWButler', 'preview');
const src = path.join(base,'loot-history');
const cache = path.join(base,'nine-1225','refs','bonuses');
const out = path.join(base,'nine-1225','pack','bonuses');
const read = file => fs.readFileSync(file,'utf8');
const json = file => JSON.parse(read(file + '.json'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
// Build, immutable SimulationCraft commit and SHA-256 of the 3 .inc files in order.
const pins = {
  df1: ['10.0.7.48999', '55ae9ea4b9e8e5b7ae3f90a0c42cc4a921a53b94', 'dc07ee5e470840011e3e62c0098f1b5e3605e4488fa22bd3be1b03539708693c'],
  df2: ['10.1.7.51754', '1a6fb8cbbeedb510ccc655b9a8a24f4c4f329126', '12bbd8b12f64ae0f32bce5e366cdeefec7b3d4d1b828a7ed3c76a50ccfb15a29'],
  df3: ['10.2.6.54205', '67b7525ab7952f10a4fcecbeac1ddd0f017be131', '31e70af50dbe2210987aa45f266c3b06443b0f9050289e71b942c5452de1d9e5'],
  df4: ['10.2.7.55261', 'e455ac57441bd332c8b5467c5df097774f86233a', '145657a4b469ac8533ea177f983ecad93406d591177aae8b456dfcb0fd025873'],
  tww1: ['11.0.7.58911', '4f75b99bf5ef9d5c5602911581e5b4b9d242f507', 'fb62c15ae70a904cf452c8f87e6c1467c83b6427a014a7898e6ee6d688b8353b'],
  tww2: ['11.1.7.61609', 'ff7dacc3322afc988d9a5dd183831dfc623edcee', '78383d879485284f0b3a07bb11e7a0a4a42ed0130b3e926ca23b01b98c250d1e'],
  tww3: ['11.2.7.64772', '4588b135617254cc4d32fcbfe934b73b33087c36', '1cec5a5b9dd1bb588f91ac9467b85d66e64683b7eb7c83cacdf415a34112b2d8'],
  mid1: ['12.0.7.68275', 'e78bd0f37e0d0080f87bc3db4f3b3917b7273dba', 'f15fcaa21edaf982b97ea455d5bb6f378c0ba5c6d49db3ea18b8206f918b8d38'],
  mid2: ['12.1.7.71586', '75d9aed5cea43212684dc3a05ee7f008ae2c40b7', '8b815d2d65b83718983c30786a5167529a2b66670de568c5565a6ad6e1d9d265'],
};
const files = ['item_set_bonus','spelltext_data','sc_spell_data'];
const url = (k,file) => 'https://raw.githubusercontent.com/simulationcraft/simc/'+pins[k][1]+'/engine/dbc/generated/'+file+'.inc';
const classNames = ['','warrior','paladin','hunter','rogue','priest','dk','shaman','mage','warlock','monk','druid','dh','evoker'];

async function prep(){
  fs.mkdirSync(cache,{recursive:true});
  for(const season of Object.keys(pins)){
    for(const file of files) {
      const dest=path.join(cache,season+'-'+file+'.inc');
      if(fs.existsSync(dest))continue;
      const resp=await fetch(url(season,file),{signal:AbortSignal.timeout(90000)});
      assert(resp.ok,season+' '+file+' '+resp.status);
      const bytes=Buffer.from(await resp.arrayBuffer());
      assert(bytes.toString('utf8',0,100).split('\n')[0].includes(pins[season][0]));
      fs.writeFileSync(dest,bytes,{flag:'wx'});
    }
  }
}
function archive(season, sets){
  const [build,,sha]=pins[season];
  const inputs=files.map(file=>read(path.join(cache,season+'-'+file+'.inc')));
  const h=createHash('sha256');
  for(const input of inputs){assert(input.slice(0,100).split('\n')[0].includes(build));h.update(input)}
  assert.equal(h.digest('hex'),sha,season+' archive integrity');
  const spells=spellData(season, inputs[2]);
  assert.equal(spells[17].d,15000,'archive layout '+season);
  const english=new Map(), variables=new Map();
  let section=english;
  for(const l of inputs[1].split('\n')){
    if(l.startsWith('// Spell description variables')) section=variables;
    const m=l.match(/^\s*\{\s*(\d+),\s*"((?:\\"|[^"])*)"/);
    if(m) section.set(+m[1],m[2]);
  }
  const rows=[];
  for(const l of inputs[0].split('\n')) {
    const m=l.match(/"\s*,([-\d,\s]+)\{([\d,\s]+)\}/);
    if(!m)continue;
    const nums=m[1].split(',').map(Number).slice(0,-1);
    const set=sets.get(nums[1]);
    if(!set||set.season!==season)continue;
    if(season==='df1'||season==='df2')nums.splice(2,1);
    if(nums.length===6)nums.splice(5,0,-1);
    assert.equal(nums.length,7);
    const [,setId,n,classId,specId,hero,spell]=nums;
    assert.equal(classId,set.classId);
    assert.deepEqual(m[2].split(',').map(Number).filter(Boolean).sort(),set.pieces.map(p=>p.id).sort(),season+' pieces '+setId);
    assert([2,4].includes(n)&&spell>0&&english.get(spell)&&spells[spell],season+' spell '+spell);
    assert(season==='tww3'?hero>0&&specId===-1:hero===-1&&specId>0);
    rows.push({season,setId,n,classId,specId,hero,spell});
  }
  assert.equal(rows.length,season==='df1'?76:season.startsWith('mid')?80:78);
  return {season,spells,english,variables,rows};
}

function spellData(season, file) {
  const df=season.startsWith('df'), mid=season.startsWith('mid');
  const durationIdx=mid?27:df?21:25, p=df?14:15;
  const table={};
  for(const line of file.split('\n')){
    if(line.startsWith('// Spell powers'))break;
    if(line.includes('"')){
      const match=line.match(/"\s*,\s*(\d+),\s*([^{]+)\{/);
      if(!match)continue;
      const id=Number(match[1]),v=[id,...match[2].split(',').map(Number)],i=durationIdx;
      table[id]={range:v[df?12:14],targets:v[i-1],d:v[i],stacks:v[i+1],chance:v[i+2],list:[]};
    } else if (/^\s*\{\s*\d+,\s*\d+,\s*\d+,/.test(line)) {
      const pieces=line.split('{')[1].split(',').map(Number);
      const [,id,i,type]=pieces;
      if(!table[id])continue;
      table[id].list[i]={i,type,v:pieces[p],period:pieces[p-3],bonus:pieces[p-5],ap:pieces[p-4],rad:pieces.slice(p-2,p)};
    }
  }
  return table;
}

// Local 12.1 retains the Chinese strings but some spell IDs were reused with later
// tuning or conditions. Restore the historical form only where its pinned table
// supports it. Preserve the client as the primary source for the current season.
const templates={
  df1:{
    393705:'致死打击和顺劈斩的伤害与爆击几率提高$s1%。',
    393652:'猛禽一击或猫鼬撕咬、削凿和屠戮有$s1%的几率使你的下一次同类技能不消耗集中值，且伤害提高$394388s2%。',
    393693:'每消耗一层漩涡武器，你的急速提高$396006s1%，持续$396006d。',
    393633:'进入日月之蚀时，下一个星涌术或星辰坠落不消耗星界能量，且伤害提高$394414s2%。',
    393684:'心灵震爆使下一个噬灵疫病或精神灼烧的伤害提高$394961s1%，最多叠加$394961u次。',
    393685:'噬灵疫病和精神灼烧使急速提高$394963s1%，持续$394963d。',
    393644:'蓄力法术使逆转的治疗爆击几率提高$394544s1%，持续$394544d。'
  },
  df2:{
    405530:'每消耗$s1点集中值，野火炸弹的冷却时间缩短${$m2/1000}.1秒。你的上一次杀戮命令命中的目标受到的野火炸弹伤害提高$410167s2%，持续$410167d。',
    405541:'复苏之雾有几率触发灵牙注魂，在$410007d内恢复最大法力值的${$410007s1*$410007d}%。',
    405542:'饮下茶水或触发灵牙注魂会使活血术和复苏之雾的治疗效果提高$410082s1%，持续$410082d。'
  },
  tww1:{
    453650:'消耗弹无虚发会使下一次瞄准射击的伤害提高$457116s1%。',
    453724:'施放奥术冲击或奥术弹幕有$s1%的几率使下一次奥术弹幕的伤害提高$455681s1%，并产生$455683s1层奥术充能。'
  },
  tww2:{
    1215132:'法术和技能有几率赢得「头奖！」，使燃烧的冷却时间缩短$s1秒。施放燃烧必定赢得「头奖！」，且效能提高$s2%。',
    1215136:'法术和技能有较小几率赢得「头奖！」，获得节能施法并使法术伤害提高$1216178s1%，持续$1216178d。施放大法师之触必定赢得「头奖！」。',
    1215624:'赢得「头奖！」时，还会获得$s1%效能的以太调谐。'
  },
  mid1:{1264819:'喷发的伤害提高$s1%，使黑檀之力的持续时间额外延长${$s2/1000}.1秒。'}
};
const marker=/\$(\d*)(bc|[sdturihxamo])(\d*)/gi;
const tokens=str=>(str.match(/\$\d*(?:bc\d+|[sdumohrixtab]\d*|@spelldesc\d+)/gi)||[]).map(m=>m.toLowerCase()).sort().join('/');
const fmt=value=>String(Number(Math.abs(value).toFixed(4)));

function render(data,proof,id,spec) {
  const {arithmetic,conditional}=require('./build-bonuses.cjs');
  const {season,spells,variables}=data;
  let text=templates[season]?.[id]||proof.spells[id]?.text;
  assert(text,'missing zhCN '+id);
  if(id===1264815||id===1264816)text=text.replaceAll('$?s400254[摧折][重殴]','重殴（或摧折）');
  if(id===1264816)text=text.replace('$?a203964[额外$s1%][$s1%]','$s1%').replace('激活星河守护者。','激活星河守护者。已选择星河守护者时，该几率为额外加成。').replace('~%','%');
  if(id===1296659)text=text.replace('审判和$?s204019[祝福之锤]?s53595[正义之锤][十字军打击]','审判和十字军打击（或祝福之锤、正义之锤）');
  if(id===1296605)text='狂暴或化身：阿莎曼之灵结束时，你造成的伤害提高$1301600s1%。期间每消耗一个连击点数，效果持续${$s1/1000}秒。同时选择化身和阿莎曼的指引时，每点改为${$s2/1000}秒。';
  if(id===1296609){
    assert.equal(spells[id].list[1].v,100);
    text=text.replace('自然迅捷有$s2%的几率触发源生，','')+'（国服说明另列自然迅捷必定触发，英文档案仅在四件套列出该触发。）';
  }
  text=conditional(text,id,spec);
  if(id===1236403)text=text.replace(/\{([ABCD])\}/g,(_,k)=>String(-spells[id].list['ABCD'.indexOf(k)].v/1000));
  // IDs preserved in the zhCN and English descriptions, but retired effect indices.
  if(id===405530){
    assert.equal(spells[410167].list.length,1);
    assert.equal(spells[410167].list[0].v,40);
    assert.equal(spells[410167].d,8000);
    text=text.replace('$410167s2','$410167s1');
  }
  if(id===422912){
    assert.equal(spells[id].list[0].v,10);assert.equal(proof.spells[id].list[0].v,10);
    text=text.replace('$426577s1','$s1');
  }
  if(id===411375){
    assert.equal(spells[411376].list[0].v,50);assert.equal(proof.spells[411376].list[0].v,50);
    text=text.replace('$411376s2','$411376s1');
  }
  if(id===422893){
    assert.equal(spells[423379].list.length,1);
    assert.equal(spells[423379].list[0].period,1000);
    assert.equal(spells[423379].list[0].bonus,0.12);
    assert.equal(proof.spells[423379].list.length,1);
    text=text.replace('$423379o2','$423379o1');
  }
  if(id===1215611)assert.equal(spells[1219323].list[0].v,spells[1219323].list[1].v);
  if(id===422919||id===422920)text=text.replace(/，或对单个敌人造成.+点暗影伤害。/,'。仅命中一个敌人时，伤害提高$s2%。');
  if(id===422920){
    const dv=variables.get(id);
    assert(dv.includes('1.553369999')&&dv.includes('1.169617819')&&dv.includes('demoMastery')&&dv.includes('versadmg'));
    text=text.replace('$<damage>点','〔法术强度 × '+fmt(1.553369999*1.169617819*100)+'% × 恶魔精通修正 × 全能修正〕');
  }
  if(id===1236369){
    assert(variables.get(id).includes('($SP*4.5)*(1+$@versadmg)'));
    text=text.replace('$<cap>点','〔法术强度 × 450% × 全能修正〕');
  }
  if(id===422864)text=text.replace(/\$\{\$s2\/100\*\$AP\}点/,'〔攻击强度 × $s2%〕');
  if(id===393638)text=text.replace(/\$\{\$394504o1\*\(1\+\$@versadmg\)\}点/,'$394504o1（计入全能加成）');
  if(id===1215681||id===1215729){
    // Mastery aura receives points, actual percentage uses spec mastery.
    const points=spells[id===1215681?1217798:1222698].list[0].v;
    const factor=spells[proof.specs[spec.ID].MasterySpellID[0]].list[0].bonus;
    assert.equal(factor,2);
    text=text.replace(/\$\{[^}]*\$mas(?:tery)?\}(?:\.1)?%/,points+'点（基础系数折合'+fmt(points*factor)+'%）');
  }
  text=text.replace(/\$@spelldesc(\d+)/g,(_,n)=>render(data,proof,+n,spec));
  text=text.replace(/\|c[\da-f]{8}([^|]+)\|r/gi,'「$1」').replace(/[\r\n]+/g,'').trim();

  function stat(raw,ref,code,index) {
    const num=Number(ref)||id, k=code.toLowerCase(), i=Number(index||1)-1;
    const s=spells[num],e=s?.list[i],local=proof.spells[num]?.list.find(t=>t.i===i);
    if(season==='mid2'){
      if(k==='d')assert.equal(s.d,proof.spells[num].d,'duration '+num);
      if(k==='u')assert.equal(s.stacks,proof.spells[num].stacks,'stacks '+num);
      if(['s','m','o','t','a'].includes(k)){
        assert.equal(e.v,local.v,'value '+num);
        assert(Math.abs(e.ap-local.ap)<0.00001&&Math.abs(e.bonus-local.bonus)<0.00001,'coefficient '+num);
        assert.equal(e.period,local.period,'period '+num);
      }
    }
    const ticks = k==='o' ? s?.d/e?.period : 1;
    const map={s:e?.v,m:e?.v,bc:e?.bonus,d:s?.d/1000,h:s?.chance,u:s?.stacks,t:e?.period/1000,
      r:s?.range,i:s?.targets,x:local?.chain,a:e?.rad?.find(Boolean),o:e?.v*ticks};
    if(['s','o'].includes(k)&&e?.v===0&&(e.ap||e.bonus)) {
      assert(!(e.ap&&e.bonus)&&Number.isInteger(ticks)&&ticks>0);
      return {v:(e.ap||e.bonus)*ticks,base:e.ap?'攻击强度':'法术强度'};
    }
    const v=map[k];
    assert(Number.isFinite(v)&&v!==0,'Unknown stat '+season+' '+id+' '+raw+' '+v);
    return {v};
  }
  const amount=(v,base)=>base?'〔'+base+' × '+fmt(v*100)+'%〕':fmt(v);
  text=text.replace(/\$\{([^}]+)\}(?:\.(\d))?/g,(_,formula)=>{
    let base;
    const expression=formula.replace(/\$abs/g,'abs').replace(marker,(...args)=>{
      const value=stat(...args);
      if(value.base){
        // Only fold products and scalar divisions, never add raw numbers to a coefficient.
        assert(!base&&!/[+-]/.test(formula)&&!formula.includes('/'+args[0]),formula);base=value.base;
      }
      return String(value.v);
    });
    return amount(arithmetic(expression),base);
  }).replace(marker,(...args)=>{
    const {v,base}=stat(...args);
    return amount(v,base)+(args[2].toLowerCase()==='d'?'秒':'');
  });
  return text.replace(/〕点/g,'〕').replace(/%）%/g,'%）').replace(/秒秒/g,'秒')
    .replace(/分别提高(\d+)%或\1%/g,'提高$1%')
    .replace(/「头奖！」$/,'「头奖！」。').replace(/([\d%])$/,'$1。').trim();
}

function compose(){
  const sets=new Map(json(path.join(src,'sets')).map(set=>[set.id,set]));
  const raw=json(path.join(base,'loot-refresh','raw'));
  const proof=json(path.join(src,'bonus-proof'));
  const old=json(path.join(src,'bonuses'));
  assert.equal(proof.version,pins.mid2[0]);assert.equal(sets.size,117);
  for(const [file,digest] of [
    ['simc-trait_data.inc','a6f164e40b05aa48e443567db5b6ef70717fbb904ed7524bd0ee4ea6268a7530'],
    ['simc-thewarwithin-tier.inc','9d56f1d3f920e643dcbe6d7fcd71a8fc598ecd2f26902633f361dbdcae6ec467']
  ])assert.equal(hash(fs.readFileSync(path.join(src,file))),digest,file);
  const historical=require('./build-bonuses.cjs').historical();
  const groups=new Map(),drift=[],clientDiff=[],changes=[],leaves=[];
  for(const season of Object.keys(pins)){
    const data=archive(season,sets);
    for(const row of data.rows){
      const {classId,setId,n,hero,spell}=row;
      const set=sets.get(setId), template=proof.spells[spell]?.text;
      assert(template,'missing tooltip '+spell);
      if(tokens(template)!==tokens(data.english.get(spell)))drift.push(spell);
      const specs=hero>0?historical.find(h=>h.ItemSetID===setId&&h.TraitSubTreeID===hero&&h.Threshold===n&&h.SpellID===spell)?.specs:[row.specId];
      assert(specs?.length,season+' '+spell+' missing spec');
      for(const specId of specs){
        const spec=proof.specs[specId];assert.equal(spec.ClassID,classId);
        if(hero<=0) {
          const client=proof.tiers.filter(t=>t.ItemSetID===setId&&t.Threshold===n&&t.ChrSpecID===specId);
          assert.equal(client.length,1,'client relation '+setId+' '+specId+' '+n);
          if(client[0].SpellID!==spell) {
            assert.equal(season,'df4','unexpected historical mismatch '+spell);
            clientDiff.push(specId);
          }
        }
        const c=raw.classes.find(r=>r.name_en===classNames[classId]);
        const name=specId===259?'刺杀':spec.Name_lang;
        const spec_id=raw.specs.find(s=>s.class_id===c.id&&s.name_zh===name)?.id;
        assert(spec_id);
        const current=season.startsWith('mid');
        const id=current?raw.seasons.find(r=>r.name==='S'+season[3]).id:null;
        const records=current?raw.tierSets.filter(t=>t.season_id===id):old.filter(t=>t.season===season);
        const prev=records.filter(t=>t.class_id===c.id&&t.spec_id===spec_id);
        assert.equal(prev.length,1,season+' '+classId+' '+specId);
        const original=prev[0];
        assert.equal(original.set_name,set.name);
        if(!current){
          assert.equal(original.setId,setId);
          assert.equal(original.specId,specId);
          assert(original.spellIds[n].includes(spell));
        }
        const key=season+'/'+specId;
        if(!groups.has(key))groups.set(key,{season,classId,setId,class_id:c.id,spec_id,set_name:set.name,
          spellIds:{2:[],4:[]},specId,heroes:[],bonusBuild:pins[season][0],bonusSource:url(season,'item_set_bonus')});
        const g=groups.get(key);
        let target=g;
        if(hero>0){
          target=g.heroes.find(h=>h.id===hero);
          if(!target){
            target={id:hero,name:proof.heroes[hero],spellIds:{2:[],4:[]}};
            g.heroes.push(target);
          }
        }

        const field='bonus_'+n;
        assert(!target[field]);
        target[field]=render(data,proof,spell,spec);
        target.spellIds[n].push(spell);
        if(hero>0)g.spellIds[n].push(spell);
        const oldText=(hero>0?original.heroes.find(h=>h.id===hero):original)[field];
        if(target[field]!==oldText)changes.push({season,specId,n,hero,spell,oldText,text:target[field]});
        leaves.push({season,specId,n,hero,spell,text:target[field]});
      }
    }
  }
  assert.deepEqual(drift.sort((a,b)=>a-b),[393633,393652,393693,393705,405530,405541,453650,453724,1215132,1215136,1236403,1264819,1296609]);
  assert.equal(clientDiff.length,16);
  assert.deepEqual([...new Set(clientDiff)].sort((a,b)=>a-b),[62,63,252,264,265,266,270,1468]);
  assert.equal(groups.size,352);
  for(const g of groups.values()){
    if(g.season==='tww3'){
      for(const n of [2,4])g['bonus_'+n]=g.heroes.map(h=>h.name+'：'+h['bonus_'+n]).join('\n');
    }
    if(g.season==='df4'){
      const from=['df1','df2','df3'].filter(k=>[2,4].every(n=>groups.get(k+'/'+g.specId)?.spellIds[n][0]===g.spellIds[n][0]));
      assert.equal(from.length,1);g.inheritedSeason=from[0];
    }
  }
  const bonuses=old.map(r=>groups.get(r.season+'/'+r.specId));
  const tierSets=raw.tierSets.map(r=>{
    const season='mid'+raw.seasons.find(s=>s.id===r.season_id).name.slice(1);
    const current=[...groups.values()].filter(g=>g.season===season&&g.class_id===r.class_id&&g.spec_id===r.spec_id);
    assert.equal(current.length,1);return {...r,...current[0]};
  });
  const pack={bonuses,tierSets};
  validate(pack);
  return {pack,audit:{drift,clientDiff,changes,leaves}};
}
function validate(pack){
  const {bonuses,tierSets}=pack;
  assert.equal(bonuses.length,272);assert.equal(tierSets.length,80);
  const all=[...bonuses,...tierSets],heroes=new Set(),spells=new Set(),sources={df1:0,df2:0,df3:0};
  let leaves=0;
  assert.equal(new Set(all.map(r=>r.season+'/'+r.spec_id)).size,352);
  assert.equal(new Set(all.map(r=>r.setId)).size,117);
  assert.equal(new Set(tierSets.map(r=>r.id)).size,80);
  for(const season of Object.keys(pins)){
    const rows=all.filter(g=>g.season===season);
    assert.equal(rows.length,season==='df1'?38:season.startsWith('mid')?40:39);
    assert.equal(new Set(rows.map(g=>g.class_id)).size,13);
    assert.equal(new Set(rows.map(g=>g.setId)).size,13);
    assert.equal(new Set(rows.map(g=>g.class_id+'/'+g.setId)).size,13);
    if(season==='tww3'){
      const owners=new Map();
      for(const g of rows)for(const h of g.heroes){
        if(!owners.has(h.id)) owners.set(h.id,[]);
        owners.get(h.id).push([g,h]);
      }
      for(const entries of owners.values()){
        assert.equal(entries.length,2);
        const [[g,x],[t,y]]=entries;
        assert.equal(g.class_id,t.class_id);
        assert.notEqual(g.spec_id,t.spec_id);
        assert.equal(x.name,y.name);
        assert.deepEqual(x.spellIds,y.spellIds);
      }
    }
    assert.equal(new Set(rows.map(g=>g.specId)).size,rows.length);
    for(const g of rows){
      assert.equal(g.bonusBuild,pins[season][0]);
      assert.equal(g.bonusSource,url(season,'item_set_bonus'));
      assert(g.specId!==1480||season.startsWith('mid'));
      assert(g.specId!==1473||season!=='df1');
      if(season==='df4'){
        const orig=all.find(x=>x.season===g.inheritedSeason&&x.specId===g.specId);
        assert(orig&&Object.hasOwn(sources,g.inheritedSeason));assert.deepEqual(orig.spellIds,g.spellIds);
        sources[g.inheritedSeason]++;
      }
      if(season==='mid2'){
        const first=all.find(r=>r.season==='mid1'&&r.specId===g.specId);
        assert.equal(first.spec_id,g.spec_id);
        assert.notEqual(first.season_id,g.season_id);
        assert.notEqual(first.setId,g.setId);
        assert.notEqual(first.bonus_2+first.bonus_4,g.bonus_2+g.bonus_4);
        for(const n of [2,4])assert.notDeepEqual(first.spellIds[n],g.spellIds[n]);
      }
      assert.equal(g.heroes.length,season==='tww3'?2:0);
      for(const n of [2,4]){
        const label='bonus_'+n;
        if(g.heroes.length) {
          assert.equal(new Set(g.heroes.map(h=>h.id)).size,2);
          assert.equal(g[label],g.heroes.map(h=>h.name+'：'+h[label]).join('\n'));
          assert.deepEqual(g.spellIds[n],g.heroes.flatMap(h=>h.spellIds[n]));
        }
        for(const r of g.heroes.length?g.heroes:[g]){
          if(r!==g){assert(r.name&&r.id>0);heroes.add(r.id)}
          assert.equal(r.spellIds[n].length,1);
          const id=r.spellIds[n][0],text=r[label];
          assert(id>0&&text&&text.length>=5&&!/[A-Za-z$|{}\[\]@<>~]|秒秒|待核|待补|一定量|%%|。\s*。|[^.\d]0%|[^.\d]0秒/.test(text),
            season+' #'+id+' '+text);
          spells.add(id);leaves++;
        }
      }
    }
  }
  assert.deepEqual(sources,{df1:8,df2:8,df3:23});
  assert.equal(heroes.size,39);assert.equal(leaves,782);assert.equal(spells.size,626);
  // Regression anchors for reused IDs whose numerical or mechanical meaning changed.
  const at=(k,id)=>all.find(g=>g.season===k&&g.specId===id);
  assert.match(at('df1',1468).bonus_2,/治疗爆击几率提高25%/);
  assert.match(at('df4',1468).bonus_2,/治疗量提高50%/);
  assert.match(at('df2',255).bonus_4,/野火炸弹伤害提高40%，持续8秒/);
  assert.match(at('df2',270).bonus_2,/3秒内恢复最大法力值的3%/);
  assert.match(at('tww3',1473).heroes.find(h=>h.id===38).bonus_4,/450%/);
  assert.match(at('tww3',71).heroes.find(h=>h.spellIds[4][0]===1236424).bonus_4,/压制/);
  assert.match(at('tww3',72).heroes.find(h=>h.spellIds[4][0]===1236424).bonus_4,/怒击/);
  assert.match(at('mid1',71).bonus_2,/顺劈斩/);
  assert.match(at('mid2',71).bonus_2,/斩杀/);
  assert.match(at('mid2',73).bonus_4,/12秒内造成〔攻击强度 × 304.7448%〕/);
  return pack;
}
function load(){
  return validate(json(path.join(out,'effects')));
}
function write(file,obj){
  const dest=path.join(file+'.json'),data=JSON.stringify(obj);
  if(fs.existsSync(dest)&&read(dest)===data)return;
  const temp=dest+'.'+process.pid+'.part';
  fs.writeFileSync(temp,data,{flag:'wx'});
  fs.renameSync(temp,dest);
}
async function main(){
  if(process.argv.includes('--fetch'))await prep();
  const {pack,audit}=compose();
  if(!process.argv.includes('--check')){
    fs.mkdirSync(out,{recursive:true});
    write(path.join(cache,'comparison'),audit);
    write(path.join(out,'effects'),pack);
  }
  assert.deepEqual(load(),pack);
  // Fault injection on in-memory copies only. No new paths or filesystem writes.
  for(const mutate of [
    p=>p.tierSets[0].bonus_2='$12345s1%',
    p=>p.bonuses.find(g=>g.season==='tww3').heroes.pop(),
    p=>p.bonuses.find(g=>g.season==='df4').inheritedSeason='df4',
    p=>p.tierSets.find(g=>g.season==='mid1'&&g.specId===71).spellIds[2]=[1296643],
    p=>p.bonuses.find(g=>g.season==='df1'&&g.specId===1468).bonus_2='蓄力法术使逆转的治疗量提高50%，持续8秒。'
  ]) {
    const copy=structuredClone(pack);mutate(copy);
    assert.throws(()=>validate(copy),assert.AssertionError);
  }
  const counts=Object.fromEntries(Object.keys(pins).map(k=>[k,audit.changes.filter(x=>x.season===k).length]));
  console.log({specs:pack.bonuses.length+pack.tierSets.length,leaves:audit.leaves.length,changed:counts,
    coefficients:audit.leaves.filter(r=>r.text.includes('〔')).length,bytes:fs.statSync(path.join(out,'effects.json')).size});
}
module.exports={load};
if(require.main===module)main().catch(err=>{console.error(err);process.exitCode=1});
