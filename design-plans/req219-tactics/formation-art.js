/* Local retail journal portraits and WoW Butler's eight raid-marker glyphs. */
window.FormationArt = (() => {
  const units = {
    boss:       ['乌拉特克',     'boss',          '#df987c'],
    tail:       ['血腥响尾',     'tail',          '#df987c'],
    egg:        ['疫鳞子嗣',     'egg',           '#c7da79'],
    wretch:     ['疫鳞畸体',     'wretch',        '#c193bf'],
    hatchling:  ['疫鳞幼体',     'hatchling',     '#ddb687'],
    viper:      ['疫鳞蝰蛇',     'viper',         '#d9806f'],
    heart:      ['烈毒之心',     'heart',         '#c7da79'],
    guard:      ['厄鳞守卫',     'guard',         '#ba9cd5'],
    centralEgg: ['疫鳞卵簇',     'clutch',        '#c7da79'],
    doomEgg:    ['厄鳞之卵',     'doom-egg',      '#e2ba70'],
    weakened:   ['虚弱的厄鳞',   'ravenous',      '#a7c6b4'],
    ravenous:   ['贪婪的厄鳞',   'ravenous',      '#e29b77'],
    cauldron:   ['厄鳞大锅',     'cauldron',      '#90b6ab'],
    slithering: ['滑行的卵簇',   'slithering',    '#c7da79'],
    screamer:   ['疫鳞尖啸者',   'screamer',      '#a8a4da'],
  };
  const signs = {
    star:     ['星星', '#efca43'], circle: ['大饼', '#f39b41'],
    diamond:  ['菱形', '#e295dc'], triangle: ['三角', '#6ad579'],
    moon:     ['月亮', '#b7d9ff'], square: ['方块', '#5fa4ee'],
    cross:    ['叉子', '#ef776d'], skull: ['骷髅', '#eee6d3'],
  };
  const root = 'art/formation/';
  return Object.freeze({
    enemies: Object.freeze(Object.keys(units)),
    markers: Object.freeze(Object.keys(signs)),
    href(kind) {
      if (Object.hasOwn(units,kind)) return root + units[kind][1] + '.jpg';
      if (Object.hasOwn(signs,kind)) return root + 'marker-' + kind + '.svg';
      return '';
    },
    label(kind) { return units[kind]?.[0] || signs[kind]?.[0] || ''; },
    color(kind) { return units[kind]?.[2] || signs[kind]?.[1] || '#dfc692'; },
  });
})();
