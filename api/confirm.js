// Confirmación al volver del checkout: el servidor consulta el estado REAL a MercadoPago.
const mp = require('../lib/mp');
const shop = require('../lib/shop');
const store = require('../lib/store');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { payment_id, ref, demo } = req.body || {};
  try {
    const order = ref ? await store.get('orders', String(ref)) : null;
    if (!order) return res.status(404).json({ error: 'Pedido no encontrado' });

    if (demo && !mp.hasToken()) {
      await shop.confirmApproved(order.ref, 'demo');
      return res.status(200).json({ status: 'approved', demo: true, order: shop.publicOrder(await store.get('orders', order.ref)) });
    }
    if (order.status !== 'pending') return res.status(200).json({ status: 'approved', order: shop.publicOrder(order) });
    if (!payment_id) return res.status(200).json({ status: 'pending', order: shop.publicOrder(order) });

    const p = await mp.getPayment(payment_id);
    if (p.external_reference !== order.ref) return res.status(400).json({ error: 'El pago no corresponde a este pedido' });
    if (p.status === 'approved') {
      if (Math.round(p.transaction_amount) !== order.total) return res.status(400).json({ error: 'El monto pagado no coincide' });
      await shop.confirmApproved(order.ref, p.id);
    }
    return res.status(200).json({ status: p.status, order: shop.publicOrder(await store.get('orders', order.ref)) });
  } catch (e) {
    console.error('confirm', e.provider || e.message);
    return res.status(e.status || 502).json({ error: e.status ? e.message : 'No se pudo verificar el pago' });
  }
};
