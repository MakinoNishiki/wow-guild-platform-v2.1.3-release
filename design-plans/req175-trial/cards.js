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
    ratings: [5, 3, 5, 4, 3, 4, 3, 2],
    summary: '双手武器挥得慢，破绽出现时却能把几次重击压进同一个窗口。喜欢算准一刀的人会很尽兴，频繁离开近战位则容易错过它。',
    figure: '索拉丁国王', connection: '神器持有者',
    history: '这位阿拉索的开国君主曾持斯多姆卡作战。这柄双手剑后来成了武器战士在破碎群岛寻找的神器。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942707'
  },
  warrior_fury: {
    ratings: [4, 5, 4, 4, 4, 4, 3, 3],
    summary: '两把武器轮番出手，攒起怒气后趁激怒贴身猛攻。它的乐趣是一直有下一击，也因此很在意能在敌人身边站多久。',
    figure: '海姆达尔', connection: '职业大厅勇士',
    history: '守在英灵殿入口的海姆达尔，在战士大厅的勇士名册中明确列为狂怒战士。',
    champion: { id: 711, classSpecId: 137 }
  },
  warrior_protection: {
    ratings: [5, 5, 5, 4, 5, 4, 4, 2],
    summary: '盾牌最值钱的时刻在挨打之前。预判下一轮攻击，提前格挡和吸收，就能让正面的连续重击很平稳。血线已经掉下去时，自我补救的余地较小。',
    figure: '瑟维甘·风篷', connection: '职业大厅勇士',
    history: '在破碎群岛效力苍穹要塞的维库勇士，游戏将他的职责记为防护战士。',
    champion: { id: 710, classSpecId: 138 }
  },
  paladin_holy: {
    ratings: [5, 4, 5, 3, 4, 2, 3, 5],
    summary: '跟着前排选站位，把圣光和紧急保护交到具体的人手里。单点救急鲜明，队伍分得很远时，得更早决定要跟谁走。',
    figure: '提尔', connection: '神器持有者',
    history: '神圣圣骑士的神器白银之手曾是提尔的战锤。他为了让同伴带着诺甘农圆盘逃走，留下迎战追兵。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942705'
  },
  paladin_protection: {
    ratings: [5, 4, 4, 5, 5, 2, 4, 4],
    summary: '用盾牌和圣光守住脚下的阵地，危险时还能把保护或治疗分给队友。长距离拖动敌群，会打乱自己的防守节奏。',
    figure: '提尔与阿扎达斯', connection: '神器铸造者',
    history: '两位守护者共同制造了防护神器真理守护者，并将盾交给一名揭露洛肯背叛的维库勇士。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942705'
  },
  paladin_retribution: {
    ratings: [5, 4, 4, 4, 4, 3, 3, 4],
    summary: '先攒起圣能，再决定把裁决留给最危险的敌人，还是扫向身边一片。攻势间隙能救人，但花在救人上的那一拍也有代价。',
    figure: '提里奥·弗丁', connection: '神器持有者',
    history: '冰冠堡垒之巅，弗丁用灰烬使者击碎了霜之哀伤。这正是惩戒圣骑士日后接过的那把剑。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942705'
  },
  deathknight_blood: {
    ratings: [4, 5, 5, 4, 5, 1, 5, 5],
    summary: '血线刚滑下去，下一记灵界打击便是反击的机会。保留符文能量、掌握回稳时机，比一见掉血就把资源花光更重要。',
    figure: '库尔迪拉·织亡者', connection: '职业大厅勇士',
    history: '在黑锋骑士团的勇士记录中，库尔迪拉明确以鲜血死亡骑士的身份迎敌。',
    champion: { id: 599, classSpecId: 108 }
  },
  deathknight_frost: {
    ratings: [5, 4, 5, 4, 4, 1, 4, 3],
    summary: '冰霜与符文武器一起发力，最痛快的是把连续的重击打在同一个目标或一团敌人身上。敌人脱离剑锋时，更依赖提前站位。',
    figure: '阿尔萨斯·米奈希尔', connection: '神器渊源',
    history: '冰霜神器的双刃由霜之哀伤的碎片重铸。阿尔萨斯在故事中持有的是那柄符文剑。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19886021'
  },
  deathknight_unholy: {
    ratings: [5, 5, 4, 5, 4, 1, 4, 3],
    summary: '先让疾病缠上敌群，再把亡灵仆从的攻势压上去。目标活得越久，布置越容易兑现；一转眼就倒下的小怪留给你的时间很少。',
    figure: '纳兹戈林', connection: '职业大厅勇士',
    history: '这位昔日的部落将军被重新唤起后，在黑锋骑士团的勇士记录中以邪恶死亡骑士的身份出战。',
    champion: { id: 586, classSpecId: 110 }
  },
  demonhunter_havoc: {
    ratings: [5, 4, 4, 5, 3, 5, 4, 3],
    summary: '双刃和位移让你能迅速贴近敌人、扫过侧翼再转身跟进。机动是主动选择角度的本钱，也要求你看清下一次落脚的位置。',
    figure: '瓦雷迪斯·邪魂', connection: '神器持有者',
    history: '这名伊利达雷旧部后来投向基尔加丹。他的欺诈者的双刃成为浩劫恶魔猎手追索的神器。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19940945'
  },
  demonhunter_vengeance: {
    ratings: [4, 4, 4, 5, 5, 5, 5, 4],
    summary: '跃进敌群，以符咒管住阵地，再靠灵魂残片补回损失。接怪很灵活，但刚落地的一刻就得安排好防护。',
    figure: '凯丽娅·邪魂', connection: '神器持有者',
    history: '在任务《大仇必报》中，伊利达雷要你潜入军团领地，从她手中夺回奥达奇战刃。',
    quest: { id: 41863, title: '大仇必报', objective: '前往破碎海滩，从凯丽娅手里夺回奥达奇战刃，然后返回达拉然。' }
  },
  demonhunter_devourer: {
    ratings: [5, 4, 4, 5, 3, 5, 3, 3],
    summary: '在中距离移动、收割灵魂，用虚空之力把积蓄化为一轮猛攻。你仍然有恶魔猎手的脚步，却要额外留心资源和何时接近目标。',
    figure: '蕾欧娜与阿莱利', connection: '解锁剧情',
    history: '虚空精灵学徒蕾欧娜赴卡雷什接受阿莱利的考验。玩家可在解锁虚空精灵恶魔猎手的任务《追捕继续》中见到两人。',
    quest: { id: 92630, title: '追捕继续', objective: '到卡雷什寻找蕾欧娜和阿莱利。' }
  },
  druid_balance: {
    ratings: [4, 5, 4, 5, 3, 4, 4, 3],
    summary: '给多名敌人留下日月法术，再用积蓄的星界能量集中打击或覆盖一片地方。越早看见下一波敌人，就越能安排好这段节奏。',
    figure: '戈德林', connection: '神器渊源',
    history: '月神镰刀由艾露恩的法杖和戈德林的一颗獠牙制成。它既有月之力，也留着狼神难以驯服的力量。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19950403'
  },
  druid_feral: {
    ratings: [4, 5, 5, 4, 3, 5, 4, 3],
    summary: '以猎豹形态从侧翼贴近，让流血持续生效，再移动到下一处破绽。它奖励耐心维护伤口的玩家，临时换目标要重新铺开。',
    figure: '阿莎曼', connection: '神器渊源',
    history: '这位黑豹荒野之神在上古之战响应塞纳留斯的召唤。她陨落后留下的獠牙成为野性德鲁伊的神器。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19950403'
  },
  druid_guardian: {
    ratings: [4, 5, 4, 5, 5, 4, 3, 4],
    summary: '化熊接住正面的压力，边挨打边攒怒气，为接下来的攻击加固防护。防线扎实，难处在于判断什么时候该把怒气留下。',
    figure: '乌索克', connection: '神器持有者',
    history: '守护者弗蕾亚打造利爪赠给巨熊乌索克。他曾戴着这对利爪作战，守护德鲁伊继承了这段传承。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19950403'
  },
  druid_restoration: {
    ratings: [3, 5, 4, 5, 3, 5, 4, 5],
    summary: '在队伍分开前先把持续治疗挂好，人已走远，照料仍在继续。擅长提前安排多人承伤；突发重伤时，更考验你手里还留了什么。',
    figure: '艾维娜', connection: '神器渊源',
    history: '艾维娜把母亲之树加尼尔赠给凡人德鲁伊。恢复神器取自它的一截枝条，与翡翠梦境的治愈力量相连。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19950403'
  },
  evoker_devastation: {
    ratings: [5, 4, 4, 5, 3, 4, 3, 3],
    summary: '红龙烈焰和蓝龙魔法都讲究距离。站到能让吐息扫过更多敌人的角度，再决定蓄力多久；离目标太远会直接错失出手机会。',
    figure: '阿莱克丝塔萨与玛里苟斯', connection: '龙族传承',
    history: '红龙女王与蓝龙昔日的守护巨龙代表两支龙族。湮灭取用红龙与蓝龙的力量，两位巨龙提供的是这段魔法传承的背景。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/23876527'
  },
  evoker_preservation: {
    ratings: [5, 4, 4, 5, 3, 4, 3, 5],
    summary: '用绿龙的生命之力和青铜龙的时间魔法接住伤害。队友站在合适角度时，一口吐息能照看好几人；分散站位会让选点格外重要。',
    figure: '伊瑟拉与诺兹多姆', connection: '龙族传承',
    history: '一位守望翡翠梦境，一位守护时间。恩护唤魔师的绿龙与青铜龙魔法可以分别追溯到这两支龙族。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/23876527'
  },
  evoker_augmentation: {
    ratings: [5, 4, 4, 4, 3, 4, 4, 3],
    summary: '用黑龙与青铜龙魔法强化队友，把关键施法留给大家准备发力的时刻。玩得顺时能让别人的好机会更好，对队友的节奏也要多留一份心。',
    figure: '安波莎与艾比西安', connection: '专精解锁剧情',
    history: '两人共同设法释放龙希尔沉眠时被抽走的黑龙精华。这段故事正是增辉力量重新觉醒的来由。',
    source: 'https://wow.blizzard.cn/news/24117138/index.html'
  },
  hunter_beastmastery: {
    ratings: [4, 5, 5, 4, 3, 5, 4, 2],
    summary: '你和野兽一起追击，自己换位时，伙伴仍能咬住猎物。适合喜欢边走边打的人；宠物的位置和转火时机也需要你照看。',
    figure: '伊墨瑞尔·影卫', connection: '职业大厅勇士',
    history: '隐秘通途的勇士名册把伊墨瑞尔列为野兽控制猎人。她为这个与野兽并肩的专精提供了明确的游戏内例子。',
    champion: { id: 593, classSpecId: 115 }
  },
  hunter_marksmanship: {
    ratings: [5, 4, 5, 4, 3, 3, 4, 2],
    summary: '选择一条干净的射线，把有分量的箭留给最值得命中的目标。可以在远处掌握先手，连续被迫移动时则要重新安排射击。',
    figure: '奥蕾莉亚·风行者', connection: '神器持有者',
    history: '萨斯多拉是风行者家族世代相传的长弓，曾随游侠队长奥蕾莉亚远征德拉诺。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19932655'
  },
  hunter_survival: {
    ratings: [4, 4, 4, 5, 3, 5, 4, 2],
    summary: '把长兵器和野兽带进近战，再用陷阱或爆炸物改变敌人的去路。喜欢亲自扑上去与伙伴夹击，会比只在远处下令更合拍。',
    figure: '雷克萨', connection: '职业大厅勇士',
    history: '这位与米莎同行的兽王，在《军团再临》的猎人大厅中被明确列为生存猎人。称号与该版本的勇士专精各有来历。',
    champion: { id: 743, classSpecId: 117 }
  },
  mage_arcane: {
    ratings: [5, 3, 5, 4, 3, 4, 4, 1],
    summary: '先积蓄奥术能量，选定时刻集中倾泻。打好一轮的满足感很强，代价是必须兼顾资源和接下来能站定施法的时间。',
    figure: '艾格文', connection: '神器持有者',
    history: '守护者艾格文曾持艾露尼斯与燃烧军团作战。她卸下守护者重任之前，就已将这柄法杖收起。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942703'
  },
  mage_fire: {
    ratings: [5, 4, 4, 5, 3, 4, 3, 1],
    summary: '善于把一次暴击变成下一次迅速出手的机会，再让火势波及周围。它特别奖励连续判断；中途断了目标，就要重新接续攻势。',
    figure: '凯尔萨斯·逐日者', connection: '神器持有者',
    history: '凯尔萨斯重铸了家传的烈焰之击，并用它对抗阿尔萨斯手中的霜之哀伤。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942703'
  },
  mage_frost: {
    ratings: [4, 5, 4, 4, 3, 4, 5, 1],
    summary: '先用寒冰保持安全距离，再趁敌人行动受限时接上打击。控场给了你从容观察的时间，对免疫控制的首领则要换一种思路。',
    figure: '阿洛迪', connection: '神器持有者',
    history: '首任提瑞斯法守护者阿洛迪曾手持黑檀之寒抵御军团。法杖在他身后交由肯瑞托保管。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942703'
  },
  monk_brewmaster: {
    ratings: [4, 5, 4, 5, 5, 5, 4, 3],
    summary: '用醉拳把重击摊开，再选时机净化积下的伤害。你有时间处理来势汹汹的一击，也得留意账上还有多少伤害没还。',
    figure: '陈·风暴烈酒', connection: '职业大厅勇士',
    history: '这位四处游历的熊猫人酿酒大师也会加入武僧大厅；游戏把他的勇士专精明确记为酒仙。',
    champion: { id: 596, classSpecId: 68 }
  },
  monk_mistweaver: {
    ratings: [4, 5, 4, 4, 3, 5, 4, 5],
    summary: '雾气可以提早照看队伍，你也能靠近交锋处把进攻接进治疗节奏。换位很自在，谁即将离开你的照料范围仍要时刻留心。',
    figure: '少昊', connection: '神器持有者',
    history: '末代皇帝少昊曾带着迷雾之杖经历试炼，最终以迷雾护住潘达利亚。后来织雾武僧接过了这根法杖。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19940943'
  },
  monk_windwalker: {
    ratings: [5, 4, 4, 5, 3, 5, 4, 3],
    summary: '拳脚交替，边换位置边衔接不同招式。喜欢用连贯动作应对一群敌人的玩家会很合拍；机械地重复一招容易打乱节奏。',
    figure: '祝踏岚', connection: '职业大厅勇士',
    history: '影踪派掌门祝踏岚在《军团再临》的武僧勇士记录中担任踏风，是可在游戏里查到的专精实例。',
    champion: { id: 603, classSpecId: 70 }
  },
  priest_discipline: {
    ratings: [5, 4, 4, 5, 3, 2, 3, 5],
    summary: '提前给将要受伤的人留下救赎，再用对敌攻势带回治疗量。伤害按预期到来时特别有成就感，等全团掉血才准备则会很吃力。',
    figure: '阿隆索斯·法奥', connection: '职业大厅勇士',
    history: '法奥在牧师大厅中是戒律勇士。作为战斗盟友，他的灼热之光既能治疗玩家，也会伤到周围的敌人。',
    champion: { id: 875, classSpecId: 124 }
  },
  priest_holy: {
    ratings: [5, 4, 5, 5, 2, 2, 3, 5],
    summary: '看清血线后直接作答，单人危急和多人同伤各有对应的治疗。选择清楚、反馈直接，长距离移动时尤其需要给关键法术留位置。',
    figure: '高阶女祭司伊莎娜', connection: '职业大厅勇士',
    history: '作为神圣牧师勇士，伊莎娜能借纳鲁之光治疗盟友。职业大厅记录保留了这项战斗盟友能力。',
    champion: { id: 857, classSpecId: 125 }
  },
  priest_shadow: {
    ratings: [4, 5, 4, 5, 3, 2, 3, 3],
    summary: '让暗影法术在多个目标上持续生效，同时把注意力留给最重要的敌人。长时间交锋能发挥积累的优势，短命目标往往来不及铺开。',
    figure: '娜塔莉·塞林', connection: '职业大厅勇士',
    history: '在牧师职业大厅的勇士名册里，娜塔莉被明确标作暗影牧师，可以作为这条道路的游戏内人物参照。',
    champion: { id: 874, classSpecId: 126 }
  },
  rogue_assassination: {
    ratings: [4, 5, 5, 4, 3, 4, 5, 2],
    summary: '在关键目标身上维持毒药与流血，抓准时机放大已铺好的伤害。面对能活很久的猎物更从容，来回换目标会消耗前期布置。',
    figure: '迦罗娜', connection: '神器持有者',
    history: '古尔丹为迦罗娜打造了一对带毒的匕首。这对后来归入奇袭传承的武器，也与莱恩国王遇刺的历史相连。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942706'
  },
  rogue_outlaw: {
    ratings: [3, 5, 4, 5, 3, 5, 5, 2],
    summary: '在贴身缠斗中把刀剑、手枪和接连出现的机会串起来，周围多出敌人时也能顺势劈斩。节奏紧凑，离开近战位就难以延续。',
    figure: '伊丽扎', connection: '神器持有者',
    history: '这名海盗上将在藏宝海湾附近的沉船中找到一对弯刀，从此在无尽之海声名大噪。那对弯刀就是恐惧之刃。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19942706'
  },
  rogue_subtlety: {
    ratings: [5, 3, 5, 4, 3, 5, 5, 2],
    summary: '借潜行和暗影选好位置，在短暂的优势中集中出手。你能决定何时贴近、何时消失，也要为窗口外的等待保留耐心。',
    figure: '阿卡丽·影血', connection: '神器持有者',
    history: '敏锐神器吞噬者之牙曾在这名刺客手中。玩家在同名任务中追踪她，亲自夺取这对匕首。',
    quest: { id: 41924, title: '吞噬者之牙', objective: '穿过传送门，击败阿卡丽·影血并取回这对匕首。' }
  },
  shaman_elemental: {
    ratings: [4, 5, 4, 5, 3, 3, 5, 3],
    summary: '从远处引动雷霆和熔岩，敌人聚在一起时能把元素攻势传过去。控场工具充足，但跑位前最好先想好下一次施法的位置。',
    figure: '莱与雪怒', connection: '神器传承',
    history: '阿曼苏尔把能驾驭风暴的神器交给守护者莱。莱遗失它后，白虎雪怒保管这件武器，等待合适的继承者。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19941529'
  },
  shaman_enhancement: {
    ratings: [5, 4, 5, 4, 3, 4, 5, 3],
    summary: '双持兵刃贴身作战，把风、火和雷霆接在武器攻击之间。触发出现时很有变化，需要同时盯住敌人的位置和自己手里的机会。',
    figure: '萨尔与奥格瑞姆·毁灭之锤', connection: '神器传承',
    history: '这柄诞生于元素熔岩的战锤先由兽人战士奥格瑞姆持有，后来传到能与元素沟通的萨满萨尔手中。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19941529'
  },
  shaman_restoration: {
    ratings: [5, 4, 4, 5, 3, 3, 5, 5],
    summary: '引来水流，在队友将要停留的地方布置治疗和图腾。大团聚在一起时格外得心应手；分散奔跑的战斗，更考验落点和时机。',
    figure: '海达克西斯公爵', connection: '职业大厅勇士',
    history: '这位水元素公爵在萨满职业大厅中担任恢复勇士。水在这里既能守住一片阵地，也能让同行者恢复气力。',
    champion: { id: 609, classSpecId: 132 }
  },
  warlock_affliction: {
    ratings: [3, 5, 4, 5, 4, 2, 4, 4],
    summary: '让多种持续伤害在目标身上累积，人已转向别处，诅咒仍在起效。敌群活得够久时布局很有回报，瞬间转火则较难。',
    figure: '坎雷萨德·埃伯洛克', connection: '职业大厅勇士',
    history: '在术士的勇士记录中，坎雷萨德以痛苦专精为黑暗收割议会效力。',
    champion: { id: 997, classSpecId: 133 }
  },
  warlock_demonology: {
    ratings: [5, 4, 4, 5, 4, 2, 4, 3],
    summary: '召来不同恶魔，在需要发力之前把这支小队组织起来。打出完整一轮很有指挥感，目标提前倒下或突然转场都会打乱准备。',
    figure: '萨奇尔', connection: '神器渊源',
    history: '早在艾瑞达人倒向萨格拉斯之前，萨奇尔便精于召唤与束缚。恶魔学识术士所持的神器是他的颅骨。',
    source: 'https://worldofwarcraft.blizzard.com/en-us/news/19941528'
  },
  warlock_destruction: {
    ratings: [5, 3, 5, 4, 4, 2, 4, 3],
    summary: '用前几次施法攒下碎片，再把压力集中到混乱之箭上。重击和双目标交锋很有辨识度，读条中被迫搬家则要重新找时机。',
    figure: '裘碧卡·碎影', connection: '职业大厅勇士',
    history: '黑暗收割议会的裘碧卡在游戏勇士记录中被列为毁灭术士，是这条专精可追溯的人物。',
    champion: { id: 619, classSpecId: 135 }
  },
};
