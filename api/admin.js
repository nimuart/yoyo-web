// Panel de administración (un solo endpoint).
// Acceso principal: código por correo -> sesión firmada (header Authorization: Bearer <sesión>). Ver lib/auth.js.
// Acceso de emergencia: header x-admin-token = ADMIN_TOKEN (se puede apagar con ADMIN_TOKEN_LOGIN=off).
// Sin ADMIN_SECRET/ADMIN_TOKEN configurado, el acceso se DENIEGA (fail-closed).
const crypto = require('crypto');
const store = require('../lib/store');
const shop = require('../lib/shop');
const email = require('../lib/email');
const auth = require('../lib/auth');
const settings = require('../lib/settings');
const manual = require('../lib/manual');
const finance = require('../lib/finance');
const { STATUSES } = require('../lib/config');

function tokenOk(req) {
  if (String(process.env.ADMIN_TOKEN_LOGIN || '').toLowerCase() === 'off') return false;
  const want = process.env.ADMIN_TOKEN;
  const got = String(req.headers['x-admin-token'] || '');
  if (!want || want.length < 12 || !got) return false;
  const a = Buffer.from(want), b = Buffer.from(got);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Devuelve quién entra ("correo" o "clave de emergencia"), o null.
async function authorized(req) {
  const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (bearer) { const who = await auth.checkSession(bearer); if (who) return who; }
  return tokenOk(req) ? 'clave de emergencia' : null;
}

// Paso 1 y 2 del acceso por correo (públicos, con límite de intentos).
async function loginByEmail(req, res, action) {
  const b = req.body || {};
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!auth.configured()) return res.status(503).json({ error: 'El panel está bloqueado: falta ADMIN_SECRET o ADMIN_TOKEN en las variables de entorno.' });
  if (action === 'request-code') {
    const to = String(b.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return res.status(400).json({ error: 'Email inválido' });
    if (!email.enabled()) return res.status(503).json({ error: 'Los correos no están configurados (RESEND_API_KEY). Usa la clave de emergencia.' });
    const code = auth.newCode();
    const challenge = auth.makeChallenge(to, code);
    // Misma respuesta exista o no el correo, para no revelar quién es administrador.
    if (await auth.isAllowed(to)) {
      try {
        await email.send({ to, subject: `Tu código para entrar al panel YOYO: ${code}`,
          html: `<div style="font-family:Arial,sans-serif;color:#111"><p>Tu código para entrar al panel de YOYO es:</p><p style="font-size:34px;font-weight:800;letter-spacing:8px;margin:8px 0">${code}</p><p style="color:#707072;font-size:13px">Vence en 10 minutos. Si no fuiste tú, ignora este correo: nadie puede entrar sin el código.</p></div>` });
      } catch (e) { console.error('admin request-code', e.message); return res.status(502).json({ error: 'No se pudo enviar el correo' }); }
    }
    return res.status(200).json({ ok: true, challenge });
  }
  // verify-code
  const who = auth.checkChallenge(b.challenge, String(b.code || '').trim());
  if (!who || !(await auth.isAllowed(who))) return null; // el llamador lo cuenta como intento fallido
  return res.status(200).json({ ok: true, email: who, ...auth.makeSession(who) });
}

const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const int = (v, d = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : d; };
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);

const rl = require('../lib/ratelimit');
const mpLib = require('../lib/mp');
const FAIL_MAX = 8, FAIL_WINDOW = 15 * 60 * 1000;

