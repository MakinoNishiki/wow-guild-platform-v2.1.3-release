'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
test('持久任务：处理失败可回读，重试只在成功后登记就绪',async()=>{
 const {createJobs}=require('../../lib/resources/jobs.cjs');
 let row={id:'job',type:'upload',status:'queued',input:{kind:'image',filename:'sample.png'}},failed=true,inspections=0;
 const command=async(actor,action,input)=>{
  if(action==='claim-job'){if(row.status!=='queued')return null;row.status='processing';return structuredClone(row);}
  if(action==='job'){Object.assign(row,input);return structuredClone(row);}
  if(action==='object')return {...input,status:'ready'};throw Error('unexpected command');
 };
 const storage={assemble:async()=>'/isolated/staged',accept:async()=>({id:'object',status:'ready'})};
 let jobs=createJobs({command,getJob:async()=>structuredClone(row),storage,inspect:async()=>{inspections++;if(failed)throw Error('dependency unavailable');return {metadata:{}};}});
 await jobs.process('admin','job');assert.equal(row.status,'failed');assert.match(row.error,/失败/);
 failed=false;
 jobs=createJobs({command,getJob:async()=>structuredClone(row),storage,inspect:async()=>{inspections++;return {metadata:{}};}});
 await jobs.retry('admin','job');assert.equal(row.status,'ready');assert.equal(row.result.object.id,'object');assert.equal(inspections,2);
 await jobs.process('admin','job');assert.equal(inspections,2,'重启不能重新处理已确认完成的任务');
});
