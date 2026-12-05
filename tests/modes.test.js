// Modo de pagos PRUEBA / REAL elegido desde el panel, y correos extra con acceso al panel.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { isolate, call, mockFetch } = require('./helpers');

isolate({ ADMIN_SECRET: 'secreto-de-prueba-muy-largo-123', ADMIN_EMAILS: 'dueno@test.cl', OWNER_EMAIL: 'dueno@test.cl', RESEND_API_KEY: 're_test',
  MP_ACCESS_TOKEN: 'TEST-token-prueba' });

// Pagos que "existen" en cada cuenta de Mercado Pago (prueba y real).
const accounts = { 'TEST-token-prueba': {}, 'APP_USR-token-real': {} };
const net = mockFetch((url, opts) => {
  const tok = String((opts.headers || {}).Authorization || '').replace('Bearer ', '');
  if (url.includes('api.resend.com')) return { json: { id: 'm' } };
  if (url.includes('/checkout/preferences')) return { json: { id: 'pref', init_point: 'https://mp.test/' + tok } };
  if (url.includes('/users/me')) return { json: { nickname: tok.startsWith('TEST') ? 'TESTUSER1' : 'TIENDA', site_id: 'MLC' } };
  const m = url.match(/\/v1\/payments\/(\w+)$/);
  if (m && accounts[tok] && accounts[tok][m[1]]) return { json: accounts[tok][m[1]] };
  return { status: 404, json: {} };
});
after(() => net.restore());

const checkout = require('../api/create-checkout');
const admin = require('../api/admin');
const webhook = require('../api/webhook');
const products = require('../api/products');
const auth = require('../lib/auth');
const mp = require('../lib/mp');
const store = require('../lib/store');
const shop = require('../lib/shop');
before(() => shop.ensureSeed());

const buyer = { name: 'Ana Pérez', email: 'ana@test.cl', phone: '+56912345678' };
const buy = (ip) => call(checkout, { method: 'POST', ip, body: { items: [{ id: 'yoyo-dojo', size: 'M', qty: 1 }], customer: buyer, shipping: 'standard', address: { region: 'Metropolitana de Santiago', comuna: 'Ñuñoa', street: 'Av. Siempre Viva 123' } } });
const as = (who) => ({ authorization: 'Bearer ' + auth.makeSession(who).token });
const adm = (action, who, body) => call(admin, { method: body ? 'POST' : 'GET', query: { action }, headers: as(who), body });

test('solo con token de prueba: modo PRUEBA, la tienda lo avisa y el pedido queda marcado', async () => {
  assert.equal(await mp.currentMode(), 'test');
  const p = await call(products, {});
  assert.equal(p.body.testMode, true);
  const r = await buy('10.1.0.1');
  assert.equal(r.body.redirect_url, 'https://mp.test/TEST-token-prueba');
  assert.equal((await store.get('orders', r.body.ref)).mode, 'test');
});

test('no se puede pasar a REAL sin MP_ACCESS_TOKEN_LIVE', async () => {
  const r = await adm('mode-set', 'dueno@test.cl', { mode: 'live' });
  assert.equal(r.statusCode, 400);
  assert.match(r.body.error, /MP_ACCESS_TOKEN_LIVE/);
});

test('el dueño cambia a REAL desde el panel y el checkout usa el token real', async () => {
  process.env.MP_ACCESS_TOKEN_LIVE = 'APP_USR-token-real';
  const r = await adm('mode-set', 'dueno@test.cl', { mode: 'live' });
  assert.equal(r.statusCode, 200);
  const login = await adm('login', 'dueno@test.cl');
  assert.equal(login.body.mode, 'live');
  assert.deepEqual(login.body.modes, ['test', 'live']);
  assert.equal(login.body.mpMismatch, false);
  const b = await buy('10.1.0.2');
  assert.equal(b.body.redirect_url, 'https://mp.test/APP_USR-token-real');
  assert.equal((await store.get('orders', b.body.ref)).mode, 'live');
  assert.equal((await call(products, {})).body.testMode, false);
});

