// Check the lightweight filter index against the cmap in each on-demand specimen.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');

const dir = path.join(__dirname, '../font-manager');
if (!fs.existsSync(path.join(dir, 'office/noto-sans-sc.ttf'))) {
  throw new Error('缺少字体原件，请先运行 node scripts/resources/manage.cjs sync --group fonts；不跳过原件校验。');
}
const packs = new Map();
const window = {WBFontPreview:{acceptSamples:(id,rows)=>packs.set(id,rows)}};
const ctx = vm.createContext({window});
function load(file) {
  vm.runInContext(fs.readFileSync(path.join(dir,file),'utf8'),ctx,{filename:file});
}
for (const file of ['scene-samples.js','font-han.js','font-review-data.js','font-install-sources.js']) load(file);
const catalog = window.FONT_REVIEW;
assert.equal(new Set(catalog.map(f=>f.n)).size,catalog.length);
for(const key of new Set(catalog.map(f=>f.pack))) {
  assert.match(key,/^[0-9a-f]{14}$/);
  load('samples/'+key+'.js');
}
function sortedCodes(chars) {
  return [...new Set(Array.from(chars,c=>c.codePointAt(0)))].sort((a,b)=>a-b);
}
function hits(codes,ranges) {
  let ix=0,n=0;
  for(const c of codes) {
    while(ix<ranges.length && ranges[ix+1]<c) ix+=2;
    if(ix<ranges.length && ranges[ix]<=c) n++;
  }
  return n;
}
const {sc,tc}=window.WB_SCENE_DATA.sets;
const simplified=sortedCodes(sc),traditional=sortedCodes(tc),combined=sortedCodes(sc+tc);
assert.deepEqual([simplified.length,traditional.length,combined.length],[6763,5401,8836]);
const update=process.argv.slice(2).includes('--update-han');
for(const f of catalog) {
  const sample=packs.get(f.pack)?.[f.n];
  assert(sample?.r && sample.p && sample.ink?.length===3,f.n+' lacks a working specimen');
  assert.equal(sample.r.length%2,0,f.n);
  const s=hits(simplified,sample.r),b=hits(traditional,sample.r),both=hits(combined,sample.r);
  assert.deepEqual([f.s,f.b,f.bothHits],[s,b,both],f.n+' coverage index');
  const han=window.WBFontHan.count(sample.r);
  if(update) f.hanCount=han;
  else assert.equal(f.hanCount,han,f.n+' ideograph count');
  const [sha,url,file,license]=window.WBFontSources[f.n] || [];
  assert.match(sha || '',/^[a-f\d]{64}$/,f.n);
  assert.match(file || '',/^(?:office|originals)\/[\w.-]+\.(ttf|otf)$/i,f.n+' needs a directly installable site file');
  assert.match(license || '',/^(?:office|originals)\/licenses\/[\w.-]+\.txt$/,f.n+' needs its license');
  const original=fs.readFileSync(path.join(dir,file));
  assert.ok(['00010000','4f54544f'].includes(original.subarray(0,4).toString('hex')),f.n+' SFNT header');
  assert.equal(createHash('sha256').update(original).digest('hex'),sha,f.n+' full font');
  assert.match(fs.readFileSync(path.join(dir,license),'utf8'),/DISCLAIMER|disclaim|NO WARRANTY/i,f.n+' license text');
  assert.equal(new URL(url).protocol,'https:',f.n);
  assert.equal(new URL(f.h).protocol,'https:',f.n);
  assert.equal(new URL(f.u).protocol,'https:',f.n);
  assert.ok(f.l,f.n+' license label');
}
const chinese=catalog.filter(f=>f.t.startsWith('简中')||f.t.startsWith('繁中'));
console.log('PASS',catalog.length,'same-origin full fonts and licenses,',chinese.length,'Chinese families,',catalog.filter(f=>f.bothHits===combined.length).length,'cover both test sets');
load('fonts-office.js');
const office=Object.entries(window.WBOfficeFonts);
assert.ok(office.length);
for(const [family,entry] of office) {
  assert.ok(catalog.some(row=>row.n===family),family);
  assert.ok(entry.names.length && entry.relation,family);
  assert.match(entry.file,/^office\/[\w.-]+\.(?:ttf|otf)$/i);
  assert.match(entry.license,/^office\/licenses\/[\w.-]+\.txt$/i);
  assert.equal(entry.file,window.WBFontSources[family][2],family+' office original');
  assert.equal(entry.license,window.WBFontSources[family][3],family+' office license');
}
console.log('PASS',office.length,'same-origin office fonts with matching source fingerprints and licenses');
if(update) fs.writeFileSync(path.join(dir,'font-review-data.js'),'window.FONT_REVIEW='+JSON.stringify(catalog)+';\n');
