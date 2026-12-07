const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { isolate, call } = require('./helpers');

isolate({ ADMIN_SECRET: 'secreto-de-prueba-muy-largo-123', ADMIN_TOKEN: 'clave-de-prueba-123456', ADMIN_EMAILS: 'dueno@test.cl' });
const admin = require('../api/admin');
const shop = require('../lib/shop');
const store = require('../lib/store');
const auth = require('../lib/auth');
before(() => shop.ensureSeed());

const owner = { 'x-admin-token': 'clave-de-prueba-123456' };
const run = (action, body, headers = owner) => call(admin, { method: 'POST', query: { action }, headers, body });
const sale = { name: 'Invitado', productId: 'yoyo-dojo', size: 'M', qty: 2, amount: 20000, payMethod: 'transferencia', delivery: 'hand' };
const stock = async () => (await store.get('products', 'yoyo-dojo')).stock.M;

test('venta manual: queda registrada, descuenta stock, suma en ventas y al anular lo devuelve una sola vez', async () => {
  const antes = await stock();
  const r = await run('manual-sale', sale);
  assert.equal(r.statusCode, 200);
  const o = r.body.order;
  assert.deepEqual([o.manual, o.status, o.total, o.customer.name], [true, 'delivered', 20000, 'Invitado']);
  assert.equal(await stock(), antes - 2);
  assert.equal((await run('stats', {})).body.revenue, 20000);
  assert.equal((await run('manual-cancel', { ref: o.ref })).statusCode, 200);
  assert.equal(await stock(), antes);
  assert.equal((await run('manual-cancel', { ref: o.ref })).statusCode, 409);
  assert.equal(await stock(), antes);
  assert.equal((await run('stats', {})).body.revenue, 0);
});

test('venta manual: regalo de $0 sin descontar stock; valida monto y stock', async () => {
  const antes = await stock();
  const r = await run('manual-sale', { ...sale, amount: 0, payMethod: 'regalo', deductStock: false });
  assert.equal(r.body.order.total, 0);
  assert.equal(await stock(), antes);
  assert.equal((await run('manual-sale', { ...sale, amount: '' })).statusCode, 400);
  assert.equal((await run('manual-sale', { ...sale, qty: 19 })).statusCode, 409);
  assert.equal((await run('manual-sale', { ...sale, delivery: 'ship' })).statusCode, 400);
});

test('venta manual: se puede completar el pago después sin tocar el stock', async () => {
  const o = (await run('manual-sale', { ...sale, qty: 1, amount: 0, payMethod: 'regalo' })).body.order;
  const antes = await stock();
  const r = await run('manual-update', { ref: o.ref, amount: '25000', payMethod: 'efectivo' });
  assert.deepEqual([r.body.order.total, r.body.order.payMethod, r.body.order.items[0].price], [25000, 'efectivo', 25000]);
  assert.equal(await stock(), antes);
  assert.equal((await run('manual-update', { ref: o.ref, amount: -1, payMethod: 'efectivo' })).statusCode, 400);
});

test('archivar un pedido no cambia ventas ni estado y se puede deshacer', async () => {
  const o = (await run('manual-sale', { ...sale, qty: 1, amount: 5000 })).body.order;
  const ventas = (await run('stats', {})).body.revenue;
  let r = await run('order-archive', { ref: o.ref, archived: true });
  assert.deepEqual([r.body.order.archived, r.body.order.status], [true, 'delivered']);
  assert.equal((await run('stats', {})).body.revenue, ventas);
  r = await run('order-archive', { ref: o.ref, archived: false });
  assert.equal(r.body.order.archived, false);
  const o2 = (await run('manual-sale', { ...sale, qty: 1, amount: 0, deductStock: false })).body.order;
  assert.equal((await run('order-archive', { refs: [o.ref, o2.ref, 'YOYO-NOEXISTE'], archived: true })).body.count, 2);
});

test('se anota el costo real del envío de un pedido y se puede borrar', async () => {
  const o = (await run('manual-sale', { ...sale, qty: 1, deductStock: false })).body.order;
  assert.equal((await run('order-ship-cost', { ref: o.ref, cost: '2750' })).body.order.shipCostReal, 2750);
  assert.equal((await run('order-ship-cost', { ref: o.ref, cost: '-5' })).statusCode, 400);
  assert.equal((await run('order-ship-cost', { ref: o.ref, cost: '' })).body.order.shipCostReal, undefined);
});

test('venta manual: un administrador que no es dueño no puede registrarla', async () => {
  await require('../lib/settings').update({ adminEmails: ['extra@test.cl'] }, 'test');
  const headers = { authorization: 'Bearer ' + auth.makeSession('extra@test.cl').token };
  const r = await run('manual-sale', sale, headers);
  assert.equal(r.statusCode, 403);
});