test('un pedido REAL nunca se confirma con un pago de la cuenta de PRUEBA', async () => {
  const b = await buy('10.1.0.3');
  const o = await store.get('orders', b.body.ref);
  accounts['TEST-token-prueba'].P1 = { id: 'P1', status: 'approved', external_reference: o.ref, transaction_amount: o.total };
  await call(webhook, { method: 'POST', query: { 'data.id': 'P1', type: 'payment' }, body: { type: 'payment', data: { id: 'P1' } } });
  assert.equal((await store.get('orders', o.ref)).status, 'pending');
  // El mismo pago en la cuenta real sí lo confirma.
  accounts['APP_USR-token-real'].P2 = { id: 'P2', status: 'approved', external_reference: o.ref, transaction_amount: o.total };
  await call(webhook, { method: 'POST', query: { 'data.id': 'P2', type: 'payment' }, body: { type: 'payment', data: { id: 'P2' } } });
  assert.equal((await store.get('orders', o.ref)).status, 'paid');
});

test('las ventas de prueba no suman en el resumen cuando hay pagos reales', async () => {
  const t = await buy('10.1.0.4');
  await shop.confirmApproved(t.body.ref, 'X'); // pedido "real" pagado: suma
  const o = await store.get('orders', t.body.ref);
  const fake = { ...o, ref: 'YOYO-PRUEBA1', mode: 'test' };
  await store.put('orders', fake.ref, fake);
  const s = await adm('stats', 'dueno@test.cl');
  const paidLive = (await store.list('orders')).filter((x) => x.mode === 'live' && shop.isPaid(x));
  assert.equal(s.body.orders, paidLive.length);
});

test('el dueño agrega correos extra; esos entran al panel pero no cambian ajustes', async () => {
  let r = await adm('admins-save', 'dueno@test.cl', { emails: ['Amiga@Test.cl', 'dueno@test.cl', ''] });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.body.extraAdmins, ['amiga@test.cl']); // el dueño no se duplica
  r = await adm('login', 'amiga@test.cl');
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.isOwner, false);
  assert.equal((await adm('mode-set', 'amiga@test.cl', { mode: 'test' })).statusCode, 403);
  assert.equal((await adm('admins-save', 'amiga@test.cl', { emails: [] })).statusCode, 403);
  assert.equal((await adm('login', 'extrano@test.cl')).statusCode, 401);
});

test('accesos: valida correos y máximo 5 extra', async () => {
  assert.equal((await adm('admins-save', 'dueno@test.cl', { emails: ['no-es-correo'] })).statusCode, 400);
  const six = Array.from({ length: 6 }, (_, i) => `p${i}@test.cl`);
  assert.equal((await adm('admins-save', 'dueno@test.cl', { emails: six })).statusCode, 400);
});

