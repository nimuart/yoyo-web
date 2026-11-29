// Despachos con Blue Express.
// HOY (sin API): número de seguimiento con link, datos listos para copiar y exportación CSV de despachos.
// MAÑANA (con API): Blue Express no publica su API; la documentación y las credenciales se piden a Blue Express
// (área de integraciones pyme). Cuando las tengas, se completa createShipment()/track() con sus endpoints reales.
//
// Variables de entorno:
//   BLUEX_TRACKING_URL  Link público de seguimiento con {code}, p. ej. https://.../seguimiento?codigo={code}
//   BLUEX_API_URL, BLUEX_API_KEY  Se usarán cuando exista la documentación oficial de la API.

const CARRIER = 'Blue Express';

const apiConfigured = () => !!(process.env.BLUEX_API_URL && process.env.BLUEX_API_KEY);

// Link de seguimiento, solo si está configurado y el código es razonable.
function trackingUrl(code) {
  const tpl = process.env.BLUEX_TRACKING_URL || '';
  const c = String(code || '').trim();
  if (!tpl.includes('{code}') || !/^[A-Za-z0-9-]{4,40}$/.test(c)) return '';
  return tpl.replace('{code}', encodeURIComponent(c));
}

const units = (o) => (o.items || []).map((l) => `${l.qty}x ${l.name} (${l.size})`).join('; ');

// Texto listo para pegar en el portal de Blue Express.
function shipmentText(o) {
  const a = o.address || {}, c = o.customer || {};
  return [
    `Pedido: ${o.ref}`,
    `Destinatario: ${c.name}`,
    `Teléfono: ${c.phone}`,
    `Email: ${c.email}`,
    `Dirección: ${a.street}${a.extra ? ', ' + a.extra : ''}`,
    `Comuna: ${a.comuna}`,
    `Región: ${a.region}`,
    a.notes ? `Indicaciones: ${a.notes}` : '',
    `Contenido: ${units(o)}`,
  ].filter(Boolean).join('\n');
}

// CSV (separado por ";" para abrir directo en Excel en español) con los pedidos por despachar.
function toCsv(orders) {
  const cell = (v) => {
    let s = String(v == null ? '' : v).replace(/\r?\n/g, ' ');
    if (/^[=+\-@]/.test(s)) s = "'" + s; // evita fórmulas al abrir en Excel
    return /[";]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['Pedido', 'Fecha pago', 'Nombre', 'Teléfono', 'Email', 'Dirección', 'Depto', 'Comuna', 'Región', 'Indicaciones', 'Contenido', 'Unidades', 'Envío', 'Seguimiento'];
  const rows = orders.map((o) => {
    const a = o.address || {}, c = o.customer || {};
    return [o.ref, (o.paidAt || '').slice(0, 10), c.name, c.phone, c.email, a.street, a.extra, a.comuna, a.region, a.notes,
      units(o), (o.items || []).reduce((n, l) => n + l.qty, 0), o.shippingMethod, o.tracking || ''];
  });
  return '﻿' + [head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n'); // BOM para tildes en Excel
}

// Pendiente de la documentación oficial de Blue Express.
async function createShipment() {
  throw new Error(apiConfigured()
    ? 'La emisión automática con Blue Express aún no está implementada: falta su documentación oficial de la API.'
    : 'Blue Express no está configurado (BLUEX_API_URL, BLUEX_API_KEY).');
}

module.exports = { CARRIER, apiConfigured, trackingUrl, shipmentText, toCsv, createShipment };
