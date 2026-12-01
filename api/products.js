const shop = require('../lib/shop');
const mp = require('../lib/mp');
const { SHIPPING, REGION_RATES } = require('../lib/config');
const settings = require('../lib/settings');

module.exports = async (req, res) => {
  try {
    const products = await shop.getProducts();
    res.setHeader('Cache-Control', 'no-store');
    // testMode: la tienda está cobrando con la cuenta de PRUEBA (se muestra un aviso arriba).
    return res.status(200).json({ products, shipping: SHIPPING, regionRates: REGION_RATES, currency: 'CLP', demo: mp.demoAllowed(), testMode: (await mp.currentMode()) === 'test', collectionImage: (await settings.get()).collectionImage || '' });
  } catch (e) {
    console.error('products', e.message);
    return res.status(500).json({ error: 'No se pudo cargar el catálogo' });
  }
};
