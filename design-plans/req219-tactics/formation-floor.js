/* Both skins use the same orthographic P1 camera. Landmarks below are
   traced in a 600 × 600 normalized copy of the 2123 × 1188 source. */
const TacticsFormationFloor = (() => {
  const height = 740;
  const width = height * 2123 / 1188;
  const left = (960 - width) / 2;
  const bounds = `x="${left}" y="0" width="${width}" height="${height}"`;
  const stone = 'M239 32H361L449 189V411L361 568H239L150 411V189Z';
  const upperInset = 'M252 92H345L363 132V153L346 178H254L237 151V131Z';
  const flankInset = 'M207 188L222 203L234 244L229 258V345L236 366L220 399L207 414L184 379V227Z';
  const corner = 'M195 119L212 116L218 98L245 89L231 128L236 157L252 177L273 170L269 197L265 217L272 248L252 245L240 224L232 226L226 207L228 181L212 175L201 162L195 161Z';
  const line = 'stroke-linejoin="round" vector-effect="non-scaling-stroke"';
  const cornerDetail = `<path d="${corner}" fill="#46574c" stroke="#869278" ${line}/>
    <path d="m204 126 12 2 6-18 11-5-8 24 4 28m13 27 18-2-3 24 5 31-13-6-7-17" fill="none" stroke="#abb398" opacity=".55" ${line}/>`;
  const tactical = `<svg ${bounds} viewBox="0 0 600 600" preserveAspectRatio="none" aria-hidden="true">
    <defs><pattern id="fm-stone" width="19" height="19" patternUnits="userSpaceOnUse" patternTransform="rotate(33)">
      <rect width="19" height="19" fill="#30483f"/><path d="M0 0H19V19" fill="none" stroke="#597060" stroke-width=".7"/></pattern>
      <pattern id="fm-inlay" width="12" height="20" patternUnits="userSpaceOnUse"><rect width="12" height="20" fill="#273f48"/>
      <path d="M6 0l6 10-6 10-6-10Z" stroke="#48616b" stroke-width=".6" fill="none"/></pattern>
      <radialGradient id="fm-pool"><stop stop-color="#304e3c"/><stop offset="1" stop-color="#101e1c"/></radialGradient></defs>
    <rect width="600" height="600" fill="url(#fm-pool)"/>
    <g fill="#3b493b" stroke="#748169" opacity=".65"><path d="M0 222h23v151H0m600-151h-23v151h23"/></g>
    <path d="${stone}" fill="url(#fm-stone)" stroke="#b6b684" stroke-width="2" ${line}/>
    <path d="M243 47h114l83 148v211l-83 147H243l-84-147V195Z" fill="none" stroke="#81917b" ${line}/>
    <g fill="url(#fm-inlay)" stroke="#8e9a83" stroke-width="1.3">
      <path d="${upperInset}"/><path d="${upperInset}" transform="translate(0 600) scale(1 -1)"/>
      <path d="${flankInset}"/><path d="${flankInset}" transform="translate(600 0) scale(-1 1)"/></g>
    ${cornerDetail}<g transform="translate(600 0) scale(-1 1)">${cornerDetail}</g>
    <g transform="translate(0 600) scale(1 -1)">${cornerDetail}</g>
    <g transform="translate(600 600) scale(-1 -1)">${cornerDetail}</g>
    <path d="M273 195h54l9 43 27 15v96l-29 13-7 43h-54l-7-43-28-13v-96l27-15Z" fill="#354e44" stroke="#8c9d83" ${line}/>
    <g fill="none" stroke="#8ca891" opacity=".72" ${line}><path d="m300 367-5-33-11-20-13-32 17 12-16-38 21 23-8-43 15 31 15-31-8 43 21-23-16 38 17-12-13 32-11 20Z"/>
    <path d="m282 293 18 17 18-17-10 24-8 9-8-9Zm8 30 10 11 10-11"/></g>
    </svg>`;
  return {
    preferred() {
      try { return localStorage.getItem('wb:req219:floor') === 'tactical' ? 'tactical' : 'game'; }
      catch { return 'game'; }
    },
    layer(skin, prefix = 'fm-') {
      if (skin === 'tactical') return tactical.replaceAll('fm-',prefix);
      return `<image ${bounds} preserveAspectRatio="none" href="art/ulatek-platform.jpg" aria-hidden="true"/>
        <rect ${bounds} fill="#0b171b" opacity=".34" pointer-events="none"/>`;
    },
  };
})();
