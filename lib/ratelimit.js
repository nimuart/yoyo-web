// Límite de intentos en memoria (por instancia). Frena fuerza bruta y abuso básico.
// Nota: en Vercel cada instancia lleva su propia cuenta, así que es una barrera "de mejor esfuerzo".
const buckets = new Map();

function ip(req) {
  const fwd = String((req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim();
  return fwd || (req.socket && req.socket.remoteAddress) || 'desconocida';
}

function bucket(key, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset < now) { b = { n: 0, reset: now + windowMs }; buckets.set(key, b); }
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  return b;
}

// Cuenta un intento. Devuelve false si ya superó el máximo.
const hit = (key, max, windowMs) => { const b = bucket(key, windowMs); b.n++; return b.n <= max; };
// Consulta sin contar.
const over = (key, max, windowMs) => bucket(key, windowMs).n >= max;

// Atajo para endpoints: responde 429 y devuelve true si se pasó del límite.
function limited(req, res, name, max, windowMs) {
  if (hit(`${name}:${ip(req)}`, max, windowMs)) return false;
  res.setHeader('Retry-After', Math.ceil(windowMs / 1000));
  res.status(429).json({ error: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' });
  return true;
}

module.exports = { ip, hit, over, limited };
