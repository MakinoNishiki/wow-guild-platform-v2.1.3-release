'use strict';
// BUG-171. Machine-only metadata. No source HTML, translation text, user data or arbitrary paths.
// POST: collector MAC. GET: signature from the editor's non-exportable Windows user key.
// The verification key is public and cannot sign requests. Rotate by replacing it on release.
const {createHmac, createPublicKey, timingSafeEqual, verify} = require('node:crypto');
const reader = createPublicKey({format:'jwk', key:{kty:'RSA',e:'AQAB',
  n:'yZPuNdiALfAmiZV703Vvb4Gif0EqDXnGEX_arVouoVaUQbgwy72p54O0A-zXDjSoDXIvRnUdjqfm66SYbWunjJYwQMMbIlHa7Xt2jVYqmSLbjlt1aOGKA8i-VClWnLA7YhuOrPdd6CjI-X4ngchJox8TDaX_ZOBT2ayfjgaZtkU6ogz7l4Z5tIJmFmYBn3lGax2MTcklpc-UJEBS4iaXbiFegv6ttxAHXf6v7pVIP4n6i1KaXKZDV5XUyXMjyr0_Twa3RDFFxI04b6LSudporuZFhk9NBYt24BpF4wjENqbAivOsHwbGvIGDattbo6mfELaGT5ZWf-3IwIf9HKmkUgtbvUxx8epH0ZR5b1Mc12xTLjmt6WmQFpZ70UsSUxoES6N_-IEQG9F7Jm-vEcEapMXOEJFCFJV-CkteXz4fj6xVsygNwCUX7fkmhIIZNa894IGidfJtZoy7K4CCbe1hKqHpd9e7GY6x4qEi7kKib1HyizCkKA6JjGKsC-xh9SLB'}});
const integer = n=>Number.isSafeInteger(n)&&n>=0;
function valid(s) {
  const metrics=['at','errors','remaining','unsupported','blockedUntil','failed','held'];
  const extra = Object.hasOwn(s || {}, 'pendingTopics');
  return s && Object.keys(s).length===metrics.length+2+Number(extra) && metrics.every(k=>integer(s[k])) &&
    (!extra || (Array.isArray(s.pendingTopics) && s.pendingTopics.length===Math.min(100,s.remaining) &&
      s.pendingTopics.every(t=>Array.isArray(t)&&t.length===4&&t.every(integer)&&t[0]>0&&
        [171,346,347,348,352,353].includes(t[1])))) &&
    Array.isArray(s.boards) && s.boards.length===8 && s.boards.every(b=>
      Array.isArray(b)&&b.length===5&&[171,346,352,353].includes(b[0])&&
      ['head','audit'].includes(b[1])&&b.slice(2).every(integer)) &&
    Array.isArray(s.tasks) && s.tasks.length<=3000 && s.tasks.length<=s.held &&
    s.tasks.every(t=>Array.isArray(t)&&t.length===5&&integer(t[0])&&t[0]>0&&integer(t[1])&&t[1]>0&&
      ['forever','retail','ptr'].includes(t[2])&&typeof t[3]==='string'&&/^[0-9a-f]{64}$/.test(t[3])&&integer(t[4]));
}
module.exports = function editorSnapshot({body,signingKey,now=Date.now,publicKey=reader}) {
  let current;
  return async (req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    const end=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(data);};
    try {
      if(req.method==='POST'){
        const mac=req.headers['x-wb-report'];
        if(!/^[0-9a-f]{64}$/.test(mac||''))return end(403);
        const text=await body(req), key=signingKey();
        if(!key)return end(503);
        const expected=createHmac('sha256',key).update('wowbutler:blue-news:report:v1\n').update(text).digest();
        if(!timingSafeEqual(Buffer.from(mac,'hex'),expected))return end(403);
        const data=JSON.parse(text);
        if(!valid(data))return end(400);
        if(Math.abs(data.at-now()/1000)>180 || (current && current.at>=data.at))return end(409);
        current=data;
        return end(204);
      }
      if(req.method!=='GET')return end(405);
      const at=req.headers['x-wb-time'], signature=req.headers['x-wb-reader'];
      if(!/^\d{10}$/.test(at||'') || Math.abs(Number(at)-now()/1000)>90 ||
         !signature || signature.length>1024 ||
         !verify('sha256',Buffer.from('wowbutler:blue-news:read:v1\n'+at),publicKey,Buffer.from(signature,'base64')))
        return end(403);
      if(!current)return end(503);
      return end(200,JSON.stringify(current));
    }catch(e){return end(e.statusCode===413?413:400);}
  };
};
