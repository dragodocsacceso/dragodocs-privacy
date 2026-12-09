/* =========================================================
   DragoDocs AI — Efectos de la portada
   - Inclinación 3D de tarjetas con brillo que sigue al cursor
   - Galería 3D de pantallas (carrusel en anillo, arrastrable)
   - Contadores animados y barra de progreso de lectura
   - Etiqueta de la pantalla que muestra el teléfono 3D
   Sin librerías. Respeta «reducir movimiento».
   ========================================================= */
(function () {
  'use strict';
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = window.matchMedia('(pointer: fine)').matches;

  // ── Barra de progreso de lectura ───────────────────────────────────────────
  const bar = document.getElementById('readProgress');
  if (bar) {
    const upd = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = `scaleX(${h > 0 ? window.scrollY / h : 0})`;
    };
    window.addEventListener('scroll', upd, { passive: true }); upd();
  }

  // ── Inclinación 3D de tarjetas ─────────────────────────────────────────────
  if (FINE && !REDUCED) {
    document.querySelectorAll('[data-tilt]').forEach((el) => {
      const max = Number(el.dataset.tilt) || 8;
      let raf = 0;
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          el.style.setProperty('--rx', `${(0.5 - py) * max}deg`);
          el.style.setProperty('--ry', `${(px - 0.5) * max}deg`);
          el.style.setProperty('--gx', `${px * 100}%`);
          el.style.setProperty('--gy', `${py * 100}%`);
          el.classList.add('is-tilting');
        });
      });
      el.addEventListener('pointerleave', () => {
        cancelAnimationFrame(raf);
        el.classList.remove('is-tilting');
        el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg');
      });
    });
  }

  // ── Contadores ─────────────────────────────────────────────────────────────
  const counters = document.querySelectorAll('[data-count]');
  if (counters.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        const el = en.target, end = Number(el.dataset.count), suffix = el.dataset.suffix || '';
        if (REDUCED) { el.textContent = end + suffix; return; }
        const t0 = performance.now(), dur = 1400;
        const step = (now) => {
          const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 4);
          el.textContent = Math.round(end * e) + suffix;
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }, { threshold: 0.4 });
    counters.forEach((c) => io.observe(c));
  }

  // ── Galería 3D (coverflow circular, arrastrable) ──────────────────────────
  const ringEl = document.getElementById('screenRing');
  if (ringEl) {
    const items = Array.from(ringEl.querySelectorAll('.ring-item'));
    const dots = Array.from(document.querySelectorAll('.ring-dot'));
    const caption = document.getElementById('ringCaption');
    const n = items.length;
    let pos = 0, target = 0, dragging = false, lastX = 0, vel = 0, timer = 0;

    const wrap = (d) => { d = ((d % n) + n) % n; return d > n / 2 ? d - n : d; };
    const current = () => ((Math.round(target) % n) + n) % n;

    function render() {
      const w = items[0].offsetWidth || 240;
      const gap = w * 0.78;
      items.forEach((it, i) => {
        const d = wrap(i - pos), ad = Math.abs(d);
        const x = d * gap, z = -ad * w * 0.55, ry = Math.max(-55, Math.min(55, -d * 38));
        it.style.transform = `translateX(${x}px) translateZ(${z}px) rotateY(${ry}deg)`;
        it.style.zIndex = String(100 - Math.round(ad * 10));
        it.style.opacity = String(Math.max(0, 1 - Math.max(0, ad - 1.6) * 1.2));
        it.style.filter = `brightness(${1 - Math.min(ad, 2) * 0.22}) saturate(${1 - Math.min(ad, 2) * 0.12})`;
      });
    }
    function mark() {
      const c = current();
      items.forEach((it, i) => it.classList.toggle('is-front', i === c));
      dots.forEach((d, i) => { d.classList.toggle('is-active', i === c); d.setAttribute('aria-selected', String(i === c)); });
      if (caption) caption.textContent = items[c].dataset.caption || '';
    }
    function go(delta) { target = Math.round(target) + delta; mark(); restart(); }
    function restart() {
      clearInterval(timer);
      if (!REDUCED) timer = setInterval(() => { if (!dragging && document.visibilityState === 'visible') go(1); }, 3800);
    }
    function loop() {
      if (!dragging) pos += (target - pos) * (REDUCED ? 1 : 0.09);
      render();
      requestAnimationFrame(loop);
    }

    const scene = ringEl.parentElement;
    scene.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; vel = 0; scene.setPointerCapture(e.pointerId); scene.classList.add('is-grabbing'); });
    scene.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX; lastX = e.clientX;
      pos -= dx / ((items[0].offsetWidth || 240) * 0.78); vel = dx;
    });
    const end = () => {
      if (!dragging) return;
      dragging = false; scene.classList.remove('is-grabbing');
      target = Math.round(pos - vel * 0.04); mark(); restart();
    };
    scene.addEventListener('pointerup', end); scene.addEventListener('pointercancel', end);
    items.forEach((it, i) => it.addEventListener('click', () => { if (Math.abs(vel) < 3) { target = Math.round(target) + wrap(i - target); mark(); restart(); } }));

    document.getElementById('ringPrev')?.addEventListener('click', () => go(-1));
    document.getElementById('ringNext')?.addEventListener('click', () => go(1));
    dots.forEach((d, i) => d.addEventListener('click', () => { target = Math.round(target) + wrap(i - target); mark(); restart(); }));
    scene.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    });

    mark(); restart(); loop();
  }

  // ── Etiqueta de la pantalla del teléfono 3D ───────────────────────────────
  const stage = document.getElementById('heroStage');
  const label = document.getElementById('heroScreenLabel');
  if (stage && label) {
    const names = (label.dataset.names || '').split('|');
    stage.addEventListener('screenchange', (e) => {
      label.classList.remove('is-in');
      setTimeout(() => { label.textContent = names[e.detail] || ''; label.classList.add('is-in'); }, 220);
    });
  }

  // ── Brillo que sigue al cursor en el fondo del hero ───────────────────────
  const hero = document.getElementById('hero');
  if (hero && FINE && !REDUCED) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      hero.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
      hero.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
    }, { passive: true });
  }
})();
