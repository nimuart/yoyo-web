// Ajustes de la tienda que se cambian desde el panel (sin redesplegar):
//  - mode: 'test' | 'live'  -> qué credenciales de Mercado Pago se usan.
//  - adminEmails: correos extra que pueden entrar al panel (además de ADMIN_EMAILS).
// Se guardan en la base (colección settings, id "shop"). Caché corta para no consultar en cada request.
const store = require('./store');

const ID = 'shop';
const TTL = 5000;
let cache = null, at = 0;

async function get() {
  if (cache && Date.now() - at < TTL) return cache;
  cache = (await store.get('settings', ID)) || {};
  at = Date.now();
  return cache;
}

async function update(patch, by) {
  const cur = (await store.get('settings', ID)) || {};
  const out = { ...cur, ...patch, updatedAt: new Date().toISOString(), ...(by && { updatedBy: by }) };
  await store.put('settings', ID, out);
  cache = out; at = Date.now();
  return out;
}

const reset = () => { cache = null; at = 0; };

module.exports = { get, update, reset };
