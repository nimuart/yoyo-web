const shop = require('../lib/shop');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (require('../lib/ratelimit').limited(req, res, 'code', 30, 10 * 60 * 1000)) return; // frena adivinar códigos de descuento
  try {
    const q = await shop.quote({ items: (req.body || {}).items, code: (req.body || {}).code, shipping: 'standard' });
    return res.status(200).json({ valid: !!q.code, code: q.code, discount: q.discount });
  } catch (e) {
    return res.status(e.status || 500).json({ valid: false, error: e.message });
  }
};
