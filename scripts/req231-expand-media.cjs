// Offline only. Assemble an independent preview from the pinned release and
// checked media. Do not write to, or hardlink files from, the live directory.
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..'), source=path.join(repo,'design-plans/req231-trading-post/data');
const {BUILD,INVENTORY,sha,modelIndex,readRelease,checkedFile,outsideCheckout}=require('../lib/trading-post/release.cjs');
const base=path.join(process.env.LOCALAPPDATA,'WoWButler'),exp=path.join(base,'preview/req231-expansion');
const old=path.join(base,'releases','trading-post-'+BUILD+'-588f5f1bcc0d');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const extra=k=>read(checkedFile(exp,k));
const data=fs.readdirSync(source).filter(n=>n.endsWith('.json')).flatMap(n=>read(path.join(source,n)));
const months=new Map(data.map(d=>[d.month,d]));
const monthFiles=new Set(fs.readdirSync(source).filter(n=>/^20\d\d-\d\d\.json$/.test(n)).map(n=>n.slice(0,7)));
const annual=data.filter(d=>!monthFiles.has(d.month));
const lookup=(m,i)=>i<0?months.get(m).rewards[-1-i]:months.get(m).items[i];
function collect({idsOnly=false}={}) {
  const oldRelease=readRelease(repo,old);
  const info=read(path.join(old,INVENTORY));
  const entries=new Map(info.files.map(f=>[f.url,{...f,dir:old,file:f.url}]));
  function add(file,url,expected,dir=exp){
    assert(/^(calendar\/\d+\.webp|models\/\d+(?:-lit)?\.(glb|jpg|mp4)|icons\/\d+\.webp|wardrobe\/(assets\/(?:custom\/\d+-[01]\.(?:glb|json)|\d+-[01](?:-\d+)?\.glb|(?:effects\/)?t-\d+\.webp|effects\/\d+-\d+\.json)|motion\/\d+-[01]\.bin|index\.json))$/.test(url),url);
    const bytes=fs.readFileSync(checkedFile(dir,file)), digest=sha(bytes);
    if(expected)assert.equal(digest,expected.sha256,file);
    const prev=entries.get(url);
    if(prev?.sha256===digest)return;
    if(prev)assert(/^wardrobe\/(index\.json|motion\/|assets\/(custom\/)?\d+-[01]\.(glb|json))$/.test(url)||/^wardrobe\/motion\/\d+-[01]\.bin$/.test(url),'资源冲突 '+url);
    entries.set(url,{group:'expansion',relative:file,url,bytes:bytes.length,sha256:digest,dir,file});
  }
  const mappings=new Map();
  function bind(m,i,id,view='',variant='',kind='',pieces){
    const r=lookup(m,i);
    assert(r&&(!r.id||r.id===id)&&Number.isSafeInteger(id),[m,i,id].join('/'));
    const row=[m,i,id,view,variant,kind];
    if(pieces){assert(pieces.length>1&&pieces.every(p=>p.name&&p.slot&&entries.has('models/'+p.itemId+'.glb')));row.push(pieces)}
    else assert(entries.has('models/'+id+'.glb'),'缺模型 '+id);
    assert(!mappings.has(m+'#'+i),'重复映射 '+m+' '+i);
    mappings.set(m+'#'+i,row);
  }
  for(const row of info.archive)bind(...row);
  const used=new Set(annual.flatMap(d=>[...d.items,...d.rewards]).map(i=>i.id));
  for(const [id] of extra('icon-audit.json').ok)if(used.has(id))add('icons/'+id+'.webp','icons/'+id+'.webp');
  for(const dir of ['mounts','mounts/rewards']){
    const report=extra(dir+'/audit.json');assert.equal(report.build,BUILD);
    for(const item of report.looks){
      for(const ext of ['glb','jpg']){
        const url='models/'+item.id+'.'+ext;
        add(dir+'/'+url,url,ext==='glb'?item:item.poster);
      }
    }
    if(dir.endsWith('rewards'))for(const {month,id,name} of report.rows){
      const i=months.get(month).rewards.findIndex(r=>r.name===name);
      assert(i>=0);bind(month,-1-i,id);
    }
  }
  for(const dir of ['hands','matched17/hands']){
   for (const [file,meta] of Object.entries(extra(dir+'/inventory-hands.json').inventory)){
    if(file==='effects/index.json')continue;
    add(dir+'/'+file,file.startsWith('effects/')?'wardrobe/assets/'+file:file,meta);
   }
  }
  for(const suffix of ['.glb','.jpg','-lit.jpg','.mp4']){
    const file='models/213107'+suffix;
    add('hands/extra-models/'+file,file);
  }
  const effects=read(path.join(old,'wardrobe/effects/index.json'));
  for(const dir of ['hands','hands/extra-models','matched17/hands']){
    const ext=extra(dir+'/effects/index.json');
    assert.equal(ext.build,BUILD);
    effects.hands.push(...ext.hands);
    for(const [id,ref] of Object.entries(ext.refs)){
      assert(!effects.refs[id]);effects.refs[id]=ref;
      for(const list of Object.values(ref))for(const {key} of list)assert(entries.has('wardrobe/assets/effects/'+key+'.json'),key);
    }
  }
  assert.equal(new Set(effects.hands.map(e=>e.id)).size,effects.hands.length);
  const buf=Buffer.from(JSON.stringify(effects));
  entries.set('wardrobe/effects/index.json',{group:'expansion',relative:'combined-effects',url:'wardrobe/effects/index.json',bytes:buf.length,sha256:sha(buf),buf});
  for(const r of extra('hands/delta.json').archive)bind(...r);
  const reward=extra('hands/233359.json');
  assert.equal(lookup(reward.month,-1-reward.index).name,reward.name);
  bind(reward.month,-1-reward.index,reward.id,'','','',reward.pieces);
  const conditional='这款坐骑有两种条件外观，这里展示其中一种。';
  for(const dir of ['hands','mounts'])for(const r of extra(dir+'/extra.json')){
    const item=lookup(r.month,r.index);
    assert(item.name===r.name&&item.type===r.type&&r.evidence.build===BUILD);
    if(entries.has('models/'+r.id+'.glb'))bind(r.month,r.index,r.id,'',r.id===190231?conditional:'');
  }
  const worn=new Map();
  for(const dir of ['cloaks','armor','armor/extra']){
    const from='matched17/'+dir+'/history-worn/';
    for(const o of extra(from+'audit.json').ready){
      worn.set(o.id,o);
      for(const ext of ['glb','jpg'])add(from+o.id+'.'+ext,'models/'+o.id+'.'+ext,ext==='glb'?o:null);
    }
  }
  for(const toy of extra('matched17/toys/audit.json').looks){
    for(const ext of ['glb','jpg']){
      const file='models/'+toy.id+'.'+ext;
      add('matched17/toys/'+file,file,ext==='glb'?toy:null);
    }
  }
  for(const file of ['models/206268.mp4','models/206268-lit.jpg'])add('matched17/toys/'+file,file);
  info.matches=require('./req231-matches.cjs').resolve(months);
  info.toys=extra('toy-text/effects.json').map(({id,name,text,evidence})=>{
    assert(evidence.build===BUILD&&evidence.locale==='zhCN'&&text&&!text.includes('$'));
    assert(info.matches.some(row=>row[2]===id&&row[4]===name&&row[6]==='玩具'));
    return [id,text];
  });
  assert.equal(new Set(info.toys.map(t=>t[0])).size,10);
  for(const o of extra('history-worn/audit.json').ready){
    if(!used.has(o.id))continue;
    worn.set(o.id,o);
    for(const ext of ['glb','jpg'])add('history-worn/'+o.id+'.'+ext,'models/'+o.id+'.'+ext,ext==='glb'?o:null);
  }
  for(const d of annual)for(const [i,r] of [...d.items,...d.rewards].entries()){
    const row=i<d.items.length?i:d.items.length-i-1;
    const o=worn.get(r.id);
    if(o)bind(d.month,row,r.id,o.bodyTwo?'front2':o.back?'back':'front',o.variant);
    else if(['坐骑','宠物'].includes(r.type)&&!oldRelease.files.has('models/'+r.id+'.glb')&&entries.has('models/'+r.id+'.glb'))
      bind(d.month,row,r.id,'',r.id===190231?conditional:'');
  }
  for(const [m,i,id,,,,type] of info.matches){
    if(type==='玩具')continue;
    const previous=info.archive.find(r=>r[2]===id);
    const outfit=worn.get(id);
    const view=outfit?(outfit.back?'back':'front'):(previous?.[3]||'');
    bind(m,i,id,view,'','',previous?.[6]);
  }
  const gold=lookup('2026-02',19);
  assert.equal(gold.name,worn.get(258793).name);
  bind('2026-02',19,258793,'front');
  const calendar=path.join(base,'preview/req233-calendar');
  const art=read(checkedFile(calendar,'art.json'));
  assert.equal(art.build,BUILD);
  for (const f of art.files) add(f.name,'calendar/'+f.name,f,calendar);
  // Bind the last two unmapped February rows to their checked client IDs.
  // 262372 is a staff in the client, distinct from the adjacent 262373 polearm.
  const ids=new Map([...mappings.values(),...info.matches].map(([m,i,id])=>[m+'#'+i,id]));
  // Dictionary extraction uses these very same bindings before any bundle exists.
  if(idsOnly)return new Set(ids.values());
  info.clientRows=[];
  const local=extra('retail-names.json');
  assert.equal(local.build,BUILD);
  for(const d of data)for(const [i,r] of [...d.items,...d.rewards].entries()){
    const j=i<d.items.length?i:d.items.length-i-1;
    const id=r.id||ids.get(d.month+'#'+j);
    const verified=id|| (d.month==='2026-02' && ({奎尔多雷刀杖:262372,活跃新春焰火包:233237})[r.name]);
    const name=local.names[verified];
    assert(name&&Number.isSafeInteger(verified),d.month+' '+r.name);
    if(!id||r.name!==name)info.clientRows.push([d.month,j,verified,r.name,name,verified===262372?'法杖':'']);
  }
  const wardrobe='wardrobe-v3/export/wardrobe/';
  const capeUpdate='matched17/cloaks/wardrobe/';
  const index=extra(wardrobe+'index.json');
  assert.equal(index.build,BUILD);assert.equal(index.characters.length,52);
  const legacy=read(path.join(old,'wardrobe/index.json'));
  for(const o of legacy.offers)assert.deepEqual(index.offers.find(x=>x.id===o.id)?.items,o.items);
  for(const o of index.offers)for(const id of o.items)assert(index.items[id],id);
  const refs=new Set(['index.json']);
  for(const c of index.characters){
    refs.add('motion/'+c.id+'.bin');refs.add('assets/'+c.mesh);
    // The personalized mesh is used even with the default face. A mismatch
    // can hide the base geometry while leaving the replacement robe absent.
    const pathDef='assets/custom/'+c.id+'.json',def=extra(wardrobe+pathDef);
    assert.equal(def.mesh,'custom/'+c.id+'.glb');
    refs.add(pathDef);refs.add('assets/'+def.mesh);
    const geo=new Set(def.sections.map(s=>s.geo));
    for(const [itemId,e] of Object.entries(c.equipment)){
      assert(e.shapes.every(s=>geo.has(s)),'自定义角色缺少衣物形状 '+c.id+'/'+itemId);
    }
    for(const e of Object.values(c.equipment))for(const file of [e.mesh,e.cape,...e.layers.map(l=>l.file)]){
      if(file)refs.add('assets/'+file);
    }
  }
  for(const rel of refs){
    const url='wardrobe/'+rel;
    if(fs.existsSync(path.join(exp,wardrobe,rel)))add(wardrobe+rel,url);
    else if(fs.existsSync(path.join(exp,capeUpdate,rel)))add(capeUpdate+rel,url);
    else assert(entries.has(url),'缺少配件 '+url);
  }
  info.archive=[...mappings.values()];
  return {info,entries};
}
function build(){
  outsideCheckout(repo,fs.realpathSync.native(exp));
  const {info,entries}=collect();
  const stage=fs.mkdtempSync(path.join(exp,'candidate-'));
  const files=[...entries.values()].sort((a,b)=>a.url<b.url?-1:a.url>b.url?1:0);
  const dirs=new Set();
  for(const {url,dir,file,buf,sha256} of files){
    const dest=path.join(stage,url),parent=path.dirname(dest);
    if(!dirs.has(parent)){fs.mkdirSync(parent,{recursive:true});dirs.add(parent)}
    if(buf)fs.writeFileSync(dest,buf,{flag:'wx'});
    else fs.copyFileSync(checkedFile(dir,file),dest,fs.constants.COPYFILE_EXCL|fs.constants.COPYFILE_FICLONE);
    assert.equal(sha(fs.readFileSync(dest)),sha256,url);
  }
  info.files=files.map(({file,buf,dir,...entry})=>entry);
  info.bytes=info.files.reduce((n,f)=>n+f.bytes,0);
  const inventory=Buffer.from(JSON.stringify(info)),index=modelIndex(stage,info);
  fs.writeFileSync(path.join(stage,INVENTORY),inventory,{flag:'wx'});
  fs.writeFileSync(path.join(stage,'models.json'),index,{flag:'wx'});
  const identities=[...info.archive,...info.pastIcons].map(([m,i])=>{const r=lookup(m,i);return [m,i,r.name,r.type,r.id]});
  const output={stage,bytes:info.bytes,count:files.length,sha:sha(inventory),models:sha(index),associations:sha(JSON.stringify(identities)),counts:Object.fromEntries(Object.entries(JSON.parse(index)).map(([k,v])=>[k,v.length]))};
  fs.writeFileSync(path.join(exp,path.basename(stage)+'.json'),JSON.stringify(output));
  console.log(output);
}
if(require.main===module)build();
module.exports={collect};
