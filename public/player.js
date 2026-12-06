/* Reproductor flotante YO! YO! DOJO.
   Un solo archivo para las dos webs (tienda.elbugui.com y elbugui.com): se pega con
   <script src="https://tienda.elbugui.com/player.js" defer></script> y no necesita nada más.

   - Botón flotante con el parlante; al tocarlo se despliega la consola.
   - Las canciones salen de audio/playlist.json (al lado de este archivo).
   - Se adapta solo al color de la página: si el fondo es oscuro usa el tema oscuro.
   - Si cambias de página, retoma la canción donde iba (el navegador puede pedir un toque más).
   - Sin dependencias, sin cookies, sin pedir nada a terceros. */
(function () {
  'use strict';

  /* ---------- de dónde cuelgan los archivos ---------- */
  const me = document.currentScript || [...document.querySelectorAll('script[src*="player.js"]')].pop();
  const BASE = new URL('.', me ? me.src : location.href);
  const cfg = (me && me.dataset) || {};
  const KEY = 'yoyo-player';

  /* ---------- tema ---------- */
  // Oscuro u claro según el fondo real de la página, salvo que lo fuercen con data-tema.
  const luma = (c) => { const m = String(c).match(/\d+(\.\d+)?/g); return m ? (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255 : 1; };
  const dark = cfg.tema ? cfg.tema === 'oscuro' : luma(getComputedStyle(document.body).backgroundColor) < 0.5;
  const accent = cfg.color || (dark ? '#1BB094' : '#ff4d1c');

  /* ---------- estilos ---------- */
  const css = `
.yp{--a:${accent};--pa:${dark ? '#0D1312' : '#111'};--pf:${dark ? '#F9E2BB' : '#fff'};--fb:${dark ? '#0D1312' : '#fff'};--fi:${dark ? '#F9E2BB' : '#111'};--ln:${dark ? 'rgba(249,226,187,.22)' : 'rgba(255,255,255,.18)'};
  position:fixed;right:20px;bottom:20px;z-index:9000;display:flex;align-items:flex-end;gap:10px;
  font:600 13px/1.2 "Inter","Archivo","Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.yp *{box-sizing:border-box;margin:0;padding:0}
.yp button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}

/* botón flotante */
.yp button.yp-fab{width:56px;height:56px;flex:none;border-radius:18px;background:var(--fb);color:var(--fi);
  display:grid;place-items:center;box-shadow:0 6px 24px rgba(0,0,0,.22);border:1px solid ${dark ? 'rgba(249,226,187,.18)' : 'rgba(0,0,0,.08)'};
  transition:transform .18s ease,box-shadow .18s ease}
.yp-fab:hover{transform:translateY(-2px);box-shadow:0 10px 28px rgba(0,0,0,.28)}
.yp-fab:active{transform:translateY(0)}
.yp-fab svg{width:26px;height:26px;fill:currentColor}
.yp-fab .w{opacity:0;transition:opacity .2s}
.yp.on .yp-fab .w{opacity:1}
.yp.on .yp-fab .w.b{animation:ypw 1.1s ease-in-out infinite}
.yp.on .yp-fab .w.c{animation:ypw 1.1s ease-in-out .18s infinite}
@keyframes ypw{0%,100%{opacity:.25}50%{opacity:1}}
.yp-fab[data-esperando="1"]{animation:yppulse 1.6s ease-in-out infinite}
@keyframes yppulse{0%,100%{box-shadow:0 6px 24px rgba(0,0,0,.22)}50%{box-shadow:0 6px 24px rgba(0,0,0,.22),0 0 0 7px ${dark ? 'rgba(27,176,148,.18)' : 'rgba(255,77,28,.16)'}}}

/* consola */
.yp-panel{order:-1;width:min(430px,calc(100vw - 104px));background:var(--pa);color:var(--pf);border-radius:20px;
  border:1px solid var(--ln);box-shadow:0 14px 40px rgba(0,0,0,.3);padding:12px;display:grid;
  grid-template-columns:auto 1fr auto auto auto;align-items:center;gap:11px;
  transform-origin:100% 100%;animation:ypin .22s ease both}
.yp-panel[hidden]{display:none}
@keyframes ypin{from{opacity:0;transform:scale(.92) translateY(10px)}to{opacity:1;transform:none}}

/* play */
.yp button.yp-play{width:52px;height:52px;flex:none;border-radius:50%;display:grid;place-items:center;position:relative;
  background:${dark ? 'rgba(249,226,187,.07)' : 'rgba(255,255,255,.07)'};border:1px solid var(--ln)}
.yp-play::before{content:"";position:absolute;inset:4px;border-radius:50%;border:2px solid var(--a);opacity:.45}
.yp.on .yp-play::before{animation:ypspin 3.6s linear infinite;border-style:dashed}
@keyframes ypspin{to{transform:rotate(360deg)}}
.yp-play svg{width:18px;height:18px;fill:var(--a);position:relative}

/* pantallita */
.yp-screen{min-width:0;background:${dark ? 'rgba(0,0,0,.35)' : 'rgba(0,0,0,.45)'};border:1px solid var(--ln);
  border-radius:12px;padding:8px 10px 7px;display:grid;gap:6px;overflow:hidden}
.yp-top{display:flex;align-items:center;gap:8px;min-width:0}
.yp-title{flex:1;min-width:0;white-space:nowrap;overflow:hidden;font-size:12px;letter-spacing:.06em;
  text-transform:uppercase;color:var(--pf)}
.yp-title span{display:inline-block}
.yp-title.corre span{animation:ypmar 12s ease-in-out infinite alternate}
@keyframes ypmar{0%,18%{transform:translateX(0)}82%,100%{transform:translateX(var(--mov,0))}}
.yp-sp{flex:none;width:20px;height:20px;display:grid;place-items:center;border-radius:50%;color:var(--pf);opacity:.55}
.yp-sp:hover{opacity:1;background:rgba(255,255,255,.1)}
.yp-sp svg{width:13px;height:13px;fill:currentColor}
.yp-eq{display:flex;align-items:flex-end;gap:2px;height:16px}
.yp-eq i{flex:1;background:var(--a);opacity:.85;height:10%;border-radius:1px;transition:height .12s linear}
.yp-bar{height:3px;border-radius:2px;background:var(--ln);cursor:pointer;position:relative}
.yp-bar i{display:block;height:100%;width:0;border-radius:2px;background:var(--a)}

/* volumen */
.yp-vol{display:grid;gap:4px;justify-items:center}
.yp-vol b{font-size:9px;letter-spacing:.14em;opacity:.6;font-weight:700}
.yp-vol input{-webkit-appearance:none;appearance:none;width:74px;height:16px;background:
  repeating-linear-gradient(to right,var(--ln) 0 1px,transparent 1px 7px) center/100% 10px no-repeat;cursor:pointer}
.yp-vol input::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:16px;border-radius:2px;background:var(--a)}
.yp-vol input::-moz-range-thumb{border:0;width:10px;height:16px;border-radius:2px;background:var(--a)}
.yp-vol input:focus-visible{outline:2px solid var(--a);outline-offset:3px}

/* saltos y cerrar */
.yp-side{display:grid;gap:2px;justify-items:center}
.yp-side button{width:26px;height:22px;display:grid;place-items:center;border-radius:6px;opacity:.6}
.yp-side button:hover{opacity:1;background:rgba(255,255,255,.1)}
.yp-side svg{width:12px;height:12px;fill:currentColor}
.yp-x{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;opacity:.6;font-size:17px;line-height:1}
.yp-x:hover{opacity:1;background:rgba(255,255,255,.1)}

.yp :focus-visible{outline:2px solid var(--a);outline-offset:2px}

@media(max-width:640px){
  /* A la derecha tapaba el carrito y los botones de compra: en el teléfono se va a la izquierda. */
  .yp{right:14px;bottom:14px;left:14px;justify-content:flex-start}
  .yp button.yp-fab{width:48px;height:48px;border-radius:15px}
  .yp button.yp-fab svg{width:23px;height:23px}
  .yp-panel{position:absolute;left:0;bottom:62px;width:100%;grid-template-columns:auto 1fr auto auto}
  .yp-vol{display:none}
}
/* Con el carrito abierto el botón estorba: se esconde hasta que se cierre. */
body.carro-abierto .yp{display:none}
/* Y al bajar por la página se aparta solo, para no quedar encima de una talla
   ni del botón de compra justo cuando la persona va a tocarlos. */
.yp{transition:transform .22s ease,opacity .22s ease}
.yp.yp-aparte{transform:translateY(110px);opacity:0;pointer-events:none}
@media(prefers-reduced-motion:reduce){.yp{transition:none}}
@media (prefers-reduced-motion:reduce){
  .yp *,.yp *::before{animation:none!important;transition:none!important}
}`;

  /* ---------- iconos ---------- */
  const I = {
    alto: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path class="w b" d="M16.5 8.5a5 5 0 0 1 0 7l1.4 1.4a7 7 0 0 0 0-9.8l-1.4 1.4z"/><path class="w c" d="M19.3 5.7a9 9 0 0 1 0 12.6l1.4 1.4a11 11 0 0 0 0-15.4l-1.4 1.4z"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    pausa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zm8 0h4v16h-4z"/></svg>',
    ant: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6h2v12H7zm11 0v12l-9-6z"/></svg>',
    sig: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6h2v12h-2zM6 6l9 6-9 6z"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14V3zM5 5h5v2H5v12h12v-5h2v7H3V5h2z"/></svg>',
  };

  /* ---------- armado ---------- */
  const BARRAS = 14;
  const el = (t, c, h) => { const n = document.createElement(t); if (c) n.className = c; if (h != null) n.innerHTML = h; return n; };

  const raiz = el('div', 'yp');
  // El CSS entra por textContent, nunca por innerHTML.
  const estilo = document.createElement('style');
  estilo.textContent = css;
  raiz.appendChild(estilo);

  const fab = el('button', 'yp-fab', I.alto);
  fab.type = 'button';
  fab.setAttribute('aria-expanded', 'false');
  fab.setAttribute('aria-label', 'Abrir el reproductor de música');

  const panel = el('section', 'yp-panel');
  panel.hidden = true;
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Reproductor de música');

  const bPlay = el('button', 'yp-play', I.play); bPlay.type = 'button'; bPlay.setAttribute('aria-label', 'Reproducir');
  const screen = el('div', 'yp-screen');
  const top = el('div', 'yp-top');
  const titulo = el('div', 'yp-title', '<span></span>');
  const spot = document.createElement('a');
  spot.className = 'yp-sp'; spot.target = '_blank'; spot.rel = 'noopener noreferrer';
  spot.innerHTML = I.link; spot.title = 'Escuchar completa en Spotify'; spot.hidden = true;
  top.append(titulo, spot);
  const eq = el('div', 'yp-eq');
  eq.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < BARRAS; i++) eq.appendChild(document.createElement('i'));
  const barra = el('div', 'yp-bar', '<i></i>');
  barra.setAttribute('role', 'progressbar');
  barra.setAttribute('aria-label', 'Avance de la canción');
  screen.append(top, eq, barra);

  const vol = el('div', 'yp-vol', '<b>VOL</b>');
  const rango = document.createElement('input');
  rango.type = 'range'; rango.min = '0'; rango.max = '1'; rango.step = '0.01'; rango.value = '0.7';
  rango.setAttribute('aria-label', 'Volumen');
  vol.appendChild(rango);

  const lado = el('div', 'yp-side');
  const bAnt = el('button', '', I.ant); bAnt.type = 'button'; bAnt.setAttribute('aria-label', 'Canción anterior');
  const bSig = el('button', '', I.sig); bSig.type = 'button'; bSig.setAttribute('aria-label', 'Canción siguiente');
  lado.append(bAnt, bSig);

  const bX = el('button', 'yp-x', '&#10005;'); bX.type = 'button'; bX.setAttribute('aria-label', 'Cerrar el reproductor');

  panel.append(bPlay, screen, vol, lado, bX);
  raiz.append(panel, fab);

  // En pantalla chica el botón se aparta al bajar y vuelve al subir. Un botón fijo en una
  // esquina siempre termina encima de algo; apartándose, nunca bloquea lo que se va a tocar.
  // Con el reproductor abierto no se mueve: ahí la persona lo está usando.
  const chica = matchMedia('(max-width:640px)');
  let ultimaY = 0;
  addEventListener('scroll', () => {
    if (!chica.matches) { raiz.classList.remove('yp-aparte'); return; }
    const y = Math.max(0, window.scrollY);
    if (Math.abs(y - ultimaY) < 8) return;
    raiz.classList.toggle('yp-aparte', y > ultimaY && y > 90 && panel.hidden);
    ultimaY = y;
  }, { passive: true });

  /* ---------- audio ---------- */
  const audio = new Audio();
  audio.preload = 'none';
  audio.volume = 0.7;

  let lista = [], i = 0, sonando = false, fallos = 0;
  // Segundo que viene guardado y todavía no se puede aplicar: el audio no carga hasta que
  // alguien pulsa reproducir, y hasta entonces audio.currentTime vale 0. Sin esto, cualquier
  // guardado previo (abrir el panel, mover el volumen) pisaba la marca con un cero.
  let pendiente = 0;

  const guardado = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch { return {}; } };
  const guardar = () => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({
        id: (lista[i] || {}).id, t: audio.currentTime || pendiente || 0, v: audio.volume, abierto: !panel.hidden,
      }));
    } catch { /* modo incógnito o storage lleno: da igual, el reproductor sigue andando */ }
  };

  // El título sólo se desplaza si de verdad no cabe, y se desplaza justo lo que sobra.
  const medir = () => {
    if (panel.hidden) return; // con el panel cerrado no se puede medir: se mide al abrirlo
    const sobra = titulo.firstChild.scrollWidth - titulo.clientWidth;
    titulo.classList.toggle('corre', sobra > 4);
    titulo.style.setProperty('--mov', (-sobra - 2) + 'px');
  };

  const pinta = () => {
    const c = lista[i] || {};
    titulo.firstChild.textContent = ((c.artista ? c.artista + ' — ' : '') + (c.titulo || '')).toUpperCase();
    medir();
    if (c.spotify) { spot.href = c.spotify; spot.hidden = false; } else { spot.hidden = true; spot.removeAttribute('href'); }
    bPlay.innerHTML = sonando ? I.pausa : I.play;
    bPlay.setAttribute('aria-label', sonando ? 'Pausar' : 'Reproducir');
    raiz.classList.toggle('on', sonando);
  };

  // "deidades.mp3" cuelga de la carpeta audio/; una ruta absoluta o que empiece con / se respeta tal cual.
  const ruta = (f) => new URL(/^(https?:)?\/\//.test(f) || f[0] === '/' ? f : 'audio/' + f, BASE).href;

  const cargar = (n, auto) => {
    pendiente = 0; // otra canción: la marca de la anterior ya no sirve
    i = (n + lista.length) % lista.length;
    audio.src = ruta(lista[i].archivo);
    audio.load();
    pinta(); guardar();
    if (auto) tocar();
  };

  const tocar = () => audio.play().then(() => { fab.removeAttribute('data-esperando'); }).catch(() => {
    // El navegador exige un gesto de la persona: dejamos el botón latiendo en vez de fallar en silencio.
    sonando = false; pinta(); fab.dataset.esperando = '1';
  });

  bPlay.onclick = () => { if (audio.paused) tocar(); else audio.pause(); };
  bAnt.onclick = () => cargar(i - 1, true);
  bSig.onclick = () => cargar(i + 1, true);
  rango.oninput = () => { audio.volume = +rango.value; guardar(); };

  barra.onclick = (e) => {
    if (!audio.duration) return;
    const r = barra.getBoundingClientRect();
    audio.currentTime = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1) * audio.duration;
  };

  audio.addEventListener('play', () => { sonando = true; pinta(); guardar(); animar(); });
  // Ojo: el contador se reinicia con "playing" (sonido real), no con "play" (intención de sonar).
  // Con "play" una canción rota reiniciaba la cuenta y el reproductor pedía archivos sin parar.
  audio.addEventListener('playing', () => { fallos = 0; });
  audio.addEventListener('pause', () => { sonando = false; pinta(); guardar(); });
  audio.addEventListener('ended', () => cargar(i + 1, true));
  audio.addEventListener('timeupdate', () => {
    if (audio.duration) {
      const p = audio.currentTime / audio.duration;
      barra.firstChild.style.width = (p * 100).toFixed(2) + '%';
      barra.setAttribute('aria-valuenow', Math.round(p * 100));
    }
    if (((audio.currentTime * 2) | 0) % 10 === 0) guardar();
  });
  audio.addEventListener('error', () => {
    // Una canción que no carga no puede dejar el reproductor muerto: saltamos a la siguiente.
    if (++fallos >= lista.length) { sonando = false; pinta(); return; }
    cargar(i + 1, sonando);
  });

  /* ---------- ecualizador ---------- */
  // Dibujo, no análisis real del sonido: así no hace falta Web Audio ni permisos de origen cruzado.
  const bars = [...eq.children];
  const semilla = bars.map((_, k) => 0.3 + k * 0.17);
  const quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0;
  const parar = () => { if (raf) cancelAnimationFrame(raf); raf = 0; bars.forEach((b) => (b.style.height = '8%')); };
  const latir = () => {
    if (!sonando) { parar(); return; }
    const t = audio.currentTime;
    bars.forEach((b, k) => {
      const v = 0.25 + 0.75 * Math.abs(Math.sin(t * (1.7 + semilla[k]) + semilla[k] * 6)) * (1 - k / (BARRAS * 2.4));
      b.style.height = (v * 100).toFixed(0) + '%';
    });
    raf = requestAnimationFrame(latir);
  };
  // El dibujo sólo corre mientras suena: con la música en pausa no gasta nada.
  const animar = () => { if (!raf && !quieto && sonando) raf = requestAnimationFrame(latir); };

  /* ---------- abrir y cerrar ---------- */
  const abrir = (v) => {
    panel.hidden = !v;
    fab.setAttribute('aria-expanded', String(v));
    fab.setAttribute('aria-label', v ? 'Cerrar el reproductor de música' : 'Abrir el reproductor de música');
    if (v) medir();
    guardar();
  };
  // El botón sólo abre y cierra la consola. Para que suene hay que pulsar reproducir:
  // nadie debería encontrarse con música sonando sin haberla pedido.
  fab.onclick = () => abrir(panel.hidden);
  bX.onclick = () => abrir(false);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { abrir(false); fab.focus(); } });
  window.addEventListener('pagehide', guardar);
  window.addEventListener('resize', medir);

  /* ---------- arranque ---------- */
  fetch(new URL('audio/playlist.json', BASE).href, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : []))
    .then((d) => {
      lista = (Array.isArray(d) ? d : d.canciones || []).filter((c) => c && c.archivo);
      if (!lista.length) return; // sin canciones no mostramos nada
      document.body.appendChild(raiz);
      bars.forEach((b) => (b.style.height = quieto ? '35%' : '8%'));

      const g = guardado();
      // Un volumen 0 guardado no se restaura: en pantallas chicas la perilla no se ve y la
      // persona no tendría cómo subirlo; para silenciar están los botones del aparato.
      if (g.v > 0.02) { audio.volume = g.v; rango.value = g.v; }
      const n = lista.findIndex((c) => c.id === g.id);
      i = n > -1 ? n : 0;
      audio.src = ruta(lista[i].archivo);
      pinta();
      pendiente = g.t || 0;
      if (pendiente) audio.addEventListener('loadedmetadata', () => {
        audio.currentTime = Math.min(pendiente, audio.duration - 0.2);
        pendiente = 0;
      }, { once: true });
      if (g.abierto) abrir(true);
      // Nada arranca solo: la música suena únicamente cuando alguien pulsa reproducir.
      // Por eso al cambiar de página se corta, y se guarda la canción y el segundo para retomarla a mano.
    })
    .catch(() => { /* sin lista, el reproductor simplemente no aparece */ });
})();
