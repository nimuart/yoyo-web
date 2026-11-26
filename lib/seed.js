// Datos iniciales: se cargan la primera vez que la tienda arranca sin productos.
const stock = (n) => ({ S: n, M: n, L: n, XL: n });
const base = { active: true, createdAt: '2026-11-01T00:00:00.000Z' };

const PRODUCTS = [
  { ...base, id: 'yoyo-dojo', name: 'Polera Oversize YO! YO! DOJO', category: 'Oversize', price: 15990, color: '#1d4fc4', ink: '#ffffff', art: 'wave', tag: 'Colección',
    image: '/img/dojo-frente.webp', images: ['/img/dojo-frente.webp', '/img/dojo-detalle.webp', '/img/dojo-tallas.webp'],
    description: 'Pieza de colección que rinde tributo a la primera pieza de merch hecha por YO! YO! DOJO.',
    details: ['Corte oversize', '100% algodón peinado 24/1', 'Estampa en DTF'],
    sizeGuide: [{ size: 'M', largo: 73, ancho: 58 }, { size: 'L', largo: 75, ancho: 60 }, { size: 'XL', largo: 77, ancho: 62 }, { size: 'XXL', largo: 79, ancho: 64 }],
    stock: { M: 10, L: 10, XL: 10, XXL: 10 } },
];

const CODES = [
  { code: 'YOYO10', type: 'percent', value: 10, active: true, minTotal: 0, uses: 0, maxUses: 0 },
];

module.exports = { PRODUCTS, CODES };
