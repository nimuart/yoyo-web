# Pendientes de YOYO — paso a paso

Marca cada casilla cuando la termines (cambia `[ ]` por `[x]`).

> **Regla de oro de las claves:** las claves secretas se pegan **solo en Vercel**.
> No se escriben en este archivo, ni en el código, ni en WhatsApp, ni en el chat.
> Si quieres tener una copia, guárdala en un gestor de contraseñas
> (el de Google Chrome, Bitwarden o 1Password) con el nombre de la variable como título.
> Si pierdes una clave, no pasa nada: se genera otra nueva en el mismo lugar.

---

## Cómo se agrega una variable en Vercel (sirve para todas)

1. Abre **https://vercel.com** → entra al proyecto **yoyo-web**.
2. Arriba: **Settings** → menú izquierdo: **Environment Variables**.
3. Clic en **Add New** (o "Add Environment Variable").
4. **Key** = el nombre exacto (por ejemplo `SUPABASE_SERVICE_ROLE_KEY`, en mayúsculas, sin espacios).
5. **Value** = la clave que copiaste (pegar con Ctrl+V, sin espacios al inicio ni al final).
6. **Environments**: deja marcado **Production** (si te pregunta, también Preview).
7. **Save**.
8. Las variables nuevas recién se usan en el **próximo despliegue**: haz Push en GitHub Desktop
   o, en Vercel → **Deployments** → el último → menú `⋯` → **Redeploy**.

---

## 1. Clave secreta de Supabase (lo más urgente) — [x]

Sin esto, los pedidos en la web publicada **no se guardan**.

1. Abre directo: **https://supabase.com/dashboard/project/rxweeaxjgdiqfrimljax/settings/api-keys**
   (si te pide iniciar sesión, entra con la cuenta donde está el proyecto **yoyo**).
2. Si no usas el link: entra a supabase.com → **Dashboard** → proyecto **yoyo** →
   abajo a la izquierda el engranaje **Project Settings** → **API Keys**.
3. Verás dos tipos de claves:
   - **Publishable key** (`sb_publishable_…`) → **NO es esta**, es la pública.
   - **Secret keys** (`sb_secret_…`) → **ESTA**. Aparece tapada con puntitos:
     clic en el ojo 👁 o en **Reveal**, y luego en el ícono de copiar.
4. Si en "Secret keys" no hay ninguna: clic en **+ New secret key** (o "Create new API keys"),
   ponle de nombre `vercel` y créala; luego cópiala.
5. **Plan B** si no encuentras lo anterior: en esa misma página hay una pestaña
   **Legacy API Keys** (o "Legacy anon, service_role API keys"). Ahí copia la que dice
   **service_role** / **secret** (es larga, empieza con `eyJ…`). **No** la que dice `anon`.
6. En Vercel agrégala como: **`SUPABASE_SERVICE_ROLE_KEY`** (ver arriba cómo).

`SUPABASE_URL` ya la dejé puesta yo en Vercel.

## 2. Publicar — [x]

1. Abre **GitHub Desktop** → arriba debería decir **Push origin** (con una flechita y un 1).
2. Clic en **Push origin**. Vercel publica solo en 1–2 minutos.
3. Avísame "listo" y yo reviso que la base de datos esté funcionando y hago un pedido de prueba.

---

## 3. Clave de seguridad de los avisos de MercadoPago (webhook) — [ ]

> En modo prueba Mercado Pago no deja ver la clave: no importa, se usa la de **producción**
> y va en Vercel como **`MP_WEBHOOK_SECRET_LIVE`** (ver paso 9). Mientras falte, la tienda igual
> funciona: cada aviso se comprueba consultando el pago directo a Mercado Pago.

Sirve para que nadie pueda mandarle avisos falsos de pago a la tienda.

1. Entra a **https://www.mercadopago.cl/developers/panel/app** → aplicación **Yoyoshop**.
2. Menú izquierdo: **Webhooks** → **Configurar notificaciones**.
3. Revisa que la URL sea **`https://yoyo-web-theta.vercel.app/api/webhook`** y que esté marcado
   el evento **Pagos**. Guarda si cambiaste algo.
4. En esa misma pantalla aparece la **Clave secreta** (tapada). Clic en el ojo → copiar.
5. En Vercel agrégala como: **`MP_WEBHOOK_SECRET`**.

Ojo: cuando pases MercadoPago a producción (paso 9), la clave secreta puede ser otra.
Revisa esta misma pantalla en el modo **Productivo** y, si cambió, reemplázala en Vercel.

## 4. Dirección de la web — [x] (la puse yo)

En Vercel agrega **`PUBLIC_BASE_URL`** = `https://yoyo-web-theta.vercel.app`
(esta no es secreta; si quieres la pongo yo). Cuando tengas dominio propio, la cambias por ese.

## 5. Quiénes entran al panel de admin — [x]

Ya quedaron puestos en Vercel `ADMIN_EMAILS` (tu correo, el dueño) y `ADMIN_SECRET` (generado al azar).
**Para dar acceso a otra persona:** panel → **Ajustes** → "Quién puede entrar al panel" →
**+ Agregar correo** → **Guardar accesos** (hasta 5). Esas personas entran con código por correo,
pero no pueden cambiar los ajustes. Para quitarle el acceso a alguien, **Quitar** y guardar.

