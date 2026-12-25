// REQ-238. Run node item-effects.cjs --build [--names] or --check.
// Inputs under preview/nine-1225: src-stat-refs/<build>/item_effect.inc,
// refs/bonuses/<season>-{sc_spell_data,spelltext_data}.inc plus the TWW1
// item_bonus.inc, all from the exact build commits in build-attribute-values.cjs.
// --names reads SpellName from the installed zhCN client via WB_ARCHIVE_SOURCE.
// No live requests. Only attach() projects reviewed data into season payloads.
// Only names come from current zhCN SpellName. Mechanics use historical tooltip data.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const preview = path.join(process.env.LOCALAPPDATA, 'WoWButler', 'preview');
const base = path.join(preview, 'loot-history');
const out = path.join(preview, 'nine-1225');
const output = path.join(out, 'pack', 'effects');
const raw = file => fs.readFileSync(file, 'utf8');
const read = file => JSON.parse(raw(file));
const digest = {
  df1: '47130e036102dc93a277971f6ceaf51f7d48790f348bc7a6dae9443685ecdc94',
  df2: '0828443028a55fd0cac496b86579ff181ef04697a8e43afb58952a22afaf2350',
  df3: 'f29325b39ff43eaf1c2c696c895a4932c55fbb33451bb2c857dec49c4ea69d34',
  df4: '34d8ea054dc5a1f948fd063e6c1dabaeed4aae83d4f9cfaf528cc87d88af68cd',
  tww1: 'ffbadcee87108374777b5d6de5c0eee266b8dae1eaad7d990aa6a35f8ec30f22',
  tww2: '1b6a8adf25997c4b4fbe62f5c0a3a338873dacc9aebffbcd94ff55f2b70092c3',
  tww3: '8a460c153d2c148416901cc529f7776f1e37ed85b0653df038781780a8b13229',
  mid1: '312749b437926385740d7806e83d2d8697f1df7db0bd75c82e6084247bb8b14c',
  mid2: '258313b139881148786ff379e4e6823fd694f3e7d02f6f8ac55c1b43dfa25bf3'
};
function fileFor(season) {
  assert(Object.hasOwn(digest, season));
  return path.join(output, season + '.json');
}
function attach(season, items) {
  const src = read(fileFor(season));
  assert.equal(src.season, season);
  for (const [id, effects] of Object.entries(src.rows)) {
    assert(Object.hasOwn(items, id) && Array.isArray(effects) && effects.length);
    for (const e of effects) {
      assert(Number.isInteger(e.id) && e.id > 0 && typeof e.name === 'string' && e.name);
      assert(['使用', '装备'].includes(e.type) && typeof e.text === 'string');
      assert(!/[<>$\r\n]/.test(e.name + e.text));
    }
    items[id].effects = effects;
  }
  return items;
}
module.exports = { attach };

