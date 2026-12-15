// Offline preview, shared WebP atlas pieces outside the working tree. A face
// can have a different texture for every compatible skin tone.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {openLocal,BUILD,SRC}=require('../req231-trading-post/check-client.cjs');
const {readTables}=require('./base-db.cjs');
const dir=path.join(process.env.LOCALAPPDATA,'WoWButler','preview','req229',BUILD);
const output=path.join(dir,'public','custom');
const features=['肤色','毛皮颜色','脸型','面部','发型','头发','发色','眼睛颜色','耳朵','眉毛','胡须','胡须样式','犄角形状','獠牙','面须','鼻子','下巴','嘴','尾巴','唇髭','边胡','前鬃'];

function roster() {
  return ['base','base-extra','base-special'].flatMap(k=>{
    const data=JSON.parse(fs.readFileSync(path.join(dir,k+'.json'),'utf8'));
    assert.equal(data.build,BUILD);
    return data.characters.filter(ch=>ch.raceId!==52);
  });
}

// Batch identically sized frames to amortize process startup. Each RIFF
// header supplies its own length, so each image remains individually loadable.
async function encode(rows,size) {
  const ff=spawn('ffmpeg',['-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size',size,
    '-i','pipe:0','-c:v','libwebp','-quality','90','-compression_level','1','-f','image2pipe','pipe:1'],
    {windowsHide:true,stdio:['pipe','pipe','inherit']});
  const buffers=[];
  ff.stdout.on('data',b=>buffers.push(b));
  await new Promise((resolve,reject)=>{
    ff.once('error',reject);
    ff.stdin.once('error',reject);
    ff.once('close',code=>code?reject(Error('ffmpeg exited '+code)):resolve());
    for(const {pixels} of rows) ff.stdin.write(pixels);
    ff.stdin.end();
  });
  const bytes=Buffer.concat(buffers);
  let offset=0;
  for(const {file} of rows) {
    assert.equal(bytes.toString('ascii',offset,offset+4),'RIFF');
    const end=offset+8+bytes.readUInt32LE(offset+4);
    assert(end<=bytes.length&&bytes.toString('ascii',offset+8,offset+12)==='WEBP');
    fs.writeFileSync(file+'.part',bytes.subarray(offset,end));
    fs.renameSync(file+'.part',file);
    offset=end;
  }
  assert.equal(offset,bytes.length);
}

async function convert(source,ids) {
  fs.mkdirSync(output,{recursive:true});
  const BLP=require(path.join(SRC,'casc/blp.js'));
  const running=new Set(), batches=new Map(), unavailable=[];
  let count=0, failure;
  async function flush(size) {
    const rows=batches.get(size);
    batches.delete(size);
    if(running.size>=4) await Promise.race(running);
    if(failure) throw failure;
    const task=encode(rows,size).catch(e=>{failure=e}).finally(()=>running.delete(task));
    running.add(task);
  }
  for(const id of ids) {
    const file=path.join(output,'t-'+id+'.webp');
    if(fs.existsSync(file)) continue;
    let blp;
    try { blp=new BLP(await source.getFile(id,false,true,false)); }
    catch { unavailable.push(id);continue; }
    const pixels=blp.toUInt8Array(0), size=blp.scaledWidth+'x'+blp.scaledHeight;
    if(!batches.has(size)) batches.set(size,[]);
    const batch=batches.get(size);
    batch.push({file,pixels});
    if(batch.length>=32||batch.length*pixels.byteLength>=16*1024*1024) await flush(size);
    if(++count%500===0) console.log('encoded',count);
  }
  for(const size of batches.keys()) await flush(size);
  await Promise.all(running);
  if(failure) throw failure;
  console.log('New textures',count,'unavailable local BLP',unavailable);
}

async function run() {
  const source=await openLocal(), db=await readTables(source), chars=roster();
  const models=new Set(chars.map(ch=>ch.chrModelId));
  const allowed=new Set([...db.ChrCustomizationOption.values()]
    .filter(o=>models.has(o.ChrModelID)&&!(o.Flags&0x20)&&features.includes(o.Name_lang)).map(o=>o.ID));
  const selected=new Set(chars.flatMap(ch=>ch.choiceIds));
  for(const c of db.ChrCustomizationChoice.values()) if(allowed.has(c.ChrCustomizationOptionID)) selected.add(c.ID);
  const diffuse=new Map();
  for(const row of db.TextureFileData.values()) if(!row.UsageType) diffuse.set(row.MaterialResourcesID,row.ID);
  const ids=new Set(chars.flatMap(ch=>ch.textures.map(t=>t.fileId)));
  for(const e of db.ChrCustomizationElement.values()) {
    if(!selected.has(e.ChrCustomizationChoiceID)||(e.RelatedChrCustomizationChoiceID&&!selected.has(e.RelatedChrCustomizationChoiceID))) continue;
    const mat=db.ChrCustomizationMaterial.get(e.ChrCustomizationMaterialID);
    const id=mat&&diffuse.get(mat.MaterialResourcesID);
    if(id) ids.add(id);
  }
  console.log('Texture candidates',ids.size);
  await convert(source,ids);
}
module.exports={dir,output,features,roster};
if(require.main===module) run().catch(err=>{console.error(err);process.exitCode=1});
