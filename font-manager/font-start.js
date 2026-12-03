// The screenshots and their full-size links are usable before any script runs.
(async function () {
  var status = document.getElementById('fontBoot');
  var originals = document.getElementById('originalScenes');
  try {
    await window.ResourceFontCatalog?.prepare();
    if (!Object.hasOwn || !Element.prototype.replaceChildren || !window.HTMLDialogElement ||
        !HTMLDialogElement.prototype.showModal) {
      throw new Error('此浏览器可查看实拍。字体管理功能需要较新版本的 Chrome 或 Edge。');
    }
    if (!Array.isArray(window.FONT_REVIEW) ||
        !window.WBFontPreview || !window.WBFontSources || !window.WBFontInstall || !window.WBFontTags || !window.WBFontHan ||
        typeof currentFonts === 'undefined' || !currentFonts || typeof fontActions === 'undefined' || !fontActions) {
      throw new Error('字体工具的部分文件未能加载。可先查看实拍，再重新加载。');
    }
    startFontBrowser();
    document.documentElement.classList.add('font-ready');
    // If the tools arrive late, keep the screenshots the visitor has been reading in place.
    if (performance.now() < 1500 && !originals.contains(document.activeElement)) originals.open = false;
    status.hidden = true;
  } catch (error) {
    status.querySelector('span').textContent = '字体工具暂时不可用。' +
      (error instanceof Error && /^此浏览器|^字体工具的/.test(error.message) ? error.message : '可先查看实拍，再重新加载。');
  }
})();
