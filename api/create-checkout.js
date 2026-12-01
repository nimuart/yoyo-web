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

    const q = await shop.quote({ items: b.items, code: b.code, shipping: method, region: address.region });
    const ref = shop.newRef();
    const now = new Date().toISOString();
    const mode = await mp.currentMode(); // 'test' | 'live' (se elige en el panel) o null = sin pagos configurados
    const order = {
      ref, status: 'pending', ...(mode && { mode }), items: q.lines, subtotal: q.subtotal, discount: q.discount, code: q.code,
      shippingMethod: q.shippingMethod, shippingCost: q.shippingCost, total: q.total, customer, address,
      createdAt: now, history: [{ status: 'pending', at: now }],
    };
    await store.put('orders', ref, order);

    const base = mp.baseUrl(req);
    if (!mode) {
      // Modo demo: solo en local. En Vercel se avisa claro en vez de simular un pago.
      if (mp.demoAllowed()) return res.status(200).json({ demo: true, ref, redirect_url: `${base}/success.html?demo=1&ref=${ref}` });
      console.error('create-checkout: falta MP_ACCESS_TOKEN en las variables de entorno');
      return res.status(503).json({ error: 'Los pagos aún no están configurados (falta MP_ACCESS_TOKEN en Vercel).' });
    }

    const [first, ...rest] = customer.name.split(' ');
    const units = q.lines.reduce((n, l) => n + l.qty, 0);
    const pic = (img) => (img ? (img.startsWith('http') ? img : base + img) : undefined);
    // Detalle de ítems (MercadoPago lo usa para aprobar más pagos). La suma SIEMPRE es exactamente q.total.
    let items;
    if (!q.discount) {
      items = q.lines.map((l) => ({
        id: `${l.id}-${l.size}`, title: `${l.name} · Talla ${l.size}`, description: `Polera ${String(l.category || '').toLowerCase()} talla ${l.size}`,
        category_id: 'fashion', quantity: l.qty, unit_price: l.price, currency_id: 'CLP', picture_url: pic(l.image),
      }));
      if (q.shippingCost) items.push({ id: 'envio', title: 'Envío', description: 'Despacho del pedido', category_id: 'services', quantity: 1, unit_price: q.shippingCost, currency_id: 'CLP' });
    } else {
      // Con descuento, un solo ítem garantiza el monto exacto (MercadoPago no acepta precios negativos).
      items = [{
        id: ref, title: `Pedido ${ref} · ${units} ${units === 1 ? 'producto' : 'productos'} YOYO`, category_id: 'fashion', currency_id: 'CLP',
        description: q.lines.map((l) => `${l.qty}× ${l.name} (${l.size})`).join(', ').slice(0, 250) + ` · descuento ${q.code}`,
        quantity: 1, unit_price: q.total, picture_url: pic(q.lines[0].image),
      }];
    }
    const sum = items.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    if (sum !== q.total) throw new Error(`Suma de ítems (${sum}) distinta del total (${q.total})`);

    // Fechas en formato ISO con zona horaria, como pide MercadoPago.
    const iso = (ms) => new Date(Date.now() + ms).toISOString().replace('Z', '+00:00');
    const digits = (s) => String(s || '').replace(/\D/g, '');
    const https = base.startsWith('https://');
    const pref = {
      items, external_reference: ref, metadata: { order: JSON.stringify(shop.snapshot(order)) },
      payer: {
        name: first, surname: rest.join(' '), email: customer.email,
        phone: { number: digits(customer.phone).slice(-11) },
        ...(customer.rut && { identification: { type: 'RUT', number: customer.rut.replace(/[^0-9kK-]/g, '') } }),
        ...(address.street && { address: { street_name: address.street.slice(0, 100) } }),
      },
      // Siempre con ref: si Mercado Pago no devolviera external_reference, la página de gracias igual sabe qué pedido es.
      back_urls: { success: `${base}/success.html?ref=${ref}`, failure: `${base}/failure.html?ref=${ref}`, pending: `${base}/success.html?ref=${ref}` },
      statement_descriptor: 'YOYO',
      // El link de pago vence en 24 h y los pagos en efectivo deben hacerse en 3 días: evita pedidos colgando.
      expires: true, expiration_date_from: iso(-60 * 1000), expiration_date_to: iso(24 * 3600 * 1000),
      date_of_expiration: iso(3 * 24 * 3600 * 1000),
      ...(https && { auto_return: 'approved', notification_url: `${base}/api/webhook` }),
    };
    const out = await mp.createPreference(pref, ref, mode);
    return res.status(200).json({ ref, redirect_url: out.init_point || out.sandbox_init_point });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('create-checkout', e.provider || e.message);
    return res.status(502).json({ error: 'No se pudo iniciar el pago. Intenta de nuevo.' });
  }
};
