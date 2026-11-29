// Configuración de la tienda (envíos, estados). Editable.
const SHIPPING = [
  { id: 'standard', name: 'Blue Express estándar', desc: '3–5 días hábiles · todo Chile', price: 3990, freeOver: 50000 },
  { id: 'express', name: 'Blue Express express', desc: '1–2 días hábiles (Región Metropolitana)', price: 6990 },
  { id: 'pickup', name: 'Retiro en tienda', desc: 'Gratis · te avisamos cuando esté listo', price: 0 },
];
const STATUSES = ['pending', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled', 'refunded', 'chargeback'];
const STATUS_LABEL = {
  pending: 'Pago pendiente', paid: 'Pagado', preparing: 'Preparando', shipped: 'Enviado', delivered: 'Entregado', cancelled: 'Cancelado',
  refunded: 'Reembolsado', chargeback: 'Contracargo / disputa',
};
// Estados en que el dinero está cobrado y el pedido sigue vigente.
const PAID_STATUSES = ['paid', 'preparing', 'shipped', 'delivered'];
module.exports = { SHIPPING, STATUSES, STATUS_LABEL, PAID_STATUSES, CURRENCY: 'CLP' };
