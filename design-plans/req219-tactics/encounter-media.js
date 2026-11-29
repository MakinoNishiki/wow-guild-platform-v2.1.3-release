(function () {
  'use strict';

  // Timecodes refer to the author's full video. Play through the platform rather than rehosting footage.
  const mythic = { bv: 'BV1TobW6WEEe', author: '行而Fans', edition: '史诗实战解说' };
  const guide = { bv: 'BV1RM816bETf', author: '一可的魔兽教室', edition: '测试服实拍 · 通用动作对照' };
  function clip(source, stage, start, end, title, watch) {
    return { source, stage, start, end, title, watch };
  }
  const coils = clip(mythic, 'p1', 135, 159, '两次落点与分组', '看红圈圈出的两次分摊位置，以及每组进入哪个圈。');
  const interlude = clip(mythic, 'interlude', 514, 551, '转阶段连续分摊', '看队伍怎样从一个落点移动到下一个，再轮换进圈。');
  const purge = clip(mythic, 'p3', 591, 624, '分摊后散开出浪', '每名接毒者脚下出现小圈。看小圈消失后毒浪从哪里射出。');
  const clips = {
    1287265: [coils, interlude],
    1300685: [coils, interlude],
    1296301: [clip(guide, 'p1', 164, 177, '离开蛇尾的打击范围', '观察尾部读条、近战后撤和全团受击时机。')],
    1298367: [
      clip(guide, 'p1', 111, 128, '坦克承伤与击退', '看坦克位置和连续受击，当前版本的施法时长请对照手册。'),
      clip(guide, 'p3', 417, 423, '小平台上的坦克位置', '看当前坦克留在首领攻击范围内的位置。'),
    ],
    1295905: [clip(mythic, 'p3', 585, 607, '点名进圈与接毒', '先认出点名红圈，再看分摊结束后每位接毒者脚下的小圈。')],
    1306086: [purge],
    1292403: [
      clip(mythic, 'p1', 305, 327, '携卵穿过浪潮空隙', '注意卵的位置、毒浪的缺口，以及搬卵玩家的移动方向。'),
      { ...clip(guide, 'p1', 178, 195, '毒浪碰卵会怎样', '作者结合实拍与路线图讲解携卵碰浪后孵出蝰蛇的后果。'),
        key: 'wave-touches-egg', fact: '碰到卵' },
      clip(guide, 'p1', 54, 70, '辨认卵与孵化出的蝰蛇', '镜头依次展示玩家携卵、孵化后果说明与疫鳞蝰蛇的外观。'),
      purge,
    ],
    1290779: [clip(guide, 'p2', 267, 276, '厄鳞守卫施放恶意', '看过道中的守卫和可打断提示，打断时间以当前手册为准。')],
    1310764: [
      clip(guide, 'p3', 504, 514, '险恶回音读条近景', '找到尖啸者姓名板下的 Vicious Echoes 读条。'),
      clip(guide, 'p3', 493, 504, '尖啸者孵化与外观', '从平台边向毒池看，注意新出现的尖啸者及其姓名板。'),
    ],
    1301510: [clip(guide, 'p3', 482, 493, '摧毁平台与转场', '看玩家离开即将碎裂的平台，以及队伍在相邻平台重新集合的位置。')],
    1302505: [clip(guide, 'p1', 98, 112, '辨认本体与尾部', '画面标出头、尾的位置，作者说明两处目标共享血量。')],
  };
  const creatures = {
    1292403: { stage: 'p1', title: '疫鳞蝰蛇', file: 'viper', display: 142993, filmStart: 54,
      alt: '疫鳞蝰蛇有金黄色头颈和蓝绿色冠羽。',
      note: '第一阶段，卵接触毒液孵化后的危险形态。留意毒浪的路径，保护卵。' },
    1290779: { stage: 'p2', title: '厄鳞守卫', file: 'warden', display: 143901, filmStart: 267,
      alt: '厄鳞守卫直立，头部有紫色冠羽，双肩为尖角护甲。',
      note: '第二阶段过道中的施法者。以姓名板确认守卫，看到「恶意」时打断。' },
    1310764: { stage: 'p3', title: '疫鳞尖啸者', file: 'shrieker', display: 147462, filmStart: 493,
      alt: '疫鳞尖啸者是蓝紫色的长蛇，两侧伸出尖刺。',
      note: '第三阶段，随着平台崩解从卵中出现。转火尖啸者，轮流打断「险恶回音」。' },
  };
  const alternateFilms = {
    1295905: ['毒蛇之咬 · 进圈', 'serpentsBite.mp4'],
    1310764: ['尖啸者 · 孵化与转火', 'acidicExplosion.mp4'],
  };
  const stageNames = { p1: '第一阶段', p2: '第二阶段', interlude: '转阶段', p3: '第三阶段' };
  function forStage(entry, phase) {
    return !phase || phase === 'all' || entry.stage === phase;
  }
  function filmOptions(id, phase) {
    return (clips[id] || []).filter((entry) => forStage(entry, phase));
  }
  function available(id, phase) {
    const creature = creatures[id];
    return { film: filmOptions(id, phase).length > 0, mob: Boolean(creature && forStage(creature, phase)) };
  }
  function factClip(id, phase, label) {
    return filmOptions(id, phase).find((entry) => entry.fact === label)?.key || null;
  }
  function clock(seconds) {
    return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  }
  function link(url, label) {
    return '<a href="' + url + '" target="_blank" rel="noopener">' + label + ' ↗</a>';
  }
  const fullFight = 'https://www.bilibili.com/video/BV18Xei6GENN/';
  let active = null;
  function clearPlayer(node) {
    const video = node.querySelector('video');
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    node.replaceChildren();
  }
  function dispose() {
    if (!active) return;
    const dialog = active.querySelector('dialog[open]');
    if (dialog) dialog.close();
    clearPlayer(active);
    active = null;
  }
  function mountFilm(root, id, options, clipKey) {
    root.innerHTML = '<div class="em-toolbar"><label class="em-chapters">观看章节 <select></select></label>' +
      '<a class="em-original" target="_blank" rel="noopener">在 B 站看原片 / 选清晰度 ↗</a></div>' +
      '<div class="footage em-screen"></div><h3 class="em-film-title"></h3><p class="em-watch"></p>' +
      '<div class="film-links em-links"></div>';
    const select = root.querySelector('select');
    for (const [index, entry] of options.entries()) {
      select.add(new Option(stageNames[entry.stage] + ' · ' + entry.title + ' · ' + clock(entry.start), String(index)));
      if (clipKey && entry.key === clipKey) select.value = String(index);
    }
    const alternate = alternateFilms[id];
    if (alternate) select.add(new Option('备用 · Mythic Trap · ' + alternate[0], 'alternate'));
    const screen = root.querySelector('.em-screen');
    const title = root.querySelector('.em-film-title');
    const watch = root.querySelector('.em-watch');
    const links = root.querySelector('.em-links');
    const original = root.querySelector('.em-original');
    function show() {
      clearPlayer(screen);
      if (select.value === 'alternate') {
        original.hidden = true;
        const video = document.createElement('video');
        video.controls = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.src = 'https://assets2.mythictrap.com/videos/venomous-abyss/ulatek/' + alternate[1];
        video.setAttribute('aria-label', alternate[0]);
        video.addEventListener('error', () => {
          if (screen.contains(video)) watch.textContent = '备用片段加载失败，可切回中文章节或打开作者原页。';
        });
        screen.append(video);
        title.textContent = alternate[0];
        watch.textContent = 'Mythic Trap · 海外备选片段';
        links.innerHTML = link('https://www.mythictrap.com/en/venomous-abyss/ulatek', '打开作者原页');
        return;
      }
      const entry = options[Number(select.value)];
      const params = new URLSearchParams({ bvid: entry.source.bv, t: entry.start, autoplay: 0, danmaku: 0 });
      const iframe = document.createElement('iframe');
      iframe.title = entry.title + ' · B 站';
      iframe.allowFullscreen = true;
      iframe.allow = 'fullscreen; encrypted-media; picture-in-picture';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.src = 'https://player.bilibili.com/player.html?' + params;
      screen.append(iframe);
      title.textContent = entry.title;
      watch.textContent = entry.watch;
      const url = 'https://www.bilibili.com/video/' + entry.source.bv + '/?t=' + entry.start;
      original.hidden = false;
      original.href = url;
      links.innerHTML = '<span>' + entry.source.author + ' · ' + entry.source.edition + ' · 原片 1080p · 建议看 ' +
        clock(entry.start) + '–' + clock(entry.end) + '</span>' + link(fullFight, '另看史诗全程 · 恩护视角');
    }
    select.addEventListener('change', show);
    show();
  }
  function mountCreature(root, entry, id, phase) {
    const url = 'https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-' + entry.display + '.jpg';
    const image = '<img src="art/' + entry.file + '.jpg" width="600" height="600" alt="' + entry.alt + '">';
    root.innerHTML = '<figure class="em-creature"><button type="button" class="em-zoom" aria-haspopup="dialog" aria-label="放大' +
      entry.title + '模型原图">' + image + '<span>⤢ 放大原图</span></button><figcaption><small>' +
      stageNames[entry.stage] + ' · 关联生物</small><h3>' + entry.title + '</h3><p>' + entry.note +
      '</p><div class="em-creature-links"><button type="button" id="creature-film">看游戏内实拍</button>' +
      link(url, '暴雪原图') + '</div></figcaption></figure><dialog class="em-lightbox" aria-labelledby="em-model-title">' +
      '<div><strong id="em-model-title">' + entry.title + '</strong><button type="button" autofocus>关闭</button></div>' +
      image + '</dialog>';
    const dialog = root.querySelector('dialog');
    const trigger = root.querySelector('.em-zoom');
    trigger.onclick = () => dialog.showModal();
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    root.querySelector('#creature-film').onclick = () => {
      document.querySelector('#guide-mode [data-mode="film"]').click();
      const select = root.querySelector('.em-chapters select');
      const index = filmOptions(id, phase).findIndex((clip) => clip.start === entry.filmStart);
      if (select && index > 0) {
        select.value = String(index);
        select.dispatchEvent(new Event('change'));
      }
    };
    window.WBGlossary?.decorate(root.querySelector('figcaption p'));
  }
  function mount(root, id, mode, phase, clipKey) {
    dispose();
    active = root;
    root.replaceChildren();
    if (mode === 'mob' && available(id, phase).mob) mountCreature(root, creatures[id], id, phase);
    if (mode === 'film') {
      const options = filmOptions(id, phase);
      if (options.length) mountFilm(root, id, options, clipKey);
    }
  }
  window.TacticsMedia = { available, factClip, mount, dispose };
})();
