// D1. Rebuild an independent media directory, sharing only byte-identical files
// of the approved collection. Never package code, raw client files or all seasons.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const {check,index,live}=require('./check-loot-release.cjs');
const routes=require('../design-plans/loot-refresh/appearance.routes.cjs');
async function pack(dest) {
  const root=path.resolve(process.env.LOCALAPPDATA,'WoWButler'),base=path.join(root,'preview','loot-refresh');
  const ref=JSON.parse(fs.readFileSync(index)),rows=await live(ref);
  assert.deepEqual(check(rows,ref).issues,[]);
  const scope=new Map(rows.filter(r=>r.season_id===ref.scope.current&&r.source==='raid').map(r=>[+r.official_item_id,r]));
  assert.equal(scope.size,123);
  const pattern=new RegExp(fs.readFileSync(path.join(__dirname,'resources/loot-appearance.caddy'),'utf8').match(/path_regexp wb_loot_appearance (.+)/)[1].trim());
  fs.mkdirSync(dest,{recursive:false});
  function inventory({assets,json}) {
    const list=[],prefix='/collection/';
    const entries=new Map([...assets,...json]);
    for(const [url,source] of entries) {
      if(url.endsWith('.js'))continue;
      const name=url=== '/appearance.json'?'appearance.json':url.slice(prefix.length);
      assert(pattern.test('/loot-appearance/'+name)&&!name.includes('..'),name);
      const reuse=typeof source==='string'&&!source.startsWith(base+path.sep);
      const bytes=typeof source==='string'?fs.readFileSync(source):source;
      assert(bytes.length>0);
      const digest=sha(bytes);
      if(!reuse){
        const file=path.join(dest,'public',name);
        fs.mkdirSync(path.dirname(file),{recursive:true});
        fs.writeFileSync(file,bytes,{flag:'wx'});
      }
      list.push({name,reuse,size:bytes.length,sha256:digest});
    }
    assert.equal(list.filter(e=>e.name.endsWith('.bin')&&!e.reuse).length,52);
    assert.equal(list.filter(e=>!e.reuse&&e.name.endsWith('.json')).length,5);
    list.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
    const manifest=JSON.stringify({collection:'collection-766c44dc56a1',files:list});
    fs.writeFileSync(path.join(dest,'inventory.json'),manifest);
    console.log(sha(manifest),list.length,'entries, new files',list.filter(e=>!e.reuse).length);
  }
  routes(base,scope,inventory);
}
if(require.main===module)pack(path.resolve(process.argv[2])).catch(e=>{console.error(e);process.exitCode=1;});
