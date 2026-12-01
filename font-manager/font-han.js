// Unicode 17.0.0 Unified_Ideograph, including assigned extension characters.
// https://www.unicode.org/Public/17.0.0/ucd/PropList.txt
(() => {
  const ideographs = [
    0x3400,0x4dbf, 0x4e00,0x9fff, 0xfa0e,0xfa0f, 0xfa11,0xfa11,
    0xfa13,0xfa14, 0xfa1f,0xfa1f, 0xfa21,0xfa21, 0xfa23,0xfa24,
    0xfa27,0xfa29, 0x20000,0x2a6df, 0x2a700,0x2b81d, 0x2b820,0x2cead,
    0x2ceb0,0x2ebe0, 0x2ebf0,0x2ee5d, 0x30000,0x3134a, 0x31350,0x33479,
  ];
  function count(ranges) {
    let i=0, j=0, hits=0;
    while (i<ranges.length && j<ideographs.length) {
      const start=Math.max(ranges[i],ideographs[j]);
      const end=Math.min(ranges[i+1],ideographs[j+1]);
      if(start<=end) hits+=end-start+1;
      if(ranges[i+1]<ideographs[j+1]) i+=2;
      else j+=2;
    }
    return hits;
  }
  window.WBFontHan={count};
})();
