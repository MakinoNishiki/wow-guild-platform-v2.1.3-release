'use strict';

const endings = new Map();
for (const route of Object.values(routes)) {
  for (const [id, job, spec, title, action, effect, reason, alternate, comparison, motif] of route.choices) {
    endings.set(id, {id, job, spec, title, action, effect, reason, alternate, comparison, motif});
  }
}
const motifs = {druid:'leaf', monk:'arc', deathknight:'steel', demonhunter:'cut', shaman:'arc',
  rogue:'cut', warlock:'arc', mage:'arc', priest:'light', evoker:'arc', paladin:'light', hunter:'cut'};
for (const [id, title, action, effect, reason, alternateId, comparison] of additionalEndings) {
  const [classKey, specKey] = id.split('_');
  const job = WBRaidSpecs.className(classKey);
  const spec = IconMap.specNameFromKey(job, specKey);
  endings.set(id, {id, job, spec, title, action, effect, reason, alternateId, comparison, motif:motifs[classKey]});
}
for (const ending of endings.values()) {
  if (ending.alternateId) {
    const peer = endings.get(ending.alternateId);
    ending.alternate = peer.spec + peer.job;
  }
}

const nicknameSegments = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('zh', {granularity:'grapheme'}) : null;
function cleanNickname(value) {
  const text = (value || '').slice(0, 160).normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  const letters = nicknameSegments
    ? Array.from(nicknameSegments.segment(text), part => part.segment) : Array.from(text);
  return letters.slice(0, 12).join('').trimEnd();
}
function iconUrl(ending) {
  return '../../' + IconMap.specIcon(ending.job, ending.spec);
}
function cardPanel(ending, nickname) {
  const panel = document.createElement('div');
  panel.className = 'profile-card';
  panel.style.setProperty('--accent', IconMap.classColor(ending.job));
  const icon = document.createElement('img');
  icon.src = iconUrl(ending);
  icon.alt = ending.spec + '专精徽记';
  const text = document.createElement('div');
  const story = document.createElement('small');
  story.textContent = '职业试炼　／　雾中的车辙';
  const name = document.createElement('strong');
  name.textContent = ending.job + ' · ' + ending.spec;
  const subtitle = document.createElement('span');
  subtitle.textContent = ending.title;
  text.append(story, name, subtitle);
  if (nickname) {
    const byline = document.createElement('small');
    byline.className = 'card-byline';
    byline.textContent = '署名　' + nickname;
    text.append(byline);
  }
  panel.append(icon, text);
  return panel;
}
function shareLink(ending, nickname) {
  const origin = document.querySelector('meta[name="trial-share-origin"]').content || location.origin;
  if (!/^https?:\/\//.test(origin)) return '';
  const url = new URL(location.pathname, origin);
  if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return '';
  const params = new URLSearchParams({s: ending.id});
  if (nickname) params.set('n', nickname);
  url.hash = params.toString();
  return url.href;
}
function networkHint(url) {
  const local = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
  return local.test(new URL(url).hostname) ? '同一局域网可打开' : '扫码查看手记';
}
function qrStamp(url) {
  const code = qrcode(0, 'M');
  code.addData(url, 'Byte');
  code.make();
  const n = code.getModuleCount();
  const canvas = document.createElement('canvas');
  const cell = 5, quiet = 4;
  canvas.width = canvas.height = (n + quiet * 2) * cell;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#101518';
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      if (code.isDark(row, col)) ctx.fillRect((col + quiet) * cell, (row + quiet) * cell, cell, cell);
    }
  }
  return canvas;
}
async function loadArt(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
async function cardImage(ending, nickname, url) {
  const [art, icon] = await Promise.all([loadArt('road.png'), loadArt(iconUrl(ending))]);
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 620;
  const ctx = canvas.getContext('2d');
  const scale = Math.max(canvas.width / art.width, canvas.height / art.height);
  ctx.drawImage(art, (960 - art.width * scale) / 2, (620 - art.height * scale) / 2, art.width * scale, art.height * scale);
  const shade = ctx.createLinearGradient(0, 0, 960, 260);
  shade.addColorStop(0, 'rgba(13,18,19,.94)');
  shade.addColorStop(1, 'rgba(13,18,19,.40)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 960, 620);
  ctx.strokeStyle = '#b49b6b';
  ctx.strokeRect(18, 18, 924, 584);
  function line(value, size, x, y, color, bold = false, maxWidth = canvas.width) {
    ctx.fillStyle = color;
    ctx.font = (bold ? 'bold ' : '') + size + 'px "Microsoft YaHei",sans-serif';
    ctx.fillText(value, x, y, maxWidth);
  }
  line('魔兽管家　／　职业手记', 23, 56, 78, '#e7c784');
  ctx.drawImage(icon, 58, 134, 84, 84);
  ctx.strokeStyle = IconMap.classColor(ending.job);
  ctx.strokeRect(57, 133, 86, 86);
  line(ending.job + ' · ' + ending.spec, 64, 55, 315, '#fff2d6', true);
  line(ending.title, 34, 58, 382, '#fff2d6');
  if (nickname) line('署名　' + nickname, 23, 58, 439, '#f4dfb5', false, 580);
  line('东瘟疫之地　／　雾中的车辙', 21, 58, 548, '#e7c784');
  if (url) {
    const qr = qrStamp(url);
    const cell = Math.max(2, Math.floor(210 / (qr.width / 5)));
    const size = qr.width / 5 * cell;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr, 914 - size, 538 - size, size, size);
    ctx.textAlign = 'right';
    line(networkHint(url), 19, 914, 568, '#fff2d6');
  }
  return new Promise((resolve, reject) => canvas.toBlob(blob =>
    blob ? resolve(blob) : reject(Error('PNG 编码失败')), 'image/png'));
}
async function copyLink(text, field) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    field.focus();
    field.select();
    try { return document.execCommand('copy'); } catch { return false; }
  }
}