test('el webhook acepta la firma de la clave de prueba o de la real', () => {
  process.env.MP_WEBHOOK_SECRET_LIVE = 'clave-real';
  process.env.MP_WEBHOOK_SECRET_TEST = 'clave-prueba';
  const sign = (secret) => {
    const ts = '1700000000';
    const v1 = crypto.createHmac('sha256', secret).update(`id:123;request-id:abc;ts:${ts};`).digest('hex');
    return { headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': 'abc' } };
  };
  assert.equal(mp.verifyWebhook(sign('clave-real'), '123'), true);
  assert.equal(mp.verifyWebhook(sign('clave-prueba'), '123'), true);
  assert.equal(mp.verifyWebhook(sign('otra'), '123'), false);
});

// --- Los cambios del panel no se deshacen ---
test('borrar el producto o el código NO hace reaparecer los de fábrica', async () => {
  await store.put('products', 'nuevo', { id: 'nuevo', name: 'Mi producto', price: 1000, active: true, stock: { M: 1 }, createdAt: '2026-12-01' });
  await store.del('products', 'yoyo-dojo');
  await store.del('codes', 'YOYO10');
  const fresh = require('child_process').spawnSync(process.execPath, ['-e', `
    const shop = require('./lib/shop'); const store = require('./lib/store');
    shop.ensureSeed().then(async () => console.log(JSON.stringify([(await store.list('products')).map(p => p.id), (await store.list('codes')).length])));`],
    { env: process.env, cwd: require('path').join(__dirname, '..'), encoding: 'utf8' });
  assert.equal(fresh.stdout.trim(), '[["nuevo"],0]'); // una "instancia nueva" no vuelve a sembrar
});

test('editar un producto desde un formulario desactualizado se rechaza (no pisa el cambio de otro)', async () => {
  await store.put('products', 'p9', { id: 'p9', name: 'Original', price: 5000, active: true, stock: { M: 1 }, createdAt: '2026-12-01' });
  const save = (extra) => adm('product-save', 'dueno@test.cl', { product: { id: 'p9', name: 'Nombre', price: 5000, stock: { M: 1 }, ...extra } });
  let r = await save({});                                     // producto sin versión previa: se guarda
  assert.equal(r.statusCode, 200);
  const v1 = r.body.product.updatedAt;
  r = await save({ name: 'Nombre B', baseUpdatedAt: v1 });    // formulario al día: se guarda
  assert.equal(r.statusCode, 200);
  r = await save({ name: 'Nombre C', baseUpdatedAt: v1 });    // formulario viejo: rechazado
  assert.equal(r.statusCode, 409);
  assert.equal((await store.get('products', 'p9')).name, 'Nombre B');
});

// En una máquina rápida los dos guardados caían en el mismo milisegundo, la marca de tiempo
// salía idéntica y el aviso de "cambió desde que abriste el formulario" no saltaba. Aquí el
// reloj se congela a propósito para que esa carrera ocurra siempre, no una vez de cada tantas.
test('dos guardados en el mismo milisegundo no se pisan: la marca de tiempo siempre avanza', async () => {
  await store.put('products', 'p10', { id: 'p10', name: 'Original', price: 5000, active: true, stock: { M: 1 }, createdAt: '2026-12-01' });
  const save = (extra) => adm('product-save', 'dueno@test.cl', { product: { id: 'p10', name: 'Nombre', price: 5000, stock: { M: 1 }, ...extra } });
  const RealDate = Date;
  const PARADO = 1765000000000;
  global.Date = class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [PARADO])); }
    static now() { return PARADO; }
  };
  try {
    let r = await save({});
    const v1 = r.body.product.updatedAt;
    r = await save({ name: 'Nombre B', baseUpdatedAt: v1 });
    assert.equal(r.statusCode, 200);
    assert.notEqual(r.body.product.updatedAt, v1);           // avanzó aunque el reloj no se movió
    r = await save({ name: 'Nombre C', baseUpdatedAt: v1 });  // el formulario viejo sigue siendo viejo
    assert.equal(r.statusCode, 409);
    assert.equal((await store.get('products', 'p10')).name, 'Nombre B');
  } finally { global.Date = RealDate; }
});

test('costos: los dueños los guardan, valores inválidos se rechazan y los extras no pueden', async () => {
  const ok = { units: 20, garments: 131800, dtf: 29971, other: 0, feePct: 3.19, ivaPct: 19, shipCharged: 3990, shipReal: 3990, price: 30000, targetPct: 50 };
  const r = await adm('costs-save', 'dueno@test.cl', ok);
  assert.equal(r.statusCode, 200);
  assert.equal((await adm('login', 'dueno@test.cl')).body.costs.garments, 131800);
  assert.equal((await adm('costs-save', 'dueno@test.cl', { ...ok, dtf: -5 })).statusCode, 400);
  assert.equal((await adm('costs-save', 'dueno@test.cl', { ...ok, price: 'abc' })).statusCode, 400);
  await adm('admins-save', 'dueno@test.cl', { emails: ['amiga@test.cl'] });
  assert.equal((await adm('costs-save', 'amiga@test.cl', ok)).statusCode, 403);
});
