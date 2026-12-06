/* Efectos YO! YO! DOJO (GSAP).
   - Bandas "YO! YO! DOJO ⚡ ELBUGUI" sobre el pie de página, con desplazamiento lento y parejo.
   - El arte del dojo de la portada: entra con rebote, flota y se inclina siguiendo el mouse.
   Si GSAP no carga, o la persona prefiere menos movimiento, todo queda quieto y legible. */
(function () {
  const WORDS = 'YO! YO! DOJO ⚡ ';
  const BOLT = '<svg viewBox="0 0 64 128" aria-hidden="true"><path d="M40 0 4 74h24L16 128 60 46H35L48 0z"/></svg>';
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Segundos que tarda la banda en dar una vuelta completa: más alto = más lento.
  const MARQUEE_SECONDS = 120;

  /* ---------- bandas sobre el pie de página ---------- */
  const marquee = (rev) => `<div class="dojo-marquee${rev ? ' rev' : ''}"><span>${(WORDS + 'ELBUGUI ⚡ ').repeat(5)}</span><span>${(WORDS + 'ELBUGUI ⚡ ').repeat(5)}</span></div>`;
  const band = document.createElement('section');
  band.className = 'dojo-band';
  // El texto se repite 20 veces para que la cinta no tenga costuras. Es decoración:
  // sin esto un lector de pantalla recita 499 caracteres de "YO! YO! DOJO ⚡ ELBUGUI ⚡…".
  band.innerHTML = `<div aria-hidden="true">${marquee(false)}${marquee(true)}</div>`;
  const ftr = document.getElementById('ftr');
  if (ftr) ftr.before(band); else document.body.appendChild(band);

  /* ---------- arte de la portada ---------- */
  const stage = document.getElementById('homeStage');
  const art = stage && stage.querySelector('.home-art');
  if (stage) stage.insertAdjacentHTML('beforeend', Array.from({ length: 4 }, (_, i) => `<i class="dojo-bolt s${i}">${BOLT}</i>`).join(''));

  if (reduce || !window.gsap) return;
  const gsap = window.gsap;
  if (window.ScrollTrigger) gsap.registerPlugin(window.ScrollTrigger);

  /* bandas infinitas, siempre al mismo ritmo (ya no se aceleran con el scroll) */
  const cintas = [...document.querySelectorAll('.dojo-marquee')].map((row) => {
    const rev = row.classList.contains('rev');
    return gsap.fromTo(row.children, { xPercent: rev ? -100 : 0 }, { xPercent: rev ? 0 : -100, duration: MARQUEE_SECONDS, ease: 'none', repeat: -1 });
  });

  // Un movimiento que arranca solo y no termina necesita poder pararse desde la propia
  // página, no solo desde los ajustes del sistema (WCAG 2.2.2). El botón va fuera del
  // bloque aria-hidden para que sí se anuncie.
  if (cintas.length) {
    const pausa = document.createElement('button');
    pausa.type = 'button';
    pausa.className = 'dojo-pausa';
    let quieta = false;
    const pintar = () => {
      pausa.textContent = quieta ? '▶ Mover' : '❚❚ Pausar';
      pausa.setAttribute('aria-label', quieta ? 'Mover la cinta de texto' : 'Pausar la cinta de texto');
    };
    pausa.addEventListener('click', () => {
      quieta = !quieta;
      cintas.forEach((c) => c.paused(quieta));
      pintar();
    });
    pintar();
    band.appendChild(pausa);
  }

  if (!art) return;

  /* rayo: aparece, parpadea y se apaga */
  function strike(el) {
    return gsap.timeline()
      .set(el, { opacity: 0, transformOrigin: '50% 0%' })
      .to(el, { opacity: 1, scaleY: '+=0.15', duration: 0.06 })
      .to(el, { opacity: 0.25, duration: 0.05 })
      .to(el, { opacity: 1, duration: 0.05 })
      .to(el, { opacity: 0, duration: 0.5, ease: 'power2.out' });
  }
  const bolts = [...stage.querySelectorAll('.dojo-bolt')];

  /* entrada con rebote + flotar suave */
  const enter = () => {
    gsap.fromTo(art, { scale: 0.35, rotation: -14, opacity: 0 }, { scale: 1, rotation: 0, opacity: 1, duration: 1.4, ease: 'elastic.out(1, 0.45)' });
    bolts.forEach((b, i) => gsap.delayedCall(0.15 + i * 0.12, () => strike(b)));
    gsap.to(art, { y: -12, rotation: 1.5, duration: 2.2, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 1.4 });
  };
  enter();

  /* se inclina siguiendo el mouse y suelta rayos al hacer clic */
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    gsap.to(art, { rotationY: x * 18, rotationX: -y * 14, transformPerspective: 800, duration: 0.6, ease: 'power2.out' });
  });
  stage.addEventListener('pointerleave', () => gsap.to(art, { rotationY: 0, rotationX: 0, duration: 0.8 }));
  stage.addEventListener('click', () => { bolts.forEach((b) => strike(b)); gsap.fromTo(art, { scale: 0.92 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1.2, 0.4)' }); });
})();
