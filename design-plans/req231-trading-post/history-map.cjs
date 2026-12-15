// Only the validated icon references are exposed. The mapping file remains offline.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {folder} = require('./models.cjs');

module.exports=function readPastIcons({required=false}={}) {
  const dir=path.join(folder,'history-icons');
  const months=new Map(),seen=new Set(),refs=[];
  try {
    const {build,rows}=JSON.parse(fs.readFileSync(path.join(dir,'map.json'),'utf8'));
    if(build!==path.basename(folder)||!Array.isArray(rows)||!rows.length) throw Error('往期图标清单版本不符或为空');
    for(const {month,index,iconId,name,type} of rows) {
      if(!/^\d{4}-\d{2}$/.test(month)||!Number.isSafeInteger(index)||index<0||
          !Number.isSafeInteger(iconId)||iconId<1||seen.has(month+':'+index)) throw Error('往期图标索引无效');
      if(!months.has(month)) months.set(month,require('./data/'+month+'.json'));
      const item=months.get(month).items[index];
      if(!item||item.name!==name||item.type!==type||item.id||item.image||
          !fs.existsSync(path.join(dir,iconId+'.webp'))) {
        if(required) throw Error('往期图标与月单不符或文件缺失 '+month+' '+index);
        continue;
      }
      seen.add(month+':'+index);
      refs.push([month,index,iconId]);
    }
    return refs;
  } catch(error) {
    if(required) throw error;
    if(error.code!=='ENOENT') console.warn('往期图标不可用',error.message);
    return [];
  }
};
