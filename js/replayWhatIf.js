'use strict';
window.ReplayWhatIf=(()=>{
 const copy={
 title:'差一点就过了|差一點就過了|Closing the gap|처치까지 남은 피해',
 gap:'首领剩余生命（点）|首領剩餘生命（點）|Remaining boss HP|남은 우두머리 생명력',
 dps:'末段团队有效 DPS（可选）|末段團隊有效 DPS（選填）|Final raid DPS (optional)|마지막 공격대 DPS (선택)',
 need:'请填经核实的击杀缺口。仅凭百分比无法计算。|請填已核實的擊殺缺口，僅有百分比無法計算。|Enter a verified gap. A percentage alone is insufficient.|확인된 부족 피해량을 입력하세요. 비율만으로 계산할 수 없습니다.',
 hint:'手动模拟 · 仅计同一有效目标、互不冲突的增量。存活只算阵亡到战复或停手的窗口，正常发挥看同阶段全窗。每人只选一种。|手動模擬 · 僅計同一有效目標、互不衝突的增量。存活只算陣亡到戰復或停手，正常發揮看同階段全窗。每人只選一種。|Manual simulation. Use independent gains on one target. Survival covers death to revive or stop. Normal output covers the same phase. One option per player.|수동 모의 계산입니다. 같은 대상에 독립적인 증가량만 사용하세요. 생존은 사망부터 부활 또는 중단까지, 평소 성과는 같은 단계 전체입니다. 한 명당 하나만 선택하세요.',
 survive:'如果存活|如果存活|Survival|생존 가정',
 normal:'正常发挥|正常發揮|Normal output|평소 성과',
 actual:'该窗口实际伤害|該時段實際傷害|Actual window damage|구간 실제 피해',
 ref:'假设伤害，或至少 5 个可比窗口总量（逗号分隔）|假設傷害，或至少 5 個可比時段總量（逗號分隔）|Assumed damage or 5+ comparable totals, comma separated|가정 피해량 또는 비교 구간 총량 5개 이상 (쉼표 구분)',
 gain:'补充伤害|補充傷害|Extra damage|추가 피해',
 left:'仍差|仍差|Still short|부족',
 enough:'已覆盖，富余|已涵蓋，超出|Covered · surplus|충족 · 초과',
 minimum:'最少补救组合|最少補救組合|Smallest combination|최소 조합',
 apply:'选用组合|選用組合|Apply combination|조합 적용',
 clear:'取消全部勾选|取消全部勾選|Clear selection|선택 해제',
 insufficient:'已填增量不足|已填增量不足|Entered gains fall short|입력한 증가량 부족',
 missing:'请补全实际值与假设值，历史样本至少 5 个|請補全實際值與假設值，歷史樣本至少 5 個|Enter actual and assumed totals or at least 5 samples|실제값 및 가정값 또는 표본 5개 이상 필요',
 assumed:'手动假设|手動假設|Assumption|가정',
 median:'样本中位数|樣本中位數|Sample median|표본 중앙값',
 note:'仅按已填角色估算，不重演阶段与队友行为，覆盖缺口不保证击杀。|僅按已填角色估算，不重演階段與隊友行為，涵蓋缺口不保證擊殺。|Entered players only. Phases and teammate behavior are unchanged. Coverage does not guarantee a kill.|입력된 플레이어만 계산합니다. 단계와 팀원 행동은 그대로이며 처치가 보장되지 않습니다.'
 };
 const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
 const number=s=>/^\d{1,15}$/.test(s?.trim())?Number(s):null;
 let key,state;
 function mount(box,data,language){
   const {fight,actors,result}=data;
   if(fight.kill!==false||result.partial)return;
   const next=[fight.code,fight.id,fight.revision].join('/');
   if(next!==key){key=next;state={players:new Map()}}
   const t=k=>copy[k].split('|')[language];
   const fmt=n=>n.toLocaleString(document.documentElement.lang,{maximumFractionDigits:2});
   const panel=el('section');panel.className='card simulation';
   const status=el('h3'),combo=el('p'),rows=el('div'),controls=[];
   status.setAttribute('aria-live','polite');
   const apply=el('button',t('apply')),clear=el('button',t('clear'));
   apply.className=clear.className='btn btn-sm';
   function field(parent,obj,k,label){
     const wrap=el('label',t(label)),input=el('input');
     input.value=obj[k]??'';input.maxLength=k==='ref'?600:15;
     if(k!=='ref')input.inputMode='numeric';
     input.oninput=()=>{obj[k]=input.value;update()};
     wrap.append(input);parent.append(wrap);
   }
   const inputs=el('div');inputs.className='sim-fields';
   field(inputs,state,'gap','gap');field(inputs,state,'dps','dps');
   panel.append(el('h2',t('title')),inputs,status,combo,apply,clear,el('p',t('hint')),rows,el('small',t('note')));
   box.append(panel);
   for(const a of actors){
     const death=result.deaths.find(d=>d.actor===a.id);
     if(!state.players.has(a.id))state.players.set(a.id,{mode:death?'survive':'normal',survive:{},normal:{}});
     const p=state.players.get(a.id),row=el('div'),label=el('label'),check=el('input'),mode=el('select'),fields=el('div'),out=el('small');
     const name=a.name+' #'+a.id;
     row.className='sim-player';fields.className='sim-fields';
     check.type='checkbox';check.checked=!!p.selected;
     label.append(check,' '+name+(death?' · '+fmt(death.time/1000)+' s':''));
     mode.ariaLabel=name;
     if(death)mode.add(new Option(t('survive'),'survive'));
     mode.add(new Option(t('normal'),'normal'));mode.value=p.mode;
     function rebuild(){
       fields.replaceChildren();
       for(const k of ['actual','ref'])field(fields,p[p.mode],k,k);
     }
     mode.onchange=()=>{p.mode=mode.value;rebuild();update()};
     check.onchange=()=>{p.selected=check.checked;update()};
     rebuild();row.append(label,mode,fields,out);rows.append(row);
     controls.push({p,name,check,out});
   }
   function update(){
     const gap=number(state.gap),dps=number(state.dps);
     let sum=0,invalid=false;
     const gains=[];
     for(const c of controls){
       const {p,out}=c,values=p[p.mode],actual=number(values.actual);
       const refs=(values.ref||'').split(/[,，]/).map(number);
       const valid=actual!==null&&!refs.includes(null)&&(refs.length===1||refs.length>=5);
       if(!valid){out.textContent=p.selected||values.ref?t('missing'):'';invalid||=!!p.selected;continue}
       const estimate=refs.length===1?refs[0]:window.ReplayMath.scenario({gap:0,residual:actual,reference:refs}).median;
       const gain=Math.max(0,estimate-actual);
       out.textContent=t(refs.length===1?'assumed':'median')+' '+fmt(estimate)+' · '+t('gain')+' +'+fmt(gain);
       if(p.selected)sum+=gain;
       if(gain)gains.push({c,gain});
     }
     status.textContent=!gap?t('need'):invalid?t('missing'):t('gain')+' +'+fmt(sum)+' · '+t(sum>=gap?'enough':'left')+' '+fmt(Math.abs(gap-sum))+(dps&&gap>sum?' ≈ '+fmt((gap-sum)/dps)+' s':'');
     gains.sort((a,b)=>b.gain-a.gain);
     const n=gap&&window.ReplayMath.scenario({gap,independentGains:gains.map(x=>x.gain)}).minCount;
     const best=gains.slice(0,n||0).map(x=>x.c);
     combo.textContent=!gap?'':!n?t('insufficient'):t('minimum')+' ('+n+') · '+best.map(c=>c.name).join(' + ');
     apply.disabled=!n;apply.onclick=()=>select(best);
   }
   function select(chosen){
     for(const c of controls)c.check.checked=c.p.selected=chosen.includes(c);
     update();
   }
   clear.onclick=()=>select([]);update();
 }
 return {mount};
})();
