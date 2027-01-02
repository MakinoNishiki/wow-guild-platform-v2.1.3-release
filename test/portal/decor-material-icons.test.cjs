'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const http=require('node:http'),{once}=require('node:events');
const {createDecorMaterialIcons}=require('../../lib/decorMaterialIcons.cjs');

const version='decor-materials/ee336bd8add9',prefix='/'+version+'/';
const name='7549368.png';
const route=prefix+name;

async function isolated(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'wb-decor-art-'));
  const pack=path.join(root,version);
  const files=path.join(pack,'assets/decor-icons');
  fs.mkdirSync(files,{recursive:true});
  const serve=createDecorMaterialIcons(root);
  const server=http.createServer(async (req,res)=>{
    if(!await serve(req,res)) res.writeHead(418).end();
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    if(path.dirname(root)===path.resolve(os.tmpdir())&&path.basename(root).startsWith('wb-decor-art-'))
      fs.rmSync(root,{recursive:true,force:true});
  });
  const get=(url,method='GET',headers={})=>new Promise((resolve,reject)=>{
    http.request({hostname:'127.0.0.1',port:server.address().port,path:url,method,headers,agent:false},
      res=>{
        const chunks=[];
        res.on('data',b=>chunks.push(b));
        res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,bytes:Buffer.concat(chunks)}));
      }).on('error',reject).end();
  });
  return {get,pack,files};
}

test('家宅材料仅受理指定版本的数字图标，不开放目录、清单、其他扩展名或写操作',async t=>{
  const {get}=await isolated(t);
  assert.equal((await get('/assets/decor-icons/'+name)).status,418);
  for(const url of ['/decor-materials/old/'+name,prefix,prefix+'manifest.json',prefix+'../'+name,
      prefix+'foo/'+name,prefix+'%2e%2e%2f'+name,prefix+'0'+name,route+'/x',route+'.txt',prefix+'1.jpg']){
    const r=await get(url);assert.equal(r.status,404,url);assert.equal(r.headers['cache-control'],'no-store');
  }
  for(const method of ['POST','PUT','DELETE']){
    const r=await get(route,method);assert.equal(r.status,405);assert.equal(r.headers.allow,'GET, HEAD');
  }
});

test('目录缺失或清单损坏时拒绝读取，不给失败响应写入长期缓存',async t=>{
  const {get,pack}=await isolated(t);
  assert.equal((await get(route)).status,503);
  fs.writeFileSync(path.join(pack,'manifest.json'),Buffer.alloc(121711,32));
  const r=await get(route,'HEAD');
  assert.equal(r.status,503);assert.equal(r.headers['cache-control'],'no-store');assert.equal(r.bytes.length,0);
});

if(process.env.WB_RECIPE_ICON_ROOT) test('材料图标实包按需核验，单件缺失或损坏后可恢复，GET、HEAD、ETag 和缓存一致',async t=>{
  const {get,pack,files}=await isolated(t);
  const root=process.env.WB_RECIPE_ICON_ROOT;
  const file=path.join(files,name);
  const manifest=fs.readFileSync(path.join(root,'manifest.json'));
  const data=fs.readFileSync(path.join(root,'assets/decor-icons',name));
  const broken=Buffer.from(data);broken[150]^=1;
  const digest='"'+require('node:crypto').createHash('sha256').update(data).digest('hex')+'"';
  const invalid=Buffer.from(manifest);invalid[5]^=1;
  fs.writeFileSync(path.join(pack,'manifest.json'),invalid);
  assert.equal((await get(route)).status,503);
  fs.writeFileSync(path.join(pack,'manifest.json'),manifest);
  assert.equal((await get(prefix+'1.png')).status,404);
  assert.equal((await get(route)).status,503);
  fs.writeFileSync(file,broken);
  assert.equal((await get(route,'HEAD',{'if-none-match':digest})).status,503);
  fs.writeFileSync(file,data);
  const [image,head]=await Promise.all([get(route+'?v=1'),get(route,'HEAD')]);
  for (const row of [image,head]){
    assert.equal(row.status,200);
    assert.equal(+row.headers['content-length'],data.length);
    assert.equal(row.headers['content-type'],'image/png');
    assert.equal(row.headers['x-content-type-options'],'nosniff');
    assert.match(row.headers['cache-control'],/immutable/);
    assert.equal(row.headers.etag,digest);
  }
  assert.deepEqual(image.bytes,data);assert.equal(head.bytes.length,0);
  fs.writeFileSync(file,broken);
  assert.deepEqual((await get(route)).bytes,data);
  for(const tag of [digest,'*','"other", W/'+digest]){
    const cached=await get(route,'GET',{'if-none-match':tag});
    assert.equal(cached.status,304);assert.equal(cached.bytes.length,0);
  }
});