// Editorial playstyle ratings (1–5). The chart and its text use the same axis order.
const specializationPortraits = {
  warrior_arms: {
    journalMethods: ['window', 'hold'],
    ratings: [5, 3, 5, 4, 3, 4, 3, 2],
    summary: '双手武器挥得慢，破绽出现时却能把几次重击压进同一个窗口。喜欢算准一刀的人会很尽兴，频繁离开近战位则容易错过它。',
    figure: '格罗玛什·地狱咆哮', connection: '武器风格参照',
    history: '地狱咆哮家族的斧头叫血吼。想象老地狱咆哮双手举起这把斧子，把分量押在迎面那一击上，就是武器战士最传神的一瞬。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/media/short-story/hellscream'
  },
  warrior_fury: {
    journalMethods: ['maintain', 'hold'],
    ratings: [4, 5, 4, 4, 4, 4, 3, 3],
    summary: '两把武器轮番出手，攒起怒气后趁激怒贴身猛攻。它的乐趣是一直有下一击，也因此很在意能在敌人身边站多久。',
    figure: '瓦里安·乌瑞恩', connection: '破碎海滩 · 双剑作战',
    history: '破碎海滩上，联盟的飞船正在撤离。瓦里安独自落回地面，把萨拉迈尼一分为二。面对围上来的恶魔，他迎上去时双手各执一剑。狂怒战士会认得这个架势。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/story/timeline/chapter-30'
  },
  warrior_protection: {
    journalMethods: ['brace', 'prepare', 'hold'],
    ratings: [5, 5, 5, 4, 5, 4, 4, 2],
    summary: '盾牌最值钱的时刻在挨打之前。预判下一轮攻击，提前格挡和吸收，就能让正面的连续重击很平稳。血线已经掉下去时，自我补救的余地较小。',
    figure: '耐萨里奥', connection: '防护神器 · 黑龙之鳞',
    history: '你在破碎群岛举起的「大地守护者之鳞」，盾面取自耐萨里奥堕落前的一片龙鳞。那时他还守护着大地。后来黑龙成了死亡之翼，这片鳞却仍能替执盾的人挡下一击。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/19942707'
  },
  paladin_holy: {
    journalMethods: ['relieve', 'anticipateCare'],
    ratings: [5, 4, 5, 3, 4, 2, 3, 5],
    summary: '跟着前排选站位，把圣光和紧急保护交到具体的人手里。单点救急鲜明，队伍分得很远时，得更早决定要跟谁走。',
    figure: '守护者提尔', connection: '神圣神器 · 白银之手',
    history: '为了让同伴带着诺甘农圆盘逃走，提尔留下迎击追兵。他的战锤也随他一同失落。到了《军团再临》，神圣圣骑士亲手取回这柄「白银之手」，带它重返战场。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/19942705'
  },
  paladin_protection: {
    journalMethods: ['hold', 'brace', 'relieve'],
    ratings: [5, 4, 4, 5, 5, 2, 4, 4],
    summary: '用盾牌和圣光守住脚下的阵地，危险时还能把保护或治疗分给队友。长距离拖动敌群，会打乱自己的防守节奏。',
    figure: '守备官玛尔拉德', connection: '沙塔斯之战 · 舍身守护',
    history: '在《德拉诺之王》的沙塔斯之战，黑手的战舰遭到炮击。重伤的玛尔拉德把最后一道圣光护盾留给伊瑞尔。防护圣骑士也会面临这样的决定：这一次，把保护交给谁？',
    source: 'https://db.damijing.com/quest/34099'
  },
  paladin_retribution: {
    journalMethods: ['window', 'relieve'],
    ratings: [5, 4, 4, 4, 4, 3, 3, 4],
    summary: '先攒起圣能，再决定把裁决留给最危险的敌人，还是扫向身边一片。攻势间隙能救人，但花在救人上的那一拍也有代价。',
    figure: '提里奥·弗丁', connection: '神器持有者',
    history: '冰冠堡垒之巅，弗丁用灰烬使者击碎了霜之哀伤。这正是惩戒圣骑士日后接过的那把剑。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942705'
  },
  deathknight_blood: {
    journalMethods: ['brace', 'hold', 'maintain'],
    ratings: [4, 5, 5, 4, 5, 1, 5, 5],
    summary: '血线刚滑下去，下一记灵界打击便是反击的机会。保留符文能量、掌握回稳时机，比一见掉血就把资源花光更重要。',
    figure: '死亡使者萨鲁法尔', connection: '冰冠堡垒 · 首领能力参照',
    history: '在冰冠堡垒，年轻的萨鲁法尔会给对手刻下鲜血符文，击中目标时回补自己的生命。鲜血死亡骑士熟悉的也是这种手感：挨过一击，再从反击中把血线拉回来。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/24013834'
  },
  deathknight_frost: {
    journalMethods: ['window', 'hold'],
    ratings: [5, 4, 5, 4, 4, 1, 4, 3],
    summary: '冰霜与符文武器一起发力，最痛快的是把连续的重击打在同一个目标或一团敌人身上。敌人脱离剑锋时，更依赖提前站位。',
    figure: '阿尔萨斯·米奈希尔', connection: '神器渊源',
    history: '冰霜神器的双刃由霜之哀伤的碎片重铸。阿尔萨斯在故事中持有的是那柄符文剑。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19886021'
  },
  deathknight_unholy: {
    journalMethods: ['prepare', 'maintain'],
    ratings: [5, 5, 4, 5, 4, 1, 4, 3],
    summary: '先让疾病缠上敌群，再把亡灵仆从的攻势压上去。目标活得越久，布置越容易兑现；一转眼就倒下的小怪留给你的时间很少。',
    figure: '阿尔萨斯·米奈希尔', connection: '冰冠堡垒 · 统御亡者',
    history: '在冰冠堡垒，来讨伐巫妖王的人也可能成为天灾军团的一员。登上冰封王座后，冒险者还得一边迎战阿尔萨斯，一边应付他唤来的亡灵。邪恶死亡骑士熟悉的正是驱使亡者并肩作战的本领。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/23850850'
  },
  demonhunter_havoc: {
    journalMethods: ['breakThrough', 'improvise'],
    ratings: [5, 4, 4, 5, 3, 5, 4, 3],
    summary: '双刃和位移让你能迅速贴近敌人、扫过侧翼再转身跟进。机动是主动选择角度的本钱，也要求你看清下一次落脚的位置。',
    figure: '伊利丹·怒风', connection: '黑暗神殿 · 战刃与眼棱',
    history: '黑暗神殿之巅，伊利丹升入空中，把两柄战刃掷向平台。埃辛诺斯烈焰随之现身，地面上的团队还要避开他的眼棱。多年以后，浩劫恶魔猎手也能亲手用眼棱扫过眼前的敌群。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/20855984'
  },
  demonhunter_vengeance: {
    journalMethods: ['hold', 'brace'],
    ratings: [4, 4, 4, 5, 5, 5, 5, 4],
    summary: '跃进敌群，以符咒管住阵地，再靠灵魂残片补回损失。接怪很灵活，但刚落地的一刻就得安排好防护。',
    figure: '伊利丹·怒风', connection: '职业传承 · 恶魔变形',
    history: '伊利丹的门徒把猎物的恶魔力量纳入自身。复仇一系把这门本领用在最前线：放出体内的恶魔，让本该冲向同伴的敌人先撞上自己。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/game/classes/demon-hunter'
  },
  demonhunter_devourer: {
    journalMethods: ['window', 'watch'],
    ratings: [5, 4, 4, 5, 3, 5, 3, 3],
    summary: '在中距离移动、收割灵魂，用虚空之力把积蓄化为一轮猛攻。你仍然有恶魔猎手的脚步，却要额外留心资源和何时接近目标。',
    figure: '奥蕾莉亚·风行者', connection: '虚空力量参照 · 游侠',
    history: '奥蕾莉亚把黑暗纳鲁鲁拉的力量容纳在自己体内。她以游侠的身份驾驭虚空；噬灭恶魔猎手则收割灵魂碎片，积蓄到足以进入虚空形态。两者相通的是控制那股随时可能反噬自己的力量。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/story/timeline/chapter-50'
  },
  druid_balance: {
    journalMethods: ['prepare', 'watch'],
    ratings: [4, 5, 4, 5, 3, 4, 4, 3],
    summary: '给多名敌人留下日月法术，再用积蓄的星界能量集中打击或覆盖一片地方。越早看见下一波敌人，就越能安排好这段节奏。',
    figure: '艾露恩', connection: '月神镰刀 · 力量渊源',
    history: '月神镰刀由艾露恩的法杖和狼神戈德林的一颗獠牙制成。平衡德鲁伊在破碎群岛接过它，把这段古老的月神传说握在了手里。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/19950403'
  },
  druid_feral: {
    journalMethods: ['maintain', 'improvise'],
    ratings: [4, 5, 5, 4, 3, 5, 4, 3],
    summary: '以猎豹形态从侧翼贴近，让流血持续生效，再移动到下一处破绽。它奖励耐心维护伤口的玩家，临时换目标要重新铺开。',
    figure: '范达尔·鹿盔', connection: '火焰之地 · 形态参照',
    history: '在火焰之地，你能亲眼见到鹿盔化为火焰猎豹扑向敌人。撇开拉格纳罗斯赐予的烈焰，那一跃、落地后紧跟的利爪，正是野性德鲁伊熟悉的身手。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/24145859'
  },
  druid_guardian: {
    journalMethods: ['brace', 'hold'],
    ratings: [4, 5, 4, 5, 5, 4, 3, 4],
    summary: '化熊接住正面的压力，边挨打边攒怒气，为接下来的攻击加固防护。防线扎实，难处在于判断什么时候该把怒气留下。',
    figure: '乌索克', connection: '神器持有者',
    history: '守护者弗蕾亚打造利爪赠给巨熊乌索克。他曾戴着这对利爪作战，守护德鲁伊继承了这段传承。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19950403'
  },
  druid_restoration: {
    journalMethods: ['anticipateCare', 'relay'],
    ratings: [3, 5, 4, 5, 3, 5, 4, 5],
    summary: '在队伍分开前先把持续治疗挂好，人已走远，照料仍在继续。擅长提前安排多人承伤；突发重伤时，更考验你手里还留了什么。',
    figure: '玛法里奥·怒风', connection: '翡翠梦魇 · 净化大地',
    history: '在翡翠梦魇迎战塞纳留斯时，队友可以往同一颗梦魇之种靠拢。玛法里奥会净化人数最多的那一处，原本即将与团队为敌的生灵转而前来相助。恢复德鲁伊熟悉这种提前照看的节奏。',
    source: 'https://db.damijing.com/npc/104636'
  },
  evoker_devastation: {
    journalMethods: ['window', 'watch'],
    ratings: [5, 4, 4, 5, 3, 4, 3, 3],
    summary: '红龙烈焰和蓝龙魔法都讲究距离。站到能让吐息扫过更多敌人的角度，再决定蓄力多久；离目标太远会直接错失出手机会。',
    figure: '阿莱克丝塔萨与玛里苟斯', connection: '龙族传承',
    history: '红龙女王与蓝龙昔日的守护巨龙代表两支龙族。湮灭取用红龙与蓝龙的力量，两位巨龙提供的是这段魔法传承的背景。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/23876527'
  },
  evoker_preservation: {
    journalMethods: ['anticipateCare', 'relay'],
    ratings: [5, 4, 4, 5, 3, 4, 3, 5],
    summary: '用绿龙的生命之力和青铜龙的时间魔法接住伤害。队友站在合适角度时，一口吐息能照看好几人；分散站位会让选点格外重要。',
    figure: '伊瑟拉与诺兹多姆', connection: '龙族传承',
    history: '一位守望翡翠梦境，一位守护时间。恩护唤魔师的绿龙与青铜龙魔法可以分别追溯到这两支龙族。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/23876527'
  },
  evoker_augmentation: {
    journalMethods: ['relay', 'anticipateCare'],
    ratings: [5, 4, 4, 4, 3, 4, 4, 3],
    summary: '用黑龙与青铜龙魔法强化队友，把关键施法留给大家准备发力的时刻。玩得顺时能让别人的好机会更好，对队友的节奏也要多留一份心。',
    figure: '艾比西安与安波莎', connection: '增辉觉醒 · 剧情人物',
    history: '艾比西安与安波莎联手，找回了龙希尔沉眠时被抽走的黑龙精华。玩家能够踏上增辉之路，就从这次唤醒开始。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/23952478'
  },
  hunter_beastmastery: {
    journalMethods: ['maintain', 'relay'],
    ratings: [4, 5, 5, 4, 3, 5, 4, 2],
    summary: '你和野兽一起追击，自己换位时，伙伴仍能咬住猎物。适合喜欢边走边打的人；宠物的位置和转火时机也需要你照看。',
    figure: '雷克萨与米莎', connection: '至高岭 · 狩猎伙伴',
    history: '在《军团再临》的任务「招募雷克萨」里，猎人要去至高岭找他。指路的人还特意提了一句，米莎也和他住在营地。对兽王猎人来说，这很亲切：并肩出猎的伙伴，收起武器以后也在身边。',
    source: 'https://db.damijing.com/quest/42390'
  },
  hunter_marksmanship: {
    journalMethods: ['window', 'watch'],
    ratings: [5, 4, 5, 4, 3, 3, 4, 2],
    summary: '选择一条干净的射线，把有分量的箭留给最值得命中的目标。可以在远处掌握先手，连续被迫移动时则要重新安排射击。',
    figure: '奥蕾莉亚·风行者', connection: '神器持有者',
    history: '萨斯多拉是风行者家族世代相传的长弓，曾随游侠队长奥蕾莉亚远征德拉诺。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19932655'
  },
  hunter_survival: {
    journalMethods: ['hold', 'relay'],
    ratings: [4, 4, 4, 5, 3, 5, 4, 2],
    summary: '把长兵器和野兽带进近战，再用陷阱或爆炸物改变敌人的去路。喜欢亲自扑上去与伙伴夹击，会比只在远处下令更合拍。',
    figure: '雷克萨', connection: '生存猎人 · 游戏内专精',
    history: '米莎在前，雷克萨提斧跟上。许多玩家认得的是他们并肩上阵的身影；在《军团再临》的猎人勇士记录里，雷克萨用的就是生存专精。',
    champion: { id: 743, classSpecId: 117 }
  },
  mage_arcane: {
    journalMethods: ['window', 'prepare'],
    ratings: [5, 3, 5, 4, 3, 4, 4, 1],
    summary: '先积蓄奥术能量，选定时刻集中倾泻。打好一轮的满足感很强，代价是必须兼顾资源和接下来能站定施法的时间。',
    figure: '麦迪文', connection: '黑色沼泽 · 开启黑暗之门',
    history: '在时光之穴的黑色沼泽，麦迪文正在开启黑暗之门。时空裂隙接连出现，你得拦住穿过裂隙的敌人，让麦迪文有时间完成施法。玩奥术法师的人，会很珍惜队友替自己争来的那几秒。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/19800902'
  },
  mage_fire: {
    journalMethods: ['window', 'improvise'],
    ratings: [5, 4, 4, 5, 3, 4, 3, 1],
    summary: '善于把一次暴击变成下一次迅速出手的机会，再让火势波及周围。它特别奖励连续判断；中途断了目标，就要重新接续攻势。',
    figure: '凯尔萨斯·逐日者', connection: '神器持有者',
    history: '凯尔萨斯重铸了家传的烈焰之击，并用它对抗阿尔萨斯手中的霜之哀伤。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942703'
  },
  mage_frost: {
    journalMethods: ['watch', 'prepare'],
    ratings: [4, 5, 4, 4, 3, 4, 5, 1],
    summary: '先用寒冰保持安全距离，再趁敌人行动受限时接上打击。控场给了你从容观察的时间，对免疫控制的首领则要换一种思路。',
    figure: '吉安娜·普罗德摩尔', connection: '寒冰法术 · 达萨罗之战',
    history: '在达萨罗的海上追击战里，吉安娜把追兵拖进风雪，海面成了冰封的战场。看她如何借寒冰拉开距离，就能明白冰霜法师为什么总能抢先决定在哪里交手。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/22839056'
  },
  monk_brewmaster: {
    journalMethods: ['brace', 'maintain'],
    ratings: [4, 5, 4, 5, 5, 5, 4, 3],
    summary: '用醉拳把重击摊开，再选时机净化积下的伤害。你有时间处理来势汹汹的一击，也得留意账上还有多少伤害没还。',
    figure: '陈·风暴烈酒', connection: '四风谷 · 风暴烈酒酿酒厂',
    history: '老陈到四风谷原是为了寻亲。进了自家的酿酒厂，他却发现猢狲在酒桶间撒欢，兔妖也钻了进来。走过这座地下城，再看酒仙武僧把酒桶带上战场，就知道「风暴烈酒」这几个字从哪里来。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/20402943'
  },
  monk_mistweaver: {
    journalMethods: ['anticipateCare', 'relieve'],
    ratings: [4, 5, 4, 4, 3, 5, 4, 5],
    summary: '雾气可以提早照看队伍，你也能靠近交锋处把进攻接进治疗节奏。换位很自在，谁即将离开你的照料范围仍要时刻留心。',
    figure: '少昊', connection: '神器持有者',
    history: '末代皇帝少昊曾带着迷雾之杖经历试炼，最终以迷雾护住潘达利亚。后来织雾武僧接过了这根法杖。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19940943'
  },
  monk_windwalker: {
    journalMethods: ['improvise', 'hold'],
    ratings: [5, 4, 4, 5, 3, 5, 4, 3],
    summary: '拳脚交替，边换位置边衔接不同招式。喜欢用连贯动作应对一群敌人的玩家会很合拍；机械地重复一招容易打乱节奏。',
    figure: '白虎雪怒', connection: '天神传承 · 专精招式',
    history: '踏风武僧可以召唤白虎雪怒，与这位潘达利亚天神并肩出手。召来白虎后接上的那串拳脚，正是这个专精集中发力的时刻。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/24244455'
  },
  priest_discipline: {
    journalMethods: ['anticipateCare', 'prepare'],
    ratings: [5, 4, 4, 5, 3, 2, 3, 5],
    summary: '提前给将要受伤的人留下救赎，再用对敌攻势带回治疗量。伤害按预期到来时特别有成就感，等全团掉血才准备则会很吃力。',
    figure: '安度因·乌瑞恩', connection: '洛丹伦之战 · 战地牧师',
    history: '在《争霸艾泽拉斯》的开场，安度因放下萨拉迈尼，唤来圣光。刚才还倒在他身边的联盟士兵重新站了起来。戒律牧师会认得他环顾战场的那个瞬间：敌人就在面前，目光却先落到了队友身上。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/media/video/battle-for-azeroth-cinematic-trailer'
  },
  priest_holy: {
    journalMethods: ['relieve', 'relay'],
    ratings: [5, 4, 5, 5, 2, 2, 3, 5],
    summary: '看清血线后直接作答，单人危急和多人同伤各有对应的治疗。选择清楚、反馈直接，长距离移动时尤其需要给关键法术留位置。',
    figure: '先知维伦', connection: '圣光传承 · 太阳之井',
    history: '太阳之井一战后，维伦帮助血精灵与德莱尼净化了井水。这是他最值得记住的一幕：战斗结束，圣光还能让饱受伤害的人重新有一个开始。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/story/timeline/chapter-14'
  },
  priest_shadow: {
    journalMethods: ['maintain', 'watch'],
    ratings: [4, 5, 4, 5, 3, 2, 3, 3],
    summary: '让暗影法术在多个目标上持续生效，同时把注意力留给最重要的敌人。长时间交锋能发挥积累的优势，短命目标往往来不及铺开。',
    figure: '萨拉塔斯', connection: '暗影神器 · 黑暗帝国之刃',
    history: '在《军团再临》，暗影牧师握过那柄会在耳边说话的黑暗帝国之刃。那道声音正是萨拉塔斯；她与这条专精的关系，许多牧师亲自经历过。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/19942704'
  },
  rogue_assassination: {
    journalMethods: ['maintain', 'prepare'],
    ratings: [4, 5, 5, 4, 3, 4, 5, 2],
    summary: '在关键目标身上维持毒药与流血，抓准时机放大已铺好的伤害。面对能活很久的猎物更从容，来回换目标会消耗前期布置。',
    figure: '迦罗娜', connection: '神器持有者',
    history: '古尔丹为迦罗娜打造了一对带毒的匕首。这对后来归入奇袭传承的武器，也与莱恩国王遇刺的历史相连。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942706'
  },
  rogue_outlaw: {
    journalMethods: ['improvise', 'hold'],
    ratings: [3, 5, 4, 5, 3, 5, 5, 2],
    summary: '在贴身缠斗中把刀剑、手枪和接连出现的机会串起来，周围多出敌人时也能顺势劈斩。节奏紧凑，离开近战位就难以延续。',
    figure: '艾德温·范克里夫', connection: '迪菲亚兄弟会 · 人物气质',
    history: '死亡矿井深处，迪菲亚兄弟会曾在艾德温手下建造战舰。狂徒身上的那股江湖气，在这位敢同暴风城叫板的首领身上很好认。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/24095666'
  },
  rogue_subtlety: {
    journalMethods: ['window', 'prepare'],
    ratings: [5, 3, 5, 4, 3, 5, 5, 2],
    summary: '借潜行和暗影选好位置，在短暂的优势中集中出手。你能决定何时贴近、何时消失，也要为窗口外的等待保留耐心。',
    figure: '瓦莉拉·萨古纳尔', connection: '地下堡伙伴 · 影舞步',
    history: '在《至暗之夜》的地下堡，瓦莉拉可以陪你下到暮光地穴。看她使出影舞步，在几个敌人之间穿行，刀光从不同方向落下，就容易认出敏锐潜行者熟悉的进攻节奏。',
    source: 'https://db.damijing.com/underbog/16557'
  },
  shaman_elemental: {
    journalMethods: ['watch', 'window'],
    ratings: [4, 5, 4, 5, 3, 3, 5, 3],
    summary: '从远处引动雷霆和熔岩，敌人聚在一起时能把元素攻势传过去。控场工具充足，但跑位前最好先想好下一次施法的位置。',
    figure: '莱登', connection: '元素神器 · 莱登之拳',
    history: '阿曼苏尔把这件能够驾驭风暴的武器交给莱登。莱登曾用它赋予魔古族生命，也用它迎战黑暗帝国。到了《军团再临》，把这股风暴握在掌中的人成了元素萨满。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/19941529'
  },
  shaman_enhancement: {
    journalMethods: ['improvise', 'hold'],
    ratings: [5, 4, 5, 4, 3, 4, 5, 3],
    summary: '双持兵刃贴身作战，把风、火和雷霆接在武器攻击之间。触发出现时很有变化，需要同时盯住敌人的位置和自己手里的机会。',
    figure: '萨尔与奥格瑞姆·毁灭之锤', connection: '神器传承',
    history: '这柄诞生于元素熔岩的战锤先由兽人战士奥格瑞姆持有，后来传到能与元素沟通的萨满萨尔手中。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19941529'
  },
  shaman_restoration: {
    journalMethods: ['anticipateCare', 'relay'],
    ratings: [5, 4, 4, 5, 3, 3, 5, 5],
    summary: '引来水流，在队友将要停留的地方布置治疗和图腾。大团聚在一起时格外得心应手；分散奔跑的战斗，更考验落点和时机。',
    figure: '艾萨拉女王', connection: '恢复神器 · 潮汐权杖的来历',
    history: '在成为纳迦以前，艾萨拉打造了一柄权杖，里面涌动着永恒之井尚未受污染的井水。《军团再临》的恢复萨满接过这柄权杖，让这份古老的治愈之力流向受伤的队友。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/19941529'
  },
  warlock_affliction: {
    journalMethods: ['maintain', 'watch'],
    ratings: [3, 5, 4, 5, 4, 2, 4, 4],
    summary: '让多种持续伤害在目标身上累积，人已转向别处，诅咒仍在起效。敌群活得够久时布局很有回报，瞬间转火则较难。',
    figure: '古尔丹', connection: '暗夜要塞 · 灵魂之井',
    history: '暗夜要塞之巅，古尔丹用灵魂虹吸把冒险者的灵魂碎片存进井底。等到黑暗收割降临，留在井里的灵魂一齐释放。痛苦术士也熟悉这种节奏，最沉的一击来自先前一点点积下的力量。',
    source: 'https://db.damijing.com/instance/786'
  },
  warlock_demonology: {
    journalMethods: ['prepare', 'relay'],
    ratings: [5, 4, 4, 5, 4, 2, 4, 3],
    summary: '召来不同恶魔，在需要发力之前把这支小队组织起来。打出完整一轮很有指挥感，目标提前倒下或突然转场都会打乱准备。',
    figure: '古尔丹', connection: '恶魔召唤 · 地狱火堡垒',
    history: '古尔丹占据地狱火堡垒，最终把阿克蒙德召到了德拉诺。对恶魔学识而言，最能说明术士力量的，往往是召唤法阵另一端究竟站着谁。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/story/timeline/chapter-29'
  },
  warlock_destruction: {
    journalMethods: ['window', 'watch'],
    ratings: [5, 3, 5, 4, 4, 2, 4, 3],
    summary: '用前几次施法攒下碎片，再把压力集中到混乱之箭上。重击和双目标交锋很有辨识度，读条中被迫搬家则要重新找时机。',
    figure: '基尔加丹', connection: '萨格拉斯之墓 · 首领法术参照',
    history: '基尔加丹施放末日决战时，整片战场都得为落下的火雨让路。这是毁灭术士容易认出的一幕：把破坏力集中在一点，再让周围一并燃烧。',
    source: 'https://worldofwarcraft.blizzard.com/zh-tw/news/20863656'
  },
};
