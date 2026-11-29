# Blue Express: despacho de hoy y correo para pedir la API

Hoy la tienda **ya puede despachar**, a mano, desde el panel. Lo único que falta para automatizar
es que Blue Express entregue su documentación de API (no es pública: hay que pedirla).

---

## 1. Cómo despachar hoy (sin API)

1. Panel → **Pedidos** → botón **Exportar despachos Blue Express (CSV)**.
   Baja un archivo con todos los pedidos pagados o en preparación que van por courier
   (el retiro en tienda queda fuera). Se abre directo en Excel, con tildes.
2. O pedido por pedido: panel → **Pedidos** → clic en el pedido →
   **Copiar datos de despacho**. Quedan en el portapapeles el nombre, teléfono,
   dirección, comuna, región y el contenido, listos para pegar en el portal de Blue Express.
3. Cuando emitas la orden de servicio, vuelve al pedido, pega el **N° de seguimiento**
   en su campo, cambia el estado a **Enviado** y guarda:
   el cliente recibe automáticamente el correo con ese número.

## 2. Link de seguimiento para el cliente

Mientras no esté `BLUEX_TRACKING_URL`, el número de seguimiento se muestra como texto
(sin link). La página pública de seguimiento de Blue Express es
`https://www.blue.cl/enviar/seguimiento`, pero **no hay que inventar** el formato del link
directo: se le pide a Blue Express en el correo de abajo.

Cuando lo entreguen, se agrega en Vercel:

| Variable | Valor |
|---|---|
| `BLUEX_TRACKING_URL` | el link con `{code}` donde va el número, por ejemplo `https://.../seguimiento?n={code}` |

El código se valida antes de armar el link (solo letras, números y guiones), así que un número
mal pegado nunca genera un enlace raro.

## 3. Correo para pedir la API (copiar y pegar)

**Para:** pyme.integrado@blue.cl
**Asunto:** Solicitud de documentación e integración API — tienda online (pyme)

> Hola:
>
> Tenemos una tienda online propia en Chile (venta de merch, despachos a todo el país) y
> queremos integrar Blue Express como courier directamente desde nuestro sistema.
>
> Nos gustaría saber qué necesitan de nuestra parte y recibir:
>
> 1. La documentación de la API para **crear envíos** (generar la orden de servicio y la etiqueta).
> 2. Las **credenciales de prueba y de producción** (API key o usuario de integración).
> 3. El **link público de seguimiento** para clientes, indicando en qué parte de la URL va el
>    número de seguimiento, para mostrarlo en nuestra página de "seguir mi pedido".
> 4. Las **tarifas** por zona o comuna para pymes y, si existe, el endpoint para cotizar envíos.
> 5. Si corresponde, el contrato o convenio pyme que haya que firmar antes.
>
> Volumen estimado inicial: [X] envíos al mes, en su mayoría desde [tu comuna] a todo Chile,
> paquetes de hasta [X] kg.
>
> Quedamos atentos.
>
> [tu nombre]
> [tu correo] · [tu teléfono]
> [nombre de la tienda]

> Nota: pon tus datos de contacto al enviarlo. No los dejes escritos en este archivo:
> el repositorio es visible para cualquiera.

## 4. Cuando respondan

- Credenciales → Vercel: `BLUEX_API_URL` y `BLUEX_API_KEY`.
- Link de seguimiento → Vercel: `BLUEX_TRACKING_URL` (con `{code}`).
- Con la documentación en mano se completa `createShipment()` en `lib/bluexpress.js`
  (hoy está escrito a propósito para fallar con un mensaje claro mientras no exista).
