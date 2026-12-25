// Local-only review. Serve approved public fields and numbered thumbnails, never the export directory.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const raidSpecs=require('../../js/wbRaidSpecs.js');
module.exports=function historyRoutes(){
  const preview=path.join(process.env.LOCALAPPDATA,'WoWButler','preview');
  const dir=path.join(preview,'loot-history');
  const read=name=>JSON.parse(fs.readFileSync(path.join(preview,name+'.json'),'utf8'));
  const raw=read('loot-refresh/raw');
  const supplement=require('./bonus-check.cjs').load();
  raw.tierSets=supplement.tierSets;
  const earlier=read('../diagnostics/loot-s1-20261220/s1-preview').pieces;
  assert.equal(earlier.length,200);
  assert.equal(new Set(earlier.map(x=>x.official_item_id)).size,65);
  const art=require('./art-pack.cjs').openArtPack();
  const additional=require('./stat-extra.cjs');
  const snapshot=new Map(Object.entries({game_seasons:raw.seasons,game_raids:raw.raids,game_bosses:raw.bosses,
    game_dungeons:raw.dungeons,game_classes:raw.classes,game_specs:raw.specs,tier_sets:raw.tierSets,
    tier_set_pieces:raw.pieces.concat(earlier).map(({season_id,tier_set_id,slot,item_name,official_item_id,armor_type})=>
      ({season_id,tier_set_id,slot,item_name,official_item_id,armor_type})),
    'rpc/get_public_loot_detail':read('loot-refresh/reviewed-B')}));
  const archive=read('loot-history/archive');
  for(const zone of archive.instances)zone.banner=art.manifest.banners[zone.id];
  const sets=read('loot-history/sets');
  const tokens=read('loot-history/tokens');
  const attributes=read('loot-history/attributes');
  assert.equal(archive.build,'12.1.7.71586');
  assert.equal(sets.length,117);
  assert.equal(archive.instances.length,50);
  const classNames=['','warrior','paladin','hunter','rogue','priest','dk','shaman','mage','warlock','monk','druid','dh','evoker'];
  for(const set of sets){
    const cls=raw.classes.find(c=>c.name_en===classNames[set.classId]);
    assert(cls && set.pieces.length===5);
    set.classKey=cls.name_en;
    for(const piece of set.pieces){
      if(/^mid[12]$/.test(set.season))assert(snapshot.get('tier_set_pieces').some(p=>p.official_item_id===piece.id && p.slot===piece.slot &&
        raw.tierSets.some(t=>t.season===set.season && t.class_id===cls.id && p.tier_set_id===t.id)), 'Mismatch '+piece.id);
      assert(piece.icon && fs.existsSync(path.join(dir,'pieces',piece.icon+'.png')));
      const sources=tokens.filter(t=>t.season===set.season && t.classId===set.classId && t.slot===piece.slot);
      assert.equal(sources.length,set.season==='df4'?3:1);
      assert(sources.every(t=>fs.existsSync(path.join(dir,'icons',t.icon+'.png'))));
    }
  }
  for(const zone of archive.instances)for(const boss of zone.bosses)for(const item of boss.items){
    delete item.appearances;delete item.journal;
  }
  const artwork=read('loot-history/artwork/index');
  assert.equal(artwork.build,archive.build);
  const specArt={};
  for(const {id} of artwork.images){
    const spec=raidSpecs.byId(id);
    assert(spec && Number.isInteger(id));
    const cls=raw.classes.find(c=>c.name_zh===raidSpecs.className(spec.classFile));
    const row=raw.specs.find(s=>s.class_id===cls.id && cls.name_zh+'·'+s.name_zh===spec.name);
    assert(row && !specArt[row.id],spec.name);
    specArt[row.id]=id;
  }
  assert.equal(Object.keys(specArt).length,raw.specs.length);
  for(const c of raw.classes){
    const id=artwork.defaults[c.name_en];
    assert(raw.specs.some(s=>s.class_id===c.id && specArt[s.id]===id));
  }
  for(const t of tokens){
    if(t.season==='mid1'||t.season==='mid2'){
      const raid=raw.seasons.find(v=>v.name==='S'+t.season.slice(-1));
      const match=snapshot.get('rpc/get_public_loot_detail').filter(x=>x.season_id===raid.id && x.instance_name===t.raid && x.boss_name===t.boss);
      assert(t.season==='mid1'?match.length:match.some(x=>Number(x.official_item_id)===t.id),t.name);
    }else{
      const zone=archive.instances.find(x=>x.name===t.raid && x.seasonKeys.includes(t.season));
      assert(zone?.bosses.some(b=>b.name===t.boss&&b.items.some(i=>i.id===t.id&&i.seasonKeys.includes(t.season))),t.name);
    }
  }
  const bonuses=supplement.bonuses;
  const allBonuses=bonuses.concat(raw.tierSets);
  for(const set of sets){
    const byClass=allBonuses.filter(x=>x.season===set.season && x.classId===set.classId);
    assert(byClass.length>=2 && byClass.every(x=>x.setId===set.id && specArt[x.spec_id]===x.specId));
  }
  const {seasons,versions}=read('loot-history/attribute-values');
  assert.equal(bonuses.length,272);
  assert.equal(new Set(bonuses.map(b=>b.season+':'+b.spec_id)).size,bonuses.length);
  assert(bonuses.every(b=>specArt[b.spec_id]===b.specId && b.bonus_2 && b.bonus_4));
  const tables=new Map(), levels={};
  for(const [season,items] of Object.entries(seasons)){
    additional.attach(season,items);
    require('./item-effects.cjs').attach(season,items);
    assert(Object.entries(items).every(([id,t])=>t.reason!=='no_base' || t.effects?.length || [182305,250104].includes(Number(id))));
    const piece=sets.find(s=>s.season===season).pieces[0];
    levels[season]=Object.keys(items[piece.id].values).map(Number);
    // Keep current and historical item profiles separate. Do not ship 9 seasons on first paint.
    tables.set('/hist/values/'+season+'.json',Buffer.from(JSON.stringify({season,items})));
  }
  const origin=Object.fromEntries(raw.tierSets.map(({id,season,spellIds,bonusBuild,bonusSource,bonus_2,bonus_4})=>
    [id,{season,spellIds,bonusBuild,bonusSource,text:[bonus_2,bonus_4]}]));
  tables.set('/hist/archive.json',Buffer.from(JSON.stringify({
    ...archive,schema:1,sets,tokens,attributes,specArt,bonuses,versions,levels,origin,rules:require('./tracks.js')
  })));
  return {snapshot,tables,html:html=>html.replace('<head>','<head><script src="/hist/preview-stats.js"></script>'),
    serve(url,send){
      if(art.serve(url,send))return true;
      if(tables.has(url))send('application/json; charset=utf-8',tables.get(url));
      else if(url==='/hist/preview-stats.js')send('text/javascript; charset=utf-8',fs.readFileSync(path.join(__dirname,'preview-stats.js')));
      else return false;
      return true;
    }};
};
