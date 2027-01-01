'use strict';
// Installed separately from the application, on the gateway's private network.
// No public port, checkout, Supabase credentials or resource volume.
const http = require('node:http');
const {createIndexPacer} = require('../../lib/trading-post/index-pace.cjs');
const handle = createIndexPacer();
const server = http.createServer((req,res) => {
  if (handle(req,res)) return;
  res.writeHead(404,{'Cache-Control':'no-store'});
  res.end();
});
server.maxConnections = 12;
server.listen(8080);
