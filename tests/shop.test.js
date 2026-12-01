// Precios, stock, descuentos y envíos: el servidor siempre manda.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { isolate } = require('./helpers');

isolate();
const shop = require('../lib/shop');
const ID = 'yoyo-dojo';

before(() => shop.ensureSeed());

test('el stock inicial es 5 por talla en M, L, XL y XXL', async () => {
  const [p] = await shop.getProducts();
  assert.deepEqual(p.stock, { M: 5, L: 5, XL: 5, XXL: 5 });
  assert.equal(p.color, '#111111');
});

test('usa el precio del servidor aunque el navegador mande otro', async () => {
  const q = await shop.quote({ items: [{ id: ID, size: 'M', qty: 2, price: 1 }], shipping: 'standard' });
  assert.equal(q.lines[0].price, 15990);
  assert.equal(q.subtotal, 31980);
  assert.equal(q.total, 31980 + 3990);
});

test('junta líneas repetidas del mismo producto y talla', async () => {
  const q = await shop.quote({ items: [{ id: ID, size: 'L', qty: 1 }, { id: ID, size: 'L', qty: 2 }], shipping: 'standard' });
  assert.equal(q.lines.length, 1);
  assert.equal(q.lines[0].qty, 3);
});

test('rechaza talla sin stock definido (S), producto inexistente y carrito vacío', async () => {
  await assert.rejects(shop.quote({ items: [{ id: ID, size: 'S', qty: 1 }] }), /Talla inválida/);
  await assert.rejects(shop.quote({ items: [{ id: 'no-existe', size: 'M', qty: 1 }] }), /ya no está disponible/);
  await assert.rejects(shop.quote({ items: [] }), /vacío/);
});

test('no deja comprar más que el stock', async () => {
  await assert.rejects(shop.quote({ items: [{ id: ID, size: 'M', qty: 6 }] }), (e) => e.status === 409 && /Solo quedan 5/.test(e.message));
});

test('limita a 10 unidades por línea', async () => {
  await assert.rejects(shop.quote({ items: [{ id: ID, size: 'M', qty: 11 }] }), /máx\. 10/);
});

test('código YOYO10 descuenta 10% y no distingue mayúsculas', async () => {
  const q = await shop.quote({ items: [{ id: ID, size: 'XL', qty: 1 }], code: 'yoyo10', shipping: 'standard' });
  assert.equal(q.code, 'YOYO10');
  assert.equal(q.discount, 1599);
  assert.equal(q.total, 15990 - 1599 + 3990);
});

test('código inválido se rechaza', async () => {
  await assert.rejects(shop.quote({ items: [{ id: ID, size: 'XL', qty: 1 }], code: 'FALSO' }), /Código inválido/);
});

test('envío: siempre despacho, valor según región, sin retiro ni express', async () => {
  const q = (region, qty = 1, shipping = 'standard') => shop.quote({ items: [{ id: ID, size: 'M', qty }], shipping, region });
  assert.equal((await q()).shippingCost, 3990); // sin región: tarifa base
  assert.equal((await q('Metropolitana de Santiago')).shippingCost, 3990);
  assert.equal((await q('Biobío')).shippingCost, 5990);
  assert.equal((await q('Magallanes y de la Antártica Chilena')).shippingCost, 9990);
  assert.equal((await q('Biobío', 4)).shippingCost, 5990); // el envío no depende de la cantidad
  await assert.rejects(q('Biobío', 1, 'pickup'), /envío inválido/);
  await assert.rejects(q('Biobío', 1, 'express'), /envío inválido/);
});
