// Servidor local de desarrollo: sirve /public y monta /api/* igual que Vercel.
const http = require('http');
const fs = require('fs');
const path = require('path');

if (!process.env.NO_DOTENV) try {
  for (const l of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch {}

// Mismas cabeceras de seguridad que en producción (se leen de vercel.json para no repetirlas).
const SEC_HEADERS = (() => {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(__dirname, 'vercel.json'), 'utf8'));
    return (v.headers || []).filter((h) => h.source === '/(.*)').flatMap((h) => h.headers || []);
  } catch { return []; }
})();

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  for (const h of SEC_HEADERS) if (h.key !== 'Strict-Transport-Security') res.setHeader(h.key, h.value); // HSTS solo tiene sentido en https
  // El panel solo abre desde este computador (no a través del link público/túnel).
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(String(req.headers.host || ''));
  if (!local && !process.env.ALLOW_REMOTE_ADMIN && (url.pathname === '/admin.html' || url.pathname === '/api/admin')) { res.statusCode = 404; return res.end('404'); }
  if (url.pathname.startsWith('/api/')) {
    const file = path.join(__dirname, 'api', url.pathname.slice(5).replace(/[^a-z-]/g, '') + '.js');
    if (!fs.existsSync(file)) { res.statusCode = 404; return res.end('{"error":"not found"}'); }
    let raw = '';
    for await (const c of req) raw += c;
    try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
    req.query = Object.fromEntries(url.searchParams);
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    return require(file)(req, res);
  }
  const p = path.join(PUB, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
  if (!p.startsWith(PUB) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.statusCode = 404; return res.end('404'); }
  res.setHeader('Content-Type', TYPES[path.extname(p)] || 'application/octet-stream');
  // Rangos de bytes: sin esto el navegador no puede saltar dentro de un MP3 y la barra de
  // progreso del reproductor no responde. Vercel los sirve; aquí hay que hacerlo a mano.
  const tam = fs.statSync(p).size;
  res.setHeader('Accept-Ranges', 'bytes');
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (r && (r[1] || r[2])) {
    // "bytes=-500" pide los últimos 500; "bytes=500-" pide desde el 500 hasta el final.
    const sufijo = !r[1];
    const ini = sufijo ? Math.max(0, tam - (+r[2] || 0)) : +r[1];
    const fin = sufijo || !r[2] ? tam - 1 : Math.min(+r[2], tam - 1);
    if (ini > fin || ini >= tam) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${tam}`);
      return res.end();
    }
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${ini}-${fin}/${tam}`);
    res.setHeader('Content-Length', fin - ini + 1);
    return fs.createReadStream(p, { start: ini, end: fin }).pipe(res);
  }
  res.setHeader('Content-Length', tam);
  fs.createReadStream(p).pipe(res);
}).listen(PORT, () => console.log(`YOYO demo en http://localhost:${PORT} (${process.env.MP_ACCESS_TOKEN ? 'MercadoPago ACTIVO' : 'modo demo, sin MercadoPago'})`));
