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
  const assets={main:'ort-platform-v85',room:'ort-full-v185',broken:'ort-broken-v85'};
  // Geometry traced on the corresponding 650 x 364 orthographic views.
  const shard='M153 175L155 104 257 17 314 18 323 44 316 58 320 80 308 128 288 131 276 148 265 151 261 167 236 172 218 171 200 177 180 172Z';
  function traced(d){
    return '<path d="'+d+'" fill="#344b45" stroke="#b0b58a" stroke-width="2"/>';
  }
  // Registered to the full-room camera using matching stonework in both photographs.
  const wings=[
    ['left','matrix(0,-0.29676,0.29676,0,8.238,733.097)'],
    ['right','matrix(0,0.29675,-0.29675,0,951.560,6.805)'],
  ];
  function roomLayer(skin) {
    const map='<image x="0" y="101" width="960" height="538" preserveAspectRatio="none" href="art/ulatek-room.jpg"/>';
    const sector=traced('M0 196L133 53 148 14 206 14 219 32 494 32 505 15 557 15 567 49 710 192V326L598 357 466 220 447 214 410 219 386 249 319 249 291 218 253 213 240 220 109 355 0 322Z')+
      '<g fill="none" stroke="#889788" stroke-width="2"><path d="m2 232 158-159m397 1 151 158M81 323l126-125m306 0 115 120M143 49l50 157m376-157-53 157M231 76h252M298 116h113v83H298Z"/><path d="m63 214 45-44 51 44-49 52zM550 215l51-46 48 45-48 50z"/></g>';
    const terrain=wings.map(([side,matrix])=>'<g transform="'+matrix+'">'+(skin==='game'?
      '<image width="2448" height="1371" preserveAspectRatio="none" href="art/ulatek-'+side+'.jpg"/>':
      '<g transform="scale(3.4479)">'+sector+'</g>')+'</g>').join('');
    const center=traced('M434 261H523L589 324V415L523 479H434L370 416V325Z');
    return skin==='game'?map+terrain+'<rect width="960" height="740" fill="#0b171b" opacity=".24"/>':
      '<rect width="960" height="740" fill="#192c29"/>'+center+terrain;
  }
  function stageLayer(floor,skin,phase,t){
    if(floor==='room') return roomLayer(skin);
    const q=t.stageOptions.tiles[Number(phase.slice(-1))-1];
    const flipX=q.endsWith('e'),flipY=q.startsWith('s');
    const view=[flipX?267:113,flipY?168:-12,270,208].join(' ');
    const geometry=
      '<g transform="translate('+(flipX?650:0)+' '+(flipY?364:0)+') scale('+(flipX?-1:1)+' '+(flipY?-1:1)+')">'+traced(shard)+
      '<path d="M167 165l5-58 91-76 39 1m-111 121v-35l25-26 15 6v35l-18 23zm62-115h48l5 19-17 9h-40z" fill="none" stroke="#81958d" stroke-width="2"/></g>';
    const content=skin==='game'?'<image x="0" y="0" width="650" height="364" preserveAspectRatio="none" href="art/ulatek-'+floor+'.jpg"/><rect width="650" height="364" fill="#0b171b" opacity=".3"/>':
      '<rect x="-50" y="-50" width="750" height="480" fill="#192c29"/>'+geometry;
    return '<svg x="0" y="0" width="960" height="740" viewBox="'+view+'" preserveAspectRatio="none">'+content+'</svg>';
  }
  return {
    source(floor){return 'https://cdn.raidplan.io/raid/wow.venomabyss/map/08.ulatek-'+assets[floor]+'.jpg';},
    rangeRadius(kind,step) {
      const base=FormationScene.radius[kind] || 0;
      const floor=FormationStages.chapters[FormationStages.chapterOf(step)].floor;
      if(floor==='broken') return base*364/208;
      if(floor==='room') return base*(538/185)/FormationScene.yard;
      return base;
    },
    preferred() {
      try { return localStorage.getItem('wb:req219:floor') === 'tactical' ? 'tactical' : 'game'; }
      catch { return 'game'; }
    },
    layer(skin, prefix = 'fm-', phase='pull', template) {
      const floor=FormationStages.chapters[FormationStages.chapterOf(phase)].floor;
      if(floor!=='main')return stageLayer(floor,skin,phase,template);
      if (skin === 'tactical') return tactical.replaceAll('fm-',prefix);
      return `<image ${bounds} preserveAspectRatio="none" href="art/ulatek-platform.jpg" aria-hidden="true"/>
        <rect ${bounds} fill="#0b171b" opacity=".34" pointer-events="none"/>`;
    },
  };
})();
