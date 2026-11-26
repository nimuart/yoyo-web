const shop = require('../lib/shop');
const mp = require('../lib/mp');
const { SHIPPING } = require('../lib/config');

module.exports = async (req, res) => {
  try {
    const products = await shop.getProducts();
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ products, shipping: SHIPPING, currency: 'CLP', demo: mp.demoAllowed() });
  } catch (e) {
    console.error('products', e.message);
    return res.status(500).json({ error: 'No se pudo cargar el catálogo' });
  }
};
