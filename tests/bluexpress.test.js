// Despachos Blue Express: link de seguimiento, texto para el portal y CSV.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isolate } = require('./helpers');

isolate();
const bx = require('../lib/bluexpress');

const order = {
  ref: 'YOYO-AB12', paidAt: '2026-11-29T15:00:00.000Z', shippingMethod: 'standard', tracking: '',
  customer: { name: 'Ana "La Ninja" Pérez', email: 'ana@test.cl', phone: '+56 9 1234 5678' },
  address: { street: 'Av. Siempre Viva 123', extra: 'Depto 4', comuna: 'Ñuñoa', region: 'Metropolitana de Santiago', notes: '=HYPERLINK("malo")' },
  items: [{ name: 'Polera Oversize YO! YO! DOJO', size: 'L', qty: 2 }],
};

test('sin BLUEX_TRACKING_URL no se inventa un link', () => {
  assert.equal(bx.trackingUrl('ABC123'), '');
});

test('con BLUEX_TRACKING_URL arma el link y rechaza códigos raros', () => {
  process.env.BLUEX_TRACKING_URL = 'https://seguimiento.test/?n={code}';
  assert.equal(bx.trackingUrl('ABC123'), 'https://seguimiento.test/?n=ABC123');
  assert.equal(bx.trackingUrl('<script>'), '');
  assert.equal(bx.trackingUrl(''), '');
  delete process.env.BLUEX_TRACKING_URL;
});

test('el texto de despacho trae todos los datos del destinatario', () => {
  const t = bx.shipmentText(order);
  for (const s of ['YOYO-AB12', 'Ana "La Ninja" Pérez', '+56 9 1234 5678', 'Av. Siempre Viva 123, Depto 4', 'Ñuñoa', '2x Polera Oversize YO! YO! DOJO (L)']) assert.ok(t.includes(s), s);
});

test('el CSV escapa comillas, separa con ; y neutraliza fórmulas de Excel', () => {
  const csv = bx.toCsv([order]);
  assert.ok(csv.startsWith('﻿Pedido;'));
  const row = csv.split('\r\n')[1];
  assert.ok(row.includes('"Ana ""La Ninja"" Pérez"'));
  assert.ok(row.includes("'=HYPERLINK"));
  assert.ok(row.includes(';2;standard;'));
});

test('la emisión automática avisa que falta configuración', async () => {
  await assert.rejects(bx.createShipment(order), /no está configurado/);
});
