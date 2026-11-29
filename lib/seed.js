// Datos iniciales: se cargan la primera vez que la tienda arranca sin productos.
const stock = (n) => ({ S: n, M: n, L: n, XL: n });
const base = { active: true, createdAt: '2026-11-01T00:00:00.000Z' };

const PRODUCTS = [
  { ...base, id: 'yoyo-dojo', name: 'Polera Oversize YO! YO! DOJO', category: 'Oversize', price: 15990, color: '#111111', ink: '#ffffff', art: 'wave', tag: 'Colección',
    image: '/img/dojo-frente.webp', images: ['/img/dojo-frente.webp', '/img/dojo-detalle.webp'],
    description: 'Pieza de colección que rinde tributo a la primera pieza de merch hecha por YO! YO! DOJO. Color negro.',
    details: ['Color negro', 'Corte oversize', '100% algodón peinado 24/1', 'Estampa en DTF'],
    // Medidas de la prenda en cm: ancho (A, de axila a axila) y largo (B, desde el hombro).
    sizeGuide: [{ size: 'S', ancho: 59, largo: 71.5 }, { size: 'M', ancho: 64, largo: 74 }, { size: 'L', ancho: 69, largo: 76.5 }, { size: 'XL', ancho: 74, largo: 79 }, { size: 'XXL', ancho: 79, largo: 81.5 }],
    stock: { M: 5, L: 5, XL: 5, XXL: 5 } }, // 20 poleras en total; S no está disponible por ahora
];

const CODES = [
  { code: 'YOYO10', type: 'percent', value: 10, active: true, minTotal: 0, uses: 0, maxUses: 0 },
];

module.exports = { PRODUCTS, CODES };
