// Local review only. The client packs one or two spec illustrations into each texture.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { client, db, SRC } = require('./build-archive.cjs');
const specs = require('../../js/wbRaidSpecs.js');
const root = path.join(process.env.LOCALAPPDATA,'WoWButler','preview');
const output = path.join(root,'loot-history','artwork');
// Preserve the original class illustration for seasons without spec bonuses.
const defaults = {warrior:73,paladin:65,dk:250,druid:102,rogue:259,monk:268,dh:577,
  hunter:255,evoker:1473,shaman:262,priest:256,warlock:265,mage:62};

async function run() {
  const raw = require(path.join(root,'loot-refresh/raw.json'));
  assert.deepEqual(raw.classes.map(c=>c.name_en).sort(),Object.keys(defaults).sort());
  const source = await client();
  assert.equal(source.build.Version,'12.1.7.71586');
  const WDC = require(path.join(SRC,'db/WDCReader.js'));
  const BufferWrapper = require(path.join(SRC,'buffer.js'));
  const BLP = require(path.join(SRC,'casc/blp.js'));
  const ids = new Map(require(path.join(db,'manifest.json')).map(r=>[r.tableName,r.db2FileDataID]));
  source.getVirtualFileByName = name=>source.getFile(ids.get(path.basename(name,'.db2')),true,true,false);
  source.cache.getFile = async name=>{
    assert(/^UiTextureAtlas(Member)?\.dbd$/.test(name));
    return new BufferWrapper(fs.readFileSync(path.join(db,name)));
  };
  async function read(name) {
    const table = new WDC('DBFilesClient/'+name+'.db2');
    await table.parse();
    return table.getAllRows();
  }
  const textures = await read('UiTextureAtlas');
  const members = await read('UiTextureAtlasMember');
  const images = [];
  fs.mkdirSync(output,{recursive:true});
  let previous, png;
  for (const row of members.values()) {
    const match = /^talents-background-([a-z]+)-([a-z]+)$/.exec(row.CommittedName);
    if (!match) continue;
    const spec = specs.byId(specs.wclSpecId(match[1],match[2]));
    assert(spec, row.CommittedName);
    const cls = raw.classes.find(c=>c.name_zh===specs.className(spec.classFile));
    assert(cls && raw.specs.some(s=>s.class_id===cls.id && cls.name_zh+'·'+s.name_zh===spec.name),spec.name);
    const atlas = textures.get(row.UiTextureAtlasID);
    const file = atlas.FileDataID;
    if (previous!==file) {
      const blp = new BLP(await source.getFile(file,false,true,false));
      assert.equal(blp.width,atlas.AtlasWidth);
      assert.equal(blp.height,atlas.AtlasHeight);
      png = blp.toPNG().raw;
      previous = file;
    }
    // Inset the atlas cell to omit its padding. Retain the same framing for old seasons.
    const x = row.CommittedLeft+11, y = row.CommittedTop+7;
    assert.deepEqual([row.Width,row.Height],[1612,774]);
    assert(x+1584<=row.CommittedRight && y+624<=row.CommittedBottom);
    const encoded = execFileSync('ffmpeg',['-v','error','-i','pipe:0','-frames:v','1',
      '-vf','crop=1584:624:'+x+':'+y+',scale=1056:416:flags=lanczos','-c:v','libwebp','-quality','88',
      '-f','webp','pipe:1'],{input:png,windowsHide:true});
    assert.equal(encoded.toString('ascii',8,12),'WEBP');
    const sha256 = createHash('sha256').update(encoded).digest('hex');
    images.push({id:spec.id,atlas:row.CommittedName,file,x,y,bytes:encoded.length,sha256});
    fs.writeFileSync(path.join(output,spec.id+'.webp'),encoded);
  }
  assert.equal(raw.specs.length,40);
  for (const key of ['id','sha256']) assert.equal(new Set(images.map(i=>i[key])).size,raw.specs.length);
  assert.equal(images.length,raw.specs.length);
  for (const c of raw.classes) assert(specs.byId(defaults[c.name_en]).name.startsWith(c.name_zh+'·'));
  const manifest = path.join(output,'index.json');
  fs.writeFileSync(manifest+'.part',JSON.stringify({build:source.build.Version,defaults,images})+'\n');
  fs.renameSync(manifest+'.part',manifest);
  console.log('专精',images.length,'图集',new Set(images.map(i=>i.file)).size,'字节',images.reduce((n,i)=>n+i.bytes,0));
}
if (require.main===module) run().catch(e => {console.error(e);process.exitCode=1});
