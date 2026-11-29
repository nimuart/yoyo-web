// Seguimiento de pedido: requiere número de pedido Y el email con que se compró.
const shop = require('../lib/shop');
const store = require('../lib/store');
const rl = require('../lib/ratelimit');

const NOT_FOUND = 'No encontramos un pedido con esos datos';

module.exports = async (req, res) => {
  if (req.method && req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (rl.limited(req, res, 'order-lookup', 15, 10 * 60 * 1000)) return; // frena adivinar números de pedido
  const ref = String((req.query || {}).ref || '').trim().toUpperCase().slice(0, 40);
  const email = String((req.query || {}).email || '').trim().toLowerCase().slice(0, 120);
  try {
    const o = ref && email ? await store.get('orders', ref) : null;
    // Un pedido sin datos de cliente (reconstruido sin metadata) nunca se entrega.
    const owner = o && o.customer ? String(o.customer.email || '').trim().toLowerCase() : '';
    if (!owner || owner !== email) return res.status(404).json({ error: NOT_FOUND });
    return res.status(200).json({ order: shop.publicOrder(o, { withAddress: true }) });
  } catch (e) {
    console.error('order', e.message); // el detalle queda en el log, al cliente solo una frase genérica
    return res.status(502).json({ error: 'No se pudo buscar tu pedido ahora. Intenta de nuevo en un momento.' });
  }
};