Lo de abajo es solo referencia:

- **`ADMIN_EMAILS`** = los correos que pueden entrar al panel, separados por coma.
  Ejemplo: `tucorreo@gmail.com,amigo@gmail.com`. Al panel le llega un código a ese correo.
- **`ADMIN_SECRET`** = una frase larga al azar que firma las sesiones del panel.
  Puedes generarla pegando esto en PowerShell y copiando el resultado:

  ```powershell
  -join ((1..48) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })
  ```

## 6. Cambiar la clave de Resend (correos) — [x]

La clave de Resend se pegó en el chat, así que conviene cambiarla:
1. **https://resend.com/api-keys** → **Create API Key** (permiso "Sending access") → copiar.
2. En Vercel, edita **`RESEND_API_KEY`** y pega la nueva → Save.
3. Vuelve a Resend y borra la clave vieja (ícono de basura).
4. Pásame la nueva para el archivo `.env` de tu computador **o** pégala tú en ese archivo
   (línea `RESEND_API_KEY=`), para que las pruebas locales sigan mandando correos.

## 7. Blue Express — [ ] (por ahora manual)

Blue Express no tiene una API pública documentada. Hay que pedírsela:
- Escribir a **pyme.integrado@blue.cl** pidiendo: documentación de la API para crear envíos,
  credenciales (API key) y el link de seguimiento para clientes.
  (Si quieres, te redacto el correo.)
- Mientras tanto, el panel ya sirve para despachar a mano: exporta el CSV de envíos,
  copia los datos de cada pedido y pega el número de seguimiento en el pedido.
- Cuando tengas el link de seguimiento, va en Vercel como **`BLUEX_TRACKING_URL`**
  (con `{code}` donde va el número, ej. `https://…/seguimiento?n={code}`).

## 8. Dominio propio (opcional, recomendado antes de vender) — [ ]

1. Compra el dominio (por ejemplo en **nic.cl** si es `.cl`).
2. En Vercel → yoyo-web → **Settings → Domains** → agregarlo y seguir las instrucciones DNS.
3. En **resend.com → Domains** → agregar el dominio y copiar los registros DNS que pide.
   Así los correos salen desde `pedidos@tudominio.cl` y no caen en spam.
4. Cambiar `PUBLIC_BASE_URL` al dominio nuevo y la URL del webhook en MercadoPago.

## 9. MercadoPago en modo real — [ ]

Ahora la tienda tiene **dos modos** y se cambia desde el panel, sin tocar código:
**panel → Ajustes → Modo de pagos → Prueba / Real**. En modo prueba la tienda muestra arriba
una barra amarilla "Tienda en modo prueba".

Pasos (puedes hacer 1–3 ya; el modo sigue en Prueba hasta que tú lo cambies):
1. MercadoPago → Yoyoshop → **Producción → Credenciales de producción** → copia el **Access Token** (`APP_USR-…`).
   En Vercel agrégalo como **`MP_ACCESS_TOKEN_LIVE`** (NO reemplaces `MP_ACCESS_TOKEN`: ese queda para prueba).
2. MercadoPago → Yoyoshop → **Webhooks** (en modo productivo) → URL
   `https://yoyo-web-theta.vercel.app/api/webhook`, evento **Pagos**, guardar → copia la **clave secreta**.
   En Vercel agrégala como **`MP_WEBHOOK_SECRET_LIVE`**.
3. Vercel → Deployments → el último → `⋯` → **Redeploy** (o haz un push).
4. El día que quieras vender: panel → Ajustes → **Real** → confirmar.
5. Haz una compra real chica con tu tarjeta, revisa que llegue el correo y aparezca en el panel,
   y luego devuélvete la plata desde MercadoPago (Actividad → el pago → **Devolver**).
6. Antes de pasar a Real, revisa el **stock** en Productos: las compras de prueba también lo descuentan.

Los pedidos de prueba salen con la etiqueta **PRUEBA** en el panel (no despacharlos) y, cuando hay
token real, no suman en las ventas del Resumen.

---

## Resumen de variables en Vercel

| Variable | De dónde sale | Estado |
|---|---|---|
| `SUPABASE_URL` | (ya puesta) | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → Secret key | ✅ |
| `MP_ACCESS_TOKEN` | MercadoPago → Yoyoshop → Credenciales de **prueba** | ✅ |
| `MP_ACCESS_TOKEN_LIVE` | MercadoPago → Yoyoshop → Credenciales de **producción** | ⬜ |
| `MP_WEBHOOK_SECRET_LIVE` | MercadoPago → Yoyoshop → Webhooks (productivo) → Clave secreta | ⬜ |
| `PUBLIC_BASE_URL` | `https://yoyo-web-theta.vercel.app` | ✅ |
| `RESEND_API_KEY` | resend.com → API Keys | ✅ |
| `OWNER_EMAIL` | tu correo para avisos de ventas | ✅ |
| `ADMIN_EMAILS` | correo(s) dueño(s) del panel | ✅ |
| `ADMIN_SECRET` | frase al azar | ✅ |
| `BLUEX_TRACKING_URL` | Blue Express (cuando la den) | ⬜ |
