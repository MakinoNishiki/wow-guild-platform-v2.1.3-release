'use strict';
// Local bundle and integration check. Pass an explicit loopback URL to audit
// every detail response and compare the icon responses against the manifest.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {classes:pack}=require('../../lib/terms/index.cjs');
const {spellPage}=require('../../lib/terms/directory.cjs');
assert.ok(pack?.rows.every(r=>r.mechanics),'WB_TERMS_ROOT must include the matching mechanics.json');
const m=id=>pack.bySpell.get(String(id)).mechanics;
const body=id=>m(id).parts.map(p=>p.text).join('\n');
const includes=(id,n)=>assert.ok(body(id).includes(n),id+' missing '+n);
assert.deepEqual(m(386628).parts.map(p=>p.links),[{'剑刃风暴':227847,'致死打击':12294},{'剑刃风暴':227847,'嗜血':23881}]);
assert.deepEqual(m(315867).parts.map(p=>p.links.审判),[275773,275779,20271]);
assert.equal(m(6544).facts.cooldownMs,45000);
for(const [id,min,max] of [[100,8,25],[6544,8,40],[774,0,40]]){
  assert.deepEqual(m(id).facts.range,[{label:'施法距离',min,max}]);
}
for(const id of [109132,23920,12294,1229376])assert.equal(m(id).facts?.range,undefined);
includes(6544,'8码范围');
assert.ok(m(6544).facts.modifiers.some(t=>t.id===202163&&t.text.includes('30 秒')&&t.text.includes('70%')));
includes(23920,'降低20%，持续5秒');assert.equal(m(23920).facts.cooldownMs,25000);
assert.equal(m(109132).facts.charges,2);assert.equal(m(109132).facts.cooldownMs,20000);
assert.ok(m(109132).facts.modifiers.some(t=>t.id===115173&&t.text.includes('15 秒')));
assert.equal(m(12294).facts.haste,true);assert.equal(m(12294).facts.cooldownMs,6000);
assert.deepEqual(m(774).periodic,{interval:3,count:4,coefficient:'92.4',stat:'法术强度'});
includes(774,'369.6%');includes(49184,'折算攻击强度 × 50.68%');includes(1079,'在24秒内');
includes(391271,'冷却时间缩短10%');includes(118038,'30%');includes(186265,'30%');includes(76856,'精通点数 × 1.4%');
for(const id of [76806,117907,446260,325197]){
  assert.equal(m(id).partial,true);
  assert.doesNotMatch(body(id),/ × 0\.0?1%/);
}
for(const [id,bad] of [[86949,190319],[79096,1784],[5211,449182],[387046,115069],[454484,115069]]){
  assert.ok(!m(id).parts.some(p=>Object.values(p.links||{}).includes(bad)));
}
const learned=id=>pack.bySpell.get(String(id)).learn;
assert.equal(learned(109132).level,'3 级习得');
assert.equal(learned(1272844).source,'武僧 · 酒仙、踏风 · 影踪派英雄天赋');
assert.equal(learned(319158).rank,'技能等级 2');
assert.equal(learned(319158).level,'11 级习得');
assert.equal(learned(34428).level,'5 级习得');
for(const id of [5308,163201]){
  assert.equal(learned(id).level,'10 级习得');
  assert.equal(learned(id).rank,undefined);
}
for(const id of [774,115173,1272844,316402,316405,116645,124146,322729])assert.equal(learned(id).level,undefined);
const forward=new Set(),reverse=new Set();
const levels={active:0,passive:0,unconfirmed:0,ranks:0,parents:0,replacements:0};
const stats={rows:0,ranged:0,numeric:0,partial:0,withTextDifference:0,inline:0,modifiers:0};
const pages=[];
for(const row of pack.rows){
  const id=Number(row.ref.id),v=m(id);
  const {main,heading}=spellPage(row,{},pack,(title,content)=>'<section><h2>'+title+'</h2>'+content+'</section>');
  assert.ok(heading.includes('<h1>')&&heading.includes('法术 ID '+id));
  const native=row.sources.some(s=>s.kind==='class'||s.kind==='spec');
  if(row.learn.level){
    assert.ok(native&&heading.includes(row.learn.level));
    levels[row.passive?'passive':'active']++;
  }else if(native)levels.unconfirmed++;
  if(row.learn.rank){
    assert.ok(native&&heading.includes(row.learn.rank));
    levels.ranks++;
  }
  const pair={variant:'replaces',replaces:'variant',upgrade:'base',base:'upgrade'};
  for(const edge of row.learningLinks||[]){
    const other=pack.bySpell.get(String(edge.id));
    assert.ok(other.learningLinks.some(e=>e.id===Number(id)&&e.kind===pair[edge.kind]&&
      e.specs.join()===edge.specs.join()));
    assert.ok(main.includes('href="/library/terms/spell/'+edge.id+'/"'));
    if(edge.kind==='base')levels.parents++;
    if(edge.kind==='replaces')levels.replacements+=edge.specs.length;
  }
  const ranges=v.facts?.range;
  if(ranges){
    stats.ranged++;
    assert.ok(!row.passive);
    for(const r of ranges)assert.ok(heading.includes(r.label+'</dt><dd>'+(r.min?r.min+'–':'')+r.max+' 码'));
  }
  const markup=main.split('<template data-wt-peeks>')[0];
  const text=markup.replace(/<[^>]*>/g,'').replaceAll('&amp;','&').replaceAll('&#39;',"'").replaceAll('&quot;','"');
  assert.doesNotMatch(body(id),/¤|\$|undefined|NaN|Infinity|[0-9]若干|〕%/,row.ref.id);
  for(const p of v.parts){
    assert.ok(text.includes(p.text),row.ref.id);
    for(const [word,i] of Object.entries(p.links||{})){
      assert.ok(p.text.includes(word)&&markup.includes('href="/library/terms/spell/'+i+'/"'),id+'→'+i);
      const target=pack.bySpell.get(String(i));
      assert.ok(p.specs.every(s=>target.sources.some(t=>t.specIds.includes(s))));
      forward.add(id+'→'+i);
    }
  }
  for(const src of v.mentions||[])reverse.add(src+'→'+id);
  for(const i of markup.matchAll(/src="\/api\/terms\/icons\/([^"]+)"/g))assert.ok(pack.icons.has(i[1]));
  const expected=new Set(v.mentions||[]);
  for(const x of v.conditions||[])expected.delete(x);
  for(const edge of row.learningLinks||[])expected.delete(edge.id);
  for(const t of v.facts?.modifiers||[])expected.delete(t.id);
  const section=markup.split('提及此技能的词条</h2>')[1]||'';
  const actual=[...section.matchAll(/href="\/library\/terms\/spell\/(\d+)\/"/g)].map(m=>Number(m[1]));
  assert.equal(actual.length,expected.size);
  assert.deepEqual(new Set(actual),expected);
  if(actual.length)assert.match(section,/<h3>[^<]+/);
  if(Number(id)===12294){
    assert.equal(actual.length,18);
    for(const label of ['职业天赋','专精天赋','顶峰天赋','英雄天赋','巨神兵','屠戮者'])assert.ok(section.includes(label));
  }
  if(ranges||v.facts?.cooldownMs||v.facts?.charges||v.facts?.durationMs||v.periodic||/\d/.test(body(id)))stats.numeric++;
  if(v.parts.some(p=>p.links))stats.inline++;
  if(v.partial){stats.partial++;assert.match(text,/尚未核实|未经核实/);}
  if(new Set(v.parts.map(p=>p.text)).size>1)stats.withTextDifference++;
  stats.modifiers+=v.facts?.modifiers?.length||0;
  stats.rows++;
  pages.push({id,main,heading});
}
assert.deepEqual(forward,reverse);
if(pack.version==='12.1.7.71586')assert.deepEqual(levels,{active:286,passive:195,unconfirmed:97,ranks:35,parents:30,replacements:44});
console.log('PASS',levels);
if(pack.version==='12.1.7.71586')assert.deepEqual(stats,{rows:3834,ranged:352,numeric:3567,partial:194,withTextDifference:518,inline:2512,modifiers:251});
console.log('PASS',stats,'bidirectional references',forward.size);
async function audit(origin){
  assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
  const jobs=pages.map(({id,main,heading})=>async()=>{
    const resp=await fetch(origin+'/library/terms/spell/'+id+'/');
    assert.equal(resp.status,200);
    const html=await resp.text();
    assert.ok(html.includes(heading)&&html.includes(main),String(id));
    assert.ok(!html.includes('/__preview/stats.js'));
    assert.ok(!html.includes('preview-damage.js'));
  });
  const manifest=JSON.parse(fs.readFileSync(path.join(pack.root,'icons-final-audit.json')));
  for(const file of manifest.files)jobs.push(async()=>{
    const resp=await fetch(origin+'/api/terms/'+file.path);
    assert.equal(resp.status,200);
    assert.equal(createHash('sha256').update(Buffer.from(await resp.arrayBuffer())).digest('hex'),file.sha256);
  });
  await Promise.all(Array.from({length:5},async()=>{while(jobs.length)await jobs.pop()();}));
  console.log('PASS HTTP',pages.length,'spell pages and',manifest.files.length,'hashed icons');
}
if(process.argv[2])audit(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
