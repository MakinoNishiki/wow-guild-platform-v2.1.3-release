/* Offline review. Local directory access is read-only and scoped to a user gesture. */
(() => {
  'use strict';
  const data = window.WB_SCENE_DATA;
  if (!data || !data.sets || !data.sets.sc || !data.sets.tc) return;
  const simplified = Array.from(data.sets.sc, c => c.codePointAt(0));
  const traditional = Array.from(data.sets.tc, c => c.codePointAt(0));
  const combined = new Set([...simplified, ...traditional]);
  const coverageCache = new WeakMap();
  let fontSequence = 0;

  const samplePacks = new Map();
  const loadingPacks = new Map();
  function acceptSamples(key, samples) {
    samplePacks.set(key, samples);
  }
  // Standard script tags also work when the offline review is opened via file://.
  async function loadSample(font) {
    if (font.r) return;
    if(font.sampleUrl){
      const response=await fetch(font.sampleUrl,{cache:'force-cache'});
      if(!response.ok)throw new Error('未能读取此字体的已发布样张。');
      const sample=await response.json();
      if(!Array.isArray(sample.r)||!sample.p||sample.ink?.length!==3)throw new Error('字体样张数据不完整。');
      Object.assign(font,sample);return;
    }
    const key = font.pack;
    if (!/^[a-f0-9]{14}$/.test(key)) throw new Error('字体样张索引无效。');
    if (!samplePacks.has(key)) {
      if (!loadingPacks.has(key)) {
        const request = new Promise((resolve,reject) => {
          const script = document.createElement('script');
          const finish = ok => {
            clearTimeout(timer);
            script.onload = script.onerror = null;
            script.remove();
            if (ok) resolve(); else reject(new Error('未能读取此字体的样张。'));
          };
          const timer = setTimeout(() => finish(false), 20000);
          script.onload = () => finish(samplePacks.has(key));
          script.onerror = () => finish(false);
          script.src = 'samples/' + key + '.js';
          document.head.append(script);
        }).finally(() => loadingPacks.delete(key));
        loadingPacks.set(key, request);
      }
      await loadingPacks.get(key);
    }
    const sample = samplePacks.get(key)[font.legacySampleName||font.n];
    if (!sample || !Array.isArray(sample.r) || !sample.p || sample.ink?.length !== 3)
      throw new Error('字体样张数据不完整。');
    Object.assign(font, sample);
  }

  function hasGlyph(ranges, code) {
    let lo = 0, hi = ranges.length / 2;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (ranges[mid * 2 + 1] < code) lo = mid + 1;
      else hi = mid;
    }
    return lo * 2 < ranges.length && ranges[lo * 2] <= code;
  }

  function coverage(font) {
    if (!coverageCache.has(font)) {
      function count(codes) {
        let missing=0;
        for(const code of codes) if(!hasGlyph(font.r,code)) missing++;
        return missing;
      }
      coverageCache.set(font, {sc:count(simplified), tc:count(traditional), total:count(combined), base:combined.size});
    }
    return coverageCache.get(font);
  }

  // Read the best Unicode cmap of a single-face OpenType font. A glyph ID
  // of zero is the missing glyph, even if the character appears in a segment.
  function unicodeRanges(buffer) {
    const view = new DataView(buffer);
    const u16 = n => view.getUint16(n), u32 = n => view.getUint32(n);
    const invalid = () => { throw new Error('无法读取这个文件的 Unicode 字符表'); };
    let cmap = 0, cmapEnd = 0, glyphCount = 0;
    for (let i = 0; i < u16(4); i++) {
      const entry = 12 + i * 16, tag = u32(entry), offset = u32(entry + 8), len = u32(entry + 12);
      if (offset + len > buffer.byteLength) invalid();
      if (tag === 0x636d6170) {cmap = offset; cmapEnd = offset + len;}
      if (tag === 0x6d617870 && len >= 6) glyphCount = u16(offset + 4);
    }
    if (!cmap || !glyphCount || cmap + 4 + u16(cmap + 2) * 8 > cmapEnd) invalid();
    const preference = ['3/10','0/6','0/4','3/1','0/3','0/2','0/1','0/0'];
    let best = Infinity, table = 0, format = 0;
    for (let i = 0; i < u16(cmap + 2); i++) {
      const p = cmap + 4 + i * 8, rank = preference.indexOf(u16(p) + '/' + u16(p+2));
      if (rank < 0 || rank >= best) continue;
      const t = cmap + u32(p+4);
      if (t+2 > cmapEnd) invalid();
      const type = u16(t);
      if ([4,12,13].includes(type)) {table=t; format=type; best=rank;}
    }
    if (!table) invalid();
    const ranges = [];
    function add(a,b) {
      if (a>b) return;
      if (ranges.length && a === ranges[ranges.length-1]+1) ranges[ranges.length-1] = b;
      else ranges.push(a,b);
    }
    if (format === 4) {
      const end = table + u16(table+2), segments = u16(table+6) / 2;
      if (!Number.isInteger(segments) || end > cmapEnd || table+16+segments*8 > end) invalid();
      let previous = -1;
      for (let i=0;i<segments;i++) {
        const stop=u16(table+14+i*2), start=u16(table+16+(segments+i)*2);
        const delta=u16(table+16+(segments*2+i)*2), ro=table+16+(segments*3+i)*2, offset=u16(ro);
        if (start<=previous || stop<start) invalid();
        previous=stop;
        for(let c=start;c<=stop && c<65535;c++) {
          let g=(c+delta)&65535;
          if(offset) {
            const p=ro+offset+2*(c-start);
            if(p+2>end) invalid();
            const base=u16(p);g=base ? (base+delta)&65535 : 0;
          }
          if(g>0 && g<glyphCount) add(c,c);
        }
      }
    } else {
      const count=u32(table+12),end=table+u32(table+4);
      if(end>cmapEnd || table+16+count*12>end) invalid();
      let previous=-1;
      for(let i=0;i<count;i++) {
        const p=table+16+i*12,a=u32(p),b=u32(p+4),g=u32(p+8);
        if(a<=previous || b<a || b>0x10ffff) invalid();
        previous=b;
        if(format===13) {if(g>0 && g<glyphCount) add(a,b);}
        else if(g<glyphCount) add(a+Number(!g),Math.min(b,a+glyphCount-1-g));
      }
    }
    return ranges;
  }

  // Full face name retains the weight/style even when WoW requires a generic filename.
  function faceLabel(buffer) {
    const view = new DataView(buffer), size = view.byteLength;
    const u16 = at => view.getUint16(at);
    for (let i=0; i<u16(4); i++) {
      const pos=12+i*16;
      if(pos+16>size) break;
      if(view.getUint32(pos)!==0x6e616d65) continue;
      const start=view.getUint32(pos+8), end=start+view.getUint32(pos+12);
      if(start+6>end || end>size) break;
      const strings=start+u16(start+4), count=u16(start+2);
      if(start+6+count*12>strings || strings>end) break;
      let label='', best=-1;
      for(let j=0;j<count;j++){
        const p=start+6+j*12, platform=u16(p), encoding=u16(p+2), lang=u16(p+4), id=u16(p+6);
        const rank=({4:4,6:3,16:2,1:1})[id];
        if(!rank) continue;
        const unicode=platform===0 || (platform===3 && [0,1,10].includes(encoding));
        if(!unicode && !(platform===1 && encoding===0)) continue;
        const n=u16(p+8), offset=strings+u16(p+10);
        if(!n || offset+n>end || (unicode && n%2)) continue;
        const score=rank*10+(lang===0x804?4:(lang&1023)===4?3:lang===0x409?2:0)+Number(unicode);
        if(score<=best) continue;
        const name=new TextDecoder(unicode?'utf-16be':'macintosh').decode(new Uint8Array(buffer,offset,n)).trim();
        if(name && !/[\u0000-\u001f\ufffd]/.test(name)){best=score;label=name;}
      }
      return label;
    }
    return '';
  }
  async function inspectLocal(font, sourceBytes) {
    const bytes=sourceBytes || await font.file.arrayBuffer();
    const sig=new DataView(bytes).getUint32(0);
    if(![0x10000,0x4f54544f,0x74727565].includes(sig))throw Error('请选择单字体 TTF 或 OTF 文件。');
    const ranges=unicodeRanges(bytes);
    const report=coverage({r:ranges});
    font.s=simplified.length-report.sc; font.b=traditional.length-report.tc;
    font.bothHits=report.base-report.total;
    font.hanCount=window.WBFontHan.count(ranges);
    return {bytes,ranges};
  }
  function defaultWeight(bytes) {
    const view=new DataView(bytes);
    const tables=view.getUint16(4);
    for(let i=0;i<tables;i++) {
      const at=12+i*16;
      if(view.getUint32(at)!==0x66766172) continue; // fvar
      const start=view.getUint32(at+8), length=view.getUint32(at+12);
      if(length<16 || start+length>bytes.byteLength) break;
      const axes=start+view.getUint16(start+4);
      const count=view.getUint16(start+8), stride=view.getUint16(start+10);
      if(stride<20 || axes<start+16 || axes+stride*count>start+length) break;
      for(let j=0;j<count;j++) {
        const axis=axes+j*stride;
        if(view.getUint32(axis)===0x77676874) return view.getInt32(axis+8)/65536; // wght
      }
    }
    return null;
  }
  async function loadLocal(font, sourceBytes) {
    if(font.face) return;
    if(!font.loading) font.loading=(async () => {
      const {bytes,ranges}=await inspectLocal(font,sourceBytes);
      const faceName='WBLocal'+(++fontSequence);
      font.defaultWeight=defaultWeight(bytes);
      const face=await new FontFace(faceName,bytes,{weight:String(font.defaultWeight || 400)}).load();
      document.fonts.add(face);
      font.r=ranges; font.face=faceName; font.loadedFace=face; font.internalName=faceLabel(bytes);
    })().finally(()=>{font.loading=null});
    return font.loading;
  }

  function language(font) {
    if(!font.file) return font.t==='外文'?8:font.t.startsWith('繁中')?7:6;
    const n=coverage(font);
    if(n.sc===simplified.length && n.tc===traditional.length) return 8;
    return (1-n.sc/simplified.length)>=(1-n.tc/traditional.length)?6:7;
  }
  function localInk(font, i) {
    const canvas=document.createElement('canvas');
    canvas.width=640;canvas.height=360;
    const ctx=canvas.getContext('2d');
    ctx.textBaseline='top';ctx.lineJoin='round';
    const lang=language(font);
    for(const line of data.groups[i]){
      const [x,y,size,color,stroke,align]=line;
      ctx.font=(font.defaultWeight || 400)+' '+size+'px '+font.face; ctx.textAlign=align;
      const value=Array.from(line[lang],c=>hasGlyph(font.r,c.codePointAt(0))?c:'□').join('');
      ctx.strokeStyle='#172026';ctx.lineWidth=stroke*2;ctx.strokeText(value,x,y);
      ctx.fillStyle=color;ctx.fillText(value,x,y);
    }
    return canvas;
  }
  function scene(slot,i,font,original) {
    const frame=document.createElement('span'),bg=document.createElement('img');
    frame.className='scene-image';bg.width=640;bg.height=360;
    bg.src=original?slot.file:slot.file.replace('game-','scene-');
    bg.alt=original?slot.name+'历史原图':font.n+' · '+slot.name+'场景模拟';
    frame.append(bg);
    if(original) return frame;
    if(font.file) {frame.append(localInk(font,i));return frame;}
    const [x,y,right,bottom]=data.crops[i], ink=document.createElement('img');
    ink.alt='';ink.className='scene-ink';ink.src='data:image/webp;base64,'+font.ink[i];
    Object.assign(ink.style,{left:x/640*100+'%',top:y/360*100+'%',width:(right-x)/640*100+'%',height:(bottom-y)/360*100+'%'});
    frame.append(ink);return frame;
  }

  // 国服简中字体文件按客户端版本分别保存在各自的 Fonts 目录。
  const editions={'_retail_':'正式服','_forever_':'无限服','_classic_':'怀旧服','_classic_era_':'经典旧世','_classic_titan_':'泰坦重铸「时光」'};
  const previewEditions={'_ptr_':'测试服','_beta_':'测试版'};
  async function inspectGame(dir) {
    const name=dir.name.toLowerCase();
    if(name==='fonts') return [];
    if(Object.hasOwn(editions,name) || Object.hasOwn(previewEditions,name)) return [name];
    const versions=[];
    for (const key of [...Object.keys(editions),...Object.keys(previewEditions)]) {
      try {await dir.getDirectoryHandle(key);versions.push(key);}
      catch(e){if(!['NotFoundError','TypeMismatchError'].includes(e.name))throw e;}
    }
    return versions;
  }
  window.WBFontPreview={coverage,hasGlyph,inCommonSet:code=>combined.has(code),loadLocal,inspectLocal,loadSample,acceptSamples,language,scene,inspectGame,editions,previewEditions};
})();
