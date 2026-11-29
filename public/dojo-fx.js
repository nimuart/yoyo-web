/* Efectos YO! YO! DOJO para la página de la polera (GSAP).
   - Fondo: filas de "YO! YO! DOJO" en contorno que se deslizan (más rápido al hacer scroll) y rayos que caen.
   - Banda bajo el producto: el arte DOJO entra con rebote, flota y reacciona al mouse.
   - Al agregar al carrito: tormenta de rayos.
   Si GSAP no carga o la persona prefiere menos movimiento, todo queda estático. */
(function () {
  const ART = '/img/dojo-arte.png';
  const WORDS = 'YO! YO! DOJO ⚡ ';
  const BOLT = '<svg viewBox="0 0 64 128" aria-hidden="true"><path d="M40 0 4 74h24L16 128 60 46H35L48 0z"/></svg>';
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- fondo ---------- */
  const bg = document.createElement('div');
  bg.className = 'dojo-bg';
  bg.setAttribute('aria-hidden', 'true');
  bg.innerHTML = '<div class="dojo-rows">' + [0, 1, 2, 3, 4, 5, 6].map((i) =>
    `<div class="dojo-row${i % 2 ? ' rev' : ''}"><span>${WORDS.repeat(6)}</span><span>${WORDS.repeat(6)}</span></div>`).join('') + '</div>' +
    '<div class="dojo-sky">' + Array.from({ length: 6 }, () => `<i class="dojo-bolt">${BOLT}</i>`).join('') + '</div>';
  document.body.prepend(bg);

  /* ---------- banda ---------- */
  const marquee = (rev) => `<div class="dojo-marquee${rev ? ' rev' : ''}"><span>${(WORDS + 'ELBUGUI ⚡ ').repeat(5)}</span><span>${(WORDS + 'ELBUGUI ⚡ ').repeat(5)}</span></div>`;
  const band = document.createElement('section');
  band.className = 'dojo-band';
  band.setAttribute('aria-label', 'YO! YO! DOJO');
  band.innerHTML = marquee(false) +
    `<div class="dojo-stage">
       <img class="dojo-art" src="${ART}" alt="YO! YO! DOJO" loading="lazy">
       <p class="dojo-fallback">YO! YO!<br>DOJO</p>
       ${Array.from({ length: 4 }, (_, i) => `<i class="dojo-bolt s${i}">${BOLT}</i>`).join('')}
       <p class="dojo-tag">Pieza de colección · Tributo a la primera merch del dojo</p>
     </div>` + marquee(true);
  const ftr = document.getElementById('ftr');
  if (ftr) ftr.before(band); else document.body.appendChild(band);
  const art = band.querySelector('.dojo-art');
  // Si todavía no subes el arte, se usa el texto de respaldo.
  art.addEventListener('error', () => band.classList.add('no-art'));
  art.addEventListener('load', () => band.classList.remove('no-art'));

  if (reduce || !window.gsap) return;
  const gsap = window.gsap;
  if (window.ScrollTrigger) gsap.registerPlugin(window.ScrollTrigger);
  const rand = gsap.utils.random;

  /* filas y marquesinas infinitas */
  const loops = [];
  document.querySelectorAll('.dojo-row, .dojo-marquee').forEach((row, i) => {
    const rev = row.classList.contains('rev');
    const speed = row.classList.contains('dojo-marquee') ? 22 : 60 + i * 6;
    loops.push(gsap.fromTo(row.children, { xPercent: rev ? -100 : 0 }, { xPercent: rev ? 0 : -100, duration: speed, ease: 'none', repeat: -1 }));
  });

  /* al hacer scroll todo se acelera y luego vuelve a su ritmo */
  if (window.ScrollTrigger) {
    window.ScrollTrigger.create({
      start: 0, end: 'max',
      onUpdate(self) {
        const boost = 1 + Math.min(Math.abs(self.getVelocity()) / 250, 8);
        loops.forEach((t) => gsap.to(t, { timeScale: boost, duration: 0.15, overwrite: true, onComplete: () => gsap.to(t, { timeScale: 1, duration: 1.2 }) }));
      },
    });
    gsap.to('.dojo-rows', { yPercent: -12, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 1 } });
  }

  /* rayo: aparece, parpadea y se apaga */
  function strike(el, place) {
    if (place) gsap.set(el, { left: rand(2, 88) + '%', top: rand(5, 75) + '%', rotation: rand(-25, 25), scale: rand(0.6, 1.4) });
    return gsap.timeline()
      .set(el, { opacity: 0, transformOrigin: '50% 0%' })
      .to(el, { opacity: 1, scaleY: '+=0.15', duration: 0.06 })
      .to(el, { opacity: 0.25, duration: 0.05 })
      .to(el, { opacity: 1, duration: 0.05 })
      .to(el, { opacity: 0, duration: 0.5, ease: 'power2.out' });
  }
  const skyBolts = [...bg.querySelectorAll('.dojo-bolt')];
  (function storm() {
    strike(skyBolts[Math.floor(rand(0, skyBolts.length))], true);
    gsap.delayedCall(rand(1.2, 3.5), storm);
  })();

  /* banda: entrada con rebote + flotar + inclinación con el mouse */
  const stage = band.querySelector('.dojo-stage');
  const hero = () => band.classList.contains('no-art') ? band.querySelector('.dojo-fallback') : art;
  const stageBolts = [...stage.querySelectorAll('.dojo-bolt')];
  const enter = () => {
    gsap.fromTo(hero(), { scale: 0.35, rotation: -14, opacity: 0 }, { scale: 1, rotation: 0, opacity: 1, duration: 1.4, ease: 'elastic.out(1, 0.45)' });
    stageBolts.forEach((b, i) => gsap.delayedCall(0.15 + i * 0.12, () => strike(b, false)));
    gsap.fromTo(band.querySelector('.dojo-tag'), { y: 20, opacity: 0 }, { y: 0, opacity: 1, delay: 0.6, duration: 0.6 });
    gsap.to(hero(), { y: -12, rotation: 1.5, duration: 2.2, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 1.4 });
  };
  if (window.ScrollTrigger) window.ScrollTrigger.create({ trigger: band, start: 'top 80%', once: true, onEnter: enter });
  else enter();

  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    gsap.to(hero(), { rotationY: x * 18, rotationX: -y * 14, transformPerspective: 800, duration: 0.6, ease: 'power2.out' });
  });
  stage.addEventListener('pointerleave', () => gsap.to(hero(), { rotationY: 0, rotationX: 0, duration: 0.8 }));
  stage.addEventListener('click', () => { stageBolts.forEach((b) => strike(b, false)); gsap.fromTo(hero(), { scale: 0.92 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1.2, 0.4)' }); });

  /* al agregar al carrito: tormenta */
  let last = (window.Y && window.Y.Cart) ? window.Y.Cart.count() : 0;
  document.addEventListener('cart:change', () => {
    const now = window.Y && window.Y.Cart ? window.Y.Cart.count() : 0;
    if (now > last) skyBolts.forEach((b, i) => gsap.delayedCall(i * 0.08, () => strike(b, true)));
    last = now;
  });
})();
