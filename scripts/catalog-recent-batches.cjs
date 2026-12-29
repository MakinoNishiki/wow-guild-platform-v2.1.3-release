'use strict';
// Reproducible REQ-256 manifest, run on a private release directory. No DB,
// customer data or model files are copied into the repository.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function unique(ids) {
  assert(ids.every(id => Number.isSafeInteger(id) && id > 0), 'Invalid catalogue ID');
  return [...new Set(ids)].sort((a,b) => a-b);
}
function difference(oldLists, current) {
  const old = new Set(unique(oldLists.flat()));
  return unique(current).filter(id => !old.has(id));
}
function block(name, date, ids) {
  const lines = [];
  for (let i=0; i<ids.length; i+=14) lines.push('      '+ids.slice(i,i+14).join(', '));
  return "    "+name+": {date:'"+date+"', ids:[\n"+lines.join(',\n')+"\n    ]}";
}
function generate(dir) {
  const read = file => fs.readFileSync(path.join(dir,file),'utf8');
  const equipment = file => JSON.parse(read(file)).items.map(item => item.id);
  const furniture = read('v3.20.1/apply.sql').match(/jsonb_populate_recordset\(NULL::public\.decor_catalog,\s*'(\[.*?\])'::jsonb\)/s);
  assert(furniture, 'Expected the reviewed decor insert-only batch');
  const decor = unique(JSON.parse(furniture[1].replaceAll("''","'")).filter(item => item.entry_type===1).map(item => item.record_id));
  const previous = equipment('req228/580dbea3a466/public/catalog.json');
  const equipmentIds = equipment('v3.19.1/catalog.json');
  const collection = difference([previous], equipmentIds);
  assert.deepEqual([decor.length, unique(previous).length, unique(equipmentIds).length, collection.length],[86,489,2393,1904]);
  // Pin the first public release date. A rerelease of effects is not a batch.
  return [block('decor','2026-12-28',decor), block('collection','2026-12-27',collection)].join(',\n');
}
if (require.main === module) {
  const file = path.join(__dirname,'../js/catalogRecent.js');
  const source = fs.readFileSync(file,'utf8');
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const next = generate(process.argv[2]).replaceAll('\n',newline);
  const edit = source.replace(/(\/\/ BEGIN RELEASE IDS\r?\n)[\s\S]*?(    \/\/ END RELEASE IDS)/, '$1'+next+newline+'$2');
  assert(edit.includes(next));
  if(process.argv.includes('--write')) fs.writeFileSync(file, edit);
  else assert.equal(source === edit, true, 'The release IDs do not match the reviewed catalogues');
  console.log('Confirmed 86 new decor record IDs and 1904 new equipment IDs');
}
module.exports = {unique,difference,generate};
