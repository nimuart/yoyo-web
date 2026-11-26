// Wrapper mínimo de MercadoPago (Checkout Pro). El token solo se lee en el servidor.
const crypto = require('crypto');
const MP_API = 'https://api.mercadopago.com';

const hasToken = () => !!process.env.MP_ACCESS_TOKEN;
// El pago simulado SOLO se permite en tu computador (o con DEMO_MODE=1). En Vercel jamás: sería regalar compras.
const demoAllowed = () => !hasToken() && (!process.env.VERCEL || process.env.DEMO_MODE === '1');

async function mpFetch(path, { method = 'GET', body, idempotencyKey } = {}) {
  const headers = { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`, 'Content-Type': 'application/json' };
  if (idempotencyKey) headers['X-Idempotency-Key'] = idempotencyKey;
  const res = await fetch(MP_API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) { const e = new Error(`MP ${method} ${path} -> ${res.status}`); e.provider = data; throw e; }
  return data;
}

const createPreference = (pref, key) => mpFetch('/checkout/preferences', { method: 'POST', body: pref, idempotencyKey: key });
const getPayment = (id) => mpFetch(`/v1/payments/${encodeURIComponent(id)}`);

// Valida la firma x-signature del webhook (HMAC-SHA256). Sin secreto configurado => se omite.
function verifyWebhook(req, dataId) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return true;
  const sig = String(req.headers['x-signature'] || '');
  const reqId = String(req.headers['x-request-id'] || '');
  const ts = (sig.match(/ts=([^,]+)/) || [])[1];
  const v1 = (sig.match(/v1=([^,]+)/) || [])[1];
  if (!ts || !v1) return false;
  const manifest = `id:${String(dataId).toLowerCase()};request-id:${reqId};ts:${ts};`;
  const mine = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  try { return crypto.timingSafeEqual(Buffer.from(mine), Buffer.from(v1)); } catch { return false; }
}

function baseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || 'http';
  return `${proto}://${req.headers.host}`;
}

module.exports = { hasToken, demoAllowed, createPreference, getPayment, verifyWebhook, baseUrl };