function source(season, build, items) {
  const effects = raw(path.join(out, 'src-stat-refs', build, 'item_effect.inc'));
  const text = raw(path.join(out, 'refs', 'bonuses', season + '-spelltext_data.inc'));
  const names = raw(path.join(out, 'refs', 'bonuses', season + '-sc_spell_data.inc'));
  for (const table of [effects, text, names]) assert(table.split('\n',1)[0].includes(build));
  assert.equal(createHash('sha256').update(effects).update(text).update(names).digest('hex'), digest[season]);
  // Use the correct item ID for six trinkets redesigned going into DF4.
  const wanted = new Map(Object.entries(items).map(([id, row]) => [row.sourceId || +id, +id]));
  const links = [];
  // 11.0.7 unique_gear_shadowlands.cpp, mistcaller_ocarina: four alternative
  // spells selected through ItemBonus type 23, never four simultaneous bonuses.
  const ocarina = new Map();
  if (season === 'tww1') {
    const bonus = raw(path.join(out, 'src-stat-refs', build, 'item_bonus.inc'));
    assert.equal(createHash('sha256').update(bonus).digest('hex'),
      '117c44b24f77186aafabcb345aac508760239847399a2e11f2375641494e4822');
    const catalog = raw(path.join(base, 'stat-refs', build, 'item_data.inc'));
    assert.deepEqual([...catalog.matchAll(/"Mistcaller Ocarina",\s*(\d+),/g)].map(m => +m[1]), [178715]);
    for (const [, group, link] of bonus.matchAll(/\{\s*\d+,\s*(692[0-3]),\s*23,\s*(\d+),/g)) {
      assert.equal(+link, 125657 + Number(group) - 6920);
      ocarina.set(+link, [332299,332300,332301,330067][Number(group) - 6920]);
    }
    assert.equal(ocarina.size, 4);
  }
  for (const [, columns, name] of effects.matchAll(/^[ \t]*\{[ \t]*([\d, \t-]+)\},?[ \t]*\/\/ ?(.*)$/gm)) {
    const [entry, spell, item, index, type] = columns.split(',').map(Number);
    if (ocarina.has(entry)) {
      assert.equal(name, 'Mistcaller Ocarina');
      assert.equal(type, 0);
      assert.equal(item, 0);
      assert.equal(spell, ocarina.get(entry));
      links.push({ entry, spell, item, index, type, name, id: 178715 });
    }
    if (wanted.has(item) && (type === 0 || type === 1)) {
      links.push({ entry, spell, item, index, type, name, id: wanted.get(item) });
    }
  }
  const known = new Map();
  for (const [, name, id] of names.matchAll(/^[ \t]*\{[ \t]*"((?:[^"\\]|\\.)*)"\s*,\s*(\d+),/gm)) known.set(+id, name);
  const tooltip = new Map();
  // Desc variables in the second table can have the same spell ID. Do not replace descriptions.
  for (const [, id, desc] of text.split(/^\}/m,1)[0].matchAll(/^[ \t]*\{[ \t]*(\d+),\s*"((?:[^"\\]|\\.)*)"/gm)) {
    tooltip.set(+id, desc);
  }
  if (season === 'tww1') {
    for (const id of [330080,330733,330734,330765]) assert(tooltip.get(id).includes('$330747s'));
    // Shared passive for all four versions, no single variant assumed.
    tooltip.set(330747, [330080,330733,330734,330765].map(id => tooltip.get(id)).join(' '));
  }
  return links.filter(e => tooltip.get(e.spell) && known.get(e.spell) === e.name)
    .sort((a, b) => a.id - b.id || a.index - b.index);
}

async function chineseNames(ids) {
  const src = process.env.WB_ARCHIVE_SOURCE || path.resolve(__dirname, '../..');
  const { client, db, SRC } = require(path.join(src, 'design-plans/loot-history/build-archive.cjs'));
  const source = await client();
  assert.equal(source.build.Version, '12.1.7.71586');
  const WDC = require(path.join(SRC, 'db/WDCReader.js'));
  const R = require(path.join(SRC, 'buffer.js'));
  const files = new Map(require(path.join(db, 'manifest.json')).map(r => [r.tableName, r.db2FileDataID]));
  source.getVirtualFileByName = name => source.getFile(files.get(path.basename(name, '.db2')), true, true, false);
  source.cache.getFile = async name => {
    assert.equal(name, 'SpellName.dbd');
    return new R(fs.readFileSync(path.join(db, name)));
  };
  const table = new WDC('DBFilesClient/SpellName.db2');
  await table.parse();
  return Object.fromEntries(ids.map(id => [id, table.getRow(id)?.Name_lang]));
}

