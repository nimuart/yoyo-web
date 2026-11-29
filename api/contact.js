// Formulario de contacto: envía el mensaje a OWNER_EMAIL (Resend) sin publicar tu email en el sitio.
const email = require('../lib/email');
const rl = require('../lib/ratelimit');

const clean = (v, max) => String(v == null ? '' : v).replace(/\s+$/g, '').trim().slice(0, max);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TOPICS = ['Consulta general', 'Estado de mi pedido', 'Cambio de talla', 'Devolución / retracto', 'Producto con falla', 'Mis datos personales', 'Otro'];

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (rl.limited(req, res, 'contact', 5, 15 * 60 * 1000)) return; // máx. 5 mensajes cada 15 min por IP
  const b = req.body || {};
  if (b.website) return res.status(200).json({ ok: true }); // campo trampa: un bot lo completó, se ignora en silencio

  const name = clean(b.name, 80), from = clean(b.email, 120).toLowerCase(), message = clean(b.message, 2000);
  const ref = clean(b.ref, 20).toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const topic = TOPICS.includes(b.topic) ? b.topic : 'Consulta general';
  if (name.length < 2) return res.status(400).json({ error: 'Ingresa tu nombre' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) return res.status(400).json({ error: 'Email inválido' });
  if (message.length < 5) return res.status(400).json({ error: 'Escribe tu mensaje' });

  if (!email.enabled() || !process.env.OWNER_EMAIL) {
    console.error('contact: faltan RESEND_API_KEY u OWNER_EMAIL');
    return res.status(503).json({ error: 'El formulario no está disponible en este momento' });
  }
  try {
    await email.send({
      to: process.env.OWNER_EMAIL,
      replyTo: from, // al responder el correo, le contestas directo al cliente
      subject: `[Contacto YOYO] ${topic}${ref ? ' · ' + ref : ''} — ${name}`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111">
        <p><b>${esc(name)}</b> &lt;${esc(from)}&gt;<br>Motivo: ${esc(topic)}${ref ? '<br>Pedido: ' + esc(ref) : ''}</p>
        <p style="white-space:pre-wrap;background:#f5f5f5;padding:14px">${esc(message)}</p>
        <p style="color:#707072;font-size:13px">Responde este correo para contestarle directamente.</p></div>`,
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('contact', e.message);
    return res.status(502).json({ error: 'No se pudo enviar el mensaje' });
  }
};
