// Export the Adventure Guide artwork from the installed CN client. No network.
'use strict';
const {openLocal,SRC}=require('../req231-trading-post/check-client.cjs');
const {readTables}=require('./audit-coverage.cjs');
const {out,guard}=require('./build-models.cjs');
const path=require('node:path');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
async function prepare(){
  const source=await openLocal();
  const BLP=require(path.join(SRC,'casc/blp.js'));
  const {JournalInstance}=await readTables(source,['JournalInstance']);
  const row=JournalInstance.get(1324);
  assert.equal(row.Name_lang,'基希克斯破封');
  assert.equal(row.LoreFileDataID,8280897);
  fs.mkdirSync(out,{recursive:true});
  guard(out);
  const image=new BLP(await source.getFile(row.LoreFileDataID,false,true,false));
  const pixels=image.toUInt8Array(0);
  const bytes=execFileSync('ffmpeg',['-loglevel','error','-f','rawvideo','-pixel_format','rgba',
    '-video_size',image.scaledWidth+'x'+image.scaledHeight,'-i','pipe:0','-frames:v','1','-c:v','libwebp',
    '-quality','92','-f','webp','pipe:1'],{input:pixels,windowsHide:true});
  const target=path.join(out,row.LoreFileDataID+'.webp');
  if(!fs.existsSync(target))fs.writeFileSync(target,bytes,{flag:'wx'});
  assert(bytes.equals(fs.readFileSync(target)));
  console.log(row.LoreFileDataID,bytes.length,createHash('sha256').update(bytes).digest('hex'));
}
prepare().catch(e=>{console.error(e);process.exitCode=1});
