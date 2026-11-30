(function () {
  'use strict';
  const { parseList, stringify, specClasses } = TacticsAssignment;
  const pending = '待确认';
  const limit = 65536;
  const specs = [...specClasses.keys()];
  const teamKey = 'wb:req219:team-roster:1';
  const namePattern = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'’·]*(?:-[\p{L}\p{M}\p{N}'’·]+(?:[（(][\p{L}]+[）)])?)?$/u;
  function validName(name) { return typeof name === 'string' && name.length <= 44 && namePattern.test(name); }
  function specOptions(select, cls, value=pending) {
    select.add(new Option(cls ? cls + ' · 专精待确认' : '专精待确认', pending));
    for (const spec of specs) if (!cls || spec.startsWith(cls+'·')) select.add(new Option(spec,spec));
    if (cls) {
      const other=document.createElement('optgroup');other.label='更正职业';
      for (const spec of specs) if (!spec.startsWith(cls+'·')) other.append(new Option(spec,spec));
      select.append(other);
    }
    select.value=value;
  }
  const classes = new Map();
  for (const c of MASTER_DATA_SNAPSHOT.classes) {
    classes.set(c.name_zh, c.name_zh);
    classes.set(c.name_en.toUpperCase(), c.name_zh);
  }
  classes.set('DEATHKNIGHT', '死亡骑士').set('DEMONHUNTER', '恶魔猎手').set('潜行者', '盗贼').set('萨满祭司', '萨满');

  function exportText(people,bench) {
    return JSON.stringify({ format: 'wowbutler-roster', version: 1, roster: people,bench }, null, 2);
  }

  // DFT 2026.11.02 RaidGroups writes sparse 1-based slot numbers (8 parties of 5).
  // Its printable alphabet stores the least significant six bits first.
  async function fromDft(text) {
    const match = /^(?:MRTRGR|EXRTRGR)([01])([A-Za-z0-9()]+)$/.exec(text);
    if (!match) throw Error('阵容字符串不完整，请从 DFT 的「导出阵容」重新复制。');
    const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789()';
    const bytes = [];
    let bits = 0, buffer = 0;
    for (const ch of match[2]) {
      buffer |= alphabet.indexOf(ch) << bits;
      bits += 6;
      if (bits >= 8) {
        bytes.push(buffer & 255);
        buffer >>>= 8;
        bits -= 8;
      }
    }
    if (buffer || bits === 6) throw Error('阵容字符串末尾不完整，请重新复制。');
    let data = Uint8Array.from(bytes);
    if (match[1] === '1') {
      if (!window.DecompressionStream) throw Error('此浏览器无法解压 MRT 字符串，可在 DFT 改选「竖排」复制。');
      try {
        const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const chunks = [];
        let size = 0;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > limit) {
            await reader.cancel();
            throw Error();
          }
          chunks.push(value);
        }
        data = new Uint8Array(await new Blob(chunks).arrayBuffer());
      } catch {
        throw Error('无法读取压缩阵容。请重新复制，或从 DFT 导出「竖排」名单。');
      }
    }
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(data);
    const payload = /^0,\{(.*)\}$/.exec(decoded);
    if (!payload) throw Error('这个字符串未包含支持的阵容格式。');
    const slots = [];
    const field = /\[(\d+)\]=("(?:[^"\\]|\\["\\])*")(,|$)/y;
    while (field.lastIndex < payload[1].length) {
      const row = field.exec(payload[1]);
      if (!row) throw Error('阵容有无法读取的角色位置。');
      const pos = Number(row[1]) - 1;
      if (pos < 0 || pos >= 40 || pos in slots) throw Error('阵容有重复或超出范围的位置。');
      slots[pos] = JSON.parse(row[2]);
    }
    return slots.filter(Boolean);
  }

  function exportGrid(lines) {
    const grid = lines.map((line) => line.split('\t').map((s) => s.trim()));
    const columns = Math.max(...grid.map((row) => row.length));
    if (grid.length === 5 && columns >= 3 && columns <= 8)
      return Array.from({ length: 8 }, (_, i) => grid.map((r) => r[i])).flat().filter(Boolean);
    if (columns === 2 && grid.length <= 20 && grid.length % 5 === 0 &&
      grid.every((r) => !knownSpec(r[1] || '') && !classes.has(r[1]) && r[1] !== pending)) {
      const names = [];
      for (let i = 0; i < 20; i += 5) {
        const pair = grid.slice(i, i + 5);
        names.push(...pair.map((r) => r[0]), ...pair.map((r) => r[1]));
      }
      return names.filter(Boolean);
    }
    return null;
  }

  function knownSpec(value) {
    if (specClasses.has(value)) return value;
    const alias = value.replace(/^潜行者·/, '盗贼·').replace(/^萨满祭司·/, '萨满·').replace(/^盗贼·奇袭$/, '盗贼·刺杀');
    return specClasses.has(alias) ? alias : null;
  }

  function rosterRows(current, hints) {
    const byName = new Map(current.map((p) => [p.name, p]));
    // A roster export only provides names. Reuse an exact member's checked skills, never a fuzzy name.
    function nameRow(name, cls, spec) {
      if (!validName(name)) throw Error('请核对角色名「' + name.slice(0, 45) + '」。每位角色保留一个名字，同名带服务器。');
      const prior = byName.get(name);
      if (cls || prior?.classHint) hints.set(name, cls || prior.classHint);
      if (prior && (!cls || prior.spec.split('·')[0] === cls) && (!spec || prior.spec === spec)) return stringify([prior]);
      return name + '\t' + (spec || pending) + '\t-';
    }
    function readLine(line) {
      line = line.trim().replace(/^\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*/, '');
      if (!line) return [];
      const words = line.split(/\s+/);
      if (words[1] === pending || knownSpec(words[1] || '')) {
        const spec = knownSpec(words[1]) || pending;
        if (words.length === 2 && spec !== pending) return [nameRow(words[0], spec.split('·')[0], spec)];
        if (spec === pending && byName.get(words[0])?.classHint) hints.set(words[0], byName.get(words[0]).classHint);
        return [[words[0], spec, ...words.slice(2)].join('\t')];
      }
      const cols = line.split(/[\s,，]+/);
      const cls = classes.get((cols[1] || '').toUpperCase());
      if (cls) {
        const spec = cols[2] && knownSpec(cls + '·' + cols[2]);
        if (cols.length > 3 || (cols[2] && !spec)) throw Error('请核对「' + cols[0] + '」的职业和专精。');
        return [nameRow(cols[0], cls, spec)];
      }
      return cols.map((name) => nameRow(name));
    }
    return { nameRow, readLine };
  }

  async function read(text, current, screenshot = false) {
    if (text.length > limit) throw Error('文件或文本超过 64 KB，请只导入一份出战名单。');
    const raw = text.replace(/^\uFEFF/, '').replace(/\r/g, '');
    const trimmed = raw.trim();
    if (!trimmed) throw Error('请先粘贴名单或打开配置文件。');
    let rows, origin, bench;
    const hints = new Map();
    const { nameRow, readLine } = rosterRows(current, hints);
    if (screenshot) {
      rows = raw.split('\n').map((s) => s.replace(/\s/g, '')).filter(Boolean).map((name) => nameRow(name));
      origin = '截图提取的文字';
    } else if (/^(?:EXRT|MRT)RGR/.test(trimmed)) {
      rows = (await fromDft(trimmed)).map((name) => nameRow(name));
      origin = 'DFT 阵容';
    } else if (/^\{/.test(trimmed)) {
      let evidence;
      try { evidence = JSON.parse(trimmed); } catch { throw Error('JSON 内容不完整。'); }
      if (evidence?.format && (evidence.format !== 'wowbutler-roster' || evidence.version !== 1))
        throw Error('此配置版本尚未支持。');
      if (!Array.isArray(evidence?.roster)) throw Error('该文件缺少出战名单，可打开魔兽管家导出的名单或排轴依据。');
      for (const person of evidence.roster) {
        if (typeof person?.name !== 'string' || /[\s\x00-\x1f]/.test(person.name) ||
          typeof person.spec !== 'string' || !(knownSpec(person.spec) || person.spec === pending) || !Array.isArray(person.load) ||
          person.load.some((s) => !Number.isInteger(s?.id) || !Number.isInteger(s.cd) || !Number.isInteger(s.charges) || (s.devotion !== undefined && typeof s.devotion !== 'boolean')))
          throw Error('排轴依据中的角色或技能格式不完整。');
        if (classes.has(person.classHint)) hints.set(person.name, classes.get(person.classHint));
      }
      rows = stringify(evidence.roster).split('\n');
      if(evidence.format==='wowbutler-roster' && evidence.bench!==undefined)bench=checkedPeople(evidence.bench,40);
      origin = evidence.format === 'wowbutler-roster' ? '魔兽管家配置' : '魔兽管家排轴依据';
    } else {
      const lines = raw.replace(/\n$/, '').split('\n');
      const names = exportGrid(lines);
      rows = names ? names.map((name) => nameRow(name)) : lines.flatMap(readLine);
      origin = names ? 'DFT 分组文本' : '名单文本';
    }
    const people = parseList(rows.join('\n'));
    for (const p of people) if (p.spec === pending && hints.has(p.name)) p.classHint = hints.get(p.name);
    if(bench?.some(b=>people.some(p=>p.name===b.name)))throw Error('同一角色不能同时出战和替补。');
    return { people, origin, bench };
  }

  function apply(draft, people, source, bench) {
    const used = new Set(people.map(p => p.name));
    // Only keep reserves explicitly entered for this team. Example members and a
    // previously replaced roster do not constitute an attendance/availability list.
    draft.bench = (bench || (draft.exampleRoster ? [] : draft.bench)).filter(p => !used.has(p.name));
    draft.exampleRoster = false;
    draft.people = people;
    draft.rosterSource = source;
  }
  function checkedPeople(rows, max) {
    if (!Array.isArray(rows) || rows.length > max || rows.some(p=>!validName(p?.name))) throw Error('名单格式异常。');
    const people = parseList(stringify(rows),rows.length);
    people.forEach((p,i)=>{ if(classes.has(rows[i].classHint)) p.classHint=classes.get(rows[i].classHint); });
    return people;
  }
  function loadTeam(id) {
    try {
      const data=JSON.parse(localStorage.getItem(teamKey+':'+id));
      if (!data || data.version!==1) return;
      const people=checkedPeople(data.people,20), bench=checkedPeople(data.bench,40);
      if (people.length && people.length!==20 || new Set([...people,...bench].map(p=>p.name)).size!==people.length+bench.length) return;
      return {people, bench, rosterSource:data.exampleRoster?'本机演练名单':'本机团队名单', exampleRoster:data.exampleRoster===true};
    } catch { return; }
  }
  function saveTeam(id,d) {
    localStorage.setItem(teamKey+':'+id,JSON.stringify({version:1,people:d.people,bench:d.bench,exampleRoster:!!d.exampleRoster}));
  }
  function connect({ current, recalc, editingRoster, presetName }) {
    const el = (id) => document.getElementById(id);
    const raw = el('raw'), editor = el('editor'), preview = el('import-preview');
    const summary = el('import-summary'), error = el('error');
    let serial = 0, result = null, colorHints=new Map();
    function active(version, data) {
      return version === serial && data === current() && editingRoster() && !editor.hidden;
    }
    function reset(message) {
      result = null;
      preview.replaceChildren();
      error.textContent = '';
      summary.textContent = message;
    }
    function stats() {
      const unknown = result.people.filter((p) => p.spec === pending).length;
      const confirmed = result.people.reduce((n, p) => n + p.load.length, 0);
      summary.textContent = result.origin + ' · ' + result.people.length + ' 人 · ' + unknown + ' 人专精待确认 · ' + confirmed + ' 项已确认技能';
    }
    function card(p) {
      const cell = document.createElement('div'), name = document.createElement('b');
      name.textContent = p.name;
      cell.append(name);
      if (p.spec === pending) {
        const select = document.createElement('select');
        if(colorHints.has(p.name) && p.classHint===colorHints.get(p.name)) {
          const hint=document.createElement('small');hint.textContent='截图职业色候选 · '+p.classHint;cell.append(hint);
        }
        select.setAttribute('aria-label', p.name + '的专精');
        specOptions(select,p.classHint);
        select.onchange = () => { p.spec = select.value;if(p.spec!==pending)p.classHint=p.spec.split('·')[0];stats(); };
        cell.append(select);
      } else {
        const spec = document.createElement('small');
        spec.textContent = p.spec;
        cell.append(spec);
      }
      return cell;
    }
    async function update() {
      const version = ++serial, text = raw.value, data = current();
      reset(text.trim() ? '正在核对名单…' : '');
      if (!text.trim()) return;
      try {
        const screenshot=el('roster-ocr').checked;
        const parsed = await read(text, data.exampleRoster ? [] : [...data.people,...data.bench], screenshot);
        if(screenshot) for(const p of parsed.people) if(p.spec===pending && !p.classHint && colorHints.has(p.name)) p.classHint=colorHints.get(p.name);
        if (!active(version, data)) return;
        result = { ...parsed, text, data };
        preview.replaceChildren(...result.people.map(card));
        stats();
      } catch (err) {
        if (!active(version, data)) return;
        summary.textContent = '';
        error.textContent = err.message;
      }
    }
    let returnToMap, imageTicket=0, imageWorker, cropFile, cropURL, rect, anchor, priorText='';
    function stopImage() {
      ++imageTicket;
      if (imageWorker) { imageWorker.terminate(); imageWorker=null; }
    }
    function clearImage(){
      stopImage();cropFile=null;rect=null;anchor=null;
      if(cropURL) URL.revokeObjectURL(cropURL);
      cropURL=null;el('roster-crop-image').removeAttribute('src');el('roster-crop').hidden=true;el('roster-crop-box').hidden=true;
    }
    const stage=el('roster-crop-stage'),box=el('roster-crop-box');
    function cropPoint(e){
      const b=stage.getBoundingClientRect(),clamp=n=>Math.min(1,Math.max(0,n));
      return [clamp((e.clientX-b.left)/b.width),clamp((e.clientY-b.top)/b.height)];
    }
    stage.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();anchor=cropPoint(e);stage.setPointerCapture(e.pointerId);};
    stage.onpointermove=e=>{
      if(!anchor)return;
      const end=cropPoint(e);rect={x:Math.min(anchor[0],end[0]),y:Math.min(anchor[1],end[1]),w:Math.abs(anchor[0]-end[0]),h:Math.abs(anchor[1]-end[1])};
      box.hidden=false;Object.assign(box.style,{left:rect.x*100+'%',top:rect.y*100+'%',width:rect.w*100+'%',height:rect.h*100+'%'});
    };
    stage.onpointerup=stage.onpointercancel=()=>{anchor=null;if(rect && (rect.w<0.01 || rect.h<0.01)){rect=null;box.hidden=true;}};
    function fromImage(file){
      clearImage();cropFile=file;cropURL=URL.createObjectURL(file);el('roster-crop-image').src=cropURL;el('roster-crop').hidden=false;
      priorText=raw.value;recognize(file,null,priorText);
    }
    el('roster-crop-read').onclick=()=>{if(cropFile)recognize(cropFile,rect,priorText);};
    el('roster-crop-add').onclick=()=>{if(cropFile){priorText=raw.value;recognize(cropFile,rect,priorText);}};
    function open(editing, afterClose) {
      returnToMap = afterClose;
      clearImage(); el('roster-image-status').textContent='';
      colorHints=new Map();
      el('apply-roster').textContent = afterClose ? '应用名单并返回站位图' : '应用 20 人名单';
      editor.hidden = false;
      el('roster-ocr').checked = false;
      el('roster-help').open = false;
      raw.value = editing ? stringify(current().people) : '';
      update();
      raw.focus();
      if (editing) raw.select();
    }
    el('edit').onclick = () => open(true);
    el('import-roster').onclick = () => open(false);
    let engine;
    function loadOcr() {
      if (!engine) engine=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src='/assets/vendor/roster-ocr/tesseract.min.js';
        script.onload=()=>resolve(window.Tesseract);
        script.onerror=()=>{script.remove();engine=null;reject(Error('识别组件未能加载，请重试。'));};
        document.head.append(script);
      });
      return engine;
    }
    // Estimate the height of text lines before scaling. Enlarging already
    // legible 30 px glyphs to 90 px reduces Chinese recognition accuracy.
    function textScale(bitmap,crop) {
      const w=bitmap.width*crop.w,h=bitmap.height*crop.h;
      const probe=document.createElement('canvas');probe.width=Math.max(1,Math.min(320,Math.round(w)));probe.height=Math.max(1,Math.min(1600,Math.round(h)));
      const ctx=probe.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,bitmap.width*crop.x,bitmap.height*crop.y,w,h,0,0,probe.width,probe.height);
      const pixels=ctx.getImageData(0,0,probe.width,probe.height).data, heights=[];
      let run=0;
      for(let y=0;y<probe.height;y++) {
        const row=y*probe.width*4;let changes=0;
        for(let x=4;x<probe.width*4;x+=4) if(Math.abs(pixels[row+x]-pixels[row+x-4])+Math.abs(pixels[row+x+1]-pixels[row+x-3])+Math.abs(pixels[row+x+2]-pixels[row+x-2])>175) changes++;
        if(changes>=2){run++;continue;}
        if(run>=4) heights.push(run*h/probe.height);run=0;
      }
      heights.sort((a,b)=>a-b);
      const median=heights[Math.floor(heights.length/2)] || 22;
      return Math.min(3,Math.max(0.5,Math.round(28/median)),Math.sqrt(18000000/(w*h)));
    }
    function lineClass(ctx, bbox) {
      const x0=Math.max(0,bbox.x0),y0=Math.max(0,bbox.y0);
      const w=Math.min(ctx.canvas.width,bbox.x1)-x0,h=Math.min(ctx.canvas.height,bbox.y1)-y0;
      if(w<8 || h<5 || w*h>180000) return;
      const palette=[...new Set(classes.values())].map(cls=>[cls,IconMap.classColor(cls)])
        .filter(([,hex])=>hex && hex!=='#FFFFFF').map(([cls,hex])=>[cls,[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))]);
      const pixels=ctx.getImageData(x0,y0,w,h).data, votes=new Map();
      let bright=0, dark=0;
      for(let i=0;i<pixels.length;i+=4){
        const [r,g,b]=[pixels[i],pixels[i+1],pixels[i+2]],max=Math.max(r,g,b);
        if(max<100)dark++;
        if(max<140)continue;
        bright++;
        if(max-Math.min(r,g,b)<46)continue;
        let score=Infinity,runner=Infinity,cls;
        for(const [kind,rgb] of palette){
          const d=(r-rgb[0])**2+(g-rgb[1])**2+(b-rgb[2])**2;
          if(d<score){runner=score;score=d;cls=kind;}else runner=Math.min(runner,d);
        }
        if(score>34**2 || runner<score+20**2)continue;
        const v=votes.get(cls)||{n:0,bands:0};v.n++;v.bands|=1<<Math.min(2,Math.floor(((i/4)%w)*3/w));votes.set(cls,v);
      }
      if(dark<w*h*0.36 || bright<w*h*0.04 || bright>w*h*0.66)return;
      const ranked=[...votes].sort((a,b)=>b[1].n-a[1].n), best=ranked[0];
      if(best && best[1].n>=Math.max(12,bright*0.58) && best[1].bands===7 && (!ranked[1] || ranked[1][1].n<best[1].n/5)) return best[0];
    }
    async function recognize(file,area,appendTo) {
      stopImage();
      const ticket=imageTicket, data=current(), report=el('roster-image-status');
      const isCurrent=()=>ticket===imageTicket && data===current() && editingRoster() && !editor.hidden;
      const original=raw.value;
      let bitmap, worker;
      try {
        if (!/^image\/(?:png|jpeg|webp|bmp)$/.test(file.type) || file.size>12*1024*1024) throw Error('请选择 12 MB 以内的 PNG、JPEG、WebP 或 BMP 截图。');
        report.textContent='正在本机加载中文与英文识别模型…';
        bitmap=await createImageBitmap(file);
        if (bitmap.width*bitmap.height>20000000) throw Error('截图过大，请裁剪名单区域后重试。');
        const lib=await loadOcr();
        if (!isCurrent()) return;
        const path=location.origin+'/assets/vendor/roster-ocr/';
        worker=await lib.createWorker(['chi_sim','eng'],1,{workerPath:path+'worker.min.js',corePath:path+'tesseract-core-lstm.wasm.js',langPath:path,workerBlobURL:false,
          logger:m=>{if(isCurrent() && m.status==='recognizing text') report.textContent='正在识别名单 '+Math.round(m.progress*100)+'%';}});
        if (!isCurrent()) return;
        imageWorker=worker;
        const canvas=document.createElement('canvas');
        const crop=area || {x:0,y:0,w:1,h:1};
        const w=bitmap.width*crop.w,h=bitmap.height*crop.h;
        const scale=textScale(bitmap,crop);
        canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
        canvas.getContext('2d').drawImage(bitmap,bitmap.width*crop.x,bitmap.height*crop.y,w,h,0,0,canvas.width,canvas.height);
        await worker.setParameters({tessedit_pageseg_mode:'6'});
        const {data:{text,blocks}}=await worker.recognize(canvas,{},{text:true,blocks:true});
        if (!isCurrent()) return;
        if (raw.value!==original) throw Error('名单文字已更改，本次识别结果未覆盖。可重新选择图片。');
        const lines=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
        if (!lines.length) throw Error('没有识别到文字，请裁剪清晰的角色名列后重试。');
        raw.value=[appendTo.trim(),...lines].filter(Boolean).join('\n');
        const nextHints=new Map();
        for(const n of appendTo.split('\n').map(s=>s.replace(/\s/g,''))) if(colorHints.has(n))nextHints.set(n,colorHints.get(n));
        const imageContext=canvas.getContext('2d');
        for(const block of blocks || []) for(const para of block.paragraphs || []) for(const line of para.lines || []){
          const name=line.text.replace(/\s/g,'');if(!validName(name) || !Number.isFinite(line.confidence) || line.confidence<65)continue;
          const cls=lineClass(imageContext,line.bbox);if(cls)nextHints.set(name,cls);
        }
        colorHints=nextHints;
        el('roster-ocr').checked=true;
        report.textContent='已识别 '+lines.length+' 行；'+nextHints.size+' 个名字匹配职业色。请核对错字和截断名，或继续添加下一列。';
        await update();
      } catch(e) { if(isCurrent()) report.textContent=e.message || '识别失败，请重试。'; }
      finally { bitmap?.close(); if(worker && (imageWorker===worker || !isCurrent())) await worker.terminate().catch(()=>{}); if(imageWorker===worker) imageWorker=null; }
    }
    el('roster-screenshot').onclick=()=>el('roster-image').click();
    el('roster-image').onchange=e=>{const file=e.target.files[0]; e.target.value=''; if(file) fromImage(file);};
    el('roster-ocr').onchange = update;
    raw.oninput = update;
    editor.onpaste=event=>{const file=Array.from(event.clipboardData?.files || []).find(f=>f.type.startsWith('image/'));if(file){event.preventDefault(); fromImage(file);}};
    el('read-roster').onclick = () => el('roster-file').click();
    el('roster-file').onchange = async (event) => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      el('roster-ocr').checked = false;
      const version = ++serial, data = current();
      raw.value = '';
      reset('正在读取文件…');
      try {
        if (file.size > limit) throw Error('文件超过 64 KB，请选择单份出战配置。');
        const text = await file.text();
        if (!active(version, data)) return;
        raw.value = text;
        await update();
      } catch (err) {
        if (!active(version, data)) return;
        reset('');
        error.textContent = err.message;
      }
    };
    el('save-roster').onclick = () => {
      const a = document.createElement('a');
      const url = URL.createObjectURL(new Blob([exportText(current().people,current().bench)], { type: 'application/json' }));
      a.href = url;
      a.download = '魔兽管家-' + presetName() + '-出战名单.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      current().rosterStatus = '已生成名单文件。下次在「导入阵容 → 打开配置文件」恢复专精和已确认的技能。';
      el('roster-status').textContent = current().rosterStatus;
    };
    function finish() {
      clearImage();
      editor.hidden = true;
      const resume = returnToMap;
      returnToMap = null;
      if (resume) resume();
      else el('import-roster').focus();
    }
    el('cancel-edit').onclick = () => {
      ++serial;
      finish();
    };
    editor.onsubmit = async (e) => {
      e.preventDefault();
      const d = current();
      if (!result || result.text !== raw.value || result.data !== d) {
        await update();
        if (!raw.value.trim()) error.textContent = '请先粘贴名单或打开配置文件。';
        return;
      }
      apply(d,result.people,result.origin,result.bench);
      d.rosterStatus = '已应用 20 人名单。核对下方技能后，可以查看轮次分配和团队减伤轴。';
      result = null;
      editor.hidden = true;
      recalc('已应用 20 人出战名单。');
      finish();
    };
    return afterClose => open(false,afterClose);
  }
  window.TacticsRoster = { read, exportText, apply, connect, loadTeam, saveTeam, validName, specOptions };
})();
