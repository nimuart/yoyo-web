// Confirmación de pagos: idempotencia, verificación de monto/referencia, reembolsos y contracargos.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { isolate } = require('./helpers');

isolate();
const shop = require('../lib/shop');
const store = require('../lib/store');
const ID = 'yoyo-dojo';
let n = 0;

before(() => shop.ensureSeed());

async function newOrder(qty = 1, size = 'L') {
  const q = await shop.quote({ items: [{ id: ID, size, qty }], shipping: 'standard' });
  const ref = `YOYO-T${++n}`;
  const o = { ref, status: 'pending', items: q.lines, subtotal: q.subtotal, discount: 0, code: null, shippingMethod: 'standard', shippingCost: 0,
    total: q.total, customer: { name: 'Ana Test', email: 'ana@test.cl', phone: '912345678' }, address: {}, createdAt: new Date().toISOString(), history: [] };
  await store.put('orders', ref, o);
  return o;
}
const pay = (ref, status, amount, id = 'P1') => ({ id, external_reference: ref, status, transaction_amount: amount });
const stock = async (size) => (await store.get('products', ID)).stock[size];

test('un pago aprobado confirma el pedido y descuenta stock una sola vez', async () => {
  const before = await stock('L');
  const o = await newOrder(2);
  assert.equal(await shop.applyPayment(o, pay(o.ref, 'approved', o.total)), 'confirmed');
  assert.equal((await store.get('orders', o.ref)).status, 'paid');
  assert.equal(await stock('L'), before - 2);
  // El webhook y la página de gracias pueden llegar los dos: no debe descontar dos veces.
  assert.equal(await shop.applyPayment(await store.get('orders', o.ref), pay(o.ref, 'approved', o.total)), 'already');
  assert.equal(await stock('L'), before - 2);
});

test('ignora pagos de otro pedido, con otro monto o no aprobados', async () => {
  const o = await newOrder();
  assert.equal(await shop.applyPayment(o, pay('OTRO', 'approved', o.total)), 'ignored');
  assert.equal(await shop.applyPayment(o, pay(o.ref, 'approved', 100)), 'ignored');
  assert.equal(await shop.applyPayment(o, pay(o.ref, 'pending', o.total)), 'ignored');
  assert.equal(await shop.applyPayment(o, pay(o.ref, 'rejected', o.total)), 'ignored');
  assert.equal((await store.get('orders', o.ref)).status, 'pending');
});

test('reembolso del mismo pago marca el pedido como reembolsado; uno ajeno no', async () => {
  const o = await newOrder();
  await shop.applyPayment(o, pay(o.ref, 'approved', o.total, 'PX'));
  const paid = await store.get('orders', o.ref);
  assert.equal(await shop.applyPayment(paid, pay(o.ref, 'refunded', o.total, 'OTRO-PAGO')), 'ignored');
  assert.equal(await shop.applyPayment(paid, pay(o.ref, 'refunded', o.total, 'PX')), 'reversed');
  const after = await store.get('orders', o.ref);
  assert.equal(after.status, 'refunded');
  assert.equal(after.previousStatus, 'paid');
  assert.equal(shop.isPaid(after), false);
});

test('contracargo o mediación marcan el pedido en disputa', async () => {
  const o = await newOrder();
  await shop.applyPayment(o, pay(o.ref, 'approved', o.total, 'PC'));
  assert.equal(await shop.applyPayment(await store.get('orders', o.ref), pay(o.ref, 'charged_back', o.total, 'PC')), 'reversed');
  assert.equal((await store.get('orders', o.ref)).status, 'chargeback');
});

test('reconcile consulta MercadoPago y corrige un pedido que quedó pendiente', async () => {
  const o = await newOrder();
  const fakeMp = { searchPayments: async () => ({ results: [pay(o.ref, 'rejected', o.total, 'R1'), pay(o.ref, 'approved', o.total, 'A1'), pay('AJENO', 'approved', 1)] }) };
  const r = await shop.reconcile(o.ref, fakeMp);
  assert.equal(r.order.status, 'paid');
  assert.equal(r.order.paymentId, 'A1');
  assert.equal(r.payments.length, 2); // el pago ajeno no se muestra
});

test('reconstruye un pedido desde la metadata de un pago aprobado y válido', async () => {
  const o = await newOrder(1, 'XXL'); // los tests anteriores ya agotaron la talla L (5 unidades)
  const meta = { order: JSON.stringify(shop.snapshot(o)) };
  const ref = 'YOYO-REBUILD';
  assert.equal(await shop.rebuildFromPayment(ref, { external_reference: ref, status: 'approved', transaction_amount: 1, metadata: meta }), null);
  assert.equal(await shop.rebuildFromPayment(ref, { external_reference: 'OTRO', status: 'approved', transaction_amount: o.total, metadata: meta }), null);
  const rebuilt = await shop.rebuildFromPayment(ref, { external_reference: ref, status: 'approved', transaction_amount: o.total, metadata: meta });
  assert.equal(rebuilt.total, o.total);
  assert.equal(rebuilt.items[0].size, 'XXL');
});

test('los pedidos reembolsados no cuentan como pagados', () => {
  assert.equal(shop.isPaid({ status: 'shipped' }), true);
  assert.equal(shop.isPaid({ status: 'pending' }), false);
  assert.equal(shop.isPaid({ status: 'chargeback' }), false);
});
