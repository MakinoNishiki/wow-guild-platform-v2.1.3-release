'use strict';
(()=>{
// 只接受已校验可比性和互斥关系的窗口总量。
function quantile(sorted,p){
  const n=p*(sorted.length-1), i=Math.floor(n);
  return sorted[i]+(sorted[Math.ceil(n)]-sorted[i])*(n-i);
}
const amount=n=>Number.isFinite(n)&&n>=0;
function scenario({gap,reference,residual,independentGains,dps}){
  if(!amount(gap))return {reason:'unknown_gap'};
  if(reference){
    if(reference.length<5||!reference.every(amount)||!amount(residual))
      return {increment:null,reason:'insufficient_samples'};
    const sorted=reference.slice().sort((a,b)=>a-b);
    const [p25,median,p75]=[.25,.5,.75].map(p=>quantile(sorted,p));
    const increment=Math.max(0,median-residual);
    return {p25,median,p75,increment,surplus:Math.max(0,increment-gap),
      remaining:Math.max(0,gap-increment),guaranteedKill:false};
  }
  if(!independentGains?.every(amount))return {reason:'invalid_gains'};
  const gains=independentGains.slice().sort((a,b)=>b-a);
  let sum=0,n=0;
  while(sum<gap&&n<gains.length)sum+=gains[n++];
  return {minCount:sum>=gap?n:null,surplus:Math.max(0,sum-gap),
    equivalentSeconds:amount(dps)&&dps>0?gap/dps:null};
}
if(typeof module==="object")module.exports={scenario,quantile};
else window.ReplayMath={scenario,quantile};

})();