async function main() {
  const buildMode = process.argv.includes('--build');
  const { versions, seasons } = read(path.join(base, 'attribute-values.json'));
  const meta = read(path.join(base, 'metadata.json'));
  const all = new Set();
  const groups = {};
  for (const season of Object.keys(digest)) {
    groups[season] = source(season, versions[season], seasons[season]);
    for (const link of groups[season]) all.add(link.spell);
  }
  const namesFile = path.join(output, 'names.json');
  if (process.argv.includes('--names')) {
    assert(buildMode);
    const names = await chineseNames([...all]);
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(namesFile, JSON.stringify(names));
  }
  assert.equal(createHash('sha256').update(raw(namesFile)).digest('hex'),
    'fa43e1bb0a1b6398a682e92166a7f1ffcfc3e81bd7b597037ca7fa075a59bba1');
  const names = read(namesFile);
  const summary = { ...summaries(), ...require('./item-effects-mid.cjs'), ...require('./item-effects-tww.cjs') };
  assert.equal(all.size, 404);
  assert.equal(Object.keys(summary).length, all.size + 1); // 400986 was revised in DF4.
  let total = 0, explained = 0, trinkets = 0, noBase = 0, records = 0;
  for (const [season, links] of Object.entries(groups)) {
    const rows = {};
    for (const { id, spell, type } of links) {
      const name = names[spell];
      assert(name && /[\u4e00-\u9fff]/.test(name), String(spell));
      const text = summary[season + '-' + spell] || summary[spell];
      assert(text && !/[<>$\r\n]/.test(text), String(spell));
      (rows[id] ||= []).push({ id: spell, type: type === 0 ? '使用' : '装备', name, text });
      total++;
      if (text) explained++;
    }
    for (const [id, item] of Object.entries(seasons[season])) {
      if (meta.items[id]?.[3] !== 12) continue;
      assert(rows[id], season + ' missing trinket ' + id);
      trinkets++;
      if (item.reason === 'no_base') {
        assert(rows[id]?.every(e => e.text), id);
        noBase++;
      }
    }
    records += Object.keys(rows).length;
    const data = { season, build: versions[season], rows };
    const file = fileFor(season);
    if (buildMode) {
      const pending = file + '.' + process.pid + '.tmp';
      fs.writeFileSync(pending, JSON.stringify(data));
      fs.renameSync(pending, file);
    }
    assert.deepEqual(read(file), data);
    attach(season, seasons[season]);
    console.log(season, Object.keys(rows).length, 'items', links.length, 'effects');
  }
  assert.equal(records, 479);
  assert.equal(noBase, 11);
  assert.equal(trinkets, 380);
  assert.equal(total, 524);
  assert.equal(explained, total);
  console.log({ records, total, explained, trinkets, noBase });
}

if (require.main === module) main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

