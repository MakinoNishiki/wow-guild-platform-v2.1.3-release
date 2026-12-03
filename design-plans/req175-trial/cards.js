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

const tagOptions = new Map([
  ['earth','土 · 守成'], ['metal','金 · 决断'], ['fire','火 · 进取'], ['wood','木 · 生长'], ['water','水 · 应变'],
  ['aries','白羊座 · 先行'], ['libra','天秤座 · 权衡'], ['capricorn','摩羯座 · 坚守'],
  ...['ISTJ','ISFJ','INFJ','INTJ','ISTP','ISFP','INFP','INTP','ESTP','ESFP','ENFP','ENTP','ESTJ','ESFJ','ENFJ','ENTJ']
    .map(key => [key, '自选 MBTI · ' + key])
]);
function iconUrl(ending) {
  return '../../' + IconMap.specIcon(ending.job, ending.spec);
}
function cardPanel(ending, tag) {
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
  subtitle.textContent = ending.title + (tagOptions.has(tag) ? '　／　' + tagOptions.get(tag) : '');
  text.append(story, name, subtitle);
  panel.append(icon, text);
  return panel;
}
function shareLink(ending, tag) {
  const origin = document.querySelector('meta[name="trial-share-origin"]').content || location.origin;
  if (!/^https?:\/\//.test(origin)) return '';
  const url = new URL(location.pathname, origin);
  if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return '';
  const params = new URLSearchParams({s: ending.id});
  if (tagOptions.has(tag)) params.set('t', tag);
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
async function cardImage(ending, tag, url) {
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
  function line(value, size, x, y, color, bold = false) {
    ctx.fillStyle = color;
    ctx.font = (bold ? 'bold ' : '') + size + 'px "Microsoft YaHei",sans-serif';
    ctx.fillText(value, x, y);
  }
  line('魔兽管家　／　职业手记', 23, 56, 78, '#e7c784');
  ctx.drawImage(icon, 58, 134, 84, 84);
  ctx.strokeStyle = IconMap.classColor(ending.job);
  ctx.strokeRect(57, 133, 86, 86);
  line(ending.job + ' · ' + ending.spec, 64, 55, 315, '#fff2d6', true);
  line(ending.title, 34, 58, 382, '#fff2d6');
  if (tagOptions.has(tag)) line(tagOptions.get(tag), 23, 58, 439, '#f4dfb5');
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
