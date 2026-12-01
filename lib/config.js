// Configuración de la tienda (envíos, estados). Editable.
// Siempre hay despacho con Blue Express (no hay retiro en tienda). El valor depende de la región de destino.
// Son tarifas APROXIMADAS: ajústalas aquí con lo que realmente cobre Blue Express. Con "envío incluido" en el producto, la RM va gratis.
const SHIPPING = [{ id: 'standard', name: 'Despacho con Blue Express', desc: '3–5 días hábiles', price: 3990 }];
const REGION_RATES = {
  'Metropolitana de Santiago': 3990,
  'Valparaíso': 4990, "Libertador General Bernardo O'Higgins": 4990,
  'Coquimbo': 5990, 'Maule': 5990, 'Ñuble': 5990, 'Biobío': 5990, 'La Araucanía': 5990,
  'Arica y Parinacota': 7990, 'Tarapacá': 7990, 'Antofagasta': 7990, 'Atacama': 6990, 'Los Ríos': 6990, 'Los Lagos': 6990,
  'Aysén': 9990, 'Magallanes y de la Antártica Chilena': 9990,
};
const regionRate = (region) => REGION_RATES[String(region || '').trim()] || SHIPPING[0].price;
const STATUSES = ['pending', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled', 'refunded', 'chargeback'];
const STATUS_LABEL = {
  pending: 'Pago pendiente', paid: 'Pagado', preparing: 'Preparando', shipped: 'Enviado', delivered: 'Entregado', cancelled: 'Cancelado',
  refunded: 'Reembolsado', chargeback: 'Contracargo / disputa',
};
// Estados en que el dinero está cobrado y el pedido sigue vigente.
const PAID_STATUSES = ['paid', 'preparing', 'shipped', 'delivered'];
module.exports = { SHIPPING, REGION_RATES, regionRate, STATUSES, STATUS_LABEL, PAID_STATUSES, CURRENCY: 'CLP' };
