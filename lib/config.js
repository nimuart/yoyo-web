// Configuración de la tienda (envíos, estados). Editable.
const SHIPPING = [
  { id: 'standard', name: 'Envío estándar', desc: '3–5 días hábiles', price: 3990, freeOver: 50000 },
  { id: 'express', name: 'Envío express', desc: '1–2 días hábiles (Región Metropolitana)', price: 6990 },
  { id: 'pickup', name: 'Retiro en tienda', desc: 'Gratis · te avisamos cuando esté listo', price: 0 },
];
const STATUSES = ['pending', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled'];
const STATUS_LABEL = {
  pending: 'Pago pendiente', paid: 'Pagado', preparing: 'Preparando', shipped: 'Enviado', delivered: 'Entregado', cancelled: 'Cancelado',
};
module.exports = { SHIPPING, STATUSES, STATUS_LABEL, CURRENCY: 'CLP' };
