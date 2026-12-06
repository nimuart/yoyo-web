// Suma a quien compra a la lista de correos de Chuchú Bermudas (fidelización: enterarse primero
// de drops y conciertos). Pasa por un punto de entrada de esa web (/api/suscribir), que guarda el
// contacto en su base y desde ahí entra a Brevo con la bienvenida: acá no hace falta ninguna clave.
//
// Reglas:
// - Nunca lanza ni frena una venta: si la web no responde, la compra sigue igual (queda en el log).
// - Solo corre en producción (VERCEL_ENV=production) o si NEWSLETTER_URL está definida.
//   NEWSLETTER_URL=off lo apaga del todo. Así las pruebas y las versiones de prueba no suscriben a nadie.
// - No suscribe pedidos en modo prueba de Mercado Pago ni a quienes administran la tienda.
// - Se manda solo el primer nombre (la bienvenida saluda "Hey <nombre>") y el email: nada más.
const auth = require('./auth');

const DEFAULT_URL = 'https://chuchubermudas.com/api/suscribir';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function destino() {
  const v = String(process.env.NEWSLETTER_URL || '').trim();
  if (v.toLowerCase() === 'off') return '';
  if (v) return v;
  return process.env.VERCEL_ENV === 'production' ? DEFAULT_URL : '';
}

function primerNombre(nombre) {
  const w = String(nombre || '').trim().split(/\s+/)[0] || '';
  return w ? (w.charAt(0).toLocaleUpperCase('es') + w.slice(1).toLocaleLowerCase('es')).slice(0, 60) : '';
}

// Devuelve 'ok', 'omitido' o 'error' (para las pruebas y el log; quien llama no necesita mirarlo).
async function suscribir(order, { fetchImpl = globalThis.fetch, timeoutMs = 4000 } = {}) {
  try {
    const url = destino();
    if (!url || !order || order.mode === 'test') return 'omitido';
    const c = order.customer || {};
    const email = String(c.email || '').trim().toLowerCase();
    if (email.length > 254 || !EMAIL_RE.test(email)) return 'omitido';
    if (await auth.isAllowed(email)) return 'omitido';
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: primerNombre(c.name), email }),
        signal: ctrl.signal,
      });
      if (!r.ok) { console.error('[newsletter] la web respondió', r.status, 'para el pedido', order.ref); return 'error'; }
      return 'ok';
    } finally { clearTimeout(timer); }
  } catch (e) {
    console.error('[newsletter] no se pudo suscribir el pedido', order && order.ref, '-', e.name === 'AbortError' ? 'tiempo agotado' : e.message);
    return 'error';
  }
}

module.exports = { suscribir, primerNombre, destino, DEFAULT_URL };
