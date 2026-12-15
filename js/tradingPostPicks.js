// Shared by the homepage and the trading post preview. Never mutate the monthly list.
(() => {
  'use strict';
  function select(items, {partial, hasArtwork, clips, hasModel, canTry}) {
    const choices = items.filter(i => i.status !== '待核' && (i.image || (!partial(i) && hasArtwork(i))));
    // A first release, the featured frost dagger (or another animated look), and a returning mount.
    const featured = [...new Set([
      choices.find(i => i.status === '首售'),
      choices.find(i => i.id === 248733) || choices.find(i => clips.has(i.id)),
      choices.find(i => i.type === '坐骑' && i.status === '返场'),
      choices.find(i => i.status === '返场'), ...choices
    ].filter(Boolean))].slice(0, 3);
    const shortcuts = [
      ['return', '只看返场', items.some(i => i.status === '返场')],
      ['3d', '3D 外观', items.some(hasModel)],
      ['try', '可试穿', items.some(canTry)]
    ].filter(([, ,show]) => show);
    return {featured, shortcuts};
  }
  window.TradingPostPicks = {select};
})();
