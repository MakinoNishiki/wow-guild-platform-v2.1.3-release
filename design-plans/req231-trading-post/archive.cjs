// Index just the checked public files, not the client, intermediate scans or private caches.
'use strict';
const path=require('node:path'),fs=require('node:fs');
const {folder,models}=require('./models.cjs');
const build=path.basename(folder);
const get=file=>JSON.parse(fs.readFileSync(file,'utf8'));
module.exports=function archive({strict=false}={}){
  const core=new Set(models.map(m=>m[0])),known=new Map(),files=new Map(),rows=[];
  for(const dir of ['history-models','history-creatures','history-worn']){
    const index=path.join(folder,dir,'map.json');
    if(!fs.existsSync(index)) continue;
    try{
      const map=get(index);
      if(map.build!==build||!Array.isArray(map.rows))throw Error('往期外观清单不属于当前版本');
      for(const ref of map.rows){
        const {month,index:i,id,name,type}=ref;
        if(!/^\d{4}-\d{2}$/.test(month)||!Number.isSafeInteger(i)||i<0||!Number.isSafeInteger(id)||id<=0) throw Error('无效的往期外观编号');
        const item=require('./data/'+month+'.json').items[i];
        const token=month+':'+i;
        const glb=path.join(folder,dir,id+'.glb');
        if(!item||item.name!==name||item.type!==type||item.id&&item.id!==id||known.has(token)||(!core.has(id)&&!fs.existsSync(glb))){
          if(strict)throw Error('月单与外观不一致 '+token+' '+id);
          continue;
        }
        known.set(token,id);
        const variant=typeof ref.variant==='string'?ref.variant:'';
        const clientType=typeof ref.clientType==='string'?ref.clientType:'';
        rows.push({month,index:i,id,name,type,dir,back:ref.back===true,variant,clientType});
        if(!core.has(id)&&!files.has(id))files.set(id,dir);
      }
    }catch(e){if(strict)throw e;console.warn(dir,e.message)}
  }
  const archive=rows.map(r=>[r.month,r.index,r.id,r.dir==='history-worn'?(r.back?'back':'front'):'',r.variant,r.clientType]);
  const groupFile=path.join(folder,'history-models','groups.json');
  const groupPieces=new Map();
  if(fs.existsSync(groupFile)){
    const grouped=get(groupFile);
    if(grouped.build!==build)throw Error('组合与客户端版本不符');
    for(const ref of grouped.rows){
      const {month,index,id,name,type,pieces}=ref;
      if(!/^\d{4}-\d{2}$/.test(month)||!Number.isSafeInteger(index)||index<0||!Number.isSafeInteger(id)||id<=0) throw Error('组合条目无效');
      const slot=month+':'+index;
      const item=require('./data/'+month+'.json').items[index];
      const valid=p=>Number.isSafeInteger(p.itemId)&&p.itemId>0&&p.slot&&p.name&&
        fs.existsSync(path.join(folder,'history-models',p.itemId+'.glb'));
      if(!item||item.name!==name||item.type!==type||type!=='军械'||known.has(slot)||!(pieces?.length>=2)||!pieces.every(valid)){
        if(strict)throw Error('缺少组合部件 '+slot);
        continue;
      }
      known.set(slot,id);
      const parts=pieces.map(({itemId,name,slot})=>({itemId,name,slot}));
      archive.push([month,index,id,'','','',parts]);
      for(const p of parts) {
        if(!core.has(p.itemId))files.set(p.itemId,'history-models');
        groupPieces.set(p.itemId,{id:p.itemId,name:p.name,type:p.slot,dir:'history-models'});
      }
    }
  }
  return {rows,files,archive,groupPieces};
};
