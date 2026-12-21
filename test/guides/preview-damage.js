// Loaded only on the local Heroic Leap comparison, never by library/terms.
(() => {
  if (!window.WBGuidePreview || !window.WBGlossary) return;
  document.body.dataset.wtDamage='physical';
  const bar = document.querySelector('#wbg-preview > div');
  const toggle = document.createElement('button');
  const host = document.createElement('span');
  const pairs = [];
  const walker = document.createTreeWalker(document.querySelector('article'), NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) if (walker.currentNode.data.includes('物理伤害')) texts.push(walker.currentNode);
  for (const t of texts) {
    const [before, after] = t.data.split('物理伤害');
    host.textContent = '物理伤害';
    WBGlossary.decorate(host);
    const rich = host.firstElementChild;
    if (!rich) continue;
    const plain = document.createTextNode('物理伤害');
    rich.style.whiteSpace = 'nowrap';
    rich.style.color = '#f0c99d';
    rich.style.marginInline = '4px';
    const icon = rich.querySelector('img');
    if (icon) {
      icon.style.marginInlineEnd = '5px';
      icon.style.width = icon.style.height = '1.18em';
      icon.style.verticalAlign = '-0.23em';
    }
    t.replaceWith(before,rich,after);
    pairs.push([plain,rich]);
  }
  let enabled = true;
  const update = () => {
    toggle.setAttribute('aria-pressed',String(enabled));
    toggle.textContent = enabled ? '隐藏伤害图标' : '显示伤害图标';
  };
  toggle.onclick = () => {
    WBGlossary.hide();
    for (const [plain,rich] of pairs) enabled ? rich.replaceWith(plain) : plain.replaceWith(rich);
    enabled = !enabled;
    update();
  };
  update();
  bar.querySelector('span').after(toggle);
})();