function summaries() {
  return {
    "91308": "为目标施加吸收伤害的护盾。护盾持续期间施法者逐步恢复法力，效果结束时额外恢复法力。",
    "443411": "发射炽热的回旋齿轮，穿过敌人时造成伤害并逐渐损失热量。",
    "446764": "近战攻击有几率缩短发射器冷却时间，并使下次攻击额外造成火焰伤害。",
    "446787": "攻击有几率引发黑暗低语，每道低语暂时提高力量。",
    "443552": "释放合唱，持续造成由附近敌人分摊的暗影伤害。现有低语会加入合唱，提高伤害后消失。",
    "445066": "静止时逐渐叠加主属性，移动时逐渐叠加最高的副属性。改变状态会衰减另一种加成，叠至较高层数后收益降低。",
    "445560": "暂停孵化，暂时锁定当前加成，使其不受移动影响。",
    "446648": "有时与协助你作战的盟友共饮，双方获得主属性与吸收盾。低生命值时可触发紧急啜饮，触发后需等待一段时间。",
    "443530": "技能有几率引来黑暗，逐渐提高主属性。积蓄至上限后释放黑暗，持续造成由附近敌人分摊的暗影伤害。",
    "443533": "仅坦克专精生效。受击推进阅读进度，读完后切换篇章。光辉篇提高爆击，攻击有几率额外造成光辉伤害。坚毅篇提高护甲，攻击有几率生成吸收魔法伤害的护盾。",
    "443535": "主动翻阅魔典，在光辉与坚毅篇章之间切换。",
    "1233553": "伤害技能引导虚空，造成由目标和附近敌人分摊的宇宙伤害。命中更多敌人可提高伤害，触发时积蓄潜能。",
    "1233556": "消耗全部潜能，按层数暂时提高力量或敏捷。",
    "1250546": "伤害性法术有几率引爆虚空，造成由附近敌人分摊的暗影伤害，并暂时提高智力。",
    "1250588": "受伤有几率叠加提高爆击的冰霜印记。生命值过低时消耗全部印记，按层数生成吸收伤害的屏障。",
    "330747": "技能有几率暂时提高爆击、急速、精通中的一项或同时提高这三项，具体加成随变体而异。",
    "397399": "暂时提高爆击。治疗及伤害法术和技能有较高几率为宝石充能，增强使用效果。",
    "397400": "暂时提高爆击，并喷吐恶臭气息，持续造成由前方敌人分摊的暗影伤害。",
    "214054": "远程攻击和法术有几率召唤邪能流星，对目标和附近敌人造成火焰伤害。",
    "215956": "吹响号角，暂时提高主属性。",
    "214198": "释放光芒，治疗附近多名受伤的盟友。",
    "214203": "以光矛刺穿目标，造成神圣伤害。",
    "228462": "提高自动攻击造成的伤害。",
    "213887": "击杀能提供经验或荣誉的目标后，暂时提高移动速度。",
    "215224": "治疗法术有几率获得多层急速加成，层数随时间逐渐减少。",
    "215813": "伤害性法术有几率使爆击在一段时间内逐步提高。",
    "214980": "在身边形成漩涡，持续对附近敌人造成物理伤害。",
    "235019": "攻击有几率释放神秘经文，暂时提高急速。",
    "382108": "造成或受到伤害时有几率积攒生命种荚。",
    "384636": "消耗积攒的生命种荚，按层数暂时提高全能和生命值上限。",
    "383920": "伤害性法术有几率射出追魂箭，持续造成暗影伤害。目标在效果期间死亡后，后续伤害性法术会再次射箭。",
    "388881": "用风为一名盟友施加吸收盾。效果结束时风力散开，为附近多名盟友提供护盾。",
    "386175": "攻击有几率召来半人马，暂时提高小队移动速度。半人马向前冲锋，造成由直线上的敌人分摊的物理伤害。",
    "384113": "攻击有几率额外对目标造成自然伤害。",
    "383751": "攻击有几率召来旋风，逐步叠加敏捷，达到上限后迅速消散。",
    "384157": "攻击有几率再次打击目标，造成物理伤害。",
    "383781": "解开谜题，暂时提高精通。",
    "398396": "选定一名友方玩家作为指导对象。",
    "383798": "有益法术和技能有几率让你和指导对象同时获得精通加成。",
    "386692": "将球撒到场上。碰到球时会把它踢向敌方目标，造成物理伤害。",
    "384649": "有益法术和技能有几率在盟友身上产生余烬。余烬稍后燃起，治疗盟友并造成由附近敌人分摊的火焰伤害。",
    "383812": "法术和技能有几率召唤红玉雏龙协助战斗。",
    "389843": "让红玉雏龙观察目标，训练它如何提供帮助。",
    "383926": "结缚期间攻击有较高几率叠加力量。结缚完成时按积蓄强度释放火焰波，伤害由附近敌人分摊。",
    "377449": "践踏地面，使火焰向外扩散再返回，造成分摊的火焰伤害并刷新自身护盾。命中更多敌人可增强伤害和吸收量。",
    "396391": "法力充足时投掷寒球，对目标造成冰霜伤害。法力较低时改为立即恢复法力。",
    "377452": "根据专精获得全能、急速或爆击。与拥有其他灌注的盟友并肩作战时，有几率暂时获得对方的属性加成。",
    "377453": "化身风元素并定身。持续对周围敌人造成自然伤害，伤害逐秒提高。",
    "377454": "攻击逐渐叠加攻击强度。积满后，接下来的近战技能向前发出自然冲击波，对高生命值敌人伤害更高。",
    "377455": "对目标造成冰霜伤害并用蛛网困住附近敌人，使其减速。网中任一敌人受到攻击时，其他被缠住的敌人也会受到冰霜伤害。",
    "377456": "爆击有几率叠加攻速。积满后短暂提高移动速度，自动攻击会电击目标及附近一名敌人。结束后暂时无法继续叠加。",
    "377457": "进入元素姿态。躲闪或招架成功时可对前方敌人发动元素反击，并切换至下一姿态。",
    "377462": "仅治疗专精生效。与另一名玩家结契，双方获得全能并持续恢复生命值，彼此靠近时加成更高。",
    "377463": "引导火焰轰击目标，并有几率波及附近敌人。友方玩家死亡时缩短冷却时间。",
    "377466": "施法积攒怨恨，积满后对当前目标持续造成自然伤害。效果结束后再次触发所需的怨恨和对该目标的伤害一同提高，直到任一方死亡。",
    "377465": "施法叠加憎恨，逐步缩短饰品冷却时间，持续至战斗结束。",
    "377464": "释放闪电，对目标和自己造成自然伤害。憎恨层数越高，自身受到的伤害越大。",
    "394452": "造成火焰伤害时有几率点燃敌人，额外造成持续伤害。",
    "394927": "聚焦光束，持续对当前目标造成奥术伤害，受精通「巨人杀手」加成。",
    "394455": "造成火焰伤害时有几率获得吸收伤害的护盾。",
    "394928": "自动攻击同一目标会叠加自动攻击伤害，切换自动攻击目标后重置。",
    "385902": "技能有几率使目标结晶并持续受到奥术伤害。目标在结晶期间死亡时爆炸，奥术伤害由附近敌人分摊。",
    "388559": "在脚下召唤奥术符文。你或队友站在符文中时主属性提高，爆击降低。",
    "384661": "受到伤害时有较低几率获得吸收盾，护盾存在时提高护甲。护盾破裂时造成由附近敌人分摊的物理伤害。",
    "413419": "受到近战攻击时有几率引发脉冲，造成由附近敌人分摊的自然伤害。",
    "91144": "治疗法术有几率暂时提高急速。生效期间治疗盟友时，有几率也使其获得急速。",
    "214366": "用水晶包裹自身，吸收每次攻击的部分伤害。单次吸收量和总吸收量均有上限。",
    "214423": "暂时抵挡部分受到的伤害，总吸收量有上限。",
    "215404": "远程攻击和法术有几率发射毒液球，造成自然伤害。伤害取决于目标距离，距离20码时达到最大值。",
    "214396": "近战攻击有几率引发山崩，对正前方所有敌人造成物理伤害。",
    "274835": "攻击和技能有几率掷骰，随机获得精通、急速和爆击的组合加成。",
    "271462": "对目标持续造成暗影伤害，稍后额外造成一次暗影伤害。",
    "268828": "饮下瓶中之物，获得随时间逐渐衰减的力量加成。",
    "268035": "攻击或受到攻击时有几率催生孢子。孢子爆裂时治疗自己，并造成由附近敌人分摊的伤害，命中多个目标时伤害提高。",
    "281720": "近战攻击有几率使敌人中毒，持续造成自然伤害，可叠加。",
    "395175": "刺伤自己，立即受到自然伤害，随后黏液吸收部分受到的伤害，总量有上限。",
    "388603": "远程法术和技能有几率释放腐朽弹幕，使敌人减速并造成由命中敌人分摊的自然伤害。",
    "382119": "技能有较低几率召来豺狼人，可能打击并控制目标、使目标中毒，或暂时提高你最高的副属性。",
    "383941": "暂时提高主属性，每次施放技能都会使这项加成减少。",
    "381471": "投掷长矛，火焰伤害由区域内的敌人分摊。返回的火焰按命中敌人数暂时提高爆击。",
    "381768": "打开战利品，取出排在首位的宝物，暂时提高一项副属性。",
    "381766": "法术有几率打乱战利品中的宝物顺序。",
    "381698": "攻击有几率点燃熔炉风暴。期间攻击会引发爆炸，火焰伤害由附近敌人分摊，随命中人数提高至上限。",
    "381705": "攻击有几率使身体长出火焰触须，反复鞭打前方敌人。火焰伤害由命中敌人分摊，随命中人数提高至上限。",
    "385884": "从未来的自己身上窃取力量，暂时提高智力，随后一段时间智力降低。",
    "382139": "呼叫炮火轰击自身所在位置。你和附近敌人共同分摊持续的火焰伤害，命中目标越多总伤害越高，有上限。",
    "408821": "从周围敌人身上汲取热量，造成火焰伤害。随后近战技能会释放熔岩波，其火焰伤害由命中敌人分摊。",
    "408790": "自动攻击有较低几率追加一次暗影烈焰打击，对人型生物造成双倍伤害。",
    "408671": "在目标身上贴一枚延时火焰炸弹。目标提前死亡时改由周围敌人分摊伤害。爆击达到一定次数可额外补充炸弹。",
    "401468": "攻击和技能有几率获得短暂的龙翼，提高爆击和吸血。",
    "405940": "借助奈萨里奥的力量向下猛击地面。下落距离足够时，对附近敌人造成暗影烈焰伤害。",
    "400956": "掷出抓钩，造成物理伤害并将自己拉向目标。撞击时的伤害由周围敌人分摊，命中人数越多伤害越高，有上限。",
    "401183": "治疗法术有几率使你持续恢复法力，并使治疗附加持续恢复生命的效果。该效果产生的过量治疗会暂时提高目标的全能。",
    "401395": "伤害性法术有较高几率提高急速，但会使自己持续受到火焰伤害。叠满后火焰转移至目标，先造成暗影伤害，再持续造成暗影烈焰伤害。",
    "400986": "覆盖多层狱钢板，每层减少承受的伤害并降低移动速度。承受足够伤害时碎裂一层，对路径上的敌人释放暗影烈焰。",
    "df4-400986": "覆盖多层狱钢板，每层减少承受的伤害并降低移动速度。承受足够伤害时碎裂一层，对路径上的敌人释放暗影烈焰。效果结束时剩余钢板全部碎裂。",
    "401303": "用源质磨利武器，使对应专精的特定近战技能击中时有几率额外造成暗影烈焰伤害。",
    "401306": "在铁砧上敲击武器，对附近敌人造成暗影烈焰伤害，并强化铁砧的命中效果。加成可叠加，持续至脱战后不久。",
    "401238": "为一名盟友施加吸收盾。若护盾被击破，最后攻击护盾的敌人会持续受到暗影烈焰伤害。",
    "401513": "根据效忠的巨龙军团获得副属性，并使效忠不同军团的盟友获得共鸣加成。每个军团的共鸣只生效一次。",
    "401515": "与巨龙群岛附近的巨龙军团誓言石建立共鸣。",
    "402583": "开启虚空之门，让安舒尔穿过目标，造成由附近敌人分摊的宇宙伤害。每多命中一名敌人都会提高伤害，有上限。",
    "402813": "在涨潮与落潮之间循环。低潮时，下一个伤害性法术或远程技能会提高爆击。高潮时则释放熔岩波，伤害由附近敌人分摊，距离过近时降低。",
    "403366": "范围法术和技能有几率暂时提高主属性，同时使你承受更多伤害。",
    "403368": "施法有几率叠加傲慢。使用对应专精的关键技能后，按层数暂时提高主属性，并降低移动速度。",
    "403385": "有害减益及周期性法术和技能有几率暂时提高主属性，同时使自己持续受到暗影伤害。",
    "409434": "附近盟友受伤时有几率触发低语。累积足够次数后，暂时窃取附近盟友最低的副属性，并用窃取量与额外加成提高自己最高的副属性。",
    "383934": "暂时提高一名盟友的护甲并持续治疗。目标生命值越低，效果越强，低于一定比例时达到最大值。",
    "383931": "伤害性法术和技能有几率将锯齿冰片刺入目标，可叠加。",
    "388931": "击碎所有冰片，造成由附近敌人分摊的冰霜伤害，并按冰片层数使其减速。",
    "386000": "生命值过低时启动防御矩阵。生效期间受伤有较高几率以火焰反击，并吸收接下来受到的伤害。触发后需等待一段时间。",
    "429257": "吸引水球靠近。接触水球后暂时提高精通，效果可叠加。",
    "429244": "法术有几率激活原祖之血，暂时提高爆击。",
    "429271": "为盟友施加吸收盾。护盾完全耗尽时，该盟友暂时获得全能。",
    "429225": "吸入孢子，获得逐渐衰减的急速加成。",
    "429267": "受到伤害时有几率召来艾里塔克的子嗣，攻击敌人，并用蛛网为你吸收伤害。",
    "92175": "近战攻击有几率使你暂时获得精通和闪避。",
    "91340": "获得猎潮者的祝福，暂时提高力量。",
    "91136": "法术有几率激活海星，暂时提高智力。",
    "215266": "对应专精的特定治疗法术会施加或刷新脆弱回响。回响到期时为你恢复法力。",
    "214168": "近战攻击有几率造成物理伤害，并暂时提高你对目标造成的所有伤害，额外伤害有上限。",
    "215444": "远程攻击和法术有几率向目标方向发出冲击，对直线上的所有敌人造成暗影伤害。",
    "214449": "受到魔法伤害时有几率使攻击者沉默。触发后需等待一段时间。",
    "213782": "伤害性法术有几率召唤梦魇之星，形成腐化区域，持续对其中敌人造成暗影伤害。",
    "214349": "远程攻击和法术有几率额外造成持续暗影伤害，并降低目标移动速度。",
    "214340": "近战攻击有几率引来梦魇之风，使急速在一段时间内逐步提高。",
    "214224": "伤害爆击使目标暂时降低造成的所有伤害，效果可叠加。",
    "265954": "将双手化为黄金，使接下来的数次自动攻击额外造成物理伤害。",
    "266018": "持续治疗目标，治疗量逐渐提高，效果可叠加。",
    "429228": "伤害技能有几率召来莱赞的子嗣撕裂目标，造成物理伤害并使其持续流血。",
    "270809": "伤害性法术有几率召来织影者，靠近目标后爆炸，暗影伤害由附近敌人分摊。命中多个目标时伤害提高。",
    "271104": "攻击有几率暂时提高爆击。",
    "268999": "点燃灵魂，暂时提高智力。加成随时间或受到伤害而衰减。",
    "271631": "伤害性法术有几率奏出和弦，伤害附近一名敌人。治疗法术有几率奏出和弦，治疗附近一名受伤盟友。",
    "279426": "近战攻击有几率重击敌人，持续造成物理伤害。",
    "422303": "将利刃刺入目标，造成物理伤害。稍后利刃燃起暗影烈焰并返回，伤害由目标和路径上的敌人分摊，命中人数越多伤害越高，有上限。",
    "422479": "近战攻击和技能有几率烙印目标，持续造成火焰伤害，并叠加增伤。高层数时自己也会受到部分伤害，叠满后波及附近敌人。脱战后逐渐消退。",
    "423611": "获得逐渐衰减的主属性加成，结束后暂时降低急速。危急时可再次获得不会衰减的加成，每场战斗仅触发一次。",
    "422858": "根据当前挚友获得精通、全能或爆击。法术和技能有几率随机更换挚友，获得其对应的属性，并短暂强化这项加成。",
    "422441": "召唤树根，每条都会使自己减速。接下来的近战技能逐一斩断树根，额外造成由附近敌人分摊的暗影烈焰伤害。",
    "422083": "重新种下幼苗。对幼苗的治疗也会分给受伤的盟友，同时治疗多名盟友时总量提高。若幼苗存活，自己暂时获得精通。",
    "423418": "治疗低生命值盟友时附加持续治疗。到期时若目标生命值已足够高，治疗会扩散至其他受伤盟友，否则改为提供吸收盾。",
    "422146": "使自己和附近敌人减速，随后火焰爆发，伤害由敌人分摊，自己也会持续受到火焰伤害。可在移动中施放。",
    "421990": "仅坦克专精生效。自己或盟友受伤时可打击最近的敌人并叠加主属性。积满后暂时反击所有攻击并持续恢复生命值。",
    "422652": "战斗中周期性对自己和附近敌人造成暗影烈焰伤害。",
    "422750": "获得吸收盾。期间自己持续受到暗影烈焰伤害，同时反复鞭击附近敌人，造成由附近敌人分摊的暗影烈焰伤害。",
    "426827": "爆击有几率召唤熔岩蛇喷射熔岩箭。每第三次召唤会召出三条。目标死亡后，熔岩蛇会激怒并攻击附近敌人。",
    "417050": "受到致命伤害时回溯时间，恢复此前损失的部分生命值。随后暂时提高急速，并降低致命攻击者对你造成的伤害。触发后需等待一段时间。",
    "417939": "激活提尔石，记录接下来一段时间内的部分治疗量，储存量有上限。",
    "417959": "自己或盟友生命值过低时，消耗记录召唤过去的回响，向附近盟友分配储存的治疗量并暂时提高急速。同时治疗多人时总量提高。",
    "417449": "攻击消耗沙漏中的沙，有几率叠加急速。沙漏耗尽后，下一个进攻技能按层数追加物理打击，并翻转沙漏重新开始。",
    "417534": "暂时提高急速，随后时间悖论会使你无法行动。击杀敌人可延后悖论，击杀重要敌人能彻底修复时间线。",
    "418527": "召来未来的自己并肩战斗，按你的职责施法，同时提高你最高的副属性。",
    "417000": "引导烈焰之力，使自己被暗影烈焰笼罩。",
    "424846": "吞噬目标的部分梦境，根据其生物类型获得不同增益。",
    "424406": "近战技能有几率施加荆棘之灵，持续造成自然伤害。继续攻击可额外造成分摊的自然伤害。目标死亡后，荆棘之灵会寻找新目标。",
    "424320": "法术和技能有几率对自己和目标额外造成暗影烈焰伤害。目标生命值较高时伤害提高。",
    "419278": "对低生命值目标造成自然伤害。对低生命值敌人造成伤害可缩短此效果的冷却时间。",
    "419421": "仅在指定泰坦设施中生效。提高移动速度，并使技能有几率额外造成神圣伤害。",
    "423124": "法术和技能有较低几率获得湮灭烈焰，使爆击额外造成由附近敌人分摊的火焰伤害。爆击还能提高火焰的伤害总量上限。",
    "422956": "引导纺锤拆解目标，持续造成自然伤害，并暂时提高精通。目标被定身时伤害提高。",
    "427113": "稍后在目标脚下织网，造成由附近敌人分摊的自然伤害，定身目标并减速其他敌人。对敌方玩家效果较弱。",
    "427267": "造成火焰伤害时获得吸收自然伤害的护盾，造成自然伤害时获得吸收火焰伤害的护盾。每分钟至多触发一次。",
    "432692": "战斗中会周期性受到受污染泉水影响，降低全能及移动速度。驱散后效果反转，提高全能和移动速度，并为附近盟友提供吸收盾。",
    "432775": "获得多次冰封圣泉充能。造成伤害时消耗充能，追加冰霜伤害并叠加减速。充能耗尽后引爆所有受影响目标，按层数造成由附近敌人分摊的冰霜伤害。",
    "432699": "伤害性法术和技能有较低几率使目标染上水晶疾病，持续造成逐秒提高的奥术伤害。非玩家、非首领目标在低生命值时会结晶死亡，并传染附近敌人。",
    "432777": "伤害性法术有几率创造多个奥术幻象。幻象短暂引导后向目标所在位置释放奥术弹幕，对区域内敌人造成奥术伤害。",
    "432995": "生命值过低时启动防御矩阵，吸收部分伤害，总量有上限。矩阵存在时周期性对周围敌人造成火焰伤害。触发后需等待一段时间。",
    "434064": "暂时减少受到的伤害，吸收量有上限。护盾存在时提高护甲，并在受击时叠加额外护甲。护盾破裂时造成由附近敌人分摊的物理伤害。",
    "332299": "爆击曲调。演奏后盟友施放技能时有较低几率暂时提高爆击。四种曲调仅当前一种生效。",
    "332300": "急速曲调。演奏后盟友施放技能时有较低几率暂时提高急速。四种曲调仅当前一种生效。",
    "332301": "精通曲调。演奏后盟友施放技能时有较低几率暂时提高精通。四种曲调仅当前一种生效。",
    "330067": "全能曲调。演奏后盟友施放技能时有较低几率暂时提高全能。四种曲调仅当前一种生效。",
  };
}
