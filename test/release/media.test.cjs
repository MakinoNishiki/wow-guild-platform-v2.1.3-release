'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {describeAsset,checkAsset,publicBatch,validate}=require('../../scripts/release/media.cjs');
const path='/collection/wardrobe/index.json?v=20261227.5';
const data=Buffer.alloc(90001,4);
const row=describeAsset(path,data);
function transport(mode='ok') {
  return async(url,{headers})=>{
    const m=headers.Range?.match(/^bytes=(\d+)-(\d+)$/);
    assert.equal(new URL(url).origin,'https://wow.ddctl.com');
    if(mode==='missing')return new Response(null,{status:404});
    if(!m||mode==='ignored')return new Response(mode==='changed'?Buffer.from('bad'):data);
    const part=Buffer.from(data.subarray(+m[1],+m[2]+1));
    if(mode==='tail'&&+m[1]>0)part[0]++;
    return new Response(part,{status:206,headers:{
      'Content-Range':'bytes '+m[1]+'-'+m[2]+'/'+(mode==='truncated'?90000:data.length)
    }});
  };
}
test('large public object is bounded, both ends and exact length checked',async()=>{
  const used=await checkAsset(row,transport());
  assert(used>0 && used<=8192);
  for(const mode of ['missing','tail','truncated','ignored'])
    await assert.rejects(checkAsset(row,transport(mode)),mode);
});
test('small assets are verified in full and cannot escape the site',async()=>{
  const small=describeAsset(path,Buffer.from('good'));
  await assert.rejects(checkAsset(small,transport('changed')));
  for(const bad of ['//elsewhere','/api/portal/home','/collection/../api/x','/collection/a%2fb'])
    assert.throws(()=>describeAsset(bad,data));
  assert.throws(()=>validate([]));
  assert.throws(()=>validate(Array(177).fill(row)));
});
test('public reads have one body in flight, stop on a permanent error',async()=>{
  let open=0,peak=0,n=0;
  const get=async(...args)=>{
    peak=Math.max(++open,peak);n++;
    const r=await transport()(...args);
    const a=r.arrayBuffer.bind(r);
    r.arrayBuffer=async()=>{await new Promise(r=>setTimeout(r,5));open--;return a()};
    return r;
  };
  await publicBatch([row,row],get,async()=>{});
  assert.equal(peak,1);assert.equal(n,4);
  let attempts=0;
  await assert.rejects(publicBatch([row,row],async(...a)=>{attempts++;return transport('missing')(...a)},async()=>{}));
  assert.equal(attempts,1);
});

test('host budget covers tiny files and large bodies without banking idle time',async()=>{
  const {originPacer}=require('../../scripts/release/media.cjs');
  const sleeps=[];let t=0;
  const pace=originPacer(()=>t,n=>sleeps.push(n));
  await Promise.all([pace(16),pace(1),pace(1024*1024)]);
  t=7000;await pace(8);
  assert.deepEqual(sleeps,[5,10,73,5]);
});
test('public compressed index, video digest and transient responses',async()=>{
  const index=describeAsset('/trading-post/wardrobe/index.json',data);
  const indexFetch=encoding=>(url,init)=>init.method==='HEAD' && init.headers['Accept-Encoding']==='gzip'
    ?new Response(null,{headers:{'Content-Encoding':encoding}}):transport()(url,init);
  await assert.rejects(checkAsset(index,indexFetch('identity')));
  assert.equal(await checkAsset(index,indexFetch('gzip')),4096);
  const bytes=Buffer.from('0000ftyp00000000');
  const clip=describeAsset('/trading-post/models/248733.mp4',bytes);
  const movie=(mime,body)=>async()=>new Response(body,{status:206,headers:{
    'Content-Type':mime,'Content-Range':'bytes 0-15/307648'}});
  assert.equal(await checkAsset(clip,movie('video/mp4',bytes)),16);
  await assert.rejects(checkAsset(clip,movie('text/html',bytes)));
  await assert.rejects(checkAsset(clip,movie('video/mp4',Buffer.alloc(16))));
  let calls=0;
  const r=await publicBatch([row],(...a)=>++calls===1?new Response(null,{status:503}):transport()(...a),async()=>{});
  assert.deepEqual(r,{files:1,requests:3,decodedBytes:4096,retries:1});
});

test('incomplete index HEAD requires a compressed, full and matching GET as well as both ranges',async()=>{
  const index=describeAsset('/trading-post/wardrobe/index.json',data);
  const seen=[];
  function respond(mode){
    return (url,init)=>{
      if(init.method==='HEAD'){seen.push('HEAD');return new Response(null)}
      if(init.headers.Range){seen.push('range');return transport(mode)(url,init)}
      seen.push('GET');
      assert.equal(init.headers['Accept-Encoding'],'gzip');
      assert.equal(init.compressedGet,true);
      const body=Buffer.from(data);
      if(mode==='middle')body[42000]++;
      return new Response(mode==='short'?body.subarray(0,-1):body,
        {headers:mode==='identity'?{}:{'Content-Encoding':'gzip'}});
    };
  }
  assert.equal(await checkAsset(index,respond('ok')),data.length+4096);
  assert.deepEqual(seen,['HEAD','GET','range','range']);
  for(const m of ['middle','short','identity','ignored','tail'])
    await assert.rejects(checkAsset(index,respond(m)),m);
});
