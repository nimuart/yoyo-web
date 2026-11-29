# YOYO — tienda de poleras

Tienda con carrito, checkout con dirección, pago con Mercado Pago (Checkout Pro), seguimiento de pedidos y panel de administración.

## Correr en local
1. Copia `.env.example` a `.env` y completa `MP_ACCESS_TOKEN` (credenciales de PRUEBA) y `ADMIN_TOKEN`.
2. `node dev-server.js` → http://localhost:3000
   - Panel: http://localhost:3000/admin.html (entra con `ADMIN_TOKEN`)
   - Sin `MP_ACCESS_TOKEN` el pago se simula (modo demo).

## Estructura
- `public/` páginas: inicio, producto, carrito, checkout, success/failure, pedido (seguimiento), admin.
- `api/` funciones serverless (Vercel): products, create-checkout, confirm, webhook, order, validate-code, admin.
- `lib/` lógica: precios/stock (`shop.js`), almacenamiento (`store.js`), Mercado Pago (`mp.js`), envíos (`config.js`).
- Datos: archivos en `/data` (local). En producción usa Supabase: ejecuta `supabase/schema.sql` y define `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`.

## Seguridad
Cabeceras (CSP, HSTS, nosniff, Referrer-Policy, Permissions-Policy) definidas en `vercel.json`;
el servidor local las lee de ahí y manda las mismas, así lo que ves en local es lo que sale publicado.
Los scripts externos (GSAP) van con versión fija e `integrity`. Las claves viven solo en variables
de entorno. `npm test` corre 56 pruebas sin red: pagos, firma del webhook, acceso al panel y stock.

## Producción (Vercel)
Define las variables de `.env.example` en Vercel. `PUBLIC_BASE_URL` = tu dominio https. Registra el webhook `https://TU-DOMINIO/api/webhook` en Mercado Pago. Prueba con credenciales de prueba antes de pasar a producción.