module.exports = async (req, res) => {
  const failKey = 'admin-fail:' + rl.ip(req);
  // Bloqueo temporal tras demasiados intentos fallidos desde la misma IP.
  if (rl.over(failKey, FAIL_MAX, FAIL_WINDOW)) {
    res.setHeader('Retry-After', Math.ceil(FAIL_WINDOW / 1000));
    return res.status(429).json({ error: 'Demasiados intentos fallidos. Espera 15 minutos.' });
  }
  const action = (req.query || {}).action;
  if (action === 'request-code') {
    if (!rl.hit('admin-code:' + rl.ip(req), 5, FAIL_WINDOW)) return res.status(429).json({ error: 'Demasiadas solicitudes de código. Espera 15 minutos.' });
    return loginByEmail(req, res, action);
  }
  if (action === 'verify-code') {
    const done = await loginByEmail(req, res, action);
    if (done !== null) return done;
    rl.hit(failKey, FAIL_MAX, FAIL_WINDOW);
    return res.status(401).json({ error: 'Código incorrecto o vencido' });
  }
  const who = await authorized(req);
  // Los dueños (ADMIN_EMAILS en Vercel) o la clave de emergencia pueden cambiar accesos y el modo de pagos.
  const isOwner = who === 'clave de emergencia' || auth.isOwner(who);
  if (!who) {
    rl.hit(failKey, FAIL_MAX, FAIL_WINDOW);
    const configured = auth.configured();
    return res.status(401).json({ error: configured ? 'No autorizado' : 'El panel está bloqueado: falta ADMIN_SECRET o ADMIN_TOKEN en las variables de entorno.', configured });
  }
  const b = req.body || {};
  try {
    await shop.ensureSeed();
    switch (action) {
      case 'login': {
        const mode = await mpLib.currentMode();
        const acct = await mpLib.accountInfo(mode);
        const s = await settings.get();
        return res.status(200).json({
          ok: true, who, isOwner, email: email.enabled(), persistent: store.persistent(), storage: store.mode(), payments: mpLib.hasToken(),
          mode, modes: mpLib.modes(), modeChangedAt: s.updatedAt || null,
          // Aviso si el token "real" es en realidad de una cuenta de prueba, o al revés.
          mpTest: acct.test === true, mpMismatch: acct.test != null && (mode === 'live') === acct.test,
          webhookSecret: mpLib.webhookSecrets().length > 0, adminTokenWeak: !process.env.ADMIN_SECRET && String(process.env.ADMIN_TOKEN || '').length < 20,
          collectionImage: s.collectionImage || '', costs: s.costs || null, owners: auth.ownerEmails(), extraAdmins: s.adminEmails || [], maxExtra: auth.MAX_EXTRA,
        });
      }
      case 'mode-set': {
        if (!isOwner) return res.status(403).json({ error: 'Solo los dueños pueden cambiar el modo de pagos' });
        const m = String(b.mode || '');
        if (!mpLib.MODES.includes(m)) return res.status(400).json({ error: 'Modo inválido' });
        if (!mpLib.hasToken(m)) return res.status(400).json({ error: m === 'live' ? 'Falta MP_ACCESS_TOKEN_LIVE en Vercel' : 'Falta MP_ACCESS_TOKEN_TEST (o MP_ACCESS_TOKEN) en Vercel' });
        await settings.update({ mode: m }, who);
        return res.status(200).json({ ok: true, mode: m });
      }
      case 'collection-image-save': {
        // Imagen/logo de la colección activa (portada). Vacío = se muestra el texto "Yo!Yo!Dojo Foundation Tee".
        const u = String(b.url || '').trim();
        if (u && (!/^(https:\/\/|\/img\/)/.test(u) || u.length > 500)) return res.status(400).json({ error: 'La imagen debe empezar con https:// o /img/' });
        await settings.update({ collectionImage: u }, who);
        return res.status(200).json({ ok: true, collectionImage: u });
      }
      case 'costs-save': {
        // Datos de la calculadora de costos (solo dueños: son números internos del negocio).
        if (!isOwner) return res.status(403).json({ error: 'Solo los dueños pueden guardar los costos' });
        const KEYS = ['units', 'garments', 'dtf', 'other', 'feePct', 'ivaPct', 'shipCharged', 'shipReal', 'price', 'targetPct', 'freeShip', 'ivaMode'];
        const c = {};
        for (const k of KEYS) {
          if (b[k] === undefined && (k === 'freeShip' || k === 'ivaMode')) continue; // interruptores opcionales
          const n = Number(b[k]);
          if (!Number.isFinite(n) || n < 0 || n > 1e9) return res.status(400).json({ error: `Valor inválido en ${k}` });
          c[k] = n;
        }
        await settings.update({ costs: c }, who);
        return res.status(200).json({ ok: true, costs: c });
      }
      case 'admins-save': {
        if (!isOwner) return res.status(403).json({ error: 'Solo los dueños pueden cambiar los accesos' });
        const owners = auth.ownerEmails();
        const list = [...new Set((Array.isArray(b.emails) ? b.emails : []).map((e) => String(e).trim().toLowerCase()).filter(Boolean))];
        const bad = list.find((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 120);
        if (bad) return res.status(400).json({ error: `Correo inválido: ${bad}` });
        const extra = list.filter((e) => !owners.includes(e));
        if (extra.length > auth.MAX_EXTRA) return res.status(400).json({ error: `Máximo ${auth.MAX_EXTRA} correos extra` });
        await settings.update({ adminEmails: extra }, who);
        return res.status(200).json({ ok: true, extraAdmins: extra });
      }
      case 'manual-sale':
      case 'manual-update':
      case 'manual-cancel': {
        // Solo dueños: permite sacar stock a cualquier precio, incluso $0.
        if (!isOwner) return res.status(403).json({ error: 'Solo los dueños pueden registrar ventas manuales' });
        try { return res.status(200).json({ order: action === 'manual-sale' ? await manual.create(b, who) : action === 'manual-update' ? await manual.update(b) : await manual.cancel(b.ref) }); }
        catch (e) { if (e.status) return res.status(e.status).json({ error: e.message }); throw e; }
      }
      case 'shipping-csv': {
        // Pedidos pagados o en preparación que van por courier (no retiro), listos para Blue Express.
        const list = (await store.list('orders'))
          .filter((o) => (o.status === 'paid' || o.status === 'preparing') && o.shippingMethod !== 'pickup')
          .sort((a, c) => String(a.paidAt || a.createdAt).localeCompare(String(c.paidAt || c.createdAt)));
        return res.status(200).json({ count: list.length, csv: require('../lib/bluexpress').toCsv(list) });
      }
      case 'order-shipment-text': {
        const o = await store.get('orders', String(b.ref));
        if (!o) return res.status(404).json({ error: 'Pedido no encontrado' });
        return res.status(200).json({ text: require('../lib/bluexpress').shipmentText(o) });
      }
      case 'order-verify': {
        if (!mpLib.hasToken()) return res.status(400).json({ error: 'Falta MP_ACCESS_TOKEN' });
        try { return res.status(200).json(await shop.reconcile(String(b.ref), mpLib)); } catch (e) { return res.status(e.status || 502).json({ error: e.status ? e.message : 'No se pudo consultar a Mercado Pago' }); }
      }
      case 'test-email': {
        if (!email.enabled()) return res.status(400).json({ error: 'Falta RESEND_API_KEY en el .env' });
        if (!process.env.OWNER_EMAIL) return res.status(400).json({ error: 'Falta OWNER_EMAIL en el .env' });
        try { await email.test(); return res.status(200).json({ ok: true, to: process.env.OWNER_EMAIL }); } catch (e) { return res.status(502).json({ error: e.message }); }
      }

      case 'stats': {
        // Con pagos reales configurados, las ventas de prueba no suman en los totales.
        const all = await store.list('orders');
        const orders = mpLib.hasToken('live') ? all.filter((o) => o.mode !== 'test') : all;
        const paid = orders.filter((o) => shop.isPaid(o)); // los reembolsados / en disputa no suman a las ventas
        const products = await shop.getProducts({ all: true });
        const low = [];
        products.forEach((p) => Object.entries(p.stock || {}).forEach(([s, n]) => { if (n <= 3) low.push({ product: p.name, size: s, stock: n }); }));
        const today = new Date().toISOString().slice(0, 10);
        return res.status(200).json({
          stock: products.filter((p) => p.active !== false).map((p) => ({ name: p.name, sizes: p.stock || {} })),
          money: finance.sheet(paid, (await settings.get()).costs),
          revenue: paid.reduce((s, o) => s + o.total, 0), orders: paid.length,
          pending: orders.filter((o) => o.status === 'pending').length,
          toShip: orders.filter((o) => o.status === 'paid' || o.status === 'preparing').length,
          today: paid.filter((o) => (o.paidAt || '').startsWith(today)).reduce((s, o) => s + o.total, 0), low,
        });
      }

      case 'orders': {
        const list = (await store.list('orders')).sort((a, c) => String(c.createdAt).localeCompare(String(a.createdAt)));
        return res.status(200).json({ orders: list });
      }
      case 'order-ship-cost': {
        // Lo que costó de verdad el envío de Blue Express de este pedido (vacío = volver al estimado).
        const o = await store.get('orders', String(b.ref));
        if (!o) return res.status(404).json({ error: 'Pedido no encontrado' });
        if (b.cost === '' || b.cost == null) delete o.shipCostReal;
        else {
          const n = Number(b.cost);
          if (!Number.isInteger(n) || n < 0 || n > 1e6) return res.status(400).json({ error: 'Costo de envío inválido' });
          o.shipCostReal = n;
        }
        await store.put('orders', o.ref, o);
        return res.status(200).json({ order: o });
      }
      case 'order-archive': {
        // Solo esconde el pedido de la lista: no cambia su estado, el stock ni las ventas.
        // Uno (ref) o varios (refs) a la vez.
        const refs = (Array.isArray(b.refs) ? b.refs : [b.ref]).slice(0, 500).map(String);
        const done = [];
        for (const ref of refs) {
          const o = await store.get('orders', ref);
          if (!o) continue;
          o.archived = b.archived === true;
          await store.put('orders', o.ref, o);
          done.push(o);
        }
        if (!done.length) return res.status(404).json({ error: 'Pedido no encontrado' });
        return res.status(200).json({ order: done[0], count: done.length });
      }
      case 'order-update': {
        const o = await store.get('orders', String(b.ref));
        if (!o) return res.status(404).json({ error: 'Pedido no encontrado' });
        let justShipped = false;
        if (b.status) {
          if (!STATUSES.includes(b.status)) return res.status(400).json({ error: 'Estado inválido' });
          if (b.status !== o.status) { justShipped = b.status === 'shipped'; o.status = b.status; o.history = [...(o.history || []), { status: b.status, at: new Date().toISOString() }]; }
        }
        if (typeof b.tracking === 'string') o.tracking = b.tracking.trim().slice(0, 120);
        await store.put('orders', o.ref, o);
        if (justShipped && o.customer.email) await email.orderShipped(o);
        return res.status(200).json({ order: o, emailed: justShipped && !!o.customer.email && email.enabled() });
      }

      case 'products': return res.status(200).json({ products: await shop.getProducts({ all: true }) });
      case 'product-save': {
        const p = b.product || {};
        const name = String(p.name || '').trim().slice(0, 80);
        if (!name) return res.status(400).json({ error: 'Falta el nombre' });
        const price = int(p.price);
        if (price < 1) return res.status(400).json({ error: 'Precio inválido' });
        const id = p.id ? String(p.id) : slug(name) + '-' + crypto.randomBytes(2).toString('hex');
        const prev = (await store.get('products', id)) || {};
        // Si otra pestaña o persona guardó este producto después de que abriste el formulario, no se pisa su cambio.
        if (p.id && prev.updatedAt && p.baseUpdatedAt !== prev.updatedAt) return res.status(409).json({ error: 'Este producto cambió desde que abriste el formulario (otra pestaña o persona). Recarga el panel y vuelve a editarlo.' });
        // La marca de tiempo tiene que avanzar siempre. Dos guardados dentro del mismo
        // milisegundo daban el mismo updatedAt, y entonces el aviso de arriba no saltaba:
        // el segundo formulario pisaba al primero en silencio.
        const ahora = new Date().toISOString();
        const marca = prev.updatedAt && ahora <= prev.updatedAt
          ? new Date(Date.parse(prev.updatedAt) + 1).toISOString()
          : ahora;
        const stock = {};
        for (const [s, n] of Object.entries(p.stock || {})) if (/^[A-Z0-9]{1,4}$/.test(s)) stock[s] = int(n);
        const images = (Array.isArray(p.images) ? p.images : []).map((u) => String(u).trim()).filter((u) => /^(https:\/\/|\/img\/)/.test(u)).slice(0, 8);
        const out = {
          ...prev, id, name, price, category: String(p.category || 'Clásica').slice(0, 30), color: hex(p.color, '#141414'), ink: hex(p.ink, '#ffffff'),
          art: ['moon', 'wave', 'peak', 'pine', 'sun'].includes(p.art) ? p.art : 'wave', tag: String(p.tag || '').slice(0, 20), freeShip: ['rm', 'all'].includes(p.freeShip) ? p.freeShip : '',
          description: String(p.description || '').slice(0, 600), details: (Array.isArray(p.details) ? p.details : []).map((d) => String(d).slice(0, 120)).filter(Boolean).slice(0, 10),
          image: images[0] || '', images, stock, active: p.active !== false, createdAt: prev.createdAt || ahora, updatedAt: marca,
        };
        await store.put('products', id, out);
        return res.status(200).json({ product: out });
      }
      case 'product-delete': await store.del('products', String(b.id)); return res.status(200).json({ ok: true });

      case 'codes': return res.status(200).json({ codes: await store.list('codes') });
      case 'code-save': {
        const code = String(b.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
        if (!code) return res.status(400).json({ error: 'Código inválido' });
        const prev = (await store.get('codes', code)) || {};
        const type = b.type === 'fixed' ? 'fixed' : 'percent';
        const value = int(b.value);
        if (!value || (type === 'percent' && value > 100)) return res.status(400).json({ error: 'Valor inválido' });
        const out = { code, type, value, active: b.active !== false, minTotal: int(b.minTotal), maxUses: int(b.maxUses), uses: prev.uses || 0 };
        await store.put('codes', code, out);
        return res.status(200).json({ code: out });
      }
      case 'code-delete': await store.del('codes', String(b.code)); return res.status(200).json({ ok: true });

      default: return res.status(404).json({ error: 'Acción desconocida' });
    }
  } catch (e) {
    console.error('admin', e.message);
    return res.status(500).json({ error: 'Error interno' });
  }
};
