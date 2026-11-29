// Wrapper mínimo de MercadoPago (Checkout Pro). Los tokens solo se leen en el servidor.
//
// Dos modos, que se eligen desde el panel (Ajustes > Modo de pagos), sin redesplegar:
//   test -> MP_ACCESS_TOKEN_TEST (o MP_ACCESS_TOKEN, por compatibilidad): pagos de prueba, no entra dinero.
//   live -> MP_ACCESS_TOKEN_LIVE: pagos reales.
// Cada pedido guarda el modo con el que se creó y SOLO se confirma con pagos de ese mismo modo.
const crypto = require('crypto');
const settings = require('./settings');
const MP_API = 'https://api.mercadopago.com';

const TOKENS = {
  test: () => process.env.MP_ACCESS_TOKEN_TEST || process.env.MP_ACCESS_TOKEN || '',
  live: () => process.env.MP_ACCESS_TOKEN_LIVE || '',
};
const MODES = ['test', 'live'];
const modes = () => MODES.filter((m) => TOKENS[m]());
const hasToken = (mode) => (mode ? !!(TOKENS[mode] && TOKENS[mode]()) : modes().length > 0);
// El pago simulado SOLO se permite en tu computador (o con DEMO_MODE=1). En Vercel jamás: sería regalar compras.
const demoAllowed = () => !hasToken() && (!process.env.VERCEL || process.env.DEMO_MODE === '1');

// Modo activo: el elegido en el panel si tiene token; si no, prueba; si no, real. null = sin tokens.
async function currentMode() {
  const av = modes();
  if (!av.length) return null;
  let wanted = null;
  try { wanted = (await settings.get()).mode; } catch (e) { console.error('mp settings', e.message); }
  if (av.includes(wanted)) return wanted;
  return av.includes('test') ? 'test' : 'live';
}

async function mpFetch(path, { method = 'GET', body, idempotencyKey, mode } = {}) {
  const token = TOKENS[mode] ? TOKENS[mode]() : '';
  if (!token) throw new Error(`Falta el token de Mercado Pago para el modo ${mode}`);
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  if (idempotencyKey) headers['X-Idempotency-Key'] = idempotencyKey;
  const res = await fetch(MP_API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) { const e = new Error(`MP ${method} ${path} -> ${res.status}`); e.provider = data; e.httpStatus = res.status; throw e; }
  return data;
}

const createPreference = (pref, key, mode) => mpFetch('/checkout/preferences', { method: 'POST', body: pref, idempotencyKey: key, mode });

// Busca el pago con el token del modo indicado. Sin modo (webhook, pedidos antiguos), prueba el modo activo
// y luego el otro. El pago vuelve marcado con _mode = la cuenta en la que realmente existe.
async function getPayment(id, mode) {
  const order = mode ? [mode] : [await currentMode(), ...modes()].filter((m, i, a) => m && a.indexOf(m) === i);
  let last;
  for (const m of order) {
    try { const p = await mpFetch(`/v1/payments/${encodeURIComponent(id)}`, { mode: m }); p._mode = m; return p; } catch (e) { last = e; }
  }
  throw last || new Error('Faltan tokens de Mercado Pago');
}

// Todos los pagos asociados a un pedido (útil si el webhook falló o el cliente cerró la página).
async function searchPayments(ref, mode) {
  const list = mode ? [mode] : modes();
  const results = [];
  for (const m of list) {
    const r = await mpFetch(`/v1/payments/search?external_reference=${encodeURIComponent(ref)}&sort=date_created&criteria=desc&limit=20`, { mode: m });
    for (const p of r.results || []) results.push({ ...p, _mode: m });
  }
  return { results };
}

// ¿El token es de una cuenta de PRUEBA? (en pruebas no entra dinero real). Cacheado 10 min por modo.
const acct = {};
async function accountInfo(mode) {
  if (!mode || !hasToken(mode)) return { configured: false };
  const c = acct[mode];
  if (c && Date.now() - c.at < 600000) return c.v;
  try {
    const u = await mpFetch('/users/me', { mode });
    const v = { configured: true, test: /^TEST/i.test(String(u.nickname || '')), site: u.site_id };
    acct[mode] = { v, at: Date.now() };
    return v;
  } catch { return { configured: true, test: null }; }
}

const webhookSecrets = () => [process.env.MP_WEBHOOK_SECRET_LIVE, process.env.MP_WEBHOOK_SECRET_TEST, process.env.MP_WEBHOOK_SECRET].filter(Boolean);

// Valida la firma x-signature del webhook (HMAC-SHA256) con cualquiera de las claves configuradas.
// Sin ninguna clave => se omite (igual se consulta el pago real a Mercado Pago antes de hacer nada).
function verifyWebhook(req, dataId) {
  const secrets = webhookSecrets();
  if (!secrets.length) return true;
  const sig = String(req.headers['x-signature'] || '');
  const reqId = String(req.headers['x-request-id'] || '');
  const ts = (sig.match(/ts=([^,]+)/) || [])[1];
  const v1 = (sig.match(/v1=([^,]+)/) || [])[1];
  if (!ts || !v1) return false;
  const manifest = `id:${String(dataId).toLowerCase()};request-id:${reqId};ts:${ts};`;
  return secrets.some((s) => {
    const mine = crypto.createHmac('sha256', s).update(manifest).digest('hex');
    try { return crypto.timingSafeEqual(Buffer.from(mine), Buffer.from(v1)); } catch { return false; }
  });
}

function baseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || 'http';
  return `${proto}://${req.headers.host}`;
}

module.exports = { MODES, modes, hasToken, currentMode, demoAllowed, createPreference, getPayment, searchPayments, accountInfo, webhookSecrets, verifyWebhook, baseUrl };
