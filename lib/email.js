// Emails transaccionales con Resend. Si no hay RESEND_API_KEY, no envía nada (la tienda sigue funcionando).
// Variables: RESEND_API_KEY, RESEND_FROM ("YOYO <pedidos@tudominio.cl>"), OWNER_EMAIL (recibe avisos de venta), PUBLIC_BASE_URL.
const { SHIPPING } = require('./config');

const enabled = () => !!process.env.RESEND_API_KEY;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clp = (n) => '$' + Math.round(n || 0).toLocaleString('es-CL');
const from = () => process.env.RESEND_FROM || 'YOYO <onboarding@resend.dev>';

async function send({ to, subject, html, replyTo }) {
  if (!enabled() || !to) return { skipped: true };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: from(), to: Array.isArray(to) ? to : [to], subject, html, ...(replyTo && { reply_to: replyTo }) }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error('Resend ' + res.status + ': ' + (await res.text()).slice(0, 200));
  return { sent: true };
}

// Por seguridad el enlace solo se arma con PUBLIC_BASE_URL (nunca con el host de la petición).
const trackUrl = (o) => (process.env.PUBLIC_BASE_URL ? `${process.env.PUBLIC_BASE_URL.replace(/\/$/, '')}/pedido.html?ref=${encodeURIComponent(o.ref)}` : '');

function layout(title, intro, body) {
  return `<!doctype html><html><body style="margin:0;background:#f5f5f5;font-family:Helvetica,Arial,sans-serif;color:#111">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
  <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff">
    <tr><td style="padding:24px 32px;border-bottom:1px solid #e5e5e5"><span style="font-size:26px;font-weight:900;letter-spacing:-1.5px">YOYO</span></td></tr>
    <tr><td style="padding:32px"><h1 style="margin:0 0 12px;font-size:26px;line-height:1.15;letter-spacing:-.5px">${title}</h1>
      <p style="margin:0 0 24px;color:#3b3b3d;font-size:15px;line-height:1.5">${intro}</p>${body}</td></tr>
    <tr><td style="padding:20px 32px;background:#111;color:#a8a8aa;font-size:12px">© 2026 YOYO · Hecho en Chile</td></tr>
  </table></td></tr></table></body></html>`;
}

