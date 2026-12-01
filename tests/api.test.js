// Endpoints de punta a punta con req/res falsos y fetch simulado (sin red, sin correos ni pagos reales).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { isolate, call, mockFetch } = require('./helpers');

isolate({ ADMIN_SECRET: 'secreto-de-prueba-muy-largo-123', ADMIN_EMAILS: 'dueno@test.cl', OWNER_EMAIL: 'dueno@test.cl', RESEND_API_KEY: 're_test_falsa' });

// Todo el tráfico saliente queda simulado: Resend responde OK y MercadoPago crea una preferencia falsa.
const net = mockFetch((url) => {
  if (url.includes('api.resend.com')) return { json: { id: 'email_1' } };
  if (url.includes('/checkout/preferences')) return { json: { id: 'pref_1', init_point: 'https://mp.test/pagar' } };
  if (url.includes('/users/me')) return { json: { nickname: 'TESTUSER123', site_id: 'MLC' } };
  return { status: 404, json: {} };
});
after(() => net.restore());

const checkout = require('../api/create-checkout');
const admin = require('../api/admin');
const webhook = require('../api/webhook');
const contact = require('../api/contact');
const order = require('../api/order');
const shop = require('../lib/shop');
before(() => shop.ensureSeed());

const buyer = { name: 'Ana Pérez', email: 'ana@test.cl', phone: '+56912345678' };
const addr = { region: 'Metropolitana de Santiago', comuna: 'Ñuñoa', street: 'Av. Siempre Viva 123' };

test('checkout: valida datos del cliente y la dirección', async () => {
  let r = await call(checkout, { method: 'POST', body: { items: [{ id: 'yoyo-dojo', size: 'M', qty: 1 }], customer: { ...buyer, email: 'malo' } } });
  assert.equal(r.statusCode, 400);
  r = await call(checkout, { method: 'POST', body: { items: [{ id: 'yoyo-dojo', size: 'M', qty: 1 }], customer: buyer, shipping: 'standard', address: {} } });
  assert.equal(r.statusCode, 400);
  assert.match(r.body.error, /dirección/);
});

test('checkout en Vercel sin token de MercadoPago: error claro, nunca pago simulado', async () => {
  process.env.VERCEL = '1';
  const r = await call(checkout, { method: 'POST', body: { items: [{ id: 'yoyo-dojo', size: 'M', qty: 1 }], customer: buyer, shipping: 'pickup' } });
  delete process.env.VERCEL;
  assert.equal(r.statusCode, 503);
  assert.match(r.body.error, /MP_ACCESS_TOKEN/);
});

test('checkout con token: la preferencia suma exactamente el total y lleva los datos del comprador', async () => {
  process.env.MP_ACCESS_TOKEN = 'APP_USR-falso';
  const r = await call(checkout, { method: 'POST', ip: '10.0.0.9', body: { items: [{ id: 'yoyo-dojo', size: 'L', qty: 2 }], customer: { ...buyer, rut: '12.345.678-5' }, shipping: 'standard', address: addr } });
  delete process.env.MP_ACCESS_TOKEN;
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.redirect_url, 'https://mp.test/pagar');
  const pref = net.calls.filter((c) => c.url.includes('/checkout/preferences')).pop().body;
  const sum = pref.items.reduce((s, i) => s + i.unit_price * i.quantity, 0);
  assert.equal(sum, 2 * 15990 + 3990);
  assert.equal(pref.external_reference, r.body.ref);
  assert.equal(pref.payer.identification.type, 'RUT');
  assert.equal(pref.notification_url, 'https://tienda.test/api/webhook');
  assert.ok(pref.metadata.order);
});

test('panel: sin sesión no entra', async () => {
  const r = await call(admin, { query: { action: 'orders' }, ip: '10.1.0.1' });
  assert.equal(r.statusCode, 401);
});

test('panel: acceso por código de correo de punta a punta', async () => {
  const ip = '10.2.0.1';
  const req = await call(admin, { method: 'POST', query: { action: 'request-code' }, body: { email: 'dueno@test.cl' }, ip });
  assert.equal(req.statusCode, 200);
  const mail = net.calls.filter((c) => c.url.includes('api.resend.com')).pop().body;
  assert.deepEqual(mail.to, ['dueno@test.cl']);
  const code = mail.subject.match(/(\d{6})/)[1];

  const bad = await call(admin, { method: 'POST', query: { action: 'verify-code' }, body: { challenge: req.body.challenge, code: '000000' === code ? '111111' : '000000' }, ip });
  assert.equal(bad.statusCode, 401);

  const ok = await call(admin, { method: 'POST', query: { action: 'verify-code' }, body: { challenge: req.body.challenge, code }, ip });
  assert.equal(ok.statusCode, 200);
  const login = await call(admin, { query: { action: 'login' }, headers: { authorization: 'Bearer ' + ok.body.token }, ip });
  assert.equal(login.statusCode, 200);
  assert.equal(login.body.who, 'dueno@test.cl');
});

test('panel: un correo no autorizado recibe la misma respuesta pero no se le envía nada', async () => {
  const before = net.calls.length;
  const r = await call(admin, { method: 'POST', query: { action: 'request-code' }, body: { email: 'intruso@test.cl' }, ip: '10.3.0.1' });
  assert.equal(r.statusCode, 200);
  assert.ok(r.body.challenge);
  assert.equal(net.calls.slice(before).filter((c) => c.url.includes('api.resend.com')).length, 0);
});

