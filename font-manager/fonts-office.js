// Keys match FONT_REVIEW and WBFontSources. Every local file retains its original SHA-256.
// names are familiar Office search terms, not the names written into the downloaded fonts.
window.WBOfficeFonts = (() => {
  function entry(slug, relation, names) {
    return {names, relation, file: 'office/' + slug + '.ttf', license: 'office/licenses/' + slug + '.txt'};
  }
  return {
    'Noto Sans SC': entry('noto-sans-sc', '风格参考', ['微软雅黑', '微軟雅黑', 'Microsoft YaHei', '黑体', 'SimHei']),
    'Noto Serif SC': entry('noto-serif-sc', '风格参考', ['宋体', 'SimSun', '新宋体', 'NSimSun']),
    '霞鹜文楷': entry('lxgw-wenkai', '风格参考', ['楷体', '楷體', 'KaiTi', '华文楷体', 'STKaiti']),
    '朱雀仿宋': entry('zhuque-fangsong', '风格参考', ['仿宋', 'FangSong', '华文仿宋', 'STFangsong']),
    'Noto Sans TC': entry('noto-sans-tc', '风格参考', ['微軟正黑體', '微软正黑体', 'Microsoft JhengHei']),
    'Noto Serif TC': entry('noto-serif-tc', '风格参考', ['新細明體', '新细明体', 'PMingLiU', '細明體', '细明体', 'MingLiU']),
    'Source Sans Pro': entry('source-sans-pro', 'Office 同款家族', ['Source Sans Pro']),
    'Arimo': entry('arimo', '版式兼容', ['Arial']),
    'Tinos': entry('tinos', '版式兼容', ['Times New Roman', '新罗马体', '新羅馬體']),
    'Cousine': entry('cousine', '版式兼容', ['Courier New']),
    'Carlito': entry('carlito', '风格参考', ['Calibri']),
    'Caladea': entry('caladea', '风格参考', ['Cambria']),
    'Inter': entry('inter', '风格参考', ['Aptos']),
    'Inconsolata': entry('inconsolata', '风格参考', ['Consolas']),
    'EB Garamond': entry('eb-garamond', '风格参考', ['Garamond'])
  };
})();
