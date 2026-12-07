// Reparto estimado de cada venta cobrada: comisión de Mercado Pago, Blue Express y lo que queda.
// Los parámetros salen de la pestaña Costos del panel; si no hay nada guardado se usan estos.
const DEFAULTS = { garments: 131800, dtf: 29971, other: 0, feePct: 2.99, ivaPct: 19, shipReal: 3100 };

const isRM = (region) => /^metropolitana/i.test(String(region || '').trim());

function sheet(paidOrders, saved) {
  const c = { ...DEFAULTS, ...(saved || {}) };
  const feeRate = (c.feePct / 100) * (1 + c.ivaPct / 100);
  const rows = paidOrders.map((o) => {
    const dest = o.shippingMethod === 'pickup' ? 'mano' : isRM((o.address || {}).region) ? 'rm' : 'region';
    const fee = o.manual ? 0 : Math.round(o.total * feeRate); // las ventas manuales no pasan por Mercado Pago
    // Si se anotó lo que costó de verdad el envío de este pedido, se usa eso.
    // Si no: RM = costo real configurado; región = lo que se le cobró al cliente por el envío.
    const real = Number.isInteger(o.shipCostReal) && o.shipCostReal >= 0;
    const ship = real ? o.shipCostReal : dest === 'mano' ? 0 : dest === 'region' && o.shippingCost > 0 ? o.shippingCost : c.shipReal;
    return { ref: o.ref, name: (o.customer || {}).name || '', manual: !!o.manual, dest, units: (o.items || []).reduce((n, l) => n + l.qty, 0), paid: o.total, fee, ship, shipReal: real, net: o.total - fee - ship, at: o.paidAt || o.createdAt };
  }).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  const where = (d) => { const l = rows.filter((r) => r.dest === d); return { orders: l.length, units: l.reduce((n, r) => n + r.units, 0) }; };
  const investment = c.garments + c.dtf + c.other, net = sum('net');
  return {
    rows, paid: sum('paid'), fee: sum('fee'), ship: sum('ship'), net, investment,
    pending: Math.max(0, investment - net), profit: Math.max(0, net - investment),
    gifts: rows.filter((r) => r.paid === 0).length, sold: rows.filter((r) => r.paid > 0).length,
    shipEstimated: rows.filter((r) => !r.shipReal && r.dest !== 'mano').length, rm: where('rm'), region: where('region'), hand: where('mano'),
    feeRate: Math.round(feeRate * 10000) / 100, shipReal: c.shipReal,
  };
}

module.exports = { sheet, DEFAULTS };
