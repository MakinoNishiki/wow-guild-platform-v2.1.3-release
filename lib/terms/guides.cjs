'use strict';
const {resolve}=require('./index.cjs');
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const validKey=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(s);

// The public snapshot, not the author's work in progress, owns both the
// article version and the reference key. Never resolve by title or label.
function matchGuide(row,ref) {
  if(typeof row?.guideId!=='string'||!uuid.test(row.guideId)||row.href!=='/guides/#post/'+row.guideId||
    typeof row.versionId!=='string'||!/^\d{1,10}$/.test(row.versionId)||row.versionId.startsWith('0')||
    typeof row.title!=='string'||!row.title.trim()||!Array.isArray(row.references))return;
  let hit;
  for(const r of row.references){
    if(!validKey(r?.key)||!validKey(r.blockId))continue;
    const target=r.ref;
    if(!target||['type','id','edition','branch','version','variant'].some(k=>target[k]!==ref[k]))continue;
    const [result]=resolve([target]).items;
    if(result.status!=='ok')continue;
    // A later revision may also list *affected* older citations, but never
    // mix a newer citation into an older snapshot. Only reviewed changes qualify.
    if(target.revision!==ref.revision&&!result.change)continue;
    const href=row.href+'/ref/'+r.key+'/'+row.versionId;
    if(result.change)return {title:row.title,href,change:result.change};
    hit??={title:row.title,href};
  }
  return hit;
}

// Rebuild from REQ-178's restricted, expiry-aware projection on each lookup.
// Keep only hits in memory; never cache an earlier published version.
async function publicGuides(write,ref) {
  const hits=new Map();
  for(let offset=0;offset<=1000000;offset+=100){
    const result=await write('POST','/rest/v1/rpc/guide_command',{
      p_actor:null,p_action:'references',p_input:{offset}
    });
    const rows=result?.body?.rows;
    if(result?.status!==200||!Array.isArray(rows)||rows.length>100)throw Error('guides unavailable');
    for(const row of rows){
      const hit=matchGuide(row,ref);
      if(hit)hits.set(row.guideId+'/'+row.versionId,hit);
    }
    if(rows.length<100)return {items:[...hits.values()]};
  }
  throw Error('incomplete public projection');
}
module.exports={publicGuides};
