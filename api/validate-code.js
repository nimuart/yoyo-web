const shop = require('../lib/shop');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const q = await shop.quote({ items: (req.body || {}).items, code: (req.body || {}).code, shipping: 'pickup' });
    return res.status(200).json({ valid: !!q.code, code: q.code, discount: q.discount });
  } catch (e) {
    return res.status(e.status || 500).json({ valid: false, error: e.message });
  }
};
