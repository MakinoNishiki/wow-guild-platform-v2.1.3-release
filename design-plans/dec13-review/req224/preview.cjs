'use strict';
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const samples=require('./samples.cjs');
samples.tonight=require('./wcl.cjs').latest;
const host='127.0.0.1:55856';
const files=new Map(Object.entries({
  '/':'index.html','/review.css':'review.css','/review.js':'review.js',
  '/main.css':'../../../css/main.css','/mark.svg':'../../../assets/brand/wb-shield.svg',
  '/boss.jpg':'../../req219-tactics/art/ulatek.jpg'
}));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg'};
const data=new Map();
http.createServer(async (req,res)=>{
  const end=(code,body='',type='text/plain')=>{
    res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
      'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
    res.end(body);
  };
  if(req.headers.host!==host || !['GET','HEAD'].includes(req.method))return end(403);
  const url=req.url.split('?')[0];
  if(['/data/nov','/data/dec','/data/tonight'].includes(url)){
    const key=url.slice(6);
    try{
      if(!data.has(key))data.set(key,JSON.stringify(samples[key]()));
      return end(200,data.get(key),'application/json');
    }catch{return end(503,'本机档案缺失或格式变化');}
  }
  if(!files.has(url))return end(404);
  const name=files.get(url);
  try{return end(200,await fs.readFile(path.resolve(__dirname,name)),types[path.extname(name)]);}
  catch{return end(404);}
}).listen(55856,'127.0.0.1',()=>console.log('http://'+host+'/'));
