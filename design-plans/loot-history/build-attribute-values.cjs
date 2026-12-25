// Local-only historical stat builder. node build-attribute-values.cjs [--fetch] [--check]
// Input: archive.json, sets.json, attributes.json, ../loot-refresh/reviewed-B.json.
// Offline by default. Only public, pinned DB2 extracts are downloaded with --fetch.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');

const root = path.join(process.env.LOCALAPPDATA, 'WoWButler', 'preview', 'loot-history');
const read = name => JSON.parse(fs.readFileSync(path.join(root,name+'.json'),'utf8'));
const refs = { // wow build, SimC commit, SHA-256 of item_data + rand_prop_points + sc_scale_data.
  df1: ['10.0.7.48999', '55ae9ea4b9e8e5b7ae3f90a0c42cc4a921a53b94', '076daccd633728255168857f2d361117ad8b12974edc05453221b435e3750eb3'],
  df2: ['10.1.7.51754', '1a6fb8cbbeedb510ccc655b9a8a24f4c4f329126', '2f3dac1fcfb0eec0003752bebac1b5d7c91ea98390a34b791d1aaa7a3ed41001'],
  df3: ['10.2.6.54205', '67b7525ab7952f10a4fcecbeac1ddd0f017be131', '41b2367ecb7291f7c889e8ce38a821602d166d84fefd92c9596c0cd24e323a91'],
  df4: ['10.2.7.55261', 'e455ac57441bd332c8b5467c5df097774f86233a', 'e64a46b6de876faf216538666604f8fa87448f3c4f5d1e9599fd4b99c78990cc'],
  tww1: ['11.0.7.58911', '4f75b99bf5ef9d5c5602911581e5b4b9d242f507', '4ede908cfa1ebe083952cb3360a80665143f4274a68070534dbeb8200bdd905b'],
  tww2: ['11.1.7.61609', 'ff7dacc3322afc988d9a5dd183831dfc623edcee', '653a772c6698dc6c442a48db647f236e92f271efabd70e28b7ddd87a155a38fc'],
  tww3: ['11.2.7.64772', '4588b135617254cc4d32fcbfe934b73b33087c36', 'b8adff1d3dbf724988f6409248fa16cad228fcc47e25b43ca4ec81de01510add'],
  mid1: ['12.0.7.68275', 'e78bd0f37e0d0080f87bc3db4f3b3917b7273dba', '7f5a4083d451c01c0bb208625e00e99325812de2c6649fb8733a712536fb152b'],
  mid2: ['12.1.7.71586', '75d9aed5cea43212684dc3a05ee7f008ae2c40b7', '60e905c1b89d79ff484a5744e1a13f5e0c645bc173cf44a150d5c68c9f727ef0'],
};
const primary = {3:'敏捷',4:'力量',5:'智力',71:'力量 敏捷 智力',72:'力量 敏捷',73:'敏捷 智力',74:'力量 智力'};
const secondary = {32:'爆击',36:'急速',40:'全能',49:'精通'};
const extraTypes = new Set([24,25,62,64]); // Defence / tertiary ratings outside the four green stats.
const previous = { // Journal displays the revised DF4 versions. Match old ID + English name + trinket slot.
  df1: {212757:193689,212685:193628,212684:193639},
  df2: {212683:193732,212682:193736,212756:193805}
};
const midSeasons = {
  '370c4590-5fa0-47ba-a97a-d8a4436cbeea':'mid2',
  'f4d458b5-b4fb-4fdc-bdc8-721265b4a485':'mid1'
};

