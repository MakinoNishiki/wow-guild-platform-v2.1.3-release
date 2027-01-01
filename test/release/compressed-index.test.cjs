'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const zlib=require('node:zlib');
const {checkAsset,describeAsset}=require('../../scripts/release/media.cjs');

test('release checkout includes the compressed transfer worker alongside the checker',()=>{
  const yaml=fs.readFileSync(path.resolve(__dirname,'../../.github/workflows/deploy.yml'),'utf8');
  const files=yaml.split('sparse-checkout: |')[1].split(/\r?\n(?= {0,10}\S)/)[0].trim().split(/\s+/);
  for(const testFile of ['test_sampling.py','test_index_pacing.py']){
    assert.ok(files.includes('/test/release/'+testFile));
    assert.ok(yaml.includes('python3 -IB test/release/'+testFile+' -v'));
  }
  for(const name of ['media.cjs','public-fetch.cjs','pace-index.py','egress.py']){
    assert.ok(files.includes('/scripts/release/'+name),name);
    assert.ok(fs.statSync(path.join(__dirname,'../../scripts/release',name)).isFile());
  }
});

test('compressed worker verifies actual bytes, HTTP failures and both ranges',async t=>{
  // Isolated worker stand-in. The real receiver runs against loopback in
  // test_index_pacing.py. No code in this test can make public requests.
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'wb-index-'));
  const original=global.fetch;
  process.env.WB_RELEASE_TEST_PRIVATE='not-for-index';
  t.after(()=>{delete process.env.WB_RELEASE_TEST_PRIVATE;});
  t.after(()=>{
    global.fetch=original;
    fs.rmSync(root,{force:true,recursive:true});
  });
  fs.copyFileSync(path.resolve(__dirname,'../../scripts/release/public-fetch.cjs'),path.join(root,'public-fetch.cjs'));
  fs.writeFileSync(path.join(root,'pace-index.py'),[
    'from pathlib import Path',
    'import os, sys',
    'assert "WB_RELEASE_TEST_PRIVATE" not in os.environ',
    'sample=Path(__file__).with_name("response").read_bytes()',
    'if sample.startswith(b"exit "):sys.exit(int(sample[5:]))',
    'if sample.startswith(b"200 gzip"):print("WB_INDEX",len(sample)-9,540,8192,file=sys.stderr)',
    'else:print("invalid private diagnostic",file=sys.stderr)',
    'sys.stdout.buffer.write(sample)'
  ].join('\n'));
  const index='/trading-post/wardrobe/index.json';
  const data=Buffer.alloc(12000,68),row=describeAsset(index,data);
  const seen=[],logs=[];
  const log=console.log;
  console.log=(...args)=>logs.push(args.join(' '));
  t.after(()=>{console.log=log;});
  global.fetch=async(url,options)=>{
    assert.equal(new URL(url).pathname,index);
    seen.push(options.method||options.headers.Range);
    if(options.method==='HEAD')return new Response(null);
    const [,a,b]=options.headers.Range.match(/^bytes=(\d+)-(\d+)$/);
    return new Response(data.subarray(+a,+b+1),{status:206,headers:{
      'Content-Range':'bytes '+a+'-'+b+'/'+data.length
    }});
  };
  require(path.join(root,'public-fetch.cjs'));
  function run(header,body=Buffer.alloc(0)){
    seen.length=0;
    fs.writeFileSync(path.join(root,'response'),Buffer.concat([Buffer.from(header+'\n'),body]));
    return checkAsset(row);
  }
  const encode={gzip:zlib.gzipSync,deflate:zlib.deflateSync,br:zlib.brotliCompressSync,zstd:zlib.zstdCompressSync};
  for(const [coding,compress] of Object.entries(encode)){
    if(!compress&&coding==='zstd')continue; // older Node versions
    assert.equal(await run('200 '+coding,compress(data)),data.length+4096);
    assert.deepEqual(seen,['HEAD','bytes=0-2047','bytes=9952-11999']);
  }
  assert.ok(logs.some(line=>line.includes('Index receiver gzip '+zlib.gzipSync(data).length+' bytes in 540 ms')));
  assert.ok(!logs.join(' ').includes('invalid private diagnostic'));
  await assert.rejects(run('200 -',data),/confirm compression/);
  await assert.rejects(run('302 -'),/HTTP 302/);
  await assert.rejects(run('503 -'),{retry:true});
  await assert.rejects(run('exit 75'),{retry:true});
  await assert.rejects(run('exit 65'),/transfer failed/);
  await assert.rejects(run('not a response'),/metadata/);
  await assert.rejects(run('200 gzip',data));
  const changed=Buffer.from(data);
  changed[5800]++;
  await assert.rejects(run('200 gzip',zlib.gzipSync(changed)),/content differs/);
  await assert.rejects(run('200 gzip',zlib.gzipSync(data).subarray(0,-3)));
  await assert.rejects(run('200 gzip',zlib.gzipSync(Buffer.alloc(16*1024*1024+1))),{code:'ERR_BUFFER_TOO_LARGE'});
  await assert.rejects(fetch('https://wow.ddctl.com/collection/other',{compressedGet:true}),/Unexpected compressed/);
});
