/* Utilidades compartidas: carrito, render de producto (SVG), header, footer y cajón del carrito. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clp = (n) => '$' + Math.round(n).toLocaleString('es-CL');

  /* ---------- carrito (localStorage) ---------- */
  const Cart = {
    get() { try { const c = JSON.parse(localStorage.getItem('yoyo_cart')); return Array.isArray(c) ? c : []; } catch { return []; } },
    set(c) { try { localStorage.setItem('yoyo_cart', JSON.stringify(c)); } catch {} document.dispatchEvent(new Event('cart:change')); },
    add(id, size, qty = 1) {
      const c = this.get(); const ex = c.find((l) => l.id === id && l.size === size);
      ex ? (ex.qty = Math.min(10, ex.qty + qty)) : c.push({ id, size, qty });
      this.set(c);
    },
    setQty(i, q) { const c = this.get(); if (!c[i]) return; q < 1 ? c.splice(i, 1) : (c[i].qty = Math.min(10, q)); this.set(c); },
    remove(i) { const c = this.get(); c.splice(i, 1); this.set(c); },
    clear() { this.set([]); },
    count() { return this.get().reduce((n, l) => n + l.qty, 0); },
  };

  /* ---------- catálogo ---------- */
  let cache = null;
  async function loadShop() {
    if (!cache) cache = fetch('/api/products').then((r) => { if (!r.ok) throw new Error('catalog'); return r.json(); });
    return cache;
  }

  /* ---------- producto dibujado en SVG (si no hay foto) ---------- */
  const SHAPES = {
    Clásica: 'M140 62 L72 90 L40 150 L86 170 L102 150 L102 338 L298 338 L298 150 L314 170 L360 150 L328 90 L260 62 Q200 104 140 62 Z',
    Oversize: 'M128 64 L48 94 L12 180 L66 202 L90 172 L90 348 L310 348 L310 172 L334 202 L388 180 L352 94 L272 64 Q200 108 128 64 Z',
    Boxy: 'M136 64 L62 92 L36 142 L92 162 L92 314 L308 314 L308 162 L364 142 L338 92 L264 64 Q200 102 136 64 Z',
  };
  const NECK = 'M136 64 Q200 102 264 64';
  function artSvg(kind, ink) {
    const a = {
      moon: `<circle cx="100" cy="95" r="24" fill="none" stroke="${ink}" stroke-width="4"/><circle cx="111" cy="87" r="21" fill="#00000055"/>`,
      wave: `<path d="M66 92q17-20 34 0t34 0M66 110q17-20 34 0t34 0M66 128q17-20 34 0t34 0" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`,
      peak: `<path d="M68 128l32-56 32 56z" fill="none" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/><path d="M90 96l10-7 10 7" fill="none" stroke="${ink}" stroke-width="4"/>`,
      pine: `<path d="M100 66l26 34h-14l18 28H70l18-28H74z" fill="${ink}"/><rect x="96" y="128" width="8" height="10" fill="${ink}"/>`,
      sun: `<circle cx="100" cy="98" r="17" fill="${ink}"/><g stroke="${ink}" stroke-width="4" stroke-linecap="round"><path d="M100 66v9M100 121v9M68 98h9M123 98h9M77 75l6 6M117 115l6 6M123 75l-6 6M83 115l-6 6"/></g>`,
    };
    return a[kind] || '';
  }
  let uid = 0;
  // ancha = la foto manda en la pantalla y se ve al entrar (la tarjeta de la portada):
  // esa no se difiere, se pide con prioridad. El resto sí se difiere.
  function tee(p, view = 'front', bare = false, ancha = false) {
    const id = 'g' + ++uid;
    const shape = SHAPES[p.category] || SHAPES['Clásica'];
    if (p.image && view === 'front') return `<img src="${esc(p.image)}" alt="${esc(p.name)}" ${ancha ? 'fetchpriority="high" decoding="async"' : 'loading="lazy"'}>`;
    const c = p.color || '#141414', ink = p.ink || '#fff';
    const chestY = p.category === 'Boxy' ? 175 : 190;
    const front = `<g transform="translate(200 ${chestY}) scale(1.35) translate(-100 -98)">${artSvg(p.art, ink)}</g>
      <text x="200" y="${chestY + 78}" text-anchor="middle" font-family="Inter,Arial Black,sans-serif" font-weight="900" font-size="13" letter-spacing="5" fill="${ink}" opacity=".9">YOYO</text>`;
    const back = `<text x="200" y="150" text-anchor="middle" font-family="Inter,Arial Black,sans-serif" font-weight="900" font-size="44" letter-spacing="2" fill="${ink}">YOYO</text>
      <text x="200" y="172" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="600" font-size="10" letter-spacing="6" fill="${ink}" opacity=".8">STUDIO · CHILE</text>`;
    const label = `<rect x="186" y="74" width="28" height="12" rx="2" fill="${ink}" opacity=".25"/>`;
    const vb = view === 'detail' ? '110 110 180 180' : '0 0 400 400';
    return `<svg viewBox="${vb}" role="img" aria-label="${esc(p.name)}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="${id}b" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#fafafa"/><stop offset="1" stop-color="#e6e6e6"/></radialGradient>
        <linearGradient id="${id}s" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".28" stop-color="#fff" stop-opacity=".08"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset=".8" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
      </defs>
      ${bare ? "" : `<rect width="400" height="400" fill="url(#${id}b)"/><ellipse cx="200" cy="372" rx="130" ry="9" fill="#000" opacity=".13"/>`}
      <path d="${shape}" fill="${c}"/>
      <path d="${shape}" fill="url(#${id}s)"/>
      <path d="M150 230q50 20 100 0M130 280q70 24 140 0" fill="none" stroke="#000" stroke-opacity=".07" stroke-width="10" stroke-linecap="round"/>
      <path d="${NECK}" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="9" stroke-linecap="round"/>
      ${view === 'back' ? back + label : front}
    </svg>`;
  }

  /* ---------- UI global ---------- */
  function toast(msg) {
    let t = $('.toast');
    if (!t) {
      t = document.createElement('div'); t.className = 'toast';
      // Sin esto el aviso aparece y desaparece sin que un lector de pantalla lo mencione.
      t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite');
      document.body.appendChild(t);
    }
    t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2400);
  }

  const BAG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 016 0v2"/></svg>';
  const SEARCH = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';

  function mountChrome() {
    const hdr = $('#hdr');
    if (hdr) hdr.innerHTML = `
      <a class="saltar" href="#principal">Saltar al contenido</a>
      <div class="announce">Despachamos a todo Chile</div>
      <header class="hdr"><div class="hdr-in">
        <a class="logo" href="/" aria-label="YOYO inicio"><img src="/img/bugui-logo.png" alt="elbugui" width="410" height="410"></a>
        <nav class="nav"><a href="/pedido.html">Seguir pedido</a></nav>
        <div class="hdr-r"><a class="icon-btn" href="/pedido.html" aria-label="Seguir pedido">${SEARCH}</a>
          <button class="icon-btn" id="openCart" aria-label="Abrir carrito">${BAG}<span class="badge" id="cartBadge"></span></button></div>
      </div></header>`;
    // Si la tienda cobra con la cuenta de prueba de Mercado Pago, se avisa arriba (no entra dinero real).
    if (hdr) loadShop().then((s) => {
      if (s.testMode && !$('.test-bar')) hdr.insertAdjacentHTML('afterbegin', '<div class="announce test-bar" style="background:#ffd23f;color:#111">Tienda en modo prueba: los pagos no son reales</div>');
    }).catch(() => {});
    const ftr = $('#ftr');
    if (ftr) ftr.innerHTML = `
      <footer class="ftr"><div class="ftr-in">
        <div><div class="logo"><img src="/img/logo.png" alt="YOYO" width="429" height="160" loading="lazy"></div><p>Poleras de algodón pesado, diseñadas y estampadas en Chile. Un proyecto de elbugui.</p></div>
        <div><h4>Tienda</h4><a href="/">Comprar</a><a href="/pedido.html">Seguir mi pedido</a><a href="/contacto.html">Contacto</a></div>
        <div><h4>Ayuda</h4><a href="/cambios.html">Cambios y devoluciones</a><a href="/terminos.html#envios">Envíos</a><a href="/pedido.html">Estado del pedido</a></div>
        <div><h4>Legal</h4><a href="/terminos.html">Términos y condiciones</a><a href="/privacidad.html">Política de privacidad</a><p>Pagos procesados por Mercado Pago.</p></div>
      </div><div class="copy"><span>© 2026 YOYO · elbugui. Todos los derechos reservados.</span><span class="made">Hecho en Chile</span></div></footer>`;

    document.body.insertAdjacentHTML('beforeend', `<div class="ov" id="ov"></div>
      <aside class="drawer" id="drawer" aria-label="Carrito" aria-hidden="true" inert>
        <div class="dr-head"><h3>Tu carrito</h3><button class="icon-btn" id="closeCart" aria-label="Cerrar">✕</button></div>
        <div class="dr-body" id="drBody"></div><div class="dr-foot" id="drFoot"></div></aside>`);
    // Destino del enlace de salto, sea cual sea el id que ya tenga esa página.
    const principal = document.querySelector('main');
    if (principal) { principal.setAttribute('tabindex', '-1'); if (!principal.id) principal.id = 'principal'; }
    $('.saltar')?.addEventListener('click', (e) => {
      if (!principal) return;
      e.preventDefault(); principal.focus(); principal.scrollIntoView({ block: 'start' });
    });
    $('#openCart')?.addEventListener('click', () => openDrawer(true));
    $('#closeCart').addEventListener('click', () => openDrawer(false));
    $('#ov').addEventListener('click', () => openDrawer(false));
    document.addEventListener('keydown', (e) => e.key === 'Escape' && openDrawer(false));
    $('#drBody').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return; const i = +b.dataset.i;
      const l = Cart.get()[i]; if (!l) return;
      if (b.dataset.act === 'inc') Cart.setQty(i, l.qty + 1); else if (b.dataset.act === 'dec') Cart.setQty(i, l.qty - 1); else Cart.remove(i);
    });
    document.addEventListener('cart:change', refresh);
    window.addEventListener('storage', refresh);
  }

  // Quién abrió el cajón, para devolverle el foco al cerrarlo.
  let abridor = null;

  function openDrawer(on) {
    const dr = $('#drawer');
    if (on && !dr.classList.contains('on')) abridor = document.activeElement;
    dr.classList.toggle('on', on); $('#ov').classList.toggle('on', on);
    dr.setAttribute('aria-hidden', String(!on));
    // El cajón cerrado sigue en la página (sale deslizándose, no se borra): inerte evita
    // que el tabulador entre en un panel que nadie ve.
    dr.toggleAttribute('inert', !on);
    document.body.style.overflow = on ? 'hidden' : '';
    // Marca para que lo flotante (el reproductor) se aparte mientras el carrito está abierto.
    document.body.classList.toggle('carro-abierto', !!on);
    // Con el cajón abierto, el resto de la página queda inerte. Antes el tabulador se
    // escapaba por detrás del velo y la persona se perdía en una página que no veía.
    for (const el of document.body.children) {
      if (el === dr || el.id === 'ov' || el.classList.contains('toast')) continue;
      el.toggleAttribute('inert', !!on);
    }
    if (on) $('#closeCart').focus();
    else {
      // Si quien abrió ya no está en la página, o no era enfocable (el cajón se abrió
      // por código y no por un toque), el foco vuelve al botón del carrito en vez de
      // quedar suelto al principio del documento.
      const vuelta = abridor && document.contains(abridor) && abridor !== document.body ? abridor : $('#openCart');
      vuelta?.focus();
      abridor = null;
    }
  }

  function priceOf(shop, l) { const p = shop.products.find((x) => x.id === l.id); return p ? p.price * l.qty : 0; }

  async function refresh() {
    const n = Cart.count(); const badge = $('#cartBadge');
    if (badge) {
      badge.textContent = n || ''; badge.dataset.n = n;
      // El número solo se ve; el botón tiene que decirlo también.
      badge.closest('button')?.setAttribute('aria-label', n ? `Abrir carrito, ${n} ${n === 1 ? 'artículo' : 'artículos'}` : 'Abrir carrito, vacío');
    }
    const body = $('#drBody'); if (!body) return;
    let shop; try { shop = await loadShop(); } catch { body.innerHTML = '<p class="empty">No se pudo cargar el carrito.</p>'; return; }
    // Se conserva el índice real del carrito (i): si un producto ya no está en el catálogo y se oculta,
    // los botones +/−/Eliminar seguirían apuntando a otra línea.
    const cart = Cart.get().map((l, i) => ({ ...l, i })).filter((l) => shop.products.some((p) => p.id === l.id));
    if (!cart.length) {
      body.innerHTML = '<div class="empty"><b>Tu carrito está vacío</b>Agrega una polera para comenzar.</div>';
      $('#drFoot').innerHTML = '<a class="btn block" href="/">Volver al producto</a>'; return;
    }
    body.innerHTML = cart.map((l) => lineHtml(shop, l, l.i)).join('');
    const sub = cart.reduce((s, l) => s + priceOf(shop, l), 0);
    $('#drFoot').innerHTML = `<div class="row-s big"><span>Subtotal</span><span>${clp(sub)}</span></div>
      <a class="btn block" href="/checkout.html">Finalizar compra</a><a class="btn ghost block" href="/carrito.html">Ver carrito</a>`;
  }

  // Hasta dónde puede subir una línea: el stock de esa talla, con el techo de 10 por línea.
  // Con el '+' apagado en el tope, nadie llega al pago con unidades que no existen.
  const tope = (p, l) => {
    const hay = p.stock ? p.stock[l.size] : undefined;
    return typeof hay === 'number' ? Math.min(10, hay) : 10; // sin dato de stock, el techo por línea
  };

  function lineHtml(shop, l, i, opts = {}) {
    const p = shop.products.find((x) => x.id === l.id); if (!p) return '';
    return `<div class="line"><a class="th" href="/producto.html?id=${esc(p.id)}">${tee(p)}</a>
      <div><div class="nm">${esc(p.name)}</div><div class="sub">${esc(p.category)} · Talla ${esc(l.size)}</div>
        <div class="qty"><button data-act="dec" data-i="${i}" aria-label="Quitar una unidad" ${l.qty <= 1 ? 'disabled title="Para sacarlo del carrito usa Eliminar"' : ''}>−</button><span>${l.qty}</span><button data-act="inc" data-i="${i}" aria-label="Agregar una unidad" ${l.qty >= tope(p, l) ? 'disabled title="No quedan más unidades de esta talla"' : ''}>+</button></div>
        <button class="rm" data-act="rm" data-i="${i}">Eliminar</button></div>
      <div class="pr">${clp(p.price * l.qty)}</div></div>`;
  }

  document.addEventListener('DOMContentLoaded', () => { mountChrome(); refresh(); });

  window.Y = { $, esc, clp, Cart, loadShop, tee, toast, openDrawer, lineHtml };
})();
