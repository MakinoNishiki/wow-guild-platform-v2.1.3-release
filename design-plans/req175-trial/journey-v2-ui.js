'use strict';

// The V1 reader supplies the paper, chapter transitions, guide and invitation tools.
// This controller owns only the V2 journey, preference answers and chosen handbook.
function createTravelExperience() {
  const log = [], preferences = [];
  let questionIndex = 0, replaying = false;
  let shareId = '';
  const expanded = new Set();
  let displayOrder = [];
  let roleOrder = [];
  const locations = [
    null, yardLamp, JOURNEY[0], JOURNEY[1], looseBottles, JOURNEY[2], JOURNEY[3],
    JOURNEY[4], JOURNEY[5], JOURNEY[6], bridgeCall, JOURNEY[7], JOURNEY[8],
    atDoor, atDoor, atDoor, dawnArrival, dawnQuestions[1]
  ];
  function shuffle(items) {
    const copy = [...items];
    for (let i=copy.length-1;i>0;i--) {
      const other = Math.floor(Math.random()*(i+1));
      [copy[i],copy[other]] = [copy[other],copy[i]];
    }
    return copy;
  }
  function reset() {
    replaying = false;
    shareId = '';
    expanded.clear();
    log.length = preferences.length = questionIndex = 0;
    displayOrder = shuffle(travelProfiles.map(p => p.id));
    roleOrder = shuffle(Object.keys(TravelModel.roleNames));
  }
  function option(q) { return log.find(a => a.q===q)?.c; }
  function entry(answer) { return TravelModel.scene(answer.q,answer.group).choices[answer.c]; }
  function illustration(view) {
    if (view==='interlude') return {act:3,src:whistleInterlude.art,order:4.5};
    if (view==='act') {
      const q = TravelModel.next(log), act = travelScenes[q].act;
      return {act,src:locations[q].art || 'scene-'+act+'.webp',order:log.length+1};
    }
    return {act:0,src:['portrait','explore','shelf','library'].includes(view) ? 'scene-dawn-flask.webp' : 'road.png',order:0};
  }
  function setPlate(place, caption, chapter) {
    plate.replaceChildren(el('div',chapter,'region'),el('h1',place),el('p',caption));
    scene.setAttribute('aria-label',place+'。'+caption);
  }
  const atSix = ['你转到车尾，高个子已经扯住大箱的绳子。','你放下灯赶到踏板边，高个子正扯着箱绳。','老人坐稳了。霍恩叫你到车尾搭把手，高个子已经抓住了箱绳。','你赶到车尾时，他正扯着大箱的绳子。'];
  const atEight = ['后车赶上前车时，伙计用没伤的那只手托住手腕，催你去看看米拉。','你从踏板跳下来，沿车侧跟上米拉。','你就在桥口。趁前车挪动，灰斗篷侧身从栏边挤了过去。后车赶上时，你也追到了前车尾旁。','你看见自己叫来的两人守着出口，才从车辕上下来。'];
  const atTen = ['你从前车的踏板上回望。','你还站在车侧。','你给干布打好结，抬头望向桥桩。','你从桥口回身，高个子还在桥栏边跟人推搡。'];
  const bridgeEcho = ['看见你指路的伙计，替你接下了木箱。','桥上你替他挡过一下的伙计，把灯举到你脚边。','前车伙计举起包好的手，朝你笑了笑。','看见你赶开高个子的伙计，给你留了条路。'];
  const ditchEcho = ['米拉摊开手里的纸，上面画着你们认过的三道刻痕。','药师送还那张迟送的单子，下面已经签收了。','米拉把你的湿靴挪到炭盆边。','你的毯子挂在廊下，药瓶底留下的圆印还看得见。'];
  function arrival(q, step) {
    let intro = step.intro.replace('{称呼}',() => nickname ? nickname+'，' : '');
    if (q===3 && option(2)!==3) intro = '霍恩招呼大家上车。'+intro;
    if (q===3 && option(2)===3) intro = intro.replace('出了门，','');
    if (q===4) {
      intro = intro.replace('米拉把认出的退烧药贴身收好。', [0,3].includes(option(3)) ? '' : '米拉摸到三道刻痕，把退烧药贴身收好。');
      if (option(3)===3) intro = intro.replace('霍恩正把','你收起岸上的毯子，放回车座旁。霍恩正把');
      if (option(3)!==1) intro = '霍恩朝坡上挥了挥手，让前车先走。'+intro;
    }
    if (q===6) intro = atSix[option(5)]+intro;
    if (q===7 && option(6)===2) intro = intro.replace('大箱搁稳了。','大箱搁稳了。伙计系紧箱绳，抽出毯卷扔回车座旁。');
    if (q===8) intro = atEight[option(7)]+intro.replace('霍恩赶到车尾跟前才勒住马。','霍恩赶着后车上了桥，快到前车车尾时勒住了马。');
    if (q===9 && option(8)===2) intro = '伙计自己压住袖口，让你腾出手来。'+intro;
    if (q===10) {
      intro = atTen[option(9)]+intro;
      if ([0,3].includes(option(9))) intro = intro.replace('高个子还夹在车旁的人堆里','高个子被拦在桥栏旁');
    }
    if (q===11) intro = intro.replace('守桥人递过桥桩上的粗绳。','守桥人坐在后车靠桥桩的一侧，用好手把桩上的粗绳挑给了你。');
    if (q===12) intro = intro.replace('车轮回到了桥面。','几个人合力拉正车轮，霍恩把后车赶上了对岸。').replace('到了后门，','到了礼拜堂后门。'+bridgeEcho[option(9)]+'门闩卡着，');
    if (q===14 || q===15) intro = '后门已经打开，霍恩把余下的瓶子送了进去。'+intro;
    if (q===16 || q===17) intro = intro.replace('坡下',ditchEcho[option(3)]+'坡下');
    return intro;
  }
  function sceneOption(q,group,c) {
    const [text,effect] = TravelModel.scene(q,group).choices[c];
    if (q===9 && c===0 && option(7)===3) return ['我从前车踏板指给守在出口的两人看，高个子还在车旁。',effect];
    if (q===10 && group==='role' && c===3 && option(7)===3) return ['我举灯给出口那两个伙计照亮车轮旁的空当。','灯光落在湿木板上，两人看清了能下脚的地方。'];
    if (q===10 && group==='role' && c===2 && [0,3].includes(option(9))) return ['我守着桥栏，叫高个子离马车远些。','他留在栏边。扶车的人终于腾出了手。'];
    return [text,effect];
  }
  function previous() {
    pick = null;
    preferences.length = questionIndex = 0;
    if (screen==='act' && log.at(-1)?.q===4) {go('interlude');return;}
    if (!log.length) {go('prologue');return;}
    log.pop();
    go('act');
  }
  function readAct() {
    const q = TravelModel.next(log);
    const group = q===10 ? TravelModel.followup(log) : null;
    const step = TravelModel.scene(q,group), art = locations[q];
    const chapter = '第'+actNumbers[step.act-1]+'幕';
    setPlate(art.place || step.title,art.caption, '东瘟疫之地　／　'+chapter);
    paper.dataset.question = String(q);
    paper.append(el('div',chapter+'　／　抉择 '+(log.length+1),'chapter'),el('h2',step.title));
    if (log.length && q!==5) note(log.at(-1).effect,'arrival');
    paper.append(el('p',arrival(q,step)),el('p',step.question));
    const buttons = zone('answers');
    step.choices.forEach((_,c) => {
      const [text,effect] = sceneOption(q,group,c);
      buttons.append(btn(text, () => {
        log.push({q,c,group,text,effect});
        go(q===4 ? 'interlude' : TravelModel.next(log) ? 'act' : 'portrait');
      },'choice'));
    });
    zone().append(btn(q===5 ? '返回幕间' : log.length ? '返回上一步' : '回到序幕',previous,'link'));
  }
  function interlude() {
    setPlate(whistleInterlude.place,whistleInterlude.caption,'第三幕　／　幕间');
    heading('东瘟疫之地　／　坡顶',whistleInterlude.title,log.at(-1).effect);
    note('轮子爬上木板，霍恩在坡顶停了车。大伙把散在手里的瓶子放回敞口箱。米拉把退烧药单独装进系红线的小药囊，扣在腰间。','');
    whistleInterlude.paragraphs.slice(1).forEach(p => note(p,''));
    zone().append(btn('跟着车辙往木桥走',()=>go('act'),'gold'),btn('返回第二幕',previous,'link'));
  }
  function journal() {
    const detail = el('details');
    detail.append(el('summary','翻看沿路的 '+log.length+' 笔记录'));
    const list = el('ol','','diary');
    log.forEach(a => {
      const li = el('li');
      li.append(el('strong',travelScenes[a.q].title),el('p',a.text),el('small',a.effect));
      list.append(li);
    });
    detail.append(list);
    paper.append(detail);
  }
  function quote(q) {
    const a = log.find(s => s.q===q);
    return a ? '《'+travelScenes[q].title+'》里，你选了「'+a.text+'」' : '';
  }
  const styleNotes = {接手:'有活压在眼前，你肯亲手接过来。',观察:'你留心旁人没顾上的地方。',顾人:'你看见了身边谁需要歇一口气。',就地取材:'你会给手边的东西找到新用处。',交接:'东西交到谁手里，你愿意照看到最后。',预备:'你会替后来的人早做一点准备。',持续:'一件事有人一直照看着，别人就能腾出手。'};
  function openBook(book) {
    pick = book;
    go('result');
  }
  function appendEvidence(parent, result, row, answers) {
    const questions = new Set([...result.events[row.profile.role].values()].map(qs=>qs[0]));
    row.scenes.forEach(q=>questions.add(q));
    parent.append(el('h4','这次为什么推荐'));
    parent.append(el('p',row.profile.description));
    questions.forEach(q=>parent.append(el('p',quote(q),'record')));
    if (!row.scenes.length) parent.append(el('p','这一路的选择还不足以单独区分这个专精。'));
    row.agrees.forEach(i=>parent.append(el('p','相近的玩法偏好：「'+TravelModel.questions[i][1][answers[i]]+'」','record')));
    row.differs.forEach(i=>parent.append(el('p','不同的玩法偏好：「'+TravelModel.questions[i][1][answers[i]]+'」','record')));
  }
  function recommendations(result, title, answers) {
    const rows = new Map(result.groups.flatMap(group => group.candidates.map(row => [row.profile.id,row])));
    const panel = el('section', '', 'v2-recommendations');
    const label = el('h3', title);
    label.id = 'v2-result-title';
    panel.setAttribute('aria-labelledby', label.id);

    const sharing = el('section','','v2-sharing');
    const shareTitle = el('h3','分享我的测试结果');
    shareTitle.id = 'v2-share-title';
    sharing.setAttribute('aria-labelledby',shareTitle.id);
    const select = el('select');
    select.id = 'v2-share-spec';
    const selectLabel = el('label','要分享的专精');
    selectLabel.htmlFor = select.id;
    const placeholder = el('option','选一本手记生成邀请卡');
    placeholder.value = '';
    placeholder.disabled = true;
    select.append(placeholder);
    const controls = el('div');
    sharing.append(shareTitle,selectLabel,select,controls);
    function showShare(id) {
      select.value = id;
      shareId = id;
      controls.replaceChildren();
      paper.querySelector('.status[role="status"]')?.remove();
      resultSharing(null,null,controls,endings.get(id));
    }
    select.onchange = () => showShare(select.value);
    function focusShare() {
      select.focus({preventScroll:true});
      sharing.scrollIntoView({block:'start'});
    }
    const meta = el('div','','row v2-result-meta');
    meta.append(el('span',result.state+' · '+rows.size+' 个专精','muted'),btn('分享测试结果',focusShare,'link'));
    panel.append(label,meta);
    const names = el('div','','v2-spec-list');
    for (const id of displayOrder) {
      const row = rows.get(id);
      if (!row) continue;
      const book = endings.get(id);
      const name = book.job+' · '+book.spec;
      const option = el('option',name);
      option.value = id;
      select.append(option);
      const card = el('details','','v2-candidate');
      const summary = el('summary',name);
      const icon = el('img');
      icon.src = iconUrl(book);
      icon.alt = '';
      summary.prepend(icon);
      const body = el('div','','v2-candidate-body');
      body.append(el('p',specializationPortraits[id].summary));
      body.append(btn('分享这本手记',()=>{showShare(id);focusShare();}));
      appendEvidence(body,result,row,answers);
      const more = el('details');
      more.append(el('summary','八维能力与人物手记'));
      more.addEventListener('toggle',()=>{
        if (more.open && more.childElementCount===1) more.append(specializationGuide(book));
      });
      body.append(more);
      card.append(summary,body);
      card.open = expanded.has(id);
      card.addEventListener('toggle',()=>{
        if (!card.isConnected) return;
        if (card.open) expanded.add(id);
        else expanded.delete(id);
      });
      names.append(card);
    }
    panel.append(names);
    paper.append(panel);
    select.value = '';
    if (rows.has(shareId)) showShare(shareId);
    return sharing;
  }
  function portrait() {
    setPlate('礼拜堂的晨光','药到了。守夜的人把空白的一页留给了你。','东瘟疫之地　／　终幕');
    heading('第一阶段　／　冒险手记','天亮时，霍恩记下了你',log.at(-1).effect);
    const reading = TravelModel.analyze(log);
    const sharing = recommendations(reading,'从这段冒险看，你可以尝试',[]);
    zone().append(btn(preferences.length ? '再看我的玩法偏好' : '探索玩法偏好',()=>{questionIndex=0;go('explore');},'gold'),
      btn('只看故事推荐',()=>{preferences.length=0;pick=null;go('shelf');}));
    if (replaying) {
      note('这页回放一份构造答卷。下方可以逐题查看当时选了什么。');
      zone().append(btn('从序幕亲自走一遍',start,'link'));
    }
    const styles = new Map();
    log.forEach(a => {
      const style = entry(a)[2];
      if (style) styles.set(style,[...(styles.get(style)||[]),a]);
    });
    const maximum = Math.max(...[...styles.values()].map(group=>group.length));
    for (const [style, list] of styles) if (list.length === maximum) {
      note(styleNotes[style],'arrival'); note(quote(list[0].q));
    }
    paper.append(el('h3','遇险时的选择'));
    for (const role of roleOrder.filter(r=>reading.leaders.includes(r))) {
      const sites=reading.events[role];
      note(TravelModel.roleNames[role]+'　·　'+sites.size+' 处现场','arrival');
      sites.forEach(qs=>note(quote(qs[0])));
    }
    journal();
    zone().append(btn('改最后一次选择',previous,'link'));
    paper.append(sharing);
  }
  function explore() {
    const [prompt,options] = TravelModel.questions[questionIndex];
    heading('第二阶段　／　玩法偏好 '+(questionIndex+1)+' / '+TravelModel.questions.length,prompt,'');
    const labels = [...options,'两边都行，或还没想好'];
    const buttons = zone('answers');
    labels.forEach((text,i) => {
      const value = i===options.length ? -1 : i;
      const button = btn(text,()=>{
        preferences[questionIndex]=value;pick=null;
        if (questionIndex+1===TravelModel.questions.length) go('shelf');
        else {questionIndex++;go('explore');}
      },'choice');
      button.setAttribute('aria-pressed',String(preferences[questionIndex]===value));
      buttons.append(button);
    });
    zone().append(btn('返回上一步',()=>{if (questionIndex) {questionIndex--;go('explore');} else go('portrait');},'link'),
      btn('跳过整个探索',()=>{preferences.length=0;pick=null;go('shelf');},'link'));
  }
  function shelf() {
    const result = TravelModel.analyze(log,preferences);
    heading('旅程之后','你的职业测试结果',preferences.some(v=>v>=0)
      ? '根据你的冒险选择和玩法偏好，展开专精可以对照玩法和答题依据。'
      : '这次只参考了路上的选择。展开专精可以对照玩法和答题依据。');
    const sharing = recommendations(result,'本次推荐的职业与专精',preferences);
    if (result.leaders.length>1) note('你在不同现场做过这些事：'+roleOrder.filter(r=>result.leaders.includes(r)).map(r=>TravelModel.roleNames[r]).join('、')+'。');
    if (result.stated) note('你想尝试「'+TravelModel.roleNames[result.stated]+'」。'+(result.conflict ? '路上的行动还指向其他方向，两边都保留了。' : ''));
    if (result.state!=='明确推荐' && result.groups.every(g=>g.candidates.length===1)) {
      note('目前线索有限，你也可以去书架看看其他玩法。');
    }
    zone().append(btn('翻阅全部 40 本手记',()=>go('library')),btn('调整玩法偏好',()=>{questionIndex=0;go('explore');}),btn('回看冒险画像',()=>go('portrait'),'link'));
    paper.append(sharing);
  }
  function library() {
    heading('手记书架','职业手记','上方是你的测试结果，下方可以翻阅全部 40 本手记。');
    const sharing = recommendations(TravelModel.analyze(log,preferences),'本次推荐的职业与专精',preferences);
    paper.append(el('h3','全部职业手记'));

    for (const role of roleOrder) {
      const books=displayOrder.filter(id=>travelProfiles.find(p=>p.id===id).role===role);
      const shelf=el('details','','v2-group');
      shelf.append(el('summary',TravelModel.roleNames[role]+'　·　'+books.length+' 本'));
      const list=el('div','','answers');
      for (const id of books) {
        const book=endings.get(id);
        list.append(btn(book.job+' · '+book.spec,()=>openBook(book),'choice'));
      }
      shelf.append(list);paper.append(shelf);
    }
    zone().append(btn('回到本次推荐',()=>go('shelf'),'link'));
    paper.append(sharing);
  }
  function selected() {
    showPlate(pick);
    const byline=el('span','','plate-byline');plate.append(byline);
    heading('你选读的手记',pick.job+' · '+pick.spec,'下方八维图介绍这本手记对应的玩法。');
    const result = TravelModel.analyze(log,preferences);
    const group = result.groups.find(g=>g.candidates.some(c=>c.profile.id===pick.id));
    if (group) {
      const row = group.candidates.find(c=>c.profile.id===pick.id);
      appendEvidence(paper,result,row,preferences);
    } else {
      note('这本是你从全部职业手记中自行挑选的。');
    }
    const back = () => go('library');
    zone().append(btn('回到全部职业手记',back,'link'));
    paper.append(specializationGuide(pick));
    resultSharing(byline,back);
  }
  const views = {act:readAct,interlude,portrait,explore,shelf,library,result:selected};
  const savedKey = 'wowbutler.trial.v2.books';
  function bookmarks() {
    try {
      const data = JSON.parse(localStorage.getItem(savedKey)||'[]');
      return Array.isArray(data) ? data.filter(b=>b && endings.has(b.id) && typeof b.name==='string') : [];
    } catch { return []; }
  }
  function saveControls(row,book) {
    row.append(btn('保存到本机书架',()=>{
      const books = bookmarks().filter(b=>b.id!==book.id);
      books.push({id:book.id,name:nickname});
      try {
        localStorage.setItem(savedKey,JSON.stringify(books));
        status('这本手记已放进书架，下次从序幕就能翻到。');
      } catch {status('当前浏览器无法保存书架。你仍可保存 PNG 或复制邀请链接。');}
    }));
  }
  function savedShelf() {
    heading('本机书架','我留下的手记','点开一本就能重读，也能把它寄给朋友。');
    for (const b of bookmarks()) {
      const book = endings.get(b.id);
      zone().append(btn(book.job+' · '+book.spec+(b.name?'　／　'+b.name:''),()=>{
        shared={ending:book,nickname:b.name};go('invite');
      }));
    }
    zone().append(btn('回到序幕',start,'link'));
  }
  function render(view) {
    if (['act','explore'].includes(view)) {
      shareId = '';
      expanded.clear();
    }
    paper.dataset.view=view;
    delete paper.dataset.question;
    if (view==='prologue') {
      prologue.querySelector('.v2-saved')?.remove();
      if (bookmarks().length) prologue.append(btn('翻开本机书架',()=>go('savedShelf'),'v2-saved'));
    }
    if (['explore','shelf','library'].includes(view)) {
      setPlate('天亮后的礼拜堂','药车卸了货，米拉终于能在火边坐一会儿。','东瘟疫之地　／　旅程之后');
    }
    if (view==='savedShelf') {savedShelf();return true;}
    if (!views[view]) return false;
    views[view]();
    return true;
  }
  function replay(sequence) {
    // A review link contains choices only. It uses the live route and has no result ID.
    if (!/^[1-4]{13,14}$/.test(sequence || '')) return;
    for (const digit of sequence) {
      const q=TravelModel.next(log);
      if (!q) {reset();return;}
      const group=q===10 ? TravelModel.followup(log) : null;
      const c=Number(digit)-1;
      const [text,effect]=sceneOption(q,group,c);
      log.push({q,c,group,text,effect});
    }
    if (TravelModel.next(log)) {reset();return;}
    replaying=true;
    const address=new URL(location.href);
    address.searchParams.delete('replay');
    history.replaceState(null,'',address);
    go('portrait');
  }
  return {reset,render,illustration,saveControls,replay};
}
