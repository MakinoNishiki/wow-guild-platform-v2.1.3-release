'use strict';

function createChapterTurn() {
  const styles = {leaf:'羊皮纸翻页', mist:'水晶雾镜', ink:'墨迹显影'};
  const params = new URLSearchParams(location.search);
  let style = Object.hasOwn(styles,params.get('motion')) ? params.get('motion') : 'leaf';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let overlay, cleanupTimer, replayTimer;

  function cancel() {
    clearTimeout(cleanupTimer);
    clearTimeout(replayTimer);
    overlay?.remove();
    overlay = null;
  }
  reduced.addEventListener('change', cancel);

  // A lightweight print of the outgoing spread. The live questions retain focus and handlers.
  function capture(scene, paper, camera, reverse) {
    cancel();
    if (reduced.matches) return null;
    const veil = el('div','','turn-veil turn-' + style + (reverse ? ' reverse' : ''));
    veil.setAttribute('aria-hidden','true');
    veil.inert = true;
    const sheet = el('div','','turn-sheet');
    const art = el('aside','','turn-art');
    sheet.style.height = scene.parentElement.clientHeight + 'px';
    sheet.style.setProperty('--old-art-height',scene.offsetHeight + 'px');
    art.append(camera.snapshot(),scene.querySelector('.plate').cloneNode(true));
    sheet.append(art);
    const copy = el('article','','turn-copy');
    for (const child of paper.children) copy.append(child.cloneNode(true));
    for (const node of copy.querySelectorAll('[id]')) node.removeAttribute('id');
    for (const button of copy.querySelectorAll('button')) {
      const label = el('span',button.textContent,button.className);
      label.classList.add('printed-action');
      button.replaceWith(label);
    }
    sheet.append(copy);
    veil.append(sheet,el('div','','turn-light'));
    return () => {
      if (reduced.matches) return;
      scene.parentElement.append(veil);
      overlay = veil;
      const finish = () => { if (overlay === veil) cancel(); };
      sheet.addEventListener('animationend',finish,{once:true});
      cleanupTimer = setTimeout(finish,1100);
    };
  }

  function review(demo) {
    const sample = new URL(location.href);
    sample.hash = '';
    sample.searchParams.set('sample','1');
    if (params.get('sample') !== '1') {
      const entry = el('a','转场小样','motion-entry');
      entry.href = sample.href;
      document.querySelector('.controls').prepend(entry);
      return;
    }
    const bar = el('nav','','motion-samples');
    bar.setAttribute('aria-label','转场小样');
    const heading = el('div','','sample-heading');
    heading.append(el('strong','试映手记'),el('span','湿药箱 → 雾中哨声'));
    const buttons = el('div','','sample-buttons');
    const full = el('a','从序幕试玩','motion-entry');
    const replay = btn('重播',() => play(style));
    function mark() {
      for (const b of buttons.children) b.setAttribute('aria-pressed',String(b.dataset.style === style));
      const url = new URL(location.href);
      url.hash = '';
      url.searchParams.set('motion',style);
      history.replaceState(null,'',url);
      url.searchParams.delete('sample');
      full.href = url.href;
    }
    function play(nextStyle) {
      cancel();
      style = nextStyle;
      mark();
      demo.reset();
      const choice = document.querySelector('#paper .answers button:nth-child(2)');
      replayTimer = setTimeout(() => {
        if (choice?.isConnected) demo.choose();
      },480);
    }
    for (const [key,name] of Object.entries(styles)) {
      const button = btn(name,() => play(key));
      button.dataset.style = key;
      buttons.append(button);
    }
    bar.append(heading,buttons,replay,full);
    document.querySelector('main').before(bar);
    mark();
    demo.reset();
  }
  return {capture,cancel,review};
}
