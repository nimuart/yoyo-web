const shop = require('../lib/shop');
const store = require('../lib/store');
const mp = require('../lib/mp');

const clean = (v, max = 120) => String(v == null ? '' : v).trim().slice(0, max);

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (require('../lib/ratelimit').limited(req, res, 'checkout', 12, 10 * 60 * 1000)) return; // evita que alguien llene la tienda de pedidos falsos
  const b = req.body || {};
  try {
    const c = b.customer || {};
    const customer = { name: clean(c.name), email: clean(c.email).toLowerCase(), phone: clean(c.phone, 30), rut: clean(c.rut, 15) };
    if (customer.name.length < 2) throw shop.err(400, 'Ingresa tu nombre');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) throw shop.err(400, 'Email inválido');
    if (customer.phone.replace(/\D/g, '').length < 8) throw shop.err(400, 'Teléfono inválido');

    const method = clean(b.shipping, 20) || 'standard';
    const a = b.address || {};
    const address = { region: clean(a.region), comuna: clean(a.comuna), street: clean(a.street, 160), extra: clean(a.extra, 80), notes: clean(a.notes, 300) };
    if (method !== 'pickup' && (!address.region || !address.comuna || address.street.length < 4)) throw shop.err(400, 'Completa la dirección de envío');

    const q = await shop.quote({ items: b.items, code: b.code, shipping: method });
    const ref = shop.newRef();
    const now = new Date().toISOString();
    const order = {
      ref, status: 'pending', items: q.lines, subtotal: q.subtotal, discount: q.discount, code: q.code,
      shippingMethod: q.shippingMethod, shippingCost: q.shippingCost, total: q.total, customer, address,
      createdAt: now, history: [{ status: 'pending', at: now }],
    };
    await store.put('orders', ref, order);

    const base = mp.baseUrl(req);
    if (!mp.hasToken()) {
      // Modo demo: solo en local. En Vercel se avisa claro en vez de simular un pago.
      if (mp.demoAllowed()) return res.status(200).json({ demo: true, ref, redirect_url: `${base}/success.html?demo=1&ref=${ref}` });
      console.error('create-checkout: falta MP_ACCESS_TOKEN en las variables de entorno');
      return res.status(503).json({ error: 'Los pagos aún no están configurados (falta MP_ACCESS_TOKEN en Vercel).' });
    }

    const [first, ...rest] = customer.name.split(' ');
    const units = q.lines.reduce((n, l) => n + l.qty, 0);
    // Descuento/envío ya incluidos en `total`: un solo ítem garantiza que MercadoPago cobre exactamente ese monto.
    const items = [{ id: ref, title: `Pedido ${ref} · ${units} ${units === 1 ? 'producto' : 'productos'} YOYO`, quantity: 1, unit_price: q.total, currency_id: 'CLP' }];
    const https = base.startsWith('https://');
    const pref = {
      items, external_reference: ref, metadata: { order: JSON.stringify(shop.snapshot(order)) },
      payer: { name: first, surname: rest.join(' '), email: customer.email },
      back_urls: { success: `${base}/success.html`, failure: `${base}/failure.html?ref=${ref}`, pending: `${base}/success.html` },
      statement_descriptor: 'YOYO',
      ...(https && { auto_return: 'approved', notification_url: `${base}/api/webhook` }),
    };
    const out = await mp.createPreference(pref, ref);
    return res.status(200).json({ ref, redirect_url: out.init_point || out.sandbox_init_point });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('create-checkout', e.provider || e.message);
    return res.status(502).json({ error: 'No se pudo iniciar el pago. Intenta de nuevo.' });
  }
};
