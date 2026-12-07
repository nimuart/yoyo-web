const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sheet } = require('../lib/finance');

const order = (extra) => ({ ref: 'X', total: 30000, shippingCost: 0, shippingMethod: 'standard', address: { region: 'Metropolitana de Santiago' }, customer: { name: 'A' }, items: [{ qty: 1 }], ...extra });

test('reparto: venta online en RM deja 28.933 tras Mercado Pago y se descuentan 3.100 de Blue Express', () => {
  const f = sheet([order()]);
  assert.deepEqual([f.fee, f.ship, f.net], [1067, 3100, 25833]);
  assert.equal(f.pending, 161771 - 25833);
  assert.deepEqual(f.rm, { orders: 1, units: 1 });
});

test('reparto: el costo real anotado de Blue Express reemplaza al estimado', () => {
  const f = sheet([order({ shipCostReal: 2600 }), order({ shipCostReal: 0 }), order()]);
  assert.deepEqual(f.rows.map((r) => r.ship), [2600, 0, 3100]);
  assert.equal(f.shipEstimated, 1);
});

test('reparto: región, entrega en mano y regalo', () => {
  const f = sheet([
    order({ total: 35990, shippingCost: 5990, address: { region: 'Biobío' } }),
    order({ manual: true, shippingMethod: 'pickup', total: 20000 }),
    order({ manual: true, shippingMethod: 'pickup', total: 0 }),
  ]);
  assert.deepEqual([f.sold, f.gifts, f.region.orders, f.hand.orders], [2, 1, 1, 2]);
  assert.equal(f.ship, 5990);
  assert.equal(f.fee, Math.round(35990 * 0.035581));
});
