// Lógica de negocio: catálogo, cotización (precio autoritativo) y confirmación idempotente de pedidos.
const crypto = require('crypto');
const store = require('./store');
const { SHIPPING, STATUS_LABEL, PAID_STATUSES, regionRate } = require('./config');
const seed = require('./seed');
const email = require('./email');
const newsletter = require('./newsletter');

const err = (status, message) => { const e = new Error(message); e.status = status; return e; };

// Los datos de fábrica (producto y código iniciales) se cargan UNA sola vez en toda la vida de la base.
// Se anota en la colección "meta". Antes se recargaban cada vez que una colección quedaba vacía, así que al borrar
// o reemplazar un producto/código, el original reaparecía con su nombre antiguo.
let seeded = false;
async function ensureSeed() {
  if (seeded) return;
  const meta = (await store.get('meta', 'seed')) || {};
  const patch = {};
  if (!meta.products) {
    if (!(await store.list('products')).length) for (const p of seed.PRODUCTS) await store.put('products', p.id, p);
    patch.products = true;
  }
  if (!meta.codes) {
    if (!(await store.list('codes')).length) for (const c of seed.CODES) await store.put('codes', c.code, c);
    patch.codes = true;
  }
  if (Object.keys(patch).length) await store.put('meta', 'seed', { ...meta, ...patch, at: new Date().toISOString() });
  seeded = true;
}

async function getProducts({ all = false } = {}) {
  await ensureSeed();
  const list = (await store.list('products')).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  return all ? list : list.filter((p) => p.active);
}

// ¿Todos los productos del carrito traen el envío estándar incluido para esta región?
const isRM = (region) => /^metropolitana/i.test(String(region || '').trim());
function includedShipping(products, region) {
  return products.length > 0 && products.every((p) => p.freeShip === 'all' || (p.freeShip === 'rm' && isRM(region)));
}
function shippingCost(method, subtotalAfterDiscount, included = false, region = '') {
  const m = SHIPPING.find((s) => s.id === method);
  if (!m) throw err(400, 'Método de envío inválido');
  return included ? 0 : regionRate(region);
}

async function findCode(raw, subtotal) {
  const code = String(raw || '').trim().toUpperCase();
  if (!code) return null;
  const c = await store.get('codes', code);
  if (!c || !c.active) throw err(400, 'Código inválido');
  if (c.minTotal && subtotal < c.minTotal) throw err(400, `Compra mínima $${c.minTotal.toLocaleString('es-CL')} para este código`);
  if (c.maxUses && c.uses >= c.maxUses) throw err(400, 'Código agotado');
  const amount = c.type === 'percent' ? Math.round((subtotal * c.value) / 100) : Math.min(c.value, subtotal);
  return { code: c.code, amount };
}

// Precio y stock SIEMPRE se calculan aquí, nunca con lo que manda el navegador.
async function quote({ items, code, shipping, region }) {
  const products = await getProducts();
  const merged = new Map();
  for (const it of Array.isArray(items) ? items.slice(0, 40) : []) {
    const key = `${it.id}|${it.size}`;
    merged.set(key, { id: it.id, size: it.size, qty: (merged.get(key) || { qty: 0 }).qty + (parseInt(it.qty, 10) || 0) });
  }
  const lines = [];
  for (const it of merged.values()) {
    const p = products.find((x) => x.id === it.id);
    if (!p) throw err(400, 'Un producto del carrito ya no está disponible');
    if (!(it.size in (p.stock || {}))) throw err(400, 'Talla inválida');
    if (it.qty < 1 || it.qty > 10) throw err(400, 'Cantidad inválida (máx. 10 por producto)');
    const avail = p.stock[it.size] || 0;
    if (it.qty > avail) throw err(409, avail ? `Solo quedan ${avail} unidades de ${p.name} talla ${it.size}` : `${p.name} talla ${it.size} está agotada`);
    lines.push({ id: p.id, name: p.name, size: it.size, qty: it.qty, price: p.price, color: p.color, ink: p.ink, art: p.art, category: p.category, image: p.image || '' });
  }
  if (!lines.length) throw err(400, 'El carrito está vacío');
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const disc = await findCode(code, subtotal);
  const discount = disc ? disc.amount : 0;
  const inCart = lines.map((l) => products.find((p) => p.id === l.id));
  const shipCost = shippingCost(shipping || 'standard', subtotal - discount, includedShipping(inCart, region), region);
  return { lines, subtotal, discount, code: disc ? disc.code : null, shippingMethod: shipping || 'standard', shippingCost: shipCost, total: subtotal - discount + shipCost };
}

const newRef = () => 'YOYO-' + crypto.randomBytes(4).toString('hex').toUpperCase();

function publicOrder(o, { withAddress = false } = {}) {
  const out = {
    ref: o.ref, status: o.status, statusLabel: STATUS_LABEL[o.status], items: o.items, subtotal: o.subtotal, discount: o.discount,
    code: o.code, shippingMethod: o.shippingMethod, shippingCost: o.shippingCost, total: o.total, tracking: o.tracking || '',
    carrier: 'Blue Express', trackingUrl: require('./bluexpress').trackingUrl(o.tracking),
    createdAt: o.createdAt, history: o.history || [],
  };
  if (withAddress) { out.customer = o.customer; out.address = o.address; }
  return out;
}

