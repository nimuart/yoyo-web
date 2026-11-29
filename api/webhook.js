// MercadoPago -> POST /api/webhook. Responde 200 rápido; verifica firma y consulta el pago real.
const mp = require('../lib/mp');
const shop = require('../lib/shop');
const store = require('../lib/store');

module.exports = async (req, res) => {
  const q = req.query || {};
  const body = req.body || {};
  // Según la documentación de MercadoPago, la firma se calcula con el data.id de la URL (query).
  const dataId = q['data.id'] || (body.data && body.data.id) || q.id;
  if (!dataId) return res.status(200).json({ ok: true });
  if (!mp.verifyWebhook(req, dataId)) return res.status(401).json({ error: 'Firma inválida' });
  try {
    if ((body.type || q.type || q.topic) === 'payment' && mp.hasToken()) {
      const p = await mp.getPayment(dataId);
      let order = p.external_reference ? await store.get('orders', p.external_reference) : null;
      if (!order && p.external_reference) order = await shop.rebuildFromPayment(p.external_reference, p);
      // Misma lógica idempotente que /api/confirm: confirma pagos aprobados y detecta reembolsos/contracargos.
      const result = order ? await shop.applyPayment(order, p) : 'sin-pedido';
      console.log(`[webhook] pedido ${p.external_reference}: pago ${p.status} -> ${result}`);
    }
  } catch (e) { console.error('webhook', e.message); }
  return res.status(200).json({ ok: true });
};