test('panel: se bloquea tras 8 intentos fallidos desde la misma IP', async () => {
  const ip = '10.4.0.1';
  for (let i = 0; i < 8; i++) assert.equal((await call(admin, { query: { action: 'login' }, headers: { 'x-admin-token': 'mala' + i }, ip })).statusCode, 401);
  assert.equal((await call(admin, { query: { action: 'login' }, ip })).statusCode, 429);
});

test('panel: la clave de emergencia funciona y se puede apagar', async () => {
  process.env.ADMIN_TOKEN = 'clave-de-emergencia-larga';
  assert.equal((await call(admin, { query: { action: 'login' }, headers: { 'x-admin-token': 'clave-de-emergencia-larga' }, ip: '10.5.0.1' })).statusCode, 200);
  process.env.ADMIN_TOKEN_LOGIN = 'off';
  assert.equal((await call(admin, { query: { action: 'login' }, headers: { 'x-admin-token': 'clave-de-emergencia-larga' }, ip: '10.5.0.2' })).statusCode, 401);
  delete process.env.ADMIN_TOKEN_LOGIN; delete process.env.ADMIN_TOKEN;
});

test('webhook: con secreto, rechaza firmas inválidas y acepta las correctas', async () => {
  process.env.MP_WEBHOOK_SECRET = 'whsec-prueba';
  const bad = await call(webhook, { method: 'POST', query: { 'data.id': '123', type: 'payment' }, headers: { 'x-signature': 'ts=1,v1=abc', 'x-request-id': 'r1' } });
  assert.equal(bad.statusCode, 401);
  const ts = '1700000000';
  const v1 = crypto.createHmac('sha256', 'whsec-prueba').update(`id:123;request-id:r1;ts:${ts};`).digest('hex');
  const good = await call(webhook, { method: 'POST', query: { 'data.id': '123', type: 'payment' }, headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': 'r1' } });
  assert.equal(good.statusCode, 200);
  delete process.env.MP_WEBHOOK_SECRET;
});

test('contacto: valida campos e ignora bots en silencio', async () => {
  assert.equal((await call(contact, { method: 'POST', body: { name: 'A', email: 'a@b.cl', message: 'hola hola' }, ip: '10.6.0.1' })).statusCode, 400);
  const before = net.calls.length;
  const bot = await call(contact, { method: 'POST', body: { name: 'Bot', email: 'b@b.cl', message: 'spam spam', website: 'http://spam' }, ip: '10.6.0.2' });
  assert.equal(bot.statusCode, 200);
  assert.equal(net.calls.length, before);
});

test('seguimiento de pedido: exige el email correcto', async () => {
  const r = await call(order, { query: { ref: 'YOYO-NOEXISTE', email: 'a@b.cl' }, ip: '10.7.0.1' });
  assert.equal(r.statusCode, 404);
});

test('seguimiento de pedido: entrega el pedido al dueño del email y nada sin email', async () => {
  const store = require('../lib/store');
  await store.put('orders', 'YOYO-SEGUIR1', {
    ref: 'YOYO-SEGUIR1', status: 'paid', items: [{ id: 'yoyo-dojo', size: 'M', qty: 1, price: 15990, name: 'Polera' }],
    subtotal: 15990, discount: 0, shippingMethod: 'standard', shippingCost: 3990, total: 19980,
    customer: { name: 'Ana', email: 'ana@test.cl' }, address: { street: 'Calle 1', comuna: 'Ñuñoa', region: 'Metropolitana de Santiago' },
    createdAt: new Date().toISOString(),
  });
  const ok = await call(order, { query: { ref: 'yoyo-seguir1', email: 'ANA@test.cl' }, ip: '10.7.1.1' });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.order.ref, 'YOYO-SEGUIR1');
  assert.equal(ok.body.order.address.comuna, 'Ñuñoa');
  // Sin email no se entrega nada, aunque el número de pedido sea correcto.
  assert.equal((await call(order, { query: { ref: 'YOYO-SEGUIR1' }, ip: '10.7.1.2' })).statusCode, 404);
});

test('seguimiento de pedido: un pedido sin datos de cliente nunca se entrega, y solo responde a GET', async () => {
  const store = require('../lib/store');
  await store.put('orders', 'YOYO-SINCLI', { ref: 'YOYO-SINCLI', status: 'pending', items: [], total: 0, createdAt: new Date().toISOString() });
  assert.equal((await call(order, { query: { ref: 'YOYO-SINCLI', email: 'ana@test.cl' }, ip: '10.7.2.1' })).statusCode, 404);
  assert.equal((await call(order, { method: 'POST', query: { ref: 'YOYO-SINCLI', email: 'ana@test.cl' }, ip: '10.7.2.2' })).statusCode, 405);
});

test('envío incluido: solo estándar, solo en la región configurada y solo si todo el carrito lo trae', async () => {
  const store = require('../lib/store');
  const p = await store.get('products', 'yoyo-dojo');
  const items = [{ id: 'yoyo-dojo', size: 'M', qty: 1 }];
  const ship = async (shipping, region, freeShip) => { await store.put('products', 'yoyo-dojo', { ...p, freeShip }); return (await shop.quote({ items, shipping, region })).shippingCost; };
  assert.equal(await ship('standard', 'Metropolitana de Santiago', ''), 3990);
  assert.equal(await ship('standard', 'Metropolitana de Santiago', 'rm'), 0);
  assert.equal(await ship('standard', 'Biobío', 'rm'), 3990);
  assert.equal(await ship('standard', 'Biobío', 'all'), 0);
  assert.equal(await ship('express', 'Metropolitana de Santiago', 'all'), 6990);
  await store.put('products', 'yoyo-dojo', p);
});
