'use strict';
const net = require('node:net');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// ---- 仅隔离测试：内存收件箱，无SMTP上游、无真实投递能力 ----
const slots = ['confirmation', 'reauthentication', 'recovery', 'password-changed-notification'];
function createCapture(templateRoot = path.resolve(__dirname, '../../auth-email/templates')) {
  const messages = [];
  const sockets = new Set();
  let failure = false;
  let rejected = 0;
  const smtp = net.createServer(socket => {
    sockets.add(socket);
    let buffer = '', from = '', to = '', data = null;
    const reply = text => socket.write(text + '\r\n');
    socket.setTimeout(30000, () => socket.destroy());
    socket.on('error', () => {});
    socket.on('close', () => sockets.delete(socket));
    reply('220 req227 isolated capture');
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      if (buffer.length > 131072 || (data && data.join('').length > 65536)) return socket.destroy();
      let at;
      while ((at = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, at); buffer = buffer.slice(at + 2);
        if (data !== null) {
          if (line !== '.') { data.push(line.replace(/^\.\./, '.')); continue; }
          if (!failure && messages.length < 256) {
            messages.push({ id: messages.length + 1, from, to, raw: data.join('\r\n') });
            reply('250 captured in memory');
          } else { rejected++; reply('451 isolated capture failure'); }
          data = null; from = ''; to = ''; continue;
        }
        if (/^(EHLO|HELO)\s/i.test(line)) reply('250-capture\r\n250 8BITMIME');
        else if (/^MAIL FROM:<[^<>\r\n]+>/i.test(line)) { from = line.slice(10).split('>')[0].replace(/^</, ''); reply('250 OK'); }
        else if (/^RCPT TO:<[^<>\s]+@[^<>\s]+\.test>$/i.test(line) && from) {
          to = line.slice(9, -1); reply('250 OK');
        } else if (/^RCPT TO:/i.test(line)) reply('550 synthetic .test recipients only');
        else if (/^DATA$/i.test(line)) { if (!to) reply('503 RCPT required'); else { data = []; reply('354 End with dot'); } }
        else if (/^RSET$/i.test(line)) { from = ''; to = ''; reply('250 OK'); }
        else if (/^NOOP$/i.test(line)) reply('250 OK');
        else if (/^QUIT$/i.test(line)) { socket.end('221 bye\r\n'); }
        else reply('502 unsupported');
      }
    });
  });
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://capture').pathname;
    const json = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };
    if (req.method === 'GET' && pathname === '/health') return json(200, { environment: 'req227-isolated-capture', outbound: false, rejected });
    if (req.method === 'GET' && pathname === '/messages') return json(200, { messages });
    if (req.method === 'POST' && pathname === '/failure') { failure = true; return json(200, { failure }); }
    if (req.method === 'DELETE' && pathname === '/failure') { failure = false; return json(200, { failure }); }
    const slot = slots.find(name => pathname === '/templates/' + name + '.html');
    if (req.method === 'GET' && slot) {
      try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(fs.readFileSync(path.join(templateRoot, slot + '.html'))); }
      catch { return json(503, { error: 'template_unavailable' }); }
    }
    json(404, { error: 'not_found' });
  });
  return {
    smtp, http: server, messages,
    async listen(smtpPort = 1025, httpPort = 8025, host = '127.0.0.1') {
      const listen = (target, port) => new Promise((resolve, reject) => { target.once('error', reject); target.listen(port, host, resolve); });
      await listen(smtp, smtpPort); await listen(server, httpPort);
    },
    async close() {
      for (const socket of sockets) socket.destroy();
      await Promise.all([smtp, server].map(target => new Promise(resolve => target.close(resolve))));
    }
  };
}
if (require.main === module) {
  createCapture().listen(1025, 8025, '0.0.0.0').catch(() => { console.error('Capture startup failed'); process.exitCode = 1; });
}
module.exports = { createCapture, slots };
