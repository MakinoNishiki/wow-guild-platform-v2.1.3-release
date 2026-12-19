'use strict';
// BUG-159. Read two offline snapshots and existing client PNGs. No game, API or DB access.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const zlib=require('node:zlib');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {readIconPack}=require('../lib/itemIcons.cjs');
const sha=data=>createHash('sha256').update(data).digest('hex');
const build='12.1.7.71535',count=509;
const checkout=fs.realpathSync.native(path.resolve(__dirname,'..'));

function external(dir){
  const abs=path.resolve(dir);
  let parent=abs;
  while(!fs.existsSync(parent)&&parent!==path.dirname(parent))parent=path.dirname(parent);
  const rel=path.relative(checkout,fs.realpathSync.native(parent));
  assert(path.isAbsolute(rel)||rel.startsWith('..'+path.sep),'请使用仓库外的独立目录');
  return abs;
}

function inventory(source){
  const json=name=>JSON.parse(fs.readFileSync(path.join(source,name),'utf8'));
  const catalog=json('catalog.json'),aligned=json('reconciled.json');
  assert.equal(catalog.build,build);
  assert.equal(catalog.rows.length,637);
  assert.equal(new Set(catalog.rows.map(r=>r.id)).size,637);
  const relations=catalog.rows.map(r=>[r.name,r.source,r.instance,r.boss,r.icon]).sort();
  assert.deepEqual(relations,aligned.map(r=>[r.item_name,r.source,r.instance_name,r.boss_name,r.icon_id]).sort(),
    '掉落与复核记录的物品、来源或图标不一致');
  const icons=[...new Set(catalog.rows.map(r=>r.icon))].sort((a,b)=>a-b);
  assert.equal(icons.length,count);
  const data=new Map();
  const files=icons.map(id=>{
    assert(Number.isSafeInteger(id)&&id>0&&id<=999999999999);
    const filename=path.join(source,'icons',id+'.png'),stat=fs.lstatSync(filename);
    assert(stat.isFile()&&stat.size<=65536,'图标必须为常规小文件 '+id);
    const bytes=fs.readFileSync(filename);
    // This client export has a single IDAT and no metadata. Reject truncated streams.
    assert.equal(bytes.toString('ascii',37,41),'IDAT');
    assert.equal(bytes.readUInt32BE(33)+57,bytes.length);
    const pixels=zlib.inflateSync(bytes.subarray(41,bytes.length-16),{maxOutputLength:64*257});
    assert.equal(pixels.length,64*257);
    for(let row=0;row<64;row++)assert(pixels[row*257]<=4,'PNG 行过滤器无效 '+id);
    data.set(id,bytes);
    return {id,bytes:bytes.length,sha256:sha(bytes)};
  });
  const manifest=Buffer.from(JSON.stringify({version:1,build,rows:relations.length,
    relationsSha256:sha(JSON.stringify(relations)),files})+'\n');
  return {manifest,data};
}

function verify(dir,expected){
  const {manifest,images,missing}=readIconPack(external(dir),expected);
  assert.equal(manifest.build,build);
  assert.equal(manifest.rows,637);
  assert.equal(manifest.files.length,count);
  assert.deepEqual(missing,[],'图标丢失、摘要不符或不是原始 64×64 PNG');
  const names=['manifest.json',...manifest.files.map(f=>f.id+'.png')];
  assert.deepEqual(fs.readdirSync(dir).sort(),names.slice().sort(),'资源目录不能混入未登记文件');
  return {build,icons:images.size,imageBytes:manifest.files.reduce((sum,f)=>sum+f.bytes,0),
    directory:path.resolve(dir),manifestSha256:expected};
}

