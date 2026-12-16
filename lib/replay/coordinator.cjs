'use strict';
const http=require('node:http');
const os=require('node:os');
const {monitorEventLoopDelay}=require('node:perf_hooks');
function pressure(){
  const lag=monitorEventLoopDelay({resolution:20});
  lag.enable();
  let hold=0;
  const tick=setInterval(()=>{
    const free=os.freemem()/os.totalmem();
    const load=os.loadavg()[0]/os.cpus().length;
    if(free<0.08||load>0.95||lag.percentile(95)>200e6)hold=Date.now()+15000;
    lag.reset();
  },3000);
  tick.unref();
  return ()=>Date.now()<hold;
}
// 多个站点进程只转发到同一台机器的唯一调度端口。不可用时禁止本地补跑。
function forward(req,res,port){
  const headers={};
  for(const key of ['host','content-type','cookie','authorization','sec-fetch-site'])
    if(req.headers[key])headers[key]=req.headers[key];
  const upstream=http.request({hostname:'127.0.0.1',port,path:req.url,method:'POST',headers},reply=>{
    res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);
  });
  upstream.on('error',()=>{
    if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json'});
    res.end('{"error":"OFF"}');
  });
  upstream.setTimeout(15000,()=>upstream.destroy());
  req.pipe(upstream);
}
module.exports={pressure,forward};