function rules() {
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'tracks.js'),'utf8'), {window});
  return window.WBHistoryTracks;
}
function seasonItems(season, archive, sets, reviewed) {
  const ids = new Map();
  function add(item, source) {
    if (item.slot==='套装兑换物') return;
    const id = Number(item.id);
    assert(Number.isSafeInteger(id) && id>0);
    if (ids.has(id)) assert.equal(ids.get(id).source,source);
    ids.set(id,{source,slot:item.slot});
  }
  for (const zone of archive.instances) {
    for (const boss of zone.bosses) {
      for (const item of boss.items) if (item.seasonKeys.includes(season)) add(item,zone.type);
    }
  }
  for (const set of sets) if (set.season===season) {
    for (const item of set.pieces) add(item,'set');
  }
  for (const item of reviewed) {
    assert(midSeasons[item.season_id]);
    if (midSeasons[item.season_id]===season) add({id:item.official_item_id,slot:item.slot},item.source);
  }
  assert.equal([...ids.values()].filter(x=>x.source==='set').length,65);
  return ids;
}

// Enumerate selectable ilvls, not attainable ranks for every item. Base level is only a
// comparison point. Do not substitute a modern scaled ItemSparse.ItemLevel for a season.
function levelList(season, info) {
  if (season==='mid2') return {raid:292,dungeon:295,levels:[
    266,269,272,276,279,282,285,289,292,295,298,302,305,308,311,315,318,321,324,328,331,334,341,344
  ]};
  const levels = new Set([...info.tracks, ...(info.earlyTracks || [])].flatMap(t=>t.levels));
  for (const row of info.keystones) { levels.add(row.drop); levels.add(row.vault); }
  for (const range of Object.values(info.raidLevels)) {
    for (const value of range.match(/\d+/g)) levels.add(Number(value));
  }
  if (season==='mid1') levels.add(298); // Eligible items with ascension only.
  return { raid:parseInt(info.raidLevels.normal,10), dungeon:info.keystones[0].drop, levels:[...levels].sort((a,b)=>a-b) };
}

async function sources(season, fetchFiles) {
  const [build,commit,checksum] = refs[season];
  const hash = createHash('sha256');
  const dir = path.join(root,'stat-refs',build);
  const files = {}, pending = [];
  for (const name of ['item_data','rand_prop_points','sc_scale_data']) {
    const file = name+'.inc', target = path.join(dir,file);
    let bytes;
    if (fs.existsSync(target)) bytes = fs.readFileSync(target);
    else {
      assert(fetchFiles,'Missing '+target+' (use --fetch for public files)');
      const url = 'https://raw.githubusercontent.com/simulationcraft/simc/'+commit+'/engine/dbc/generated/'+file;
      const response = await fetch(url,{redirect:'error', signal:AbortSignal.timeout(90000)});
      assert.equal(response.status,200,url);
      bytes = Buffer.from(await response.arrayBuffer());
      pending.push([target,bytes]);
    }
    hash.update(bytes);
    files[name] = bytes.toString('utf8');
    assert.equal(files[name].match(/wow build ([\d.]+)/)?.[1],build,season+' '+name);
  }
  assert.equal(hash.digest('hex'),checksum,'Source digest '+season);
  if (pending.length) {
    fs.mkdirSync(dir,{recursive:true});
    for (const [target,bytes] of pending) fs.writeFileSync(target,bytes,{flag:'wx'});
  }
  return files;
}