const locks = new Set();
// Idempotente: solo la primera confirmación descuenta stock y marca el pedido como pagado.
async function confirmApproved(ref, paymentId) {
  // Con Supabase, la confirmación es una sola transacción en la base (función confirm_order):
  // funciona aunque lleguen el webhook y la página de gracias al mismo tiempo en servidores distintos.
  if (store.useSupabase()) {
    const r = await store.rpc('confirm_order', { p_ref: String(ref), p_payment_id: String(paymentId) });
    if (r === 'not_found') throw err(404, 'Pedido no encontrado');
    if (r === 'committed') {
      const pagado = await store.get('orders', ref);
      await email.orderPaid(pagado); // un solo correo, la primera vez
      await newsletter.suscribir(pagado); // a la lista de Chuchú Bermudas; nunca frena la venta
    }
    return r === 'committed' ? 'committed' : 'already';
  }
  if (locks.has(ref)) return 'already';
  locks.add(ref);
  try {
    const o = await store.get('orders', ref);
    if (!o) throw err(404, 'Pedido no encontrado');
    if (o.status !== 'pending') return 'already';
    for (const l of o.items) {
      const p = await store.get('products', l.id);
      if (p && p.stock) { p.stock[l.size] = Math.max(0, (p.stock[l.size] || 0) - l.qty); await store.put('products', p.id, p); }
    }
    if (o.code) { const c = await store.get('codes', o.code); if (c) { c.uses = (c.uses || 0) + 1; await store.put('codes', c.code, c); } }
    o.status = 'paid'; o.paymentId = String(paymentId); o.paidAt = new Date().toISOString();
    o.history = [...(o.history || []), { status: 'paid', at: o.paidAt }];
    await store.put('orders', ref, o);
    await email.orderPaid(o); // no lanza: los errores de email nunca bloquean la venta
    await newsletter.suscribir(o);
    return 'committed';
  } finally { locks.delete(ref); }
}

const isPaid = (o) => !!o && PAID_STATUSES.includes(o.status);

// Un pago ya cobrado que se revierte (reembolso o contracargo): se marca el pedido y se avisa al dueño.
async function markReversed(o, kind) {
  const prev = o.status;
  o.previousStatus = prev;
  o.status = kind;
  o.history = [...(o.history || []), { status: kind, at: new Date().toISOString() }];
  await store.put('orders', o.ref, o);
  await email.orderReversed(o, kind);
}

// Aplica un pago REAL de MercadoPago a su pedido. Siempre verifica referencia y monto.
// Devuelve: 'confirmed' | 'reversed' | 'already' | 'ignored'
async function applyPayment(order, p) {
  if (!order || !p || p.external_reference !== order.ref) return 'ignored';
  // Un pedido creado en modo real jamás se confirma con un pago de prueba (y viceversa).
  if (order.mode && p._mode && order.mode !== p._mode) return 'ignored';
  const amountOk = Math.round(p.transaction_amount) === order.total;
  if (p.status === 'approved' && amountOk) return (await confirmApproved(order.ref, p.id)) === 'committed' ? 'confirmed' : 'already';
  const reversal = p.status === 'refunded' ? 'refunded' : (p.status === 'charged_back' || p.status === 'in_mediation') ? 'chargeback' : null;
  // Solo si es el mismo pago con el que se cobró el pedido y este sigue vigente.
  if (reversal && isPaid(order) && String(order.paymentId) === String(p.id) && amountOk) { await markReversed(order, reversal); return 'reversed'; }
  return 'ignored';
}

// Revisa en MercadoPago TODOS los pagos de un pedido y corrige su estado. Útil si el webhook falló.
async function reconcile(ref, mp) {
  let order = await store.get('orders', ref);
  if (!order) throw err(404, 'Pedido no encontrado');
  const found = (await mp.searchPayments(ref, order.mode)).results || [];
  const mine = found.filter((p) => p.external_reference === ref);
  const rank = (p) => (p.status === 'approved' ? 0 : 1); // primero los aprobados
  const outcomes = [];
  for (const p of [...mine].sort((a, b) => rank(a) - rank(b))) {
    outcomes.push(await applyPayment(order, p));
    order = await store.get('orders', ref);
  }
  return {
    order,
    payments: mine.map((p) => ({ id: p.id, status: p.status, detail: p.status_detail, amount: p.transaction_amount, date: p.date_created })),
    outcomes,
  };
}

// Resumen compacto del pedido que viaja dentro del pago de MercadoPago (metadata).
const snapshot = (o) => ({ i: o.items.map((l) => [l.id, l.size, l.qty, l.price, l.name]), c: o.customer, a: o.address, m: o.shippingMethod, sc: o.shippingCost, d: o.discount, cd: o.code, st: o.subtotal, t: o.total });

// Reconstruye un pedido desde un pago APROBADO de MercadoPago (verifica referencia y monto).
async function rebuildFromPayment(ref, payment) {
  try {
    if (!payment || payment.external_reference !== ref || payment.status !== 'approved') return null;
    const raw = payment.metadata && payment.metadata.order;
    const s = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!s || Math.round(payment.transaction_amount) !== s.t) return null;
    const now = new Date().toISOString();
    const o = { ref, status: 'pending', ...(payment._mode && { mode: payment._mode }), items: s.i.map(([id, size, qty, price, name]) => ({ id, size, qty, price, name })), subtotal: s.st, discount: s.d, code: s.cd,
      shippingMethod: s.m, shippingCost: s.sc, total: s.t, customer: s.c, address: s.a, createdAt: now, history: [{ status: 'pending', at: now }] };
    await store.put('orders', ref, o);
    return o;
  } catch (e) { console.error('rebuildFromPayment', e.message); return null; }
}

module.exports = { isPaid, applyPayment, reconcile, markReversed, snapshot, rebuildFromPayment, err, ensureSeed, getProducts, quote, newRef, publicOrder, confirmApproved, shippingCost, includedShipping };
