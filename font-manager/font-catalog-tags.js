/* Search labels supplement the family name printed by the author. */
window.WBFontTags = (() => {
  const chinese = {
    'Noto Sans SC':['黑体','思源黑体 谷歌黑体 简体'],
    'Noto Sans TC':['黑体','思源黑體 谷歌黑体 繁体'],
    'Noto Sans HK':['黑体','思源黑體 香港'],
    'Noto Serif SC':['宋体','思源宋体 谷歌宋体 简体'],
    'Noto Serif TC':['宋体','思源宋體 谷歌宋体 繁体'],
    'Noto Serif HK':['宋体','思源宋體 香港'],
    '霞鹜文楷':['楷体','LXGW WenKai 霞鶩文楷'],
    '得意黑':['黑体','Smiley Sans'],
    '俐方體11號':['像素','俐方体11号 Cubic 11'],
    '小赖字体':['手写','小賴字體 Xiaolai Kose'],
    'Bpmf Huninn':['圆体','注音 粉圓 粉圆'],
    'Bpmf Iansui':['手写','注音 芫荽'],
    'Bpmf Zihi Kai Std':['楷体','字嗨注音標楷 字嗨注音标楷'],
    'Cactus Classical Serif':['宋体','仙人掌明体','仙人掌明體'],
    'Chiron GoRound TC':['圆体','昭源环方','昭源環方'],
    'Chiron Hei HK':['黑体','昭源黑体','昭源黑體'],
    'Chiron Sung HK':['宋体','昭源宋体','昭源宋體'],
    'Chocolate Classical Sans':['黑体','朱古力黑体','朱古力黑體'],
    'Huninn':['圆体','粉圓 粉圆'],
    'Iansui':['手写','芫荽'],
    'Liu Jian Mao Cao':['手写','钟齐流江毛笔草体'],
    'Long Cang':['手写','有字库龙藏体 龍藏'],
    'LXGW Marker Gothic':['黑体','霞鹜漫黑 霞鶩漫黑'],
    'LXGW WenKai Mono TC':['等宽','霞鹜文楷 等寬 霞鶩文楷'],
    'LXGW WenKai TC':['楷体','霞鶩文楷 霞鹜文楷'],
    'Ma Shan Zheng':['手写','马善政 毛笔 馬善政'],
    'UoqMunThenKhung':['宋体','宇文天穹'],
    'WDXL Lubrifont SC':['黑体','WDXL 滑油字 SC'],
    'WDXL Lubrifont TC':['黑体','WDXL 滑油字 TC'],
    'ZCOOL KuaiLe':['装饰','站酷快乐体 站酷快樂體'],
    'ZCOOL QingKe HuangYou':['装饰','站酷庆科黄油体'],
    'ZCOOL XiaoWei':['装饰','站酷小薇'],
    'Zhi Mang Xing':['手写','钟齐志莽行书 志莽行書'],
    '朱雀仿宋':['仿宋','Zhuque Fangsong'],
    '清松手寫體 1':['手写','清松手写体 JasonHandwriting'],
    '隨峰體 Plus':['手写','随峰体 ThePeakFont'],
    '饅頭黑體':['黑体','馒头黑体 Mantou Sans']
  };
  function tags(font) {
    const known=font.file ? null : chinese[font.n];
    const office=font.file ? null : window.WBOfficeFonts?.[font.n];
    const style=font.style || known?.[0] || '';
    const label=known?.[2] || font.n;
    return {style,label,office,search:[font.n,label,font.internalName,known?.[1],...(font.aliases || []),...(office?.names || [])].filter(Boolean).join(' ').toLowerCase()};
  }
  return {tags};
})();
