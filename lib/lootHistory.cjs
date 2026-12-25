'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {promisify} = require('node:util');
const gzip = promisify(require('node:zlib').gzip);
const hash = bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const digest = 'd39bb7b6118546e1066a680c3423c8f174b0b2f5f5efd063cff11f1cf54035e7';
const release = '12.1.7.71586-' + digest.slice(0,12);
const allowed = /^\/hist\/(?:archive\.json|values\/(?:mid[12]|tww[123]|df[1234])\.json|(?:icons|pieces|art)\/[1-9]\d*\.png|artwork\/(?:[1-9]\d*|[a-z]+)\.webp)$/;
function createLootHistory(root, localRoot=process.env.WB_LOOT_HISTORY_ROOT) {
  const dir = localRoot || (root && path.join(root,'loot-history',release));
  let index;
  const compressed = new Map();
  async function inventory(){
    if(!dir) throw Error('no mount');
    const list = await fs.promises.readFile(path.join(dir,'sha256.txt'));
    if(hash(list)!==digest)throw Error('wrong version');
    return new Map(list.toString().trim().split('\n').map(line=>['/hist/'+line.slice(66),line.slice(0,64)]));
  }
  return async function serve(req,res,url){
    if(!url.startsWith('/hist/'))return false;
    res.setHeader('X-Content-Type-Options','nosniff');
    const fail=code=>{res.writeHead(code,{'Cache-Control':'no-store'}).end();return true;};
    if(!allowed.test(url))return fail(404);
    if(req.method!=='GET' && req.method!=='HEAD')return fail(405);
    try {
      index ||= await inventory();
      const expected=index.get(url);
      if(!expected)return fail(404);
      const json=url.endsWith('.json');
      const headers={'Content-Type': json?'application/json; charset=utf-8':url.endsWith('.webp')?'image/webp':'image/png',
        'Cache-Control':json?'public, max-age=0, must-revalidate':'public, max-age=86400',
        'ETag':'W/"'+expected+'"'};
      if(json)headers.Vary='Accept-Encoding';
      if(req.headers['if-none-match']===headers.ETag){res.writeHead(304,headers).end();return true;}
      const zip=json && /(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding']||'');
      let bytes=zip && compressed.get(url);
      if(!bytes){
        bytes=await fs.promises.readFile(path.join(dir,url.slice(6)));
        if(hash(bytes)!==expected)return fail(503);
        if(zip){bytes=await gzip(bytes);compressed.set(url,bytes);}
      }
      if(zip)headers['Content-Encoding']='gzip';
      headers['Content-Length']=bytes.length;
      res.writeHead(200,headers).end(req.method==='HEAD'?undefined:bytes);
      return true;
    }catch{return fail(503);}
  };
}
module.exports={createLootHistory,digest,release};
