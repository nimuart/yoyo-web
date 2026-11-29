// Acceso al panel por código de correo: firmas, vencimientos y correos autorizados.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isolate } = require('./helpers');

isolate({ ADMIN_SECRET: 'secreto-de-prueba-muy-largo-123', ADMIN_EMAILS: 'dueno@test.cl, socio@test.cl' });
const auth = require('../lib/auth');

test('solo los correos de ADMIN_EMAILS están autorizados', async () => {
  assert.equal(await auth.isAllowed('DUENO@test.cl'), true);
  assert.equal(await auth.isAllowed('socio@test.cl'), true);
  assert.equal(await auth.isAllowed('intruso@test.cl'), false);
});

test('el código correcto entrega el email; uno incorrecto no', () => {
  const ch = auth.makeChallenge('dueno@test.cl', '123456');
  assert.equal(auth.checkChallenge(ch, '123456'), 'dueno@test.cl');
  assert.equal(auth.checkChallenge(ch, '654321'), null);
  assert.equal(auth.checkChallenge(ch, 'abc'), null);
});

test('el código vence a los 10 minutos', () => {
  const t0 = Date.now();
  const ch = auth.makeChallenge('dueno@test.cl', '111111', t0);
  assert.equal(auth.checkChallenge(ch, '111111', t0 + 9 * 60e3), 'dueno@test.cl');
  assert.equal(auth.checkChallenge(ch, '111111', t0 + 11 * 60e3), null);
});

test('un desafío alterado (otro email) no sirve', () => {
  const ch = auth.makeChallenge('intruso@test.cl', '222222');
  const [p, sig] = ch.split('.');
  const payload = Buffer.from(p, 'base64url').toString().replace('intruso@test.cl', 'dueno@test.cl');
  assert.equal(auth.checkChallenge(Buffer.from(payload).toString('base64url') + '.' + sig, '222222'), null);
});

test('la sesión es válida 12 horas y no se puede falsificar', async () => {
  const t0 = Date.now();
  const { token } = auth.makeSession('dueno@test.cl', t0);
  assert.equal(await auth.checkSession(token, t0 + 60e3), 'dueno@test.cl');
  assert.equal(await auth.checkSession(token, t0 + 13 * 3600e3), null);
  assert.equal(await auth.checkSession(token.slice(0, -2) + 'xx', t0), null);
  assert.equal(await auth.checkSession('basura', t0), null);
});

test('si se quita un correo de la lista, su sesión deja de valer', async () => {
  const { token } = auth.makeSession('socio@test.cl');
  process.env.ADMIN_EMAILS = 'dueno@test.cl';
  assert.equal(await auth.checkSession(token), null);
  process.env.ADMIN_EMAILS = 'dueno@test.cl, socio@test.cl';
});

test('sin secreto configurado nadie entra (fail-closed)', async () => {
  const { token } = auth.makeSession('dueno@test.cl');
  const saved = process.env.ADMIN_SECRET;
  delete process.env.ADMIN_SECRET;
  assert.equal(auth.configured(), false);
  assert.equal(await auth.checkSession(token), null);
  process.env.ADMIN_SECRET = saved;
});

test('los correos agregados desde el panel también entran, pero no son dueños', async () => {
  const settings = require('../lib/settings');
  await settings.update({ adminEmails: ['amiga@test.cl'] });
  assert.equal(await auth.isAllowed('Amiga@test.cl'), true);
  assert.equal(auth.isOwner('amiga@test.cl'), false);
  assert.equal(auth.isOwner('dueno@test.cl'), true);
  const { token } = auth.makeSession('amiga@test.cl');
  assert.equal(await auth.checkSession(token), 'amiga@test.cl');
  await settings.update({ adminEmails: [] }); // al quitarla, su sesión deja de valer
  assert.equal(await auth.checkSession(token), null);
});

test('los códigos tienen 6 dígitos', () => {
  for (let i = 0; i < 50; i++) assert.match(auth.newCode(), /^\d{6}$/);
});
