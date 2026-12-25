// Only the approved CN client. Read actual set membership; never infer FX or stats from an item name.
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {client,db,SRC,layout}=require('./build-archive.cjs');
const root=path.join(process.env.LOCALAPPDATA,'WoWButler/preview/loot-history');
const seasons={df1:1526,df2:1540,df3:1557,df4:1594,tww1:1684,tww2:1867,tww3:1919,mid1:1978,mid2:2055};
const slots={1:'头部',3:'肩部',5:'胸部',20:'胸部',10:'手部',7:'腿部'};
async function run(){
  const source=await client();
  assert.equal(source.build.Version,'12.1.7.71586');
  const WDC=require(path.join(SRC,'db/WDCReader.js'));
  const BLP=require(path.join(SRC,'casc/blp.js'));
  const R=require(path.join(SRC,'buffer.js'));
  const ids=new Map(require(path.join(db,'manifest.json')).map(r=>[r.tableName,r.db2FileDataID]));
  source.getVirtualFileByName=name=>source.getFile(ids.get(path.basename(name,'.db2')),true,true,false);
  source.cache.getFile=async name=>{
    assert(['ItemSet.dbd','ItemSparse.dbd','Item.dbd'].includes(name));
    return new R(fs.readFileSync(path.join(db,name)));
  };
  const tables=layout(require(path.join(SRC,'db/FieldType.js')));
  async function read(name){
    const f=new WDC('DBFilesClient/'+name+'.db2');
    if(tables[name]) f.loadSchema=async hash=>{
      const [h,cols]=tables[name];assert.equal(hash.toUpperCase(),h,name);f.idField='ID';
      for(const [k,v] of Object.entries(cols))f.schema.set(k,v);
    };
    await f.parse();return f;
  }
  const names=await read('ItemSet'),sparse=await read('ItemSparse'),items=await read('Item');
  const appearances=await read('ItemAppearance'),mods=await read('ItemModifiedAppearance');
  const fallback=new Map();
  for(const mod of mods.getAllRows().values()){
    if (fallback.has(mod.ItemID)&&mod.ItemAppearanceModifierID!==0)continue;
    const icon=appearances.getRow(mod.ItemAppearanceID)?.DefaultIconFileDataID;
    if(icon)fallback.set(mod.ItemID,icon);
  }
  const sets=[],icons=new Set();
  for (const [season,start] of Object.entries(seasons)){
    for(let i=0;i<13;i++){
      const row=names.getRow(start+i);
      const pieces=row.ItemID.filter(Boolean).map(id=>{
        const it=sparse.getRow(id),type=items.getRow(id);
        const slot=slots[it.InventoryType],classId=1+Math.log2(it.AllowableClass);
        if(!slot||!Number.isInteger(classId)||it.ItemSet!==row.ID)throw Error(JSON.stringify([row.ID,id,it.AllowableClass,it.InventoryType,it.ItemSet]));
        const icon=type.IconFileDataID||fallback.get(id);
        if(icon) icons.add(icon);
        return {id,name:it.Display_lang,slot,icon,classId};
      });
      assert.equal(new Set(pieces.map(p=>p.slot)).size,5);
      assert.equal(new Set(pieces.map(p=>p.classId)).size,1);
      sets.push({season,id:row.ID,name:row.Name_lang,classId:pieces[0].classId,pieces});
    }
    assert.equal(new Set(sets.filter(s=>s.season===season).map(s=>s.classId)).size,13);
  }
  console.log(sets.length,icons.size);
  assert(icons.size>300);
  const dir=path.join(root,'pieces');
  fs.mkdirSync(dir,{recursive:true});
  let missing=0;
  for(const id of icons){
    const file=path.join(dir,id+'.png');
    if(fs.existsSync(file)) continue;
    try{
      const png=new BLP(await source.getFile(id,false,true,false)).toPNG().raw;
      assert.equal(png.toString('ascii',1,4),'PNG');fs.writeFileSync(file,png);
    }catch{missing++}
  }
  for(const set of sets)for(const p of set.pieces) if(!fs.existsSync(path.join(dir,p.icon+'.png')))p.icon=null;
  fs.writeFileSync(path.join(root,'sets.json'),JSON.stringify(sets));
  console.log('Unresolved textures',missing);
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
