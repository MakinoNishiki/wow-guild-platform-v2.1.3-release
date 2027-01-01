'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {verify,publicCheck,partBytes,comparePart}=require('../../scripts/collection-looks.cjs');
const pack=process.env.WB_COLLECTION_LOOKS_ROOT;
const loopback='http://127.0.0.1:61801';

test('外观分桶保留当前装备全部体型的光效、武器、旧引用和默认衣裤',()=>{
  const source={
    menu:{build:'fixture',defaults:{shirt:2,pants:3},items:{
      2:{slot:'衬衣',layer:10},3:{slot:'腿',layer:10},33:{slot:'头',layer:11}}},
    human:{id:'1-0',mesh:'human.glb',sections:[{geo:9}],equipment:{
      2:{layers:['shirt']},3:{layers:['pants']},33:{mesh:'hat.glb',hide:[7,10]}}},
    refs:{raid:{33:{layers:{'1-0':[{key:'fire'}],'3-1':[{key:'air'}]}},65:{particles:true},67:{skin:true}},
      2:{all:[{key:'shirt-detail'}]},65:{all:[{key:'sword'}]}}
  };
  const part=JSON.parse(partBytes(source,['33','65']));
  comparePart(part,source,1);
  assert.deepEqual(Object.keys(part.items),['2','3','33']);
  assert.equal(part.body.equipment[33].slot,'头');
  assert.equal(source.human.equipment[33].slot,undefined);
  assert.deepEqual(part.refs.raid[33],source.refs.raid[33]);
  assert.deepEqual(part.refs[65],source.refs[65]);
  assert.deepEqual(part.refs[2],source.refs[2]);
  assert(!part.refs.raid[67]);
  delete part.refs.raid[33].layers['3-1'];
  assert.throws(()=>comparePart(part,source,1));
});

test('公网检查拒绝未授权的域名、端口、路径和凭据',async t=>{
  let accesses=0;
  t.mock.method(globalThis,'fetch',()=>{accesses++;throw Error('Unexpected call')});
  for(const origin of [loopback+'/','http://127.0.0.1:090','https://127.0.0.1:443',
    'http://127.0.0.1:80@other.test','http://example.org','https://wow.ddctl.com/path']){
    await assert.rejects(publicCheck(origin),/loopback/);
  }
  assert.equal(accesses,0);
});

test('公网检查拒绝跳转、错误类型、错误编码和摘要错误，不重试不合格资源',async t=>{
  let status=200,type='application/json',encoding='gzip',calls=0;
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    calls++;
    assert.equal(opts.redirect,'error');
    assert.equal(url,loopback+'/collection/wardrobe/quick/look-f47f9731043f/index.json?v=20261227.5');
    return new Response('wrong',{status,headers:{'content-type':type,'content-encoding':encoding}});
  });
  await assert.rejects(publicCheck(loopback),/Digest/);
  encoding='identity';
  await assert.rejects(publicCheck(loopback),/Encoding/);
  type='text/html';
  await assert.rejects(publicCheck(loopback),/index.json/);
  status=302;
  await assert.rejects(publicCheck(loopback),/HTTP 302/);
  assert.equal(calls,4);
});

test('逐项拒绝清单、分桶、目录、模型及四份压缩文件损坏，不修改源文件',{skip:!pack},t=>{
  const {files,keys,wearables,weapons}=verify(pack);
  assert.deepEqual([files,keys,wearables,weapons],[39,5776,4751,1025]);
  const read=fs.readFileSync;
  let bad;
  t.mock.method(fs,'readFileSync',(file,...args)=>{
    const bytes=read(file,...args);
    if(path.basename(file)===bad)bytes[bytes.length>>1]^=1;
    return bytes;
  });
  for(bad of fs.readdirSync(pack))assert.throws(()=>verify(pack),/Digest mismatch/);
});

test('首尾 Range、两种编码和全部分桶完整串行读取，拒绝错误分段和伪压缩',{skip:!pack},async t=>{
  const read=name=>fs.readFileSync(path.join(pack,name));
  let fail='',pending=false;
  const reads=new Set();
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert(!pending);
    pending=true;
    await Promise.resolve();
    pending=false;
    const coding=opts.headers['Accept-Encoding'];
    const name=path.basename(new URL(url).pathname);
    assert.equal(url,loopback+'/collection/wardrobe/quick/look-f47f9731043f/'+name+'?v=20261227.5');
    const range=opts.headers.Range;
    reads.add([name,coding,range].join(':'));
    const headers={'content-type':name.endsWith('.glb')?'model/gltf-binary':'application/json'};
    const body=read(name);
    if(range){
      assert.equal(coding,'identity');
      const [start,end]=range.slice(6).split('-').map(Number);
      assert.equal(end-start+1,4096);
      const bytes=body.subarray(start,end+1);
      headers['content-range']='bytes '+start+'-'+end+'/'+body.length;
      headers['content-length']='4096';
      if(fail==='range')headers['content-range']='bytes 0-4095/99999';
      if(fail==='end'&&start>0)bytes[0]^=1;
      return new Response(bytes,{status:206,headers});
    }
    headers['content-encoding']=coding;
    if(['catalog.json','1-0.glb'].includes(name)){
      const size=read(name+(coding==='gzip'?'.gz':'.br')).length;
      headers['content-length']=String(fail==='wire'?size+1:size);
    }
    return new Response(body,{headers});
  });
  const result=await publicCheck(loopback);
  assert.equal(result.total,11811895);
  assert.equal(result.retries,0);
  assert.equal(reads.size,41);
  for(fail of ['range','end','wire']){
    await assert.rejects(publicCheck(loopback),fail==='wire'?/Wire length/:fail==='end'?/Digest/:/catalog.json/);
  }
});