// The B data change adds one item that uses an icon already in the release.
// Check the full new snapshot against the prior mapping without mutating either.
function coverage(dir,expected,snapshot,evidence){
  const report=verify(dir,expected);
  const read=file=>JSON.parse(fs.readFileSync(external(file),'utf8'));
  const rows=read(snapshot);
  const before=read(path.join(path.dirname(snapshot),'reconciled.json'));
  const source=read(evidence).rows.filter(r=>Number(r.official_item_id)===271681);
  assert.equal(source.length,1);
  assert.equal(source[0].icon_id,7431122);
  assert.equal(before.length,637);
  assert.equal(rows.length,638);
  const current=new Map(rows.map(r=>[Number(r.official_item_id),r]));
  assert.equal(current.size,638);
  for(const row of before){
    const item=current.get(Number(row.official_item_id));
    assert(item&&item.icon_id===row.icon_id,'原有图标映射发生变化 '+row.official_item_id);
  }
  const extra=current.get(271681);
  assert(extra&&extra.icon_id===source[0].icon_id&&extra.item_name===source[0].item_name);
  assert.equal(rows.filter(r=>r.season_id===extra.season_id).length,330);
  const ids=new Set(rows.map(r=>r.icon_id));
  assert.equal(ids.size,count);
  const {files}=read(path.join(dir,'manifest.json'));
  for(const item of files)assert(ids.has(item.id),'清单与 B 批图标集合不同');
  return {...report,covered:rows.length,added:271681,icon:extra.icon_id,
    mappingSha256:sha(JSON.stringify(rows.map(r=>[Number(r.official_item_id),r.icon_id]).sort((a,b)=>a[0]-b[0])))};
}

function pack(source,destination){
  const {manifest,data}=inventory(external(source));
  const expected=sha(manifest);
  const base=external(destination);
  fs.mkdirSync(base,{recursive:true});
  const dir=path.join(external(base),build+'-'+expected.slice(0,12));
  // Never replace an existing version. A rerun must first verify it byte-for-byte.
  if(!fs.existsSync(dir)){
    fs.mkdirSync(dir);
    for(const [id,bytes] of data)fs.writeFileSync(path.join(dir,id+'.png'),bytes,{flag:'wx'});
    fs.writeFileSync(path.join(dir,'manifest.json'),manifest,{flag:'wx'});
  }
  const report=verify(dir,expected);
  const archive=dir+'.tar.gz';
  const limit=12*1024*1024;
  let bytes=execFileSync('tar',['-czf','-','-C',dir,'manifest.json',...[...data.keys()].map(id=>id+'.png')],
    {maxBuffer:limit,windowsHide:true});
  if(fs.existsSync(archive)){
    const stat=fs.lstatSync(archive);
    assert(stat.isFile()&&stat.size<=limit);
    const previous=fs.readFileSync(archive);
    // gzip headers can carry a timestamp. Compare the complete uncompressed archive.
    assert(zlib.gunzipSync(previous,{maxOutputLength:limit}).equals(zlib.gunzipSync(bytes)),
      '已有同名归档不同，请换一个输出目录');
    bytes=previous;
  }else fs.writeFileSync(archive,bytes,{flag:'wx'});
  return {...report,archive,archiveBytes:bytes.length,archiveSha256:sha(bytes)};
}

if(require.main===module){
  const [action,first,second,snapshot,evidence]=process.argv.slice(2);
  if(action==='build'){
    const local=process.env.LOCALAPPDATA;
    const source=first||path.join(local,'WoWButler/preview/loot-refresh');
    const target=second||path.join(local,'WoWButler/releases/loot-icons');
    console.log(JSON.stringify(pack(source,target),null,2));
  }else if(action==='verify'&&first&&second){
    console.log(JSON.stringify(verify(first,second),null,2));
  }else if(action==='coverage'&&first&&second&&snapshot&&evidence){
    console.log(JSON.stringify(coverage(first,second,snapshot,evidence),null,2));
  }else{
    console.error('Usage: node scripts/loot-icons-pack.cjs build [source destination] | verify directory manifest-sha256 | coverage directory manifest-sha256 reviewed-B.json loot-evidence.json');
    process.exitCode=1;
  }
}
module.exports={pack,verify,coverage};