// Interpret the three generated data tables as data. No evaluation of external code.
function itemIndex(text, wanted) {
  const head = text.slice(0,text.indexOf('// Items,'));
  const list = Array.from(head.matchAll(/\{\s*(-?\d+),\s*(\d+),\s*([\d.]+)f?\s*\}/g),m=>[+m[1],+m[2],+m[3]]);
  assert.equal(list.length,Number(head.match(/__item_stats_data\[(\d+)\]/)[1]));
  const out = new Map();
  for (const m of text.matchAll(/^\s*\{ "(.*)",\s*(\d+), (.*)$/gm)) {
    const id = Number(m[2]);
    if (!wanted.has(id)) continue;
    const a = m[3].split(/,\s*/);
    const n = Number(a[16]);
    const index = n ? Number(a[15].match(/^&__item_stats_data\[(\d+)\]$/)[1]) : 0;
    const stats = list.slice(index,index+n);
    assert.equal(stats.length,n);
    assert(!out.has(id));
    out.set(id,{name:m[1], quality:+a[7], inv:+a[8], cls:+a[9], sub:+a[10], stats});
  }
  return out;
}
function scaleTables(points, scale) {
  const numbers = s=>s.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi).map(Number);
  const epic = new Map();
  for (const line of points.split('\n')) {
    if (!/^\s*\{\s*\d+,/.test(line)) continue;
    const [ilvl, , , ...values] = numbers(line);
    assert.equal(values.length,15);
    const row = values.slice(0,5);
    assert.deepEqual(row,values.slice(5,10)); // Rare in base table, epic in dungeon
    epic.set(ilvl,row);
  }
  assert.equal(epic.size,1300);
  function table(name) {
    const values = scale.split(name)[1].split('};')[0]
      .split(/\/\/ (?:Armor|Weapon|Trinket|Jewelry) Multiplier/).slice(1,5)
      .map(column=>numbers(column.replace(/\/\/.*/g,'')));
    assert.deepEqual(values.map(col=>col.length),[1300,1300,1300,1300]);
    return values;
  }
  return {epic,rating:table('__combat_ratings_mult_by_ilvl'),stamina:table('__stamina_mult_by_ilvl')};
}

function scaled(row, ilvl, tables) {
  const {inv, cls, sub, stats} = row;
  const slots = [[1,5,7,20],[3,6,8,10,12],[2,9,11,16],[14,22,23]];
  const weapon = cls===2;
  const bucket = weapon ? ([1,2,3,5,6,8,10,16,18].includes(sub) ? 0 : 3) : slots.findIndex(g=>g.includes(inv));
  const group = weapon ? 1 : [2,11].includes(inv) ? 3 : inv===12 ? 2 : 0;
  assert((weapon || cls===4) && bucket>=0 && row.quality>=2,'Unsupported inventory '+row.name);
  const budget = tables.epic.get(ilvl)[bucket];
  const out = {primary:{},stamina:null,secondary:{}};
  assert(budget>0);
  for (const [type,weight,penalty] of stats) {
    assert.equal(penalty,0,'Socket penalty '+row.name);
    if (extraTypes.has(type)) continue;
    assert(type===7 || secondary[type] || primary[type],'Unknown stat '+type);
    if (!weight) continue;
    const factor = type===7 ? tables.stamina[group][ilvl-1] : secondary[type] ? tables.rating[group][ilvl-1] : 1;
    const amount = Math.round(weight*budget/10000*factor);
    assert(Number.isSafeInteger(amount) && amount>0,row.name+' @ '+ilvl);
    if (type===7) out.stamina = amount;
    else {
      const dest = secondary[type] ? out.secondary : out.primary;
      for (const name of (primary[type] || secondary[type]).split(' ')) dest[name] = (dest[name] || 0) + amount;
    }
  }
  return out;
}

async function build({fetchFiles=false}={}) {
  const archive = read('archive'), sets = read('sets'), reviewed = read('../loot-refresh/reviewed-B');
  const attributes = read('attributes'), tracks = rules();
  assert.equal(archive.build,refs.mid2[0]);
  const payload = {build:archive.build,versions:{},seasons:{}};
  const aliases = new Map();
  const report = {differences:[],empty:[],omitted:[],counts:{}};
  for (const [season,[build]] of Object.entries(refs)) {
    const ids = seasonItems(season,archive,sets,reviewed);
    const source = await sources(season,fetchFiles);
    const wanted = new Set([...ids.keys(),...Object.values(previous[season] || {})]);
    const index = itemIndex(source.item_data,wanted);
    const scale = scaleTables(source.rand_prop_points,source.sc_scale_data);
    const {levels,raid,dungeon} = levelList(season,tracks[season]);
    const rows = {};
    let total = 0;
    for (const [id,{source:kind}] of ids) {
      const sourceId = previous[season]?.[id] || id;
      const row = index.get(sourceId);
      const record = {level:kind==='dungeon' ? dungeon : raid,values:{}};
      rows[id] = record;
      assert(row,'Unexpected missing '+season+' '+id);
      if (sourceId!==id) {
        assert(!index.has(id));
        assert.equal(row.inv,12);
        aliases.set(id,row.name);
        record.sourceId = sourceId;
      }
      if (season==='df4' && aliases.has(id)) {
        assert.equal(aliases.get(id),row.name);
        assert.equal(row.inv,12);
        aliases.delete(id);
      }
      if (!row.stats.length) {
        assert.notEqual(kind,'set');
        record.reason = 'no_base';
        report.empty.push([season,id]);
        continue;
      }
      const omitted = row.stats.filter(([type])=>extraTypes.has(type)).map(([type])=>type);
      if (omitted.length) {
        record.omitted = omitted;
        report.omitted.push([season,id,omitted]);
      }
      for (const level of levels) {
        record.values[level] = scaled(row,level,scale);
        total++;
      }
      const value = record.values[record.level];
      assert(value);
      const known = attributes[id];
      assert(known,'No current client type index for '+id);
      const names = [...Object.keys(value.primary), ...Object.keys(value.secondary)];
      if (value.stamina!==null) names.push('耐力');
      const current = [...known.primary,...known.secondary];
      if (names.sort().join()!==current.sort().join()) report.differences.push([season,id,names,current]);
      if (kind==='set') assert(value.stamina && Object.keys(value.secondary).length);
    }
    payload.versions[season] = build;
    payload.seasons[season] = rows;
    report.counts[season] = {items:ids.size,levels:levels.length,total};
  }
  assert.equal(aliases.size,0);
  return {payload,report};
}

function auditCurrent(payload) {
  const rows = read('../loot-refresh/reviewed-B');
  const mismatches = [];
  let matches = 0;
  for (const row of rows) {
    if (midSeasons[row.season_id]!=='mid2' || row.slot==='套装兑换物') continue;
    const id = Number(row.official_item_id);
    const record = payload.seasons.mid2[id];
    for (const [tier,level] of Object.entries(row.ilvl_tiers || {})) {
      if (row.source==='dungeon' && tier!=='mythic') continue;
      const p = row.primary_tiers?.[tier] || {};
      const s = row.secondary_tiers?.[tier] || {};
      const hp = row.stamina_tiers?.[tier] ?? null;
      const actual = record.values[level] || (record.reason==='no_base' ? {primary:{},secondary:{},stamina:null} : null);
      const known = {primary:p,secondary:s,stamina:hp};
      if (!require('node:util').isDeepStrictEqual(actual,known)) mismatches.push({id,tier,level,actual,known});
      else matches++;
    }
  }
  return {matches,mismatches};
}

async function run(args) {
  assert(args.every(x=>['--check','--fetch'].includes(x)));
  const {payload,report} = await build({fetchFiles:args.includes('--fetch')});
  const audit = auditCurrent(payload);
  console.log(JSON.stringify({...report,differences:report.differences.length}));
  if (audit.mismatches.length) console.log('Mismatches',audit.mismatches.length, JSON.stringify(audit.mismatches.slice(0,4)));
  assert.equal(audit.mismatches.length,0,'Reconcile the in-client snapshot first');
  assert.equal(audit.matches,615,'Check the entire reviewed 12.1.7 snapshot');
  assert.equal(report.differences.length,26,'Review changes between old and present stat names');
  assert.equal(report.empty.length,13,'Review empty base stats');
  assert.equal(report.omitted.length,3,'Review extra stats');
  const bytes = Buffer.from(JSON.stringify(payload));
  console.log('Compared',audit.matches,'tiers, bytes',bytes.length,'gzip',gzipSync(bytes).length);
  const output = path.join(root,'attribute-values.json');
  if (fs.existsSync(output) && fs.readFileSync(output).equals(bytes)) return;
  assert(!args.includes('--check'),'Output is missing or stale');
  const temp = output+'.'+process.pid+'.tmp';
  fs.writeFileSync(temp,bytes,{flag:'wx'});
  fs.renameSync(temp,output);
}
if (require.main===module) run(process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1;});
module.exports = {build,auditCurrent};
