// Almacenamiento con dos modos:
//  - Archivos JSON en /data (desarrollo local).
//  - Supabase (si hay SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY): tabla `docs`, ver supabase/schema.sql.
// API: list(col) get(col,id) put(col,id,obj) del(col,id)
const fs = require('fs');
const path = require('path');
const os = require('os');

const useSb = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
// STORE_DIR permite usar otra carpeta (los tests usan una temporal y no tocan tus datos).
const DIR = process.env.STORE_DIR || (process.env.VERCEL ? path.join(os.tmpdir(), 'yoyo-data') : path.join(__dirname, '..', 'data'));

async function sb(p, opts = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // Claves nuevas de Supabase (sb_secret_...) van solo en "apikey"; las antiguas (JWT service_role) también como Bearer.
  const auth = key.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + key };
  const r = await fetch(process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/' + p, {
    ...opts,
    headers: { apikey: key, ...auth, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const t = await r.text();
  if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + t);
  return t ? JSON.parse(t) : null;
}

// Cola de escritura para evitar condiciones de carrera dentro del mismo proceso.
let queue = Promise.resolve();
const serial = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };

const file = (col) => path.join(DIR, col + '.json');
function readFile(col) {
  try { return JSON.parse(fs.readFileSync(file(col), 'utf8')); } catch { return {}; }
}
function writeFile(col, data) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(file(col), JSON.stringify(data, null, 2));
}

async function list(col) {
  if (useSb()) {
    const rows = await sb(`docs?collection=eq.${encodeURIComponent(col)}&select=id,data`);
    return rows.map((r) => r.data);
  }
  return Object.values(readFile(col));
}
async function get(col, id) {
  if (useSb()) {
    const rows = await sb(`docs?collection=eq.${encodeURIComponent(col)}&id=eq.${encodeURIComponent(id)}&select=data`);
    return rows[0] ? rows[0].data : null;
  }
  return readFile(col)[id] || null;
}
function put(col, id, obj) {
  if (useSb()) {
    return sb('docs?on_conflict=collection,id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ collection: col, id: String(id), data: obj, updated_at: new Date().toISOString() }]),
    }).then(() => obj);
  }
  return serial(() => { const d = readFile(col); d[id] = obj; writeFile(col, d); return obj; });
}
function del(col, id) {
  if (useSb()) return sb(`docs?collection=eq.${encodeURIComponent(col)}&id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
  return serial(() => { const d = readFile(col); delete d[id]; writeFile(col, d); });
}

// Llama a una función SQL de Supabase (p. ej. confirm_order, atómica). Solo en modo Supabase.
const rpc = (fn, args) => sb(`rpc/${encodeURIComponent(fn)}`, { method: 'POST', body: JSON.stringify(args) });

const persistent = () => useSb() || !process.env.VERCEL;
module.exports = { list, get, put, del, rpc, useSupabase: useSb, persistent, mode: () => (useSb() ? 'supabase' : 'archivos locales') };
