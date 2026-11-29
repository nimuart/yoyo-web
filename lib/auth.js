// Acceso al panel con código por correo, sin base de datos (funciona igual en varias instancias de Vercel).
//  1) request: se genera un código de 6 dígitos y un "desafío" firmado (email + vencimiento). El código va por correo.
//  2) verify: el desafío + el código correcto entregan una sesión firmada (12 h).
// Todo se firma con HMAC-SHA256 usando ADMIN_SECRET (o ADMIN_TOKEN si no hay ADMIN_SECRET).
// Cambiar ADMIN_SECRET cierra todas las sesiones abiertas.
const crypto = require('crypto');

const CODE_TTL = 10 * 60 * 1000;
const SESSION_TTL = 12 * 60 * 60 * 1000;

const secret = () => process.env.ADMIN_SECRET || process.env.ADMIN_TOKEN || '';
const configured = () => secret().length >= 12;
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64url');
const unb64 = (s) => Buffer.from(String(s), 'base64url').toString('utf8');
const mac = (data) => crypto.createHmac('sha256', secret()).update(data).digest('base64url');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

// Dueños: ADMIN_EMAILS (separados por coma) o, si no existe, OWNER_EMAIL. Solo se cambian en Vercel.
const ownerEmails = () => String(process.env.ADMIN_EMAILS || process.env.OWNER_EMAIL || '')
  .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const norm = (e) => String(e || '').trim().toLowerCase();
const isOwner = (email) => ownerEmails().includes(norm(email));
// Además de los dueños, los correos agregados desde el panel (Ajustes > Accesos).
async function allowedEmails() {
  let extra = [];
  try { extra = (await require('./settings').get()).adminEmails || []; } catch (e) { console.error('auth settings', e.message); }
  return [...new Set([...ownerEmails(), ...extra.map(norm)])].filter(Boolean);
}
const isAllowed = async (email) => !!norm(email) && (await allowedEmails()).includes(norm(email));
const MAX_EXTRA = 5;

const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

function makeChallenge(email, code, now = Date.now()) {
  const payload = `${String(email).toLowerCase()}|${now + CODE_TTL}|${crypto.randomBytes(8).toString('hex')}`;
  return `${b64(payload)}.${mac(`code|${payload}|${code}`)}`;
}

// Devuelve el email si el código es correcto y no venció; si no, null.
function checkChallenge(challenge, code, now = Date.now()) {
  if (!configured()) return null;
  const [p, sig] = String(challenge || '').split('.');
  if (!p || !sig || !/^\d{6}$/.test(String(code || ''))) return null;
  const payload = unb64(p);
  const [email, exp] = payload.split('|');
  if (!email || !(Number(exp) > now)) return null;
  return same(mac(`code|${payload}|${code}`), sig) ? email : null;
}

function makeSession(email, now = Date.now()) {
  const exp = now + SESSION_TTL;
  const payload = `${String(email).toLowerCase()}|${exp}`;
  return { token: `${b64(payload)}.${mac(`session|${payload}`)}`, exp };
}

// Devuelve el email de una sesión válida (firmada, vigente y de un correo todavía autorizado); si no, null.
async function checkSession(token, now = Date.now()) {
  if (!configured()) return null;
  const [p, sig] = String(token || '').split('.');
  if (!p || !sig) return null;
  const payload = unb64(p);
  const [email, exp] = payload.split('|');
  if (!email || !(Number(exp) > now)) return null;
  if (!same(mac(`session|${payload}`), sig)) return null;
  return (await isAllowed(email)) ? email : null;
}

module.exports = { configured, ownerEmails, isOwner, allowedEmails, isAllowed, MAX_EXTRA, newCode, makeChallenge, checkChallenge, makeSession, checkSession, CODE_TTL, SESSION_TTL };
