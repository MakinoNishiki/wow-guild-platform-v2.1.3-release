'use strict';
const {quantile}=require('./scenarios.cjs');
// 限单队、单规则分区。仅空闲接收脱敏施放计数。
function partition(id,idle){
  const casts=new Map();
  function add(key,{hits,eligible}){
    if(!idle()||!Number.isInteger(hits)||!Number.isInteger(eligible)||hits<0||eligible<1||hits>eligible)return false;
    casts.set(key,hits/eligible);return true;
  }
  function profile(){
    const uniqueCasts=casts.size;
    const coverage=uniqueCasts?quantile([...casts.values()].sort((a,b)=>a-b),.5):null;
    const candidate=uniqueCasts>=10&&coverage>=.9?'high_coverage':null;
    return {id,uniqueCasts,coverage,candidate,shared:false,verified:false};
  }
  return {add,profile,revoke:key=>casts.delete(key)};
}
module.exports={partition};
