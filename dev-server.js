// Local development server only (not used on Vercel): serves public/ + api/ handlers.
// Usage: node dev-server.js   (then open http://localhost:3000)
const http = require('http'); const fs = require('fs'); const path = require('path');
const PORT = process.env.PORT || 3000;
const MIME = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json',
  '.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.pdf':'application/pdf'};
const apiHandlers = {};
for (const f of fs.readdirSync(path.join(__dirname,'api'))) {
  if (f.endsWith('.js')) apiHandlers['/api/'+f.slice(0,-3)] = require(path.join(__dirname,'api',f));
}
const server = http.createServer(async (req,res)=>{
  const url = new URL(req.url, 'http://localhost');
  if (apiHandlers[url.pathname]) {
    try { await apiHandlers[url.pathname](req,res); }
    catch(e){ console.error(e); if(!res.headersSent){res.statusCode=500;res.end('{"error":"server error"}');} }
    return;
  }
  let file = url.pathname === '/' ? '/index.html' : url.pathname;
  const full = path.join(__dirname,'public',path.normalize(file));
  if (!full.startsWith(path.join(__dirname,'public')) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.statusCode=404; res.end('Not found'); return;
  }
  res.setHeader('Content-Type', MIME[path.extname(full)] || 'application/octet-stream');
  fs.createReadStream(full).pipe(res);
});
server.listen(PORT, ()=>console.log(`MCA Study Wala dev server: http://localhost:${PORT}`));
