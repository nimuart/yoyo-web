// Confirmación al volver del checkout: el servidor consulta el estado REAL a MercadoPago.
const mp = require('../lib/mp');
const shop = require('../lib/shop');
const store = require('../lib/store');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (require('../lib/ratelimit').limited(req, res, 'confirm', 40, 10 * 60 * 1000)) return;
  const { payment_id, ref, demo } = req.body || {};
  try {
    let order = ref ? await store.get('orders', String(ref)) : null;
    // Si la base de datos no tiene el pedido (p. ej. almacenamiento temporal), se reconstruye desde el pago real de MercadoPago.
    if (!order && ref && payment_id && mp.hasToken()) order = await shop.rebuildFromPayment(String(ref), await mp.getPayment(payment_id));
    if (!order) return res.status(404).json({ error: 'No encontramos tu pedido. Si ya pagaste, escríbenos con tu número de pedido.' });

    if (demo && mp.demoAllowed()) {
      await shop.confirmApproved(order.ref, 'demo');
      return res.status(200).json({ status: 'approved', demo: true, order: shop.publicOrder(await store.get('orders', order.ref)) });
    }
    if (order.status !== 'pending') return res.status(200).json({ status: shop.isPaid(order) ? 'approved' : order.status, order: shop.publicOrder(order) });
    if (!payment_id) return res.status(200).json({ status: 'pending', order: shop.publicOrder(order) });

    // Solo se busca el pago en la cuenta del modo del pedido (real o prueba).
    const p = await mp.getPayment(payment_id, order.mode);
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
