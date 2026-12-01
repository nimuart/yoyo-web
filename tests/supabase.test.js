// Modo Supabase: se simula la API REST de Supabase (PostgREST) en memoria, sin red.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { isolate, mockFetch } = require('./helpers');

isolate({ SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_prueba', RESEND_API_KEY: 're_test', OWNER_EMAIL: 'dueno@test.cl' });

// Base de datos falsa: docs[collection][id] = data. confirm_order imita la función SQL.
const db = { products: {}, orders: {}, codes: {}, meta: {}, settings: {} };
let rpcCalls = 0;
const net = mockFetch((url, opts, body) => {
  if (url.includes('api.resend.com')) return { json: { id: 'mail' } };
  const u = new URL(url);
  const col = (u.searchParams.get('collection') || '').replace('eq.', '');
  const id = (u.searchParams.get('id') || '').replace('eq.', '');
  if (u.pathname.endsWith('/rpc/confirm_order')) {
    rpcCalls++;
    const o = db.orders[body.p_ref];
    if (!o) return { json: 'not_found' };
    if (o.status !== 'pending') return { json: 'already' };
    for (const l of o.items) db.products[l.id].stock[l.size] -= l.qty;
    Object.assign(o, { status: 'paid', paymentId: body.p_payment_id });
    return { json: 'committed' };
  }
  if ((opts.method || 'GET') === 'POST') { for (const r of body) db[r.collection][r.id] = r.data; return { status: 201, json: null }; }
  if (opts.method === 'DELETE') { delete db[col][id]; return { status: 204, json: null }; }
  const rows = Object.entries(db[col] || {}).filter(([k]) => !id || k === id).map(([k, data]) => ({ id: k, data }));
  return { json: rows };
});
after(() => net.restore());

const store = require('../lib/store');
const shop = require('../lib/shop');

test('usa Supabase cuando hay URL y clave', () => {
  assert.equal(store.useSupabase(), true);
  assert.equal(store.mode(), 'supabase');
  assert.equal(store.persistent(), true);
});

test('con clave nueva (sb_secret_) la envía solo como apikey, sin Bearer', async () => {
  await store.put('codes', 'X1', { code: 'X1' });
  const c = net.calls.find((x) => x.url.includes('/rest/v1/docs'));
  assert.equal(c.headers.apikey, 'sb_secret_prueba');
  assert.equal(c.headers.Authorization, undefined);
});

test('con clave antigua (JWT service_role) también envía Bearer', async () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiJ9.prueba.firma';
  const before = net.calls.length;
  await store.get('codes', 'X1');
  assert.equal(net.calls[before].headers.Authorization, 'Bearer eyJhbGciOiJIUzI1NiJ9.prueba.firma');
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_prueba';
});

test('lee, escribe y borra documentos', async () => {
  await store.put('products', 'p1', { id: 'p1', stock: { M: 5 } });
  assert.deepEqual((await store.get('products', 'p1')).stock, { M: 5 });
  assert.equal((await store.list('products')).length, 1);
  await store.del('products', 'p1');
  assert.equal(await store.get('products', 'p1'), null);
});

test('confirma pagos con la función atómica y manda el correo una sola vez', async () => {
  db.products['yoyo-dojo'] = { id: 'yoyo-dojo', stock: { L: 5 } };
  db.orders['YOYO-SB1'] = { ref: 'YOYO-SB1', status: 'pending', total: 15990, items: [{ id: 'yoyo-dojo', size: 'L', qty: 1, price: 15990, name: 'Polera' }],
    customer: { name: 'Ana', email: 'ana@test.cl', phone: '1' }, address: {}, shippingMethod: 'standard', shippingCost: 0, discount: 0 };
  const mails = () => net.calls.filter((c) => c.url.includes('api.resend.com')).length;
  const m0 = mails();
  assert.equal(await shop.confirmApproved('YOYO-SB1', 'PAY1'), 'committed');
  assert.equal(await shop.confirmApproved('YOYO-SB1', 'PAY1'), 'already');
  assert.equal(rpcCalls, 2);
  assert.equal(db.products['yoyo-dojo'].stock.L, 4);
  assert.equal(mails() - m0, 2); // cliente + aviso al dueño, solo la primera vez
  await assert.rejects(shop.confirmApproved('NO-EXISTE', 'X'), /no encontrado/);
});
