'use strict';
const {randomBytes,createHash}=require('node:crypto');
const token=()=>randomBytes(24).toString('hex');
const digest=s=>createHash('sha256').update(s).digest('hex');
function fail(code){throw Object.assign(Error(code),{code})}

function createReplayScheduler({execute,timeoutMs=60000,now=Date.now,paused=()=>false,ttl=1800000}){
  const jobs=new Map(), subscriptions=new Map(), queue=[], active=new Set();
  const stats={runs:0,hits:0,joins:0,timeouts:0};
  function prune(){
    for(const [key,j] of jobs) if(j.expiry<=now())jobs.delete(key);
    for(const [id,s] of subscriptions) if(s.expiry<=now()||s.job.expiry<=now())subscriptions.delete(id);
  }
  async function run(j){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),timeoutMs);
    active.add(j);stats.runs++;j.status='running';
    const deadline=now()+timeoutMs;
    try{
      const result=await execute(j.input,controller.signal);
      if(Buffer.byteLength(JSON.stringify(result))>131072)fail('LIMIT');
      j.status='completed';j.result=result;
    }catch(e){
      j.status='failed';j.error=['DEATHS','DENIED','UPDATED','LIMIT','RATE','NETWORK'].includes(e.code)?e.code:'NETWORK';
    }finally{
      clearTimeout(timer);
      if(controller.signal.aborted||now()>=deadline){
        stats.timeouts++;j.status='timeout';delete j.result;
      }
      j.expiry=now()+ttl;
      if(j.status!=='completed'||j.result.partial)jobs.delete(j.key);
      active.delete(j);pump();
    }
  }
  function pump(){
    while(queue.length&&active.size<3&&!paused())void run(queue.shift());
  }
  setInterval(()=>{prune();pump()},2000).unref();
  function get(owner,id){
    prune();
    const s=subscriptions.get(id);
    if(!s||s.owner!==owner)fail('EXPIRED');
    return s.job;
  }
  function submit(owner,key,input,account=owner){
    prune();
    let job=jobs.get(key);
    for(const [id,s] of subscriptions){
      if(s.account!==account)continue;
      if(s.job===job&&s.owner!==owner)continue;
      if(s.job===job)return {id};
      if(!s.job.expiry)fail('BUSY');
    }
    if(subscriptions.size>=2048)fail('FULL');
    if(!job){
      if(paused()||queue.length>=10||jobs.size>=128)fail('FULL');
      job={key,input,status:'queued'};
      jobs.set(key,job);queue.push(job);
    }else stats[job.expiry?'hits':'joins']++;
    const id=token();
    subscriptions.set(id,{owner,account,job,expiry:now()+86400000});
    pump();return {id};
  }
  function cancel(owner,id){
    const j=get(owner,id);
    subscriptions.delete(id);
    if(j.status==='queued'&&![...subscriptions.values()].some(s=>s.job===j)){
      jobs.delete(j.key);queue.splice(queue.indexOf(j),1);
    }
  }
  function status(owner,id){
    const j=get(owner,id);
    return {status:j.status,result:j.result,error:j.error,position:queue.indexOf(j)+1,nextPollMs:1000};
  }
  return {submit,status,cancel,get,limits:()=>({...stats,active:active.size,waiting:queue.length,timeoutMs})};
}
module.exports={createReplayScheduler,token,digest,fail};
