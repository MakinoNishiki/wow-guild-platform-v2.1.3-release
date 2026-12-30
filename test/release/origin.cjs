'use strict';
// Run the real server and routing code, with only database and optional
// background jobs isolated. No credentials, external fetches or writes.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const [folder,port,log] = process.argv.slice(2);
const load = file => require(path.join(folder,file));
for (const [file,name] of [['portal','createPortalRoutes'],['updates','createUpdateRoutes']]) {
  const api = load('lib/'+file+'/routes.cjs');
  const factory = api[name];
  api[name] = options => factory({...options,write:async (_method,url) => {
    if (url.endsWith('/portal_home')) return {status:200,body:{modules:['keystone','review'],banners:[]}};
    if (url.endsWith('/portal_updates_active')) return {status:200,body:{rows:[],now:Date.now()}};
    throw Error('unexpected RPC');
  }});
}
const {server} = load('server.js');
const proxy = http.createServer((req,res) => {
  if(req.url==='/slow' && req.method==='POST'){
    req.resume();
    req.on('end',()=>{
      fs.appendFileSync(log,'accepted\n');
      setTimeout(()=>{fs.appendFileSync(log,'done\n');res.end('saved');},1300);
    });
    return;
  }
  server.emit('request',req,res);
});
proxy.listen(Number(port),'127.0.0.1');
