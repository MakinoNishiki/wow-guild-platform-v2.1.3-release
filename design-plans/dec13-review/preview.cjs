// 仅为两个本机交互稿提供静态文件，不启动主站或读取连接配置。
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const files = new Map();
for (const file of ['index.html','analytics.html','gallery.js','traffic.js','review.css','plan.html','plan.js']) {
  files.set('/'+file,path.join(__dirname,file));
}
for (const file of ['css/main.css','assets/brand/housing-study.webp','assets/brand/favicon-32.png','assets/brand/wb-shield.svg','js/analyticsBreakdown.js']) {
  files.set('/'+file,path.resolve(__dirname,'../..',file));
}
files.set('/',files.get('/index.html'));
const types = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.png':'image/png', '.svg':'image/svg+xml', '.webp':'image/webp'};
http.createServer((req,res) => {
  const file = files.get(req.url.split('?')[0]);
  if (!file || !['GET','HEAD'].includes(req.method)) {
    res.writeHead(404);
    return res.end();
  }
  fs.readFile(file,(err,data)=>{
    if (err) {res.writeHead(404);return res.end();}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]+'; charset=utf-8',
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"});
    res.end(data);
  });
}).listen(Number(process.argv[2] || 55713),'127.0.0.1');
