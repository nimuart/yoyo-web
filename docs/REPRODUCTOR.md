# Reproductor de música (el botón del parlante)

Un solo archivo, `public/player.js`, sirve para las dos webs: la tienda
(`tienda.elbugui.com`) y el landing (`elbugui.com`). Se actualiza en un solo lugar.

Hoy está **vacío a propósito**: mientras `audio/playlist.json` sea `[]`, el botón no
aparece en ninguna de las dos webs. Apenas cargues canciones, aparece solo.

---

## 1. Cargar las canciones

1. Deja los MP3 en `public/audio/`. Nombres simples, sin tildes ni espacios:
   `deidades.mp3`, `es-jugando.mp3`.
2. Abre `public/audio/playlist.json` y escribe una línea por canción:

```json
[
  {
    "id": "deidades",
    "titulo": "Deidades",
    "artista": "Chuchú Bermudas",
    "archivo": "deidades.mp3",
    "spotify": "https://open.spotify.com/track/ID-DE-LA-CANCION"
  }
]
```

| Campo      | Para qué sirve                                                        |
|------------|-----------------------------------------------------------------------|
| `id`       | Nombre corto y único. Sirve para retomar la canción al cambiar de página. |
| `titulo`   | Lo que se lee en la pantallita.                                        |
| `artista`  | Se muestra antes del título.                                           |
| `archivo`  | Nombre del MP3 dentro de `public/audio/`. También acepta una dirección completa `https://…`. |
| `spotify`  | **Opcional.** Pone la flechita que abre la canción en Spotify.         |

El orden del archivo es el orden en que suenan. Hay un ejemplo listo en
`public/audio/playlist.ejemplo.json`.

3. Publica (`git push`). Vercel sube los archivos y en unos minutos está arriba.

### Cómo exportar los MP3

- **128 kbps, estéreo.** Pesa ~1 MB por minuto y en parlantes de computador o teléfono
  suena igual que el máster. No subas los WAV ni los MP3 de 320: multiplican el peso
  por cuatro para una diferencia que nadie va a oír en una web.
- Diez canciones de tres minutos son unos 30 MB en total. Sin problema.
- Cualquiera puede descargar el archivo desde el navegador: es así en todas las webs
  que reproducen audio propio. Por eso van las versiones de 128 kbps, no los másters.
- Sube sólo canciones cuyos derechos controles por completo. Si una tiene un invitado
  o un sample sin aclarar, déjala fuera.

---

## 2. Ponerlo en el landing (elbugui.com)

El landing vive en otro lado (S3 + CloudFront), así que ahí hay que pegar **una línea**,
justo antes de `</body>`:

```html
<script src="https://tienda.elbugui.com/player.js" defer></script>
```

Y nada más: el reproductor detecta solo que el fondo es oscuro y se pinta con el verde
del landing (`#1BB094`) en vez del naranjo de la tienda. Las canciones las lee de la
tienda, así que cargándolas una vez quedan en las dos webs.

Si alguna vez quieres forzar los colores:

```html
<script src="https://tienda.elbugui.com/player.js" data-tema="oscuro" data-color="#1BB094" defer></script>
```

`data-tema` acepta `oscuro` o `claro`. `data-color` acepta cualquier color CSS.

---

## 3. Cosas que conviene saber

- **Nunca arranca solo.** Ni al entrar, ni al abrir la consola, ni al cambiar de página.
  La música suena únicamente cuando alguien pulsa reproducir. El botón flotante sólo abre
  y cierra el aparato.
- **Al cambiar de página la música se corta.** Es así en cualquier web de varias páginas,
  y como no se reanuda sola, hay que volver a pulsar reproducir. Lo que sí se guarda es en
  qué canción y en qué segundo ibas: al pulsar, retoma ahí en vez de empezar de cero.
- **Saltar dentro de una canción necesita que el servidor acepte rangos de bytes.** Vercel
  lo hace; el servidor local (`dev-server.js`) también, desde que se le agregó. Sin eso la
  barra de progreso no responde y el retomar en el segundo guardado no funciona.
- **No cuenta como reproducción en Spotify.** Lo que se escucha acá no paga regalías ni
  alimenta el algoritmo. Por eso cada canción lleva su enlace a Spotify: el reproductor
  engancha, y el que quiera escuchar en serio se va para allá, donde sí cuenta.
- **No carga nada hasta que alguien toca el botón** (`preload="none"`), así que no
  enlentece la tienda ni gasta datos de quien no lo usa.
- **No usa cookies ni servicios de terceros.** Guarda la canción actual en la memoria de
  la pestaña (`sessionStorage`), que se borra al cerrarla.
- Si una canción no carga, salta a la siguiente; si no carga ninguna, se detiene solo
  (no se queda pidiendo el archivo en un bucle).
- Respeta "reducir movimiento" del sistema: con esa opción activada no hay animaciones.
- `vercel.json` permite leer `/audio/` desde otros dominios: eso es lo que deja al
  landing usar la misma lista. Son archivos públicos, no hay nada privado ahí.

---

## 4. Por qué no YouTube ni Spotify embebido

- **Spotify:** el reproductor que entrega Spotify no se puede diseñar (es su caja, con
  su cara) y a quien no tiene sesión iniciada le reproduce **30 segundos** por canción.
- **YouTube:** sus condiciones prohíben esconder el video para usarlo sólo como audio,
  pueden salir anuncios en medio, iOS corta la reproducción en segundo plano y habría
  que abrirle un hueco a la CSP de la tienda.
- **Archivos propios:** control total del diseño, sin anuncios, sin cookies de terceros,
  arranca al instante y funciona igual en las dos webs. El costo es tener que subir los
  MP3 y que las escuchas no cuenten como streams.
