const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isolate, call } = require('./helpers');

isolate({ ADMIN_SECRET: 'secreto-de-prueba-muy-largo-123', ADMIN_TOKEN: 'clave-de-prueba-123456', ADMIN_EMAILS: 'dueno@test.cl' });
const newsletter = require('../lib/newsletter');

const pedido = (extra = {}) => ({ ref: 'R1', mode: 'live', customer: { name: 'manuel BRACHO', email: ' Manuel@Correo.CL ' }, ...extra });
function falso(respuesta = { ok: true, status: 201 }) {
  const llamadas = [];
  const fetchImpl = async (url, opts) => { llamadas.push({ url, body: JSON.parse(opts.body) }); if (respuesta instanceof Error) throw respuesta; return respuesta; };
  return { llamadas, fetchImpl };
}

test('fuera de producción y sin NEWSLETTER_URL no suscribe a nadie', async () => {
  const f = falso();
  assert.equal(newsletter.destino(), '');
  assert.equal(await newsletter.suscribir(pedido(), f), 'omitido');
  assert.equal(f.llamadas.length, 0);
});

test('en producción manda solo el primer nombre y el email normalizado a chuchubermudas.com', async (t) => {
  process.env.VERCEL_ENV = 'production';
  t.after(() => delete process.env.VERCEL_ENV);
  const f = falso();
  assert.equal(await newsletter.suscribir(pedido(), f), 'ok');
  assert.deepEqual(f.llamadas, [{ url: newsletter.DEFAULT_URL, body: { name: 'Manuel', email: 'manuel@correo.cl' } }]);
});

test('no suscribe pedidos de prueba, emails inválidos ni a quien administra la tienda', async (t) => {
  process.env.NEWSLETTER_URL = 'https://web.test/api/suscribir';
  t.after(() => delete process.env.NEWSLETTER_URL);
  const f = falso();
  assert.equal(await newsletter.suscribir(pedido({ mode: 'test' }), f), 'omitido');
  assert.equal(await newsletter.suscribir(pedido({ customer: { name: 'X', email: 'no-es-email' } }), f), 'omitido');
  assert.equal(await newsletter.suscribir(pedido({ customer: { name: 'Dueño', email: 'DUENO@test.cl' } }), f), 'omitido');
  assert.equal(f.llamadas.length, 0);
});

test('si la web falla o no responde, no lanza: la venta sigue', async (t) => {
  process.env.NEWSLETTER_URL = 'https://web.test/api/suscribir';
  t.after(() => delete process.env.NEWSLETTER_URL);
  assert.equal(await newsletter.suscribir(pedido(), falso({ ok: false, status: 502 })), 'error');
  assert.equal(await newsletter.suscribir(pedido(), falso(new Error('sin red'))), 'error');
  const colgado = { fetchImpl: (u, o) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('abort'), { name: 'AbortError' })))), timeoutMs: 20 };
  assert.equal(await newsletter.suscribir(pedido(), colgado), 'error');
  assert.equal(newsletter.destino(), 'https://web.test/api/suscribir');
  process.env.NEWSLETTER_URL = 'off';
  assert.equal(newsletter.destino(), '');
});

test('una venta manual con email real llama a la suscripción (y sin email, no)', async (t) => {
  process.env.NEWSLETTER_URL = 'https://web.test/api/suscribir';
  t.after(() => delete process.env.NEWSLETTER_URL);
  const llamadas = [];
  const original = global.fetch;
  global.fetch = async (url, opts) => { llamadas.push({ url: String(url), body: JSON.parse(opts.body) }); return { ok: true, status: 201 }; };
  t.after(() => { global.fetch = original; });
  const shop = require('../lib/shop');
  await shop.ensureSeed();
  const admin = require('../api/admin');
  const venta = { productId: 'yoyo-dojo', size: 'M', qty: 1, amount: 10000, payMethod: 'efectivo', delivery: 'hand', deductStock: false };
  const h = { 'x-admin-token': 'clave-de-prueba-123456' };
  assert.equal((await call(admin, { method: 'POST', query: { action: 'manual-sale' }, headers: h, body: { ...venta, name: 'Ana Pérez', email: 'ana@correo.cl' } })).statusCode, 200);
  assert.equal((await call(admin, { method: 'POST', query: { action: 'manual-sale' }, headers: h, body: { ...venta, name: 'Sin Correo' } })).statusCode, 200);
  assert.deepEqual(llamadas.filter((l) => l.url.includes('/api/suscribir')).map((l) => l.body), [{ name: 'Ana', email: 'ana@correo.cl' }]);
});
