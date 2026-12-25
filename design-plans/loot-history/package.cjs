// Assemble the exact reviewed resources outside the checkout. No DB snapshots.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const {manifest,serve}=require('./art-pack.cjs').openArtPack();
const {tables}=require('./routes.cjs')();
const out=path.resolve(process.argv[2]);
assert(!out.toLowerCase().startsWith(path.resolve(__dirname,'../..').toLowerCase()));
fs.mkdirSync(out,{recursive:true});
const entries={};
function save(url,bytes){
  assert(!entries[url] && /^\/hist\//.test(url));
  const rel=url.slice(6), dest=path.join(out,rel);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  if(fs.existsSync(dest))assert.equal(sha(fs.readFileSync(dest)),sha(bytes),url);
  else fs.writeFileSync(dest,bytes,{flag:'wx'});
  entries[url]=sha(bytes);
}
for(const [url,body] of tables)save(url,body);
for(const {url,sha256} of manifest.files)if(url.startsWith('/hist/')){
  assert(serve(url,(_,bytes)=>{assert.equal(sha(bytes),sha256);save(url,bytes);}));
}
assert.equal(Object.keys(entries).length,1995);
const inventory=Object.keys(entries).sort().map(url=>entries[url]+'  '+url.slice(6)+'\n').join('');
const dest=path.join(out,'sha256.txt');
if(fs.existsSync(dest))assert.equal(fs.readFileSync(dest,'utf8'),inventory);
else fs.writeFileSync(dest,inventory,{flag:'wx'});
console.log(sha(inventory), Object.keys(entries).length);
