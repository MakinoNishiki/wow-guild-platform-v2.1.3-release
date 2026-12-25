// REQ-244 · 蓝帖与攻略独立阅读页共享。仅接收已核准公开的字段，不从正文或当前登录态取数。
// 同源二维码沿用 REQ-175 的 qrcode-generator 1.4.4（js/vendor/qrcode-LICENSE.txt）。
(() => {
  'use strict';

  const icons = {
    copy: 'M8 8h12v13H8zM15 5V3H4v12h1',
    link: 'M10 13a4.5 4.5 0 0 0 6.7.4l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.5 1.5M14 11a4.5 4.5 0 0 0-6.7-.4l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.5-1.5',
    poster: 'M4 2h16v20H4zM4 17l5-5 3 3 4-6 4 6M9.5 7.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
    download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    back: 'M14 5l-7 7 7 7', close: 'M6 6l12 12M6 18 18 6'
  };
  const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  const combine = (...parts) => parts.filter(Boolean).join(' · ');

  function articleUrl(kind, raw) {
    const url = new URL(raw);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password ||
        (url.origin !== location.origin && url.origin !== 'https://wow.ddctl.com') ||
        url.hash || (url.search && url.search !== '?from=share')) return '';
    const blue = /\/blue-news\/post\/[a-f0-9]{32}\/$/i;
    const guide = /\/guides\/post\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/$/i;
    return (kind === 'blue' ? blue : guide).test(url.pathname) ? url.href : '';
  }

  function assetUrl(raw, pattern) {
    if (!raw) return '';
    try {
      const url = new URL(raw, location.origin);
      if (url.origin === location.origin && !url.username && !url.password && pattern.test(url.pathname)) {
        return url.origin + url.pathname;
      }
    } catch { /* 缺图时仍可复制、扫码和导出 */ }
    return '';
  }

  async function loadImage(url) {
    if (!url) return null;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = url;
    let timer;
    try {
      return await Promise.race([
        img.decode().then(() => img),
        new Promise(resolve => { timer = setTimeout(() => resolve(null), 3500); })
      ]);
    } catch { return null; }
    finally { clearTimeout(timer); }
  }

  // 四周各留四个模块，像素始终为整数。弹窗与海报复用同一矩阵。
  function drawCode(canvas, qr, cell) {
    const n = qr.getModuleCount();
    canvas.width = canvas.height = (n + 8) * cell;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0d1117';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) ctx.fillRect((c + 4) * cell, (r + 4) * cell, cell, cell);
      }
    }
    return canvas;
  }

  const fonts = '"Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
  // 限定字号下限，超长标题只在海报中截短。避免中文结束标点出现在行首。
  function fit(ctx, text, width, rows, weight, start, min) {
    const letters = Array.from(text);
    const breaks = new Set();
    if (Intl.Segmenter) {
      let n = 0;
      for (const { segment } of new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)) {
        n += Array.from(segment).length;
        breaks.add(n);
      }
    }
    for (let size = start; size >= min; size -= 2) {
      ctx.font = weight + ' ' + size + 'px ' + fonts;
      const fits = str => ctx.measureText(str).width <= width;
      const lines = [];
      let i = 0;
      while (i < letters.length && lines.length < rows) {
        const from = i;
        let line = letters[i++];
        while (i < letters.length && fits(line + letters[i])) line += letters[i++];
        if (i < letters.length && i - from > 1) {
          for (let j = i; j > from; j--) {
            if ((breaks.size && !breaks.has(j)) || /^[，。、？！：；）】》」”]/u.test(letters[j]) ||
                /[（【《「“]/u.test(letters[j - 1])) continue;
            i = j;
            break;
          }
          line = letters.slice(from, i).join('');
        }
        if (i < letters.length && lines.length + 1 === rows && size === min) {
          while (line && !fits(line + '…')) line = letters.slice(from, --i).join('');
          line += '…';
        }
        lines.push(line.trim());
      }
      if (i === letters.length || size === min) return { lines, size };
    }
  }

  async function makePoster(item, qr) {
    const [art, logo] = await Promise.all([loadImage(item.art), loadImage(item.image)]);
    const W = 1080, H = 1350, left = 76, width = W - 2 * left;
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const ctx = canvas.getContext('2d');
    const ink = item.blue ? '#0c1929' : '#101d20';
    const gold = '#f3c35d', white = '#f3f7fc', muted = '#b5c5d9';
    function type(text, x, y, size, weight, color, max = width) {
      ctx.font = weight + ' ' + size + 'px ' + fonts;
      ctx.fillStyle = color;
      ctx.fillText(text, x, y, max);
    }
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, W, H);
    if (art) {
      const scale = Math.max(W / art.naturalWidth, 625 / art.naturalHeight);
      ctx.drawImage(art, W - art.naturalWidth * scale, 0, art.naturalWidth * scale, art.naturalHeight * scale);
    } else {
      const glow = ctx.createRadialGradient(828, 210, 0, 828, 210, 620);
      glow.addColorStop(0, item.blue ? '#325d89' : '#30645b');
      glow.addColorStop(1, ink);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, 625);
      if (logo) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = .22;
        ctx.drawImage(logo, 600, 50, 410, 410);
        ctx.restore();
      }
    }
    const veil = ctx.createLinearGradient(0, 0, 0, H);
    veil.addColorStop(0, 'rgba(6,12,21,.36)');
    veil.addColorStop(.2, 'rgba(6,12,21,.08)');
    veil.addColorStop(.42, ink);
    veil.addColorStop(1, '#080f19');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(220,183,110,.6)';
    ctx.strokeRect(25, 25, W - 50, H - 50);
    ctx.fillStyle = '#c8a562';
    for (const x of [25, W - 25]) for (const y of [25, H - 25]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }
    if (logo) {
      ctx.drawImage(logo, left, 72, 108, 108);
      ctx.strokeRect(left, 72, 108, 108);
    }
    type('魔兽管家', logo ? 210 : left, 123, 52, 700, gold);
    type('WoW Butler', logo ? 212 : left, 167, 30, 500, muted);
    ctx.fillStyle = gold;
    ctx.fillRect(left, 391, 7, 37);
    type(item.label, left + 25, 425, 42, 700, gold, width - 25);
    const title = fit(ctx, item.title, width, 3, 700, 84, 52);
    const summary = fit(ctx, item.description, width, 2, 400, 44, 36);
    const step = Math.round(title.size * 1.23);
    const y = 540 + (3 - title.lines.length) * 19 + (summary.lines.length ? 0 : 50);
    title.lines.forEach((line, i) => type(line, left - (line.startsWith('《') ? title.size * .42 : 0),
      y + i * step, title.size, 700, white));
    const sy = y + step * (title.lines.length - 1) + 98;
    summary.lines.forEach((line, i) => type(line, left, sy + i * 64, summary.size, 400, muted));
    ctx.fillStyle = '#384658';
    ctx.fillRect(left, 985, width, 2);
    ctx.fillStyle = gold;
    ctx.fillRect(left, 985, 109, 2);
    // 长署名须保留转载声明。攻略原作者上限 60 字，最多给四行。
    const by = fit(ctx, item.author, 607, 4, 600, 38, 26);
    const bySize = Math.min(by.size, Math.floor(104 / Math.max(1, by.lines.length)));
    const byStart = by.lines.length === 1 ? 1084 : 1010 + bySize;
    by.lines.forEach((line, i) => type(line, left, byStart + i * (bySize + 4), bySize, 600, '#fff4d5', 607));
    type(item.date, left, by.lines.length > 2 ? 1170 : 1141, 32, 500, muted, 607);
    type(item.blue ? '扫码查看蓝帖全文' : '扫码查看攻略全文', left, 1230, 45, 700, white);
    type(new URL(item.url).host, left, 1285, 35, 500, muted, 607);
    const code = drawCode(document.createElement('canvas'), qr, Math.floor(288 / (qr.getModuleCount() + 8)));
    ctx.drawImage(code, W - left - code.width, 1152 - Math.floor(code.height / 2));
    // 固定尺寸，主动预览时只编码一次。避免 Chrome toBlob 在后台或繁忙时长等空闲调度。
    return canvas.toDataURL('image/png');
  }

  let active;
  function open(data) {
    if (active?.open) {
      active.close();
      active.remove();
    }
    const track = action => {
      try { data.track?.(action)?.catch?.(() => {}); } catch { /* 统计不影响分享 */ }
    };
    const dialog = document.createElement('dialog');
    dialog.className = 'wb-article-share';
    dialog.setAttribute('aria-labelledby', 'wb-share-title');
    dialog.setAttribute('data-wb-skip', '');
    // 两个独立阅读页均未装载主应用的 modalStack。只读对话框由浏览器管理层级、焦点与 Esc。
    function append(parent, tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text) el.textContent = text;
      parent.append(el);
      return el;
    }
    function button(parent, action, title, handler, primary = false) {
      const el = append(parent, 'button', primary ? 'btn btn-primary' : 'btn btn-secondary');
      el.type = 'button';
      el.dataset.shareAction = action;
      el.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' + icons[action] + '"/></svg>';
      if (action === 'close') el.setAttribute('aria-label', title);
      else el.append(title);
      el.addEventListener('click', handler);
      return el;
    }

    const header = append(dialog, 'div', 'wb-share-header');
    const heading = append(header, 'h2', '', '分享给队友');
    heading.id = 'wb-share-title';
    const close = () => dialog.close();
    button(header, 'close', '关闭分享', close);
    const content = append(dialog, 'div', 'wb-share-main');
    const preview = append(dialog, 'div', 'wb-share-preview');
    preview.hidden = true;
    const status = append(dialog, 'p', 'wb-share-status');
    status.setAttribute('role', 'status');
    function note(text, state = '') {
      status.dataset.state = state;
      status.textContent = text;
    }
    const item = {
      blue: data.kind === 'blue', title: clean(data.title), description: clean(data.description),
      label: clean(data.label) || (data.kind === 'blue' ? '官方蓝帖' : '职业攻略'),
      author: clean(data.author), date: clean(data.date),
      image: assetUrl(data.image, /\/assets\/brand\/logo_B_(?:64|256)\.png$/) || '/assets/brand/logo_B_256.png',
      art: assetUrl(data.art, /\/guides\/art\/\d{1,6}\.webp$/)
    };
    // The PTR marker remains in the headline for readers that ignore the channel label.
    if (item.blue && item.label.startsWith('PTR 测试中')) {
      item.title = item.title.replace(/^PTR\s*测试中[：:]\s*(?=\S)/i, '');
    }
    try { item.url = articleUrl(data.kind, data.url); } catch { item.url = ''; }

    let pressedOutside = false;
    function outside(event) {
      if (event.target !== dialog) return false;
      const rect = dialog.getBoundingClientRect();
      return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    }
    // 拖动选择文字时可能在遮罩上松开，只有按下和松开都在窗外才关闭。
    dialog.addEventListener('pointerdown', event => { pressedOutside = outside(event); });
    dialog.addEventListener('click', event => { if (pressedOutside && outside(event)) close(); });
    const navigation = ['hashchange', 'popstate', 'pagehide'];
    navigation.forEach(key => window.addEventListener(key, close));
    dialog.addEventListener('close', () => {
      navigation.forEach(key => window.removeEventListener(key, close));
      dialog.remove();
      if (active === dialog) active = null;
    }, { once: true });

    function show() {
      document.body.append(dialog);
      dialog.showModal();
      active = dialog;
    }
    if (!item.url || !item.title || !['blue', 'guide'].includes(data.kind)) {
      note('这篇文章暂时无法分享，请刷新后重试。', 'error');
      show();
      track('error');
      return false;
    }

    const card = append(content, 'div', 'wb-share-card');
    const info = append(card, 'div', 'wb-share-info');
    const label = append(info, 'div', 'wb-share-label');
    const logo = append(label, 'img');
    logo.alt = '';
    logo.referrerPolicy = 'no-referrer';
    logo.onerror = () => logo.remove();
    logo.src = item.image;
    label.append(item.label);
    append(info, 'strong', '', item.title);
    const credit = combine(item.author || '魔兽管家', item.date);
    append(info, 'p', '', credit);
    let qr;
    try {
      qr = window.qrcode(0, 'M');
      qr.addData(item.url, 'Byte');
      qr.make();
      const canvas = drawCode(document.createElement('canvas'), qr, 3);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', '文章二维码');
      const scan = append(card, 'div', 'wb-share-scan');
      scan.append(canvas, '扫码阅读');
    } catch { qr = null; }

    const actions = append(content, 'div', 'wb-share-actions');
    const copyTitle = button(actions, 'copy', '复制标题和链接', () => copy(false), true);
    copyTitle.autofocus = true;
    const link = button(actions, 'link', '仅复制链接', () => copy(true));
    const poster = button(actions, 'poster', '预览海报', showPoster);
    const manual = append(content, 'textarea', 'wb-share-manual');
    manual.readOnly = true;
    manual.hidden = true;
    manual.rows = 5;
    manual.setAttribute('aria-label', '手动复制分享内容');
    const posterImg = append(preview, 'img');
    posterImg.alt = '魔兽管家分享海报 · ' + item.title;
    const options = append(preview, 'div', 'wb-share-actions');
    button(options, 'back', '返回', () => {
      preview.hidden = true;
      content.hidden = false;
      heading.textContent = '分享给队友';
      note('');
      poster.focus();
    });
    const save = button(options, 'download', '保存海报', download, true);

    function busy(pending) {
      copyTitle.disabled = link.disabled = pending;
      poster.disabled = pending || !qr;
      actions.setAttribute('aria-busy', String(pending));
    }

    async function copy(linkOnly) {
      const value = linkOnly ? item.url : ['【' + item.label + '】', item.title, credit, item.url].join('\n');
      manual.hidden = true;
      busy(true);
      note('正在复制…');
      try {
        await navigator.clipboard.writeText(value);
        if (!dialog.open) return;
        if (linkOnly) track('link');
        else track('copy');
        note(linkOnly ? '链接已复制' : '标题和链接已复制', 'success');
      } catch {
        if (!dialog.open) return;
        manual.hidden = false;
        manual.value = value;
        manual.focus();
        manual.select();
        note('无法自动复制。请按 Ctrl+C、⌘C 或长按选中文字复制。', 'manual');
        track('fallback');
      } finally {
        busy(false);
        if (!qr && dialog.open) status.append(' 二维码和海报暂不可用。');
        if (dialog.open && manual.hidden) (linkOnly ? link : copyTitle).focus();
      }
    }

    async function showPoster() {
      manual.hidden = true;
      busy(true);
      note('正在生成海报…');
      try {
        if (!posterImg.hasAttribute('src')) {
          const png = await makePoster(item, qr);
          if (!dialog.open) return;
          posterImg.src = png;
          await posterImg.decode();
        }
        if (!dialog.open) return;
        heading.textContent = '分享海报';
        content.hidden = true;
        preview.hidden = false;
        note('PNG · 1080 × 1350 像素');
        save.focus();
        track('poster');
      } catch {
        if (!dialog.open) return;
        posterImg.removeAttribute('src');
        note('海报暂时无法生成，请重试或复制链接。', 'error');
        track('error');
      } finally {
        busy(false);
        if (dialog.open && !content.hidden) poster.focus();
      }
    }

    function download() {
      try {
        const anchor = document.createElement('a');
        if (!posterImg.naturalWidth || !('download' in anchor)) throw new Error('无法下载');
        anchor.href = posterImg.src;
        anchor.download = '魔兽管家-' + (item.blue ? '官方蓝帖' : '职业攻略') + '.png';
        anchor.click();
        note('已发起下载。也可右键或长按海报保存。', 'success');
        track('download');
      } catch {
        note('无法发起下载，请右键或长按海报保存。', 'error');
        track('error');
      }
    }

    busy(false);
    show();
    track('open');
    if (!qr) {
      note('二维码和海报暂不可用，仍可复制链接。', 'error');
      track('error');
    }
    return true;
  }

  window.WBArticleShare = Object.freeze({ open });
})();
