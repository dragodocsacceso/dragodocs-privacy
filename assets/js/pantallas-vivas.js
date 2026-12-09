/* =========================================================
   DragoDocs AI — Pantallas vivas de la galería
   Recrean dos pantallas reales de la app y las animan:
   - Chat con Drago AI: se escribe la pregunta, «Pensando…»
     con el brillo de colores y la respuesta va apareciendo.
   - Crear presentación: en el editor de PowerPoint se abre el
     panel de Drago AI, se escribe el tema, se pulsa Generar y
     van saliendo las diapositivas reales.
   Solo se animan cuando están al frente de la galería y a la
   vista; el resto del tiempo muestran el resultado final.
   ========================================================= */
(function () {
  'use strict';
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const IMG = 'assets/images/';

  const I = {
    history: 'M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
    add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
    clip: 'M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5a2.5 2.5 0 0 1 5 0v10.5c0 .55-.45 1-1 1s-1-.45-1-1V6H10v9.5a2.5 2.5 0 0 0 5 0V5c0-2.21-1.79-4-4-4S7 2.79 7 5v12.5c0 3.04 2.46 5.5 5.5 5.5s5.5-2.46 5.5-5.5V6h-1.5z',
    mic: 'M12 14c1.66 0 2.99-1.34 2.99-3L15 5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z',
    send: 'M2.01 21L23 12 2.01 3 2 10l15 2-15 2z',
    back: 'M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z',
    undo: 'M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z',
    redo: 'M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z',
    check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    spark: 'M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9zm-7.5.5L9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5zM19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z',
    more: 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
  };
  const svg = (k, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`;
  const status = (dark) => `<div class="ls-status${dark ? ' is-dark' : ''}"><span>9:41</span><span class="ls-sys"><i class="ls-wifi"></i><i class="ls-net"></i><i class="ls-bat"></i></span></div>`;

  // ── Chat con Drago AI ────────────────────────────────────────────────────
  const QUESTION = 'Explícame de forma sencilla qué es la fotosíntesis';
  const ANSWER = [
    ['p', 'La **fotosíntesis** es la forma en que las plantas fabrican su propio alimento con la luz del sol.'],
    ['li', '**Luz:** las hojas la atrapan gracias a la clorofila.'],
    ['li', '**Agua y aire:** toman agua por la raíz y CO₂ del aire.'],
    ['li', '**Resultado:** producen azúcar para crecer y liberan oxígeno.'],
    ['p', 'Por eso las plantas son clave para que podamos respirar.'],
  ];
  function answerHtml() {
    // Cada palabra es un <span class="w"> para ir apareciendo; **texto** va en negritas
    const words = (text) => text.split('**').map((seg, k) => seg.split(' ').filter(Boolean)
      .map((w) => `<span class="w">${k % 2 ? `<b>${w}</b>` : w} </span>`).join('')).join('');
    let html = '', list = false;
    ANSWER.forEach(([tag, text]) => {
      if (tag === 'li' && !list) { html += '<ul>'; list = true; }
      if (tag !== 'li' && list) { html += '</ul>'; list = false; }
      html += tag === 'li' ? `<li>${words(text)}</li>` : `<p>${words(text)}</p>`;
    });
    if (list) html += '</ul>';
    return html;
  }
  function buildChat(root) {
    root.innerHTML = `
      <div class="ls ls-chat">
        ${status(false)}
        <div class="ls-chat-head">
          <img class="ls-av" src="${IMG}logo-120.webp" alt="" width="60" height="60">
          <b>Drago AI</b>
          <span class="ls-badge">2/2</span>
          ${svg('history', 'ls-ic')}${svg('add', 'ls-ic is-blue')}
        </div>
        <div class="ls-msgs">
          <div class="ls-user">${QUESTION}</div>
          <div class="ls-think"><i class="ls-spin"></i>Pensando…</div>
          <div class="ls-ai">${answerHtml()}</div>
        </div>
        <div class="ls-input">
          ${svg('clip', 'ls-ic')}${svg('mic', 'ls-ic')}
          <span class="ls-field"><span class="ls-typed"></span><span class="ls-ph">Escribe o dicta…</span></span>
          <span class="ls-send">${svg('send')}</span>
        </div>
        <div class="ls-glow"></div>
        <div class="ls-home"></div>
      </div>`;
    const s = root.querySelector('.ls-chat');
    const typed = s.querySelector('.ls-typed');
    const words = Array.from(s.querySelectorAll('.ls-ai .w'));
    const msgs = s.querySelector('.ls-msgs');
    return {
      final() {
        s.className = 'ls ls-chat st-sent st-answer';
        typed.textContent = '';
        words.forEach((w) => w.classList.add('on'));
      },
      reset() {
        s.className = 'ls ls-chat';
        typed.textContent = '';
        words.forEach((w) => w.classList.remove('on'));
        msgs.scrollTop = 0;
      },
      steps() {
        const st = [];
        let t = 400;
        for (let i = 1; i <= QUESTION.length; i++) { const k = i; st.push([t, () => { typed.textContent = QUESTION.slice(0, k); s.classList.add('st-typing'); }]); t += 34; }
        st.push([t + 250, () => s.classList.add('st-ready')]);
        st.push([t + 650, () => { typed.textContent = ''; s.classList.remove('st-typing', 'st-ready'); s.classList.add('st-sent'); }]);
        st.push([t + 950, () => s.classList.add('st-think')]);
        t += 2900;
        st.push([t, () => { s.classList.remove('st-think'); s.classList.add('st-answer'); }]);
        t += 250;
        words.forEach((w, i) => st.push([t + i * 58, () => w.classList.add('on')]));
        t += words.length * 58;
        st.push([t + 4200, null]); // fin del ciclo
        return st;
      },
    };
  }

  // ── Crear presentación en el editor de PowerPoint ───────────────────────
  const TOPIC = 'El reciclaje';
  const SLIDES = 7;
  function buildPpt(root) {
    const thumbs = Array.from({ length: SLIDES }, (_, i) => `<div class="ls-th" style="--i:${i}"><img src="${IMG}app/diapos/d${i + 1}.webp" alt="" width="480" height="270" loading="lazy" decoding="async"><em>${i + 1}</em></div>`).join('');
    const mains = Array.from({ length: SLIDES }, (_, i) => `<img class="ls-main-img" src="${IMG}app/diapos/d${i + 1}.webp" alt="" width="480" height="270" loading="lazy" decoding="async">`).join('');
    root.innerHTML = `
      <div class="ls ls-ppt">
        ${status(true)}
        <div class="ls-bar">
          ${svg('back', 'ls-ic')}
          <div class="ls-title"><b class="ls-doc">Presentación</b><span class="ls-state"><i></i><span class="ls-state-t">Editando</span></span></div>
          ${svg('undo', 'ls-ic')}${svg('redo', 'ls-ic')}
          <span class="ls-listo">${svg('check')}Listo</span>
          ${svg('more', 'ls-ic')}
        </div>
        <div class="ls-canvas">
          <div class="ls-main"><div class="ls-blank"><span>Haz clic para agregar un título</span><small>Haz clic para agregar un subtítulo</small></div>${mains}</div>
          <div class="ls-thumbs"><div class="ls-th ls-th-blank"><em>1</em></div>${thumbs}</div>
        </div>
        <div class="ls-scrim"></div>
        <div class="ls-sheet">
          <div class="ls-sh-head">
            <div class="ls-sh-top">${svg('spark', 'ls-ic')}<b>Drago AI</b>${svg('close', 'ls-ic ls-x')}</div>
            <small>Sin selección · lo nuevo irá donde está el cursor</small>
          </div>
          <div class="ls-sh-body">
            <h4>Crear presentación</h4>
            <div class="ls-tf"><span class="ls-typed"></span><span class="ls-ph">Tema de la presentación (ej.: el sistema solar)</span></div>
            <p class="ls-lbl">Número de diapositivas</p>
            <div class="ls-chips"><span>3</span><span class="on">5</span></div>
            <p class="ls-note">Con Premium puedes generar hasta 50 diapositivas por solicitud.</p>
            <p class="ls-lbl">Animaciones</p>
            <div class="ls-chips"><span class="on">Suave</span><span>Dinámica</span><span>Zoom</span><span>Deslizar</span><span>Barrido</span><span>Sin animación</span></div>
            <div class="ls-btns"><span class="ls-btn">Volver</span><span class="ls-btn ls-gen">${svg('spark')}<span class="ls-gen-t">Generar</span><i class="ls-spin"></i></span></div>
          </div>
        </div>
        <div class="ls-toast">${svg('check')}Presentación lista · ${SLIDES} diapositivas</div>
        <div class="ls-home"></div>
      </div>`;
    const s = root.querySelector('.ls-ppt');
    const typed = s.querySelector('.ls-typed');
    const doc = s.querySelector('.ls-doc');
    const stateT = s.querySelector('.ls-state-t');
    const mainImgs = Array.from(s.querySelectorAll('.ls-main-img'));
    const ths = Array.from(s.querySelectorAll('.ls-th:not(.ls-th-blank)'));
    const show = (k) => {
      mainImgs.forEach((im, i) => im.classList.toggle('on', i === k));
      ths.forEach((th, i) => th.classList.toggle('cur', i === k));
    };
    return {
      final() {
        s.className = 'ls ls-ppt st-made';
        doc.textContent = TOPIC; stateT.textContent = 'Guardado'; typed.textContent = '';
        ths.forEach((th) => th.classList.add('in'));
        show(0);
      },
      // Estado para la imagen fija: panel abierto con el tema escrito
      sheetShot() {
        s.className = 'ls ls-ppt st-sheet st-ready';
        doc.textContent = 'Presentación'; stateT.textContent = 'Editando'; typed.textContent = TOPIC;
        ths.forEach((th) => th.classList.remove('in')); show(-1);
      },
      reset() {
        s.className = 'ls ls-ppt';
        doc.textContent = 'Presentación'; stateT.textContent = 'Editando'; typed.textContent = '';
        ths.forEach((th) => th.classList.remove('in'));
        show(-1);
      },
      steps() {
        const st = [];
        st.push([350, () => s.classList.add('st-sheet')]);
        let t = 1150;
        for (let i = 1; i <= TOPIC.length; i++) { const k = i; st.push([t, () => { typed.textContent = TOPIC.slice(0, k); }]); t += 85; }
        st.push([t + 200, () => s.classList.add('st-ready')]);
        st.push([t + 900, () => s.classList.add('st-press')]);
        st.push([t + 1100, () => { s.classList.remove('st-press'); s.classList.add('st-gen'); }]);
        t += 3000;
        st.push([t, () => { s.classList.remove('st-sheet', 'st-gen', 'st-ready'); s.classList.add('st-made'); doc.textContent = TOPIC; stateT.textContent = 'Guardando…'; }]);
        ths.forEach((th, i) => st.push([t + 250 + i * 200, () => th.classList.add('in')]));
        st.push([t + 300, () => show(0)]);
        st.push([t + 1500, () => { s.classList.add('st-toast'); stateT.textContent = 'Guardado'; }]);
        st.push([t + 3600, () => s.classList.remove('st-toast')]);
        for (let k = 1; k < SLIDES; k++) st.push([t + 1700 + k * 1000, () => show(k)]);
        st.push([t + 1700 + SLIDES * 1000 + 900, null]);
        return st;
      },
    };
  }

  // ── Motor: reproduce la pantalla del frente, en bucle, solo a la vista ──
  const BUILDERS = { chat: buildChat, ppt: buildPpt };
  const lives = [];
  document.querySelectorAll('[data-live]').forEach((fig) => {
    const b = BUILDERS[fig.dataset.live];
    if (!b) return;
    const host = document.createElement('div');
    host.className = 'live-host';
    fig.appendChild(host);
    const api = b(host);
    api.final();
    fig.classList.add('is-live');
    lives.push({ fig, api, timers: [], playing: false });
  });
  // Página de captura (imagen fija del teléfono 3D)
  window.dragoLiveShot = (kind) => {
    const l = lives.find((x) => x.fig.dataset.live === (kind === 'sheet' ? 'ppt' : kind));
    if (!l) return false;
    if (kind === 'sheet') l.api.sheetShot(); else l.api.final();
    return true;
  };
  if (!lives.length) return;

  const scene = document.querySelector('.ring-scene');
  let inView = false, frontFig = null;

  function stop(l) { l.timers.forEach(clearTimeout); l.timers = []; l.playing = false; }
  function play(l) {
    stop(l);
    l.playing = true; l.done = false;
    l.api.reset();
    const st = l.api.steps();
    st.forEach(([t, fn]) => {
      l.timers.push(setTimeout(() => {
        if (fn) fn();
        else if (l.playing) {
          // Al terminar: la galería pasa a la siguiente pantalla (si nadie la está moviendo);
          // si no avanza, la animación vuelve a empezar.
          l.done = true;
          if (window.dragoRing && window.dragoRing.next()) return;
          play(l);
        }
      }, t));
    });
  }
  function sync() {
    lives.forEach((l) => {
      const active = !REDUCED && inView && l.fig === frontFig && document.visibilityState === 'visible';
      if (active && !l.playing) play(l);
      if (!active && l.playing) { stop(l); l.api.final(); }
    });
  }
  if (scene) new IntersectionObserver(([en]) => { inView = en.isIntersecting; sync(); }, { threshold: 0.35 }).observe(scene);
  document.addEventListener('visibilitychange', sync);
  window.dragoLive = {
    front(fig) { frontFig = fig; sync(); },
    // La galería no avanza sola mientras una pantalla viva está a media animación
    busy() { return lives.some((l) => l.playing && !l.done); },
  };
})();
