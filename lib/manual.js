// Ventas hechas por fuera de la tienda (invitados, en mano, transferencia, regalos).
// No pasan por Mercado Pago: quedan como un pedido más, marcado "manual", con lo que realmente se pagó.
const store = require('./store');
const shop = require('./shop');
const email = require('./email');
const newsletter = require('./newsletter');

const METHODS = ['efectivo', 'transferencia', 'regalo', 'otro'];
const clean = (v, max = 120) => String(v == null ? '' : v).trim().slice(0, max);

async function moveStock(items, sign) {
  for (const l of items) {
    const p = await store.get('products', l.id);
    if (p && p.stock) { p.stock[l.size] = Math.max(0, (p.stock[l.size] || 0) + sign * l.qty); await store.put('products', p.id, p); }
  }
}

async function create(b, who) {
  const name = clean(b.name);
  if (name.length < 2) throw shop.err(400, 'Escribe para quién es');
  const mail = clean(b.email).toLowerCase();
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw shop.err(400, 'Email inválido');
  if (b.sendEmail && !mail) throw shop.err(400, 'Para enviar el correo hace falta el email');
  const qty = Number(b.qty);
  if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw shop.err(400, 'Cantidad inválida');
  const amount = b.amount === '' || b.amount == null ? NaN : Number(b.amount);
  if (!Number.isInteger(amount) || amount < 0 || amount > 1e8) throw shop.err(400, 'Escribe cuánto pagó (0 si es regalo)');
  if (!METHODS.includes(b.payMethod)) throw shop.err(400, 'Elige cómo pagó');
  const ship = b.delivery === 'ship';
  const address = ship ? { region: clean(b.region), comuna: clean(b.comuna), street: clean(b.street, 160), extra: '', notes: '' } : {};
  if (ship && (!address.region || !address.comuna || address.street.length < 4)) throw shop.err(400, 'Completa la dirección de envío');

  const p = await store.get('products', String(b.productId));
  if (!p) throw shop.err(400, 'Producto no encontrado');
  const size = String(b.size);
  if (!(size in (p.stock || {}))) throw shop.err(400, 'Talla inválida');
  const deduct = b.deductStock !== false;
  if (deduct && (p.stock[size] || 0) < qty) throw shop.err(409, `Solo quedan ${p.stock[size] || 0} unidades talla ${size}. Si ya habías bajado el stock a mano, desmarca "Descontar del stock".`);

  const now = new Date().toISOString();
  const ref = shop.newRef();
  const order = {
    ref, manual: true, status: 'pending', payMethod: b.payMethod, note: clean(b.note, 300), createdBy: who,
    items: [{ id: p.id, name: p.name, size, qty, price: Math.round(amount / qty), image: p.image || '' }],
    subtotal: amount, discount: 0, code: null, shippingCost: 0, total: amount, shippingMethod: ship ? 'standard' : 'pickup',
    customer: { name, email: mail, phone: clean(b.phone, 30), rut: '' }, address, createdAt: now, history: [{ status: 'pending', at: now }],
  };
  await store.put('orders', ref, order);
  // Con Supabase el descuento de stock usa la misma función atómica que las ventas online.
  if (deduct) {
    if (store.useSupabase()) await store.rpc('confirm_order', { p_ref: ref, p_payment_id: 'manual' });
    else await moveStock(order.items, -1);
  }
  const saved = (await store.get('orders', ref)) || order;
  const status = ship ? 'paid' : 'delivered';
  delete saved.paymentId;
  Object.assign(saved, { status, paidAt: now, stockDeducted: deduct, history: [...order.history.slice(0, 1), { status, at: now }] });
  await store.put('orders', ref, saved);
  if (b.sendEmail) await email.orderPaid(saved);
  await newsletter.suscribir(saved); // si dejaron un email real, entra a la lista de Chuchú Bermudas
  return saved;
}

// Corrige o completa después lo que pagó (p. ej. quedó en $0 y pagó más tarde). No toca el stock.
async function update(b) {
  const o = await store.get('orders', String(b.ref));
  if (!o || !o.manual) throw shop.err(404, 'Venta manual no encontrada');
  if (o.status === 'cancelled') throw shop.err(409, 'Esta venta está anulada');
  const amount = b.amount === '' || b.amount == null ? NaN : Number(b.amount);
  if (!Number.isInteger(amount) || amount < 0 || amount > 1e8) throw shop.err(400, 'Monto inválido');
  if (!METHODS.includes(b.payMethod)) throw shop.err(400, 'Elige cómo pagó');
  Object.assign(o, { total: amount, subtotal: amount, payMethod: b.payMethod });
  o.items = o.items.map((l) => ({ ...l, price: Math.round(amount / l.qty) }));
  await store.put('orders', o.ref, o);
  return o;
}

// Anula una venta manual equivocada y devuelve el stock (una sola vez).
async function cancel(ref) {
  const o = await store.get('orders', String(ref));
  if (!o || !o.manual) throw shop.err(404, 'Venta manual no encontrada');
  if (o.status === 'cancelled' && !o.stockDeducted) throw shop.err(409, 'Esta venta ya estaba anulada');
  const restore = !!o.stockDeducted;
  o.stockDeducted = false;
  o.status = 'cancelled';
  o.history = [...(o.history || []), { status: 'cancelled', at: new Date().toISOString() }];
  await store.put('orders', o.ref, o);
  if (restore) await moveStock(o.items, 1);
  return o;
}

module.exports = { create, update, cancel, METHODS };
