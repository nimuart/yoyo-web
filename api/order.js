// Seguimiento de pedido: requiere número de pedido Y el email con que se compró.
const shop = require('../lib/shop');
const store = require('../lib/store');

module.exports = async (req, res) => {
  if (require('../lib/ratelimit').limited(req, res, 'order-lookup', 15, 10 * 60 * 1000)) return; // frena adivinar números de pedido
  const ref = String((req.query || {}).ref || '').trim().toUpperCase();
  const email = String((req.query || {}).email || '').trim().toLowerCase();
  const o = ref ? await store.get('orders', ref) : null;
  if (!o || !email || o.customer.email !== email) return res.status(404).json({ error: 'No encontramos un pedido con esos datos' });
  return res.status(200).json({ order: shop.publicOrder(o, { withAddress: true }) });
};
