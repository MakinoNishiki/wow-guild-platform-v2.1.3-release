'use strict';
(()=>{
const $=id=>document.getElementById(id);
const words={
 prior:'同报告既往场次 · 首减 / 死亡数|同報告過往場次 · 首次死亡 / 死亡數|Earlier attempts · first death / deaths|이전 전투 · 첫 사망 / 사망 수',
 review:'下一把前核对重复受击时的减伤与分工|下次前核對重複受擊時的減傷與分工|Review defensives and assignments during repeated hits|반복 피격 시 생존기와 임무 확인',
 title:'灭团研究所|滅團研究所|Raid review|공격대 분석',
 read:'读取团本报告|讀取團隊報告|Read raid report|공격대 보고서 읽기',
 chars:'我的战斗记录|我的戰鬥記錄|My fights|내 전투',
 cancel:'取消订阅|取消訂閱|Unsubscribe|구독 취소',
 team:'团队|團隊|Team|공격대',
 wipe:'未击杀|未擊殺|Wipe|전멸',kill:'击杀|擊殺|Kill|처치',
 action:'分析|分析|Analyze|분석',source:'原场次|原場次|Open fight|원본',
 deaths:'死亡记录|死亡紀錄|Deaths|사망 기록',first:'首减|首次死亡|First death|첫 사망',
 hits:'重复受击|重複受擊|Repeated hits|반복 피격',
 blow:'致死技能|致死技能|Killing blow|사망 원인',
 priorHits:'死前 5 秒内记录的受击|死亡前 5 秒內記錄的受擊|Recorded hits in the last 5 seconds|사망 전 5초간 기록된 피격',
 note:'次数包含连续伤害，不能据此判断是否可躲。|次數包含連續傷害，無法據此判斷能否躲避。|Counts can include periodic damage and do not establish avoidability.|지속 피해가 포함될 수 있어 회피 가능 여부를 판단할 수 없습니다.',
 partial:'缺页，仅显示已观察事件|缺頁，僅顯示已觀察事件|Partial log|불완전한 기록',
 empty:'无可确认记录|無可確認記錄|No confirmed records|확인된 기록 없음',
 ready:'公开正式服团本 · 点击单场分析|公開正式服團隊 · 點選單場分析|Public retail raids · select one fight|공개 일반 서버 공격대 · 전투 선택',
 running:'分析中，可关页|分析中，可關頁|Running · safe to close|분석 중 · 닫아도 됩니다',
 queued:'排队中，可关页|排隊中，可關頁|Queued · safe to close|대기 중 · 닫아도 됩니다',
 loading:'读取中…|讀取中…|Loading…|불러오는 중…',
 LINK:'请检查 WCL 链接|請檢查 WCL 連結|Check WCL URL|WCL 링크 확인',
 DENIED:'报告不可访问或权限不足|報告無法存取或權限不足|Access unavailable|접근 불가',
 SCOPE:'限正式服普通、英雄、史诗团本|限正式服一般、英雄、傳奇團隊|Retail normal, heroic or mythic raids only|일반·영웅·신화 공격대만 지원',
 UPLOAD:'仍在上传|仍在上傳|Uploading|업로드 중',
 UPDATED:'报告有更新，请重读|報告已更新，請重讀|Report updated · reload|변경됨 · 다시 읽기',
 EXPIRED:'订阅过期，请重选|訂閱過期，請重選|Expired · select again|만료 · 다시 선택',
 BUSY:'已有任务，请等待|已有任務，請等待|Wait for current analysis|현재 분석 대기',
 RATE:'请求受限，请稍后重试|請求受限，請稍後重試|Rate limited · retry later|요청 제한 · 나중에 재시도',
 FULL:'队满或繁忙，请稍后重试|佇列已滿，稍後重試|Busy · retry later|사용 중 · 나중에 재시도',
 timeout:'分析超时，请重试|分析逾時，請重試|Timeout · retry|시간 초과 · 재시도',
 NETWORK:'读取失败，请重试|讀取失敗，請重試|Read failed · retry|읽기 실패 · 재시도',
 DEATHS:'死亡表缺失或不完整，请核对原场次|死亡表缺失或不完整，請核對原場次|Incomplete death table · check original fight|사망 기록 불완전 · 원본 확인',
 ROSTER:'无法确认参战名单|無法確認參戰名單|Roster unavailable|명단 확인 불가',
 OFF:'分析已暂停|分析已暫停|Analysis paused|분석 중단',
 LIMIT:'超过分析预算|超過分析預算|Analysis limit exceeded|분석 한도 초과'
};
const browser=/^zh-(TW|HK|MO|Hant)/i.test(navigator.language)?1:/^en/.test(navigator.language)?2:/^ko/.test(navigator.language)?3:0;
let region,rows=[],data,actor=0,msg='ready',position='',id,timer,controller,wait=800;
$('lang').value=localStorage.replayLanguage||'';
const language=()=> $('lang').value===''?({CN:0,TW:1,US:2,EU:2,KR:3}[region]??browser):+$('lang').value;
const t=k=>(words[k]||words.NETWORK).split('|')[language()];
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
function button(key,onclick){return Object.assign(el('button',t(key)),{className:'btn',onclick})}
const url=f=>'https://www.warcraftlogs.com/reports/'+encodeURIComponent(f.code)+'#fight='+f.id;
const link=f=>Object.assign(el('a',t('source')),{href:url(f),target:'_blank',rel:'noreferrer'});
function describe(f){
 const time=new Date(f.start).toISOString().slice(0,19).replace('T',' ');
 return time+' UTC · '+f.name+' #'+f.id+' · D'+f.difficulty+' · '+f.duration/1000+' s · '+(f.kill==null?'?':t(f.kill?'kill':'wipe'));
}
function render(){
 document.documentElement.lang=['zh-CN','zh-TW','en','ko'][language()];
 document.querySelectorAll('[data-t]').forEach(n=>n.textContent=t(n.dataset.t));
 if($('chars').length)$('chars').options[0].text=t('chars');
 $('status').textContent=t(msg)+position;
 $('cancel').hidden=!id||!!data;
 $('list').replaceChildren();
 for(const f of rows){
   const row=el('article',describe(f));
   row.append(link(f),button('action',()=>start(f)));
   $('list').append(row);
 }
 const box=$('result');
 const opened=[...box.querySelectorAll('details[open]')].map(x=>x.id);
 box.replaceChildren();
 if(!data)return;
 const {fight,actors,result}=data;
 const sel=el('select','');
 sel.ariaLabel=t('team');
 sel.add(new Option(t('team'),'0'));
 for(const a of actors)sel.add(new Option(a.name+' · '+a.server+' #'+a.id,a.id));
 sel.value=String(actor);
 sel.onchange=()=>{actor=+sel.value;render()};
 box.append(el('h2',fight.name),el('p',describe(fight)+' · '+fight.region+' · r'+fight.revision),sel,link(fight));
 window.ReplayWhatIf.mount(box,data,language());
 if(!actor&&data.prior.length){
   box.append(el('h3',t('prior')+' (n='+data.prior.length+')'));
   for(const r of data.prior)box.append(el('p','#'+r.id+' · '+(r.first==null?'—':r.first/1000+' s')+' / '+r.count),link({...fight,id:r.id}));
 }
 const hits=result.findings.filter(h=>!actor||h.actor===actor).sort((a,b)=>b.hits-a.hits);
 if(hits.length&&!result.partial){
   box.append(el('h3',t('review')),el('p',t('note')));
   for(const h of hits.slice(0,3))box.append(el('p',t('hits')+' · '+(h.name||'#'+h.spell)+' × '+h.hits+' · '+h.start/1000+' s · '+(actors.find(a=>a.id===h.actor)?.name||'#'+h.actor)));
 }
 const deaths=result.deaths.filter(d=>!actor||actor===d.actor);
 const evidence=el('details');evidence.id='evidence';evidence.open=opened.includes('evidence');
 evidence.append(el('summary',t('deaths')+' · '+deaths.length));box.append(evidence);
 for(const d of deaths){
   const detail=el('details','');
   detail.id='d'+d.actor+'-'+d.time;detail.open=opened.includes(detail.id);
   const name=actors.find(a=>a.id===d.actor)?.name||'#'+d.actor;
   detail.append(el('summary',(d.time===result.firstMs&&!result.partial?t('first')+' · ':'')+name+' · '+d.time/1000+' s'));
   if(d.killingBlow)detail.append(el('strong',t('blow')+' · '+d.killingBlow));
   if(d.priorHits?.length){
     detail.append(el('p',t('priorHits')));
     for(const h of d.priorHits)detail.append(el('p',h.name+' × '+h.hits));
   }
   detail.append(link(fight));evidence.append(detail);
 }
}
async function post(action,b,signal){
 const token=await window.CloudSync?.getAccessToken();
 const headers={'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const r=await fetch('/api/replay/'+action,{headers,signal,method:'POST',body:JSON.stringify(b)});
 const value=await r.json();
 if(value.error==='ADMIN_ONLY'){
   $('lab').hidden=true;
   location.replace('/');
 }
 if(!r.ok)throw Error(value.error);
 return value;
}
function reset(keep){
 clearTimeout(timer);controller?.abort();controller=new AbortController();
 if(!keep){data=null;msg='loading';position='';render()}
 return controller.signal;
}
async function run(fn,keep=false){
 const signal=reset(keep);
 try{await fn(signal)}catch(e){if(!signal.aborted){data=null;msg=e.message;render()}}
}
function poll(){
 if(!id)return;
 if(document.hidden){if(!data)msg='running';return}
 run(async signal=>{
   const s=await post('status',{id},signal);
   if(signal.aborted)return;
   if(data&&s.result&&JSON.stringify(data)===JSON.stringify(s))return;
   data=null;
   msg=s.error||s.status;
   if(s.result){
     data=s;region=s.fight.region;msg=s.result.partial?'partial':'ready';
     if(!s.actors.some(a=>a.id===actor))actor=0;
   }else if(['queued','running'].includes(msg)){
     position=s.position?' #'+s.position:'';
     timer=setTimeout(poll,wait=Math.min(6000,wait*1.5));
   }
   render();
 },!!data);
}
function start(f){
 run(async signal=>{
   const s=await post('submit',{url:url(f),fightId:f.id,revision:f.revision},signal);
   if(signal.aborted)return;
   localStorage.replayRef=id=s.id;actor=f.actor||0;wait=800;poll();
 });
}
function list(body){
 rows=[];
 run(async signal=>{
   const s=await post(body.character?'personal':'summary',body,signal);
   if(signal.aborted)return;
   region=s.region||s.fights[0]?.region;
   rows=s.fights.sort((a,b)=>Number(b.id===s.selected)-Number(a.id===s.selected));
   msg=rows.length?'ready':'empty';render();
 });
}
$('cancel').onclick=()=>run(async signal=>{
 try{await post('cancel',{id},signal)}catch(e){if(e.message!=='EXPIRED')throw e}
 if(signal.aborted)return;
 localStorage.removeItem('replayRef');id=null;msg='ready';render();
});
document.querySelector('form').onsubmit=e=>{e.preventDefault();list({url:$('url').value.trim()})};
$('lang').onchange=()=>{
 if($('lang').value)localStorage.replayLanguage=$('lang').value;
 else localStorage.removeItem('replayLanguage');
 render();
};
document.onvisibilitychange=()=>{if(document.hidden){clearTimeout(timer);if(data)controller?.abort()}else if(data||msg==='running'||msg==='queued')poll()};
window.addEventListener('storage',e=>{if(!e.key||e.key==='wow_raid_supabase'){ $('lab').hidden=true;location.reload() }});
async function init(){
 render();
 if(!localStorage.wow_raid_supabase)return location.replace('/');
 await window.CloudSync.init();
 await post('access',{});
 $('lab').hidden=false;
 document.title=t('title')+' · WoW Butler';
 id=localStorage.replayRef;
 if(location.hash){$('url').value=decodeURIComponent(location.hash.slice(1));history.replaceState(null,'',location.pathname);return list({url:$('url').value})}
 if(id)return poll();
 if(!localStorage.wow_raid_supabase)return;
 const {chars}=await post('personal',{});
 if(!chars.length)return;
 const c=$('chars');c.hidden=false;c.add(new Option(t('chars'),''));
 for(const a of chars)c.add(new Option(a.name+' · '+a.server,a.id));
 c.onchange=()=>{if(c.value)list({character:+c.value})};
 c.selectedIndex=1;c.onchange();
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('pagehide',()=>{$('lab').hidden=true});
init().catch(e=>{if($('lab').hidden)return location.replace('/');msg=e.message;render()});
})();
