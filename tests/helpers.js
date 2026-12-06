// Utilidades de test: carpeta de datos temporal, entorno limpio, req/res falsos y fetch simulado.
const fs = require('fs');
const os = require('os');
const path = require('path');

// Entorno aislado: nunca usa tus claves reales ni tu carpeta /data.
function isolate(extra = {}) {
  for (const k of ['MP_ACCESS_TOKEN', 'MP_ACCESS_TOKEN_TEST', 'MP_ACCESS_TOKEN_LIVE', 'MP_WEBHOOK_SECRET', 'MP_WEBHOOK_SECRET_TEST', 'MP_WEBHOOK_SECRET_LIVE', 'RESEND_API_KEY', 'OWNER_EMAIL', 'ADMIN_EMAILS', 'ADMIN_TOKEN', 'ADMIN_SECRET',
    'ADMIN_TOKEN_LOGIN', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'PUBLIC_BASE_URL', 'VERCEL', 'VERCEL_ENV', 'NEWSLETTER_URL', 'DEMO_MODE', 'BLUEX_TRACKING_URL', 'BLUEX_API_URL', 'BLUEX_API_KEY']) delete process.env[k];
  process.env.STORE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'yoyo-test-'));
  Object.assign(process.env, extra);
}

function fakeReq({ method = 'GET', body = {}, query = {}, headers = {}, ip = '10.0.0.1' } = {}) {
  return { method, body, query, headers: { host: 'tienda.test', 'x-forwarded-proto': 'https', 'x-forwarded-for': ip, ...headers } };
}

function fakeRes() {
  return {
    statusCode: 200, headers: {}, body: undefined,
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = o; return this; },
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    end(b) { this.body = b; return this; },
  };
}

async function call(handler, reqOpts) {
  const res = fakeRes();
  await handler(fakeReq(reqOpts), res);
  return res;
}

// Reemplaza fetch global; cada llamada queda registrada en calls.
function mockFetch(responder) {
  const calls = [];
  const original = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : undefined;
    calls.push({ url: String(url), method: opts.method || 'GET', headers: opts.headers || {}, body });
    const { status = 200, json = {} } = (await responder(String(url), opts, body)) || {};
    return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(json), json: async () => json };
  };
  return { calls, restore: () => { global.fetch = original; } };
}

module.exports = { isolate, fakeReq, fakeRes, call, mockFetch };
