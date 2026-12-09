/* =========================================================
   DragoDocs AI — Efectos de la portada
   - Inclinación 3D de tarjetas con brillo que sigue al cursor
   - Galería 3D de pantallas (carrusel arrastrable, solo anima al moverse)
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
  // Solo se anima mientras se mueve y está a la vista; el oscurecido de las
  // pantallas laterales usa opacidad (no filtros) para no repintar.
  const ringEl = document.getElementById('screenRing');
  if (ringEl) {
    const items = Array.from(ringEl.querySelectorAll('.ring-item'));
    const dots = Array.from(document.querySelectorAll('.ring-dot'));
    const caption = document.getElementById('ringCaption');
    const scene = ringEl.parentElement;
    const n = items.length;
    const shades = items.map((it) => { const s = document.createElement('span'); s.className = 'ring-shade'; it.appendChild(s); return s; });
    const last = items.map(() => ({ t: '', o: '', s: '' }));
    let pos = 0, target = 0, dragging = false, lastX = 0, vel = 0, timer = 0, raf = 0, inView = false, w = 240;

    const wrap = (d) => { d = ((d % n) + n) % n; return d > n / 2 ? d - n : d; };
    const current = () => ((Math.round(target) % n) + n) % n;
    const measure = () => { w = items[0].offsetWidth || 240; };

    function render() {
      const gap = w * 0.78;
      for (let i = 0; i < n; i++) {
        const d = wrap(i - pos), ad = Math.abs(d);
        const x = (d * gap).toFixed(1), z = (-ad * w * 0.55).toFixed(1), ry = Math.max(-55, Math.min(55, -d * 38)).toFixed(2);
        const t = `translate3d(${x}px,0,${z}px) rotateY(${ry}deg)`;
        const o = Math.max(0, 1 - Math.max(0, ad - 1.6) * 1.2).toFixed(3);
        const sh = Math.min(0.62, ad * 0.3).toFixed(3);
        const L = last[i];
        if (L.t !== t) { items[i].style.transform = t; L.t = t; }
        if (L.o !== o) { items[i].style.opacity = o; L.o = o; }
        if (L.s !== sh) { shades[i].style.opacity = sh; L.s = sh; }
      }
    }
    function tick() {
      raf = 0;
      if (!dragging) {
        const diff = target - pos;
        if (REDUCED || Math.abs(diff) < 0.0015) pos = target; else pos += diff * 0.12;
      }
      render();
      if (dragging || pos !== target) raf = requestAnimationFrame(tick);
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    function mark() {
      const c = current();
      items.forEach((it, i) => it.classList.toggle('is-front', i === c));
      dots.forEach((d, i) => { d.classList.toggle('is-active', i === c); d.setAttribute('aria-selected', String(i === c)); });
      if (caption) caption.textContent = items[c].dataset.caption || '';
      if (window.dragoLive) window.dragoLive.front(items[c]);
    }
    function goTo(t) { target = t; mark(); kick(); restart(); }
    function go(delta) { goTo(Math.round(target) + delta); }
    function restart() {
      clearInterval(timer);
      if (!REDUCED && inView) timer = setInterval(() => {
        if (dragging || document.visibilityState !== 'visible') return;
        if (window.dragoLive && window.dragoLive.busy()) return; // espera a que termine la animación
        go(1);
      }, 4200);
    }

    scene.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; vel = 0; scene.setPointerCapture(e.pointerId); scene.classList.add('is-grabbing'); kick(); });
    scene.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX; lastX = e.clientX;
      pos -= dx / (w * 0.78); vel = dx; kick();
    });
    const end = () => {
      if (!dragging) return;
      dragging = false; scene.classList.remove('is-grabbing');
      goTo(Math.round(pos - vel * 0.04));
    };
    scene.addEventListener('pointerup', end); scene.addEventListener('pointercancel', end);
    items.forEach((it, i) => it.addEventListener('click', () => { if (Math.abs(vel) < 3) goTo(Math.round(target) + wrap(i - target)); }));

    document.getElementById('ringPrev')?.addEventListener('click', () => go(-1));
    document.getElementById('ringNext')?.addEventListener('click', () => go(1));
    dots.forEach((d, i) => d.addEventListener('click', () => goTo(Math.round(target) + wrap(i - target))));
    scene.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    });

    // Las imágenes se piden antes de llegar a la sección, para que no aparezcan a medias
    new IntersectionObserver(([en]) => {
      if (en.isIntersecting) items.forEach((it) => { const im = it.querySelector('img'); if (im) im.loading = 'eager'; });
    }, { rootMargin: '900px 0px' }).observe(scene);
    new IntersectionObserver(([en]) => { inView = en.isIntersecting; restart(); }, { threshold: 0.2 }).observe(scene);
    new ResizeObserver(() => { measure(); kick(); }).observe(scene);

    window.dragoRing = { next() { if (dragging || !inView || REDUCED) return false; go(1); return true; } };
    measure(); mark(); render();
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

  // ── Foco de luz que sigue al cursor (transform, sin repintar el fondo) ──
  const hero = document.getElementById('hero');
  if (hero && FINE && !REDUCED) {
    const spot = document.createElement('div');
    spot.className = 'hero-spot'; spot.setAttribute('aria-hidden', 'true');
    hero.prepend(spot);
    let sx = 0, sy = 0, tx = 0, ty = 0, sraf = 0;
    const place = () => { const r = hero.getBoundingClientRect(); tx = r.width * 0.7; ty = r.height * 0.4; sx = tx; sy = ty; spot.style.transform = `translate3d(${sx}px,${sy}px,0)`; };
    const step = () => {
      sx += (tx - sx) * 0.15; sy += (ty - sy) * 0.15;
      spot.style.transform = `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0)`;
      sraf = Math.abs(tx - sx) + Math.abs(ty - sy) > 0.5 ? requestAnimationFrame(step) : 0;
    };
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      tx = e.clientX - r.left; ty = e.clientY - r.top;
      if (!sraf) sraf = requestAnimationFrame(step);
    }, { passive: true });
    place();
  }
})();
