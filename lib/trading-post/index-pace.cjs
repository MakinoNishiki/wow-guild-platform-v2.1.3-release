'use strict';
// Release traffic only. Read the very same static file through the private
// Caddy network. Never forward cookies, credentials, redirects or client URLs.
const https = require('node:https');
const {once} = require('node:events');
const {setTimeout:delay} = require('node:timers/promises');
const {performance} = require('node:perf_hooks');
const PATH = '/trading-post/wardrobe/index.json';
const AGENT = 'WoWButler-Index-Verify/1';
const RATE = 240 * 1024;
const BLOCK = 16 * 1024;
const MAX = 16 * 1024 * 1024;
function readStatic(method, signal) {
  return new Promise((resolve, reject) => {
    const request = https.request({
      hostname:'supabase-caddy', servername:'wow.ddctl.com', port:443, path:PATH,
      agent:false, method, signal, headers:{
        Host:'wow.ddctl.com', 'User-Agent':'WoWButler-Source/1', 'Accept-Encoding':'identity'
      }
    }, resolve);
    request.once('error', reject);
    request.setTimeout(10000, () => request.destroy(Error('source timeout')));
    request.end();
  });
}

function createIndexPacer({openSource=readStatic}={}) {
  let busy = false;
  async function deliver(req, res) {
    const controller = new AbortController();
    const {signal} = controller;
    const stop = () => controller.abort();
    const timer = setTimeout(stop, 80000);
    res.once('close',stop);
    let upstream;
    try {
      upstream = await openSource(req.method,signal);
      signal.throwIfAborted();
      const size = Number(upstream.headers['content-length']);
      if (upstream.statusCode !== 200 || !Number.isSafeInteger(size) || size < 1 || size > MAX ||
          (upstream.headers['content-encoding'] || 'identity') !== 'identity') {
        throw Error('invalid source');
      }
      res.writeHead(200, {
        'Content-Type':'application/json', 'Content-Length':size,
        'Cache-Control':'private, no-store', 'X-WB-Index-Pace':String(RATE),
        'X-Content-Type-Options':'nosniff', 'Vary':'User-Agent, Accept-Encoding'
      });
      if (req.method === 'HEAD') return res.end();
      let total=0, next=0;
      for await (const chunk of upstream) {
        total += chunk.length;
        if (total > size) throw Error('excess source bytes');
        for (let pos=0; pos<chunk.length; pos+=BLOCK) {
          const part = chunk.subarray(pos,pos+BLOCK);
          // Use actual send time. No burst credit after upstream or client stalls.
          const wait = next-performance.now();
          if (wait>0) await delay(Math.ceil(wait),undefined,{signal});
          signal.throwIfAborted();
          next = performance.now()+part.length*1000/RATE;
          if (!res.write(part)) await once(res,'drain',{signal});
        }
      }
      if (total !== size) throw Error('incomplete source');
      res.end();
    } catch {
      if (!res.headersSent && !res.destroyed) {
        res.writeHead(503,{'Cache-Control':'no-store'});
        res.end();
      } else if (!res.writableEnded) res.destroy();
    } finally {
      clearTimeout(timer);
      res.off('close',stop);
      upstream?.destroy();
      busy=false;
    }
  }
  return (req,res) => {
    if (req.url!==PATH || !['HEAD','GET'].includes(req.method) ||
        req.headers['user-agent']!==AGENT || 'range' in req.headers) return false;
    // Single bounded lane, without a queue or access to the ordinary serving path.
    if (busy) {
      res.writeHead(429,{'Cache-Control':'no-store','Retry-After':'45'});
      res.end();
    } else {
      busy=true;
      void deliver(req,res);
    }
    return true;
  };
}
module.exports={createIndexPacer};
