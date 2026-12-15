// Offline, annual catalogs only. Keep client icons out of the source tree.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const shop='../design-plans/req231-trading-post/';
const {BUILD,openLocal}=require(shop+'check-client.cjs');
const {tableReader}=require(shop+'scan-appearances.cjs');
const {encode}=require(shop+'icons.cjs');
const {readRelease,outsideCheckout}=require('../lib/trading-post/release.cjs');
const repo=path.resolve(__dirname,'..');
const base=path.join(process.env.LOCALAPPDATA,'WoWButler');
const exp=path.join(base,'preview/req231-expansion');
async function main(){
  const release=readRelease(repo,path.join(base,'releases','trading-post-'+BUILD+'-588f5f1bcc0d'));
  const existing=new Set(JSON.parse(release.index).icons);
  const data=path.resolve(__dirname,shop,'data');
  const targets=new Set();
  for(const file of fs.readdirSync(data).filter(f=>/^archive-\d{4}\.json$/.test(f))){
    for(const row of require(path.join(data,file))) for(const {id} of [...row.items,...row.rewards]){
      assert(Number.isSafeInteger(id)&&id>0);
      if(!existing.has(id))targets.add(id);
    }
  }
  const source=await openLocal(),db=tableReader(source);
  const items=await db('Item'),mods=await db('ItemModifiedAppearance'),looks=await db('ItemAppearance');
  const candidates=new Map([...targets].map(id=>[id,new Set()]));
  for(const mod of mods.getAllRows().values()){
    if(mod.ItemAppearanceModifierID!==0||!targets.has(mod.ItemID))continue;
    const icon=looks.getRow(mod.ItemAppearanceID)?.DefaultIconFileDataID;
    if(icon)candidates.get(mod.ItemID).add(icon);
  }
  const write=process.argv.includes('--write');
  if(write)fs.mkdirSync(path.join(exp,'icons'),{recursive:true});
  outsideCheckout(repo,fs.realpathSync.native(path.join(exp,'icons')));
  const ok=[],cache=new Map();
  for(const [id,choices] of candidates){
    const icon=items.getRow(id)?.IconFileDataID||(choices.size===1?[...choices][0]:0);
    assert(icon,'无法确认唯一图标 '+id);
    const output=path.join(exp,'icons',id+'.webp');
    if(!cache.has(icon))cache.set(icon,(await encode(source,icon)).bytes);
    const bytes=cache.get(icon);
    if(write&&!fs.existsSync(output))fs.writeFileSync(output,bytes,{flag:'wx'});
    assert(bytes.equals(fs.readFileSync(output)),'图标内容不符 '+id);
    ok.push([id,icon]);
  }
  if(write)fs.writeFileSync(path.join(exp,'icon-audit.json'),JSON.stringify({ok,bad:[]}),{flag:'wx'});
  console.log('已核对往期商品图标',ok.length);
}
main().catch(err=>{console.error(err);process.exitCode=1});