function itemsTable(o) {
  const rows = o.items.map((l) => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee;font-size:14px">${l.qty} × ${esc(l.name)}<br><span style="color:#707072;font-size:13px">Talla ${esc(l.size)}</span></td><td align="right" style="padding:8px 0;border-bottom:1px solid #eee;font-size:14px">${clp(l.price * l.qty)}</td></tr>`).join('');
  const line = (a, b, bold) => `<tr><td style="padding:4px 0;font-size:${bold ? 16 : 14}px;${bold ? 'font-weight:700' : ''}">${a}</td><td align="right" style="padding:4px 0;font-size:${bold ? 16 : 14}px;${bold ? 'font-weight:700' : ''}">${b}</td></tr>`;
  return `<table width="100%" cellpadding="0" cellspacing="0">${rows}
    ${o.discount ? line('Descuento' + (o.code ? ' (' + esc(o.code) + ')' : ''), '−' + clp(o.discount)) : ''}
    ${line('Envío', o.shippingCost ? clp(o.shippingCost) : 'Gratis')}${line('Total pagado', clp(o.total), true)}</table>`;
}

function addressBlock(o) {
  const a = o.address || {};
  const m = SHIPPING.find((s) => s.id === o.shippingMethod);
  if (o.shippingMethod === 'pickup' && o.manual) return '';
  if (o.shippingMethod === 'pickup') return `<p style="font-size:14px;margin:20px 0 0"><b>Retiro en tienda.</b> Te avisaremos cuando esté listo.</p>`;
  return `<p style="font-size:14px;margin:20px 0 0;line-height:1.5"><b>Envío a</b><br>${esc(a.street)}${a.extra ? ', ' + esc(a.extra) : ''}<br>${esc(a.comuna)}, ${esc(a.region)}<br><span style="color:#707072">${m ? esc(m.name) + ' · ' + esc(m.desc) : ''}</span></p>`;
}

const button = (url, label) => url ? `<p style="margin:24px 0 0"><a href="${esc(url)}" style="background:#111;color:#fff;text-decoration:none;padding:14px 28px;border-radius:30px;font-weight:600;font-size:15px;display:inline-block">${label}</a></p>` : '';

function renderCustomerPaid(o) {
  return layout('¡Gracias por tu compra!', `Hola ${esc(o.customer.name.split(' ')[0])}, recibimos tu pago. Tu pedido <b>${esc(o.ref)}</b> ya está en preparación.`,
    itemsTable(o) + addressBlock(o) + button(trackUrl(o), 'Seguir mi pedido') + (trackUrl(o) ? '' : '<p style="font-size:13px;color:#707072;margin-top:20px">Puedes seguir tu pedido en nuestra tienda con tu número de pedido y este email.</p>'));
}
function renderOwnerPaid(o) {
  const c = o.customer;
  return layout('Nueva venta 🎉', `Pedido <b>${esc(o.ref)}</b> por <b>${clp(o.total)}</b>.`,
    `<p style="font-size:14px;line-height:1.6;margin:0 0 20px"><b>${esc(c.name)}</b><br>${esc(c.email)} · ${esc(c.phone)}${c.rut ? '<br>RUT ' + esc(c.rut) : ''}</p>` + itemsTable(o) + addressBlock(o) +
    (o.address && o.address.notes ? `<p style="font-size:13px;color:#707072">Notas: ${esc(o.address.notes)}</p>` : ''));
}
function renderShipped(o) {
  return layout('¡Tu pedido va en camino!', `Hola ${esc(o.customer.name.split(' ')[0])}, despachamos tu pedido <b>${esc(o.ref)}</b>.`,
    (o.tracking ? `<p style="background:#f5f5f5;padding:16px;font-size:15px;margin:0 0 20px"><b>Blue Express · N° de seguimiento:</b> ${esc(o.tracking)}${
      require('./bluexpress').trackingUrl(o.tracking) ? `<br><a href="${esc(require('./bluexpress').trackingUrl(o.tracking))}" style="color:#111">Seguir el envío en Blue Express</a>` : ''}</p>` : '')
    + addressBlock(o) + button(trackUrl(o), 'Ver estado del pedido'));
}

const owner = () => process.env.OWNER_EMAIL;
const safe = (p) => p.catch((e) => { console.error('[email]', e.message); return { error: true }; });

module.exports = {
  enabled, send, renderCustomerPaid, renderOwnerPaid, renderShipped,
  orderPaid: (o) => Promise.all([
    safe(send({ to: o.customer.email, subject: `${o.mode === 'test' ? '[PRUEBA] ' : ''}Recibimos tu pedido ${o.ref}`, html: renderCustomerPaid(o), replyTo: owner() })),
    owner() ? safe(send({ to: owner(), subject: `${o.mode === 'test' ? '[PRUEBA · no despachar] ' : ''}Nueva venta ${o.ref} · ${clp(o.total)}`, html: renderOwnerPaid(o) })) : null,
  ]),
  orderShipped: (o) => safe(send({ to: o.customer.email, subject: `Tu pedido ${o.ref} va en camino`, html: renderShipped(o), replyTo: owner() })),
  // Aviso al dueño cuando un pago ya aprobado se revierte (reembolso o contracargo).
  orderReversed: (o, kind) => owner() ? safe(send({
    to: owner(), subject: `⚠️ ${kind === 'refunded' ? 'Reembolso' : 'Contracargo / disputa'} en el pedido ${o.ref}`,
    html: layout(kind === 'refunded' ? 'Pago reembolsado' : 'Pago en disputa o contracargo',
      `El pedido <b>${esc(o.ref)}</b> (${clp(o.total)}) cambió de estado en Mercado Pago. <b>No lo despaches</b> si aún no salió, y revisa el caso en tu panel de Mercado Pago.`,
      `<p style="font-size:14px;margin:0">${esc(o.customer.name)} · ${esc(o.customer.email)}<br>Estado anterior del pedido: ${esc(o.previousStatus || '')}</p>`),
  })) : null,
  test: () => send({ to: owner(), subject: 'Email de prueba · YOYO', html: layout('Todo listo ✅', 'Los emails de YOYO están funcionando.', '') }),
};
