/* =========================================================
   DragoDocs AI — Escena 3D de la portada (Three.js)
   Teléfono modelado como uno real (marco de aluminio, cristal,
   módulo de cámara trasero, botones, puerto y bocina) con las
   pantallas reales de la app. Documentos que orbitan y polvo de
   estrellas. Reacciona al ratón, al dedo y al desplazamiento.

   Rendimiento:
   - Arranca cuando la página ya cargó (no compite con el texto) y
     prepara los sombreadores en segundo plano (no congela la página).
   - Reflejos con un estudio ligero dibujado en un lienzo pequeño.
   - Resolución adaptable: baja sola si el equipo no llega a ~50 fps.
   - Materiales ligeros; solo la tapa trasera usa barniz.
   - Se detiene fuera de pantalla y con la pestaña oculta.
   ========================================================= */

import * as THREE from 'three';

const stage = document.getElementById('heroStage');
const canvas = document.getElementById('hero3d');
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SMALL = window.matchMedia('(max-width: 700px)').matches;
const WEAK = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3;

const SCREENS = [
  'assets/images/app/inicio-claro.webp',
  'assets/images/app/drago-ai-chat.webp',
  'assets/images/app/inicio-oscuro.webp',
  'assets/images/app/premium.webp',
  'assets/images/app/crear-presentacion.webp',
];

function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2')) || !!c.getContext('webgl');
  } catch { return false; }
}

function whenIdle(fn) {
  const go = () => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 700 }) : setTimeout(fn, 60));
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
}

if (stage && canvas) {
  if (webglOk()) whenIdle(start);
  else stage.classList.add('is-3d-off');
}

// Rectángulo redondeado (para cristal, pantalla, tapa y módulo de cámara)
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
function flatShape(w, h, r, seg = 10) {
  const g = new THREE.ShapeGeometry(roundedRect(w, h, r), seg);
  // UV de 0 a 1 sobre todo el rectángulo
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}
function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function start() {
  const DPR_MAX = WEAK ? 1.1 : SMALL ? 1.35 : 1.75;
  let dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  // Estudio fotográfico ligero (fondo oscuro con cajas de luz) para los reflejos del metal
  const env = canvasTex(256, 128, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#30366a'); bg.addColorStop(0.48, '#11132a'); bg.addColorStop(1, '#04050b');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const box = (x, y, bw, bh, c, a) => { g.globalAlpha = a; g.fillStyle = c; g.fillRect(x, y, bw, bh); };
    box(18, 26, 54, 28, '#ffffff', 0.95);
    box(104, 18, 34, 44, '#a6ecff', 0.85);
    box(170, 32, 64, 20, '#cdb8ff', 0.9);
    box(0, 66, 256, 3, '#5b6cff', 0.6);
    g.globalAlpha = 1;
  });
  env.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = env;
  scene.environmentIntensity = 0.85;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camera.position.set(0, 0.15, 12);

  scene.add(new THREE.AmbientLight(0x8890ff, 0.4));
  const keyLight = new THREE.PointLight(0x00f0ff, 36, 30); keyLight.position.set(-5, 4, 6); scene.add(keyLight);
  const rimLight = new THREE.PointLight(0x9d4edd, 55, 30); rimLight.position.set(5, -2, -3); scene.add(rimLight);
  const fill = new THREE.DirectionalLight(0xffffff, 1.3); fill.position.set(2, 5, 8); scene.add(fill);
  const back = new THREE.DirectionalLight(0xbfd4ff, 1.1); back.position.set(-3, 3, -7); scene.add(back);

  const world = new THREE.Group();
  scene.add(world);

  // ── Teléfono ───────────────────────────────────────────────────────────────
  // Proporciones de un teléfono real de 6.5": 74.4 × 160 × 7.6 mm.
  const phone = new THREE.Group();
  world.add(phone);
  const PW = 2.34, PH = 5.03, PD = 0.25, R = 0.34;
  const BEV = 0.045;                       // biselado del marco
  const FW = PW - BEV * 2, FH = PH - BEV * 2, FR = R - BEV;

  const metal = new THREE.MeshStandardMaterial({ color: 0x3a3e52, metalness: 1, roughness: 0.32 });
  const metalLight = new THREE.MeshStandardMaterial({ color: 0x6b7090, metalness: 1, roughness: 0.28 });
  const black = new THREE.MeshBasicMaterial({ color: 0x020203 });

  // Marco: rectángulo redondeado extruido con biselado (cantos suaves como un teléfono real)
  const depth = PD - BEV * 2;
  const frameGeo = new THREE.ExtrudeGeometry(roundedRect(FW, FH, FR), {
    depth, bevelEnabled: true, bevelThickness: BEV, bevelSize: BEV, bevelSegments: 4, curveSegments: 14,
  });
  frameGeo.translate(0, 0, -depth / 2);
  const chassis = new THREE.Mesh(frameGeo, [new THREE.MeshStandardMaterial({ color: 0x07070b, roughness: 0.4 }), metal]);
  phone.add(chassis);

  // Cristal frontal negro (los bordes que rodean la pantalla)
  const glass = new THREE.Mesh(flatShape(FW, FH, FR), new THREE.MeshStandardMaterial({ color: 0x030306, metalness: 0.2, roughness: 0.06 }));
  glass.position.z = PD / 2 + 0.001;
  phone.add(glass);

  // Pantalla con bordes delgados
  const SB = 0.07, SW = FW - SB * 2, SH = FH - SB * 2;
  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  // Las pantallas se descargan de una en una, justo antes de mostrarse
  const textures = new Array(SCREENS.length);
  function tex(i) {
    if (!textures[i]) {
      const t = loader.load(SCREENS[i], () => { t.userData.ok = true; if (REDUCED) renderer.render(scene, camera); });
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(4, maxAniso);
      textures[i] = t;
    }
    return textures[i];
  }
  tex(0);
  const screenMat = new THREE.ShaderMaterial({
    uniforms: { tA: { value: tex(0) }, tB: { value: tex(0) }, uMix: { value: -1 }, uShine: { value: -1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; uniform float uShine; varying vec2 vUv;
      void main(){
        float edge = smoothstep(uMix - 0.08, uMix + 0.08, (vUv.y * 0.75 + (1.0 - vUv.x) * 0.25));
        vec3 col = mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, edge);
        float d = abs((vUv.x + vUv.y * 0.6) - uShine);
        col += vec3(0.55, 0.8, 1.0) * smoothstep(0.09, 0.0, d) * 0.16;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
  });
  const screen = new THREE.Mesh(flatShape(SW, SH, FR - 0.05, 14), screenMat);
  screen.position.z = PD / 2 + 0.002;
  phone.add(screen);

  // Cámara frontal perforada + auricular
  const punch = new THREE.Group();
  const pRing = new THREE.Mesh(new THREE.CircleGeometry(0.068, 28), new THREE.MeshBasicMaterial({ color: 0x15161c }));
  const pHole = new THREE.Mesh(new THREE.CircleGeometry(0.055, 28), black);
  const pGlint = new THREE.Mesh(new THREE.CircleGeometry(0.016, 12), new THREE.MeshBasicMaterial({ color: 0x3949ab }));
  pHole.position.z = 0.0005; pGlint.position.set(0.018, 0.018, 0.001);
  punch.add(pRing, pHole, pGlint);
  punch.position.set(0, SH / 2 - 0.16, PD / 2 + 0.003);
  phone.add(punch);
  const ear = new THREE.Mesh(flatShape(0.46, 0.02, 0.01, 4), new THREE.MeshBasicMaterial({ color: 0x1a1b22 }));
  ear.position.set(0, FH / 2 - SB / 2, PD / 2 + 0.0025);
  phone.add(ear);

  // Tapa trasera (cristal mate con barniz)
  const backMat = new THREE.MeshPhysicalMaterial({ color: 0x1c2154, metalness: 0.15, roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  const backPanel = new THREE.Mesh(flatShape(FW, FH, FR), backMat);
  backPanel.rotation.y = Math.PI;
  backPanel.position.z = -PD / 2 - 0.001;
  phone.add(backPanel);

  // Módulo de cámara trasero: isla elevada, dos lentes grandes, flash y sensor
  const lensTex = canvasTex(256, 256, (g, w) => {
    const c = w / 2;
    let r = g.createRadialGradient(c, c, 0, c, c, c);
    r.addColorStop(0, '#000000'); r.addColorStop(0.32, '#05060c'); r.addColorStop(0.55, '#0d1430');
    r.addColorStop(0.78, '#060710'); r.addColorStop(0.9, '#1d2030'); r.addColorStop(1, '#0a0a10');
    g.fillStyle = r; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
    // anillos internos del objetivo
    g.strokeStyle = 'rgba(120,140,220,0.18)'; g.lineWidth = 3;
    [0.42, 0.62, 0.8].forEach((k) => { g.beginPath(); g.arc(c, c, c * k, 0, Math.PI * 2); g.stroke(); });
    // reflejos de color
    g.globalCompositeOperation = 'lighter';
    r = g.createRadialGradient(c * 0.72, c * 0.68, 0, c * 0.72, c * 0.68, c * 0.5);
    r.addColorStop(0, 'rgba(124,77,255,0.55)'); r.addColorStop(1, 'rgba(124,77,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
    r = g.createRadialGradient(c * 1.3, c * 1.32, 0, c * 1.3, c * 1.32, c * 0.42);
    r.addColorStop(0, 'rgba(0,240,255,0.4)'); r.addColorStop(1, 'rgba(0,240,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.ellipse(c * 0.66, c * 0.6, c * 0.09, c * 0.05, -0.7, 0, Math.PI * 2); g.fill();
  });
  const island = new THREE.Group();
  const IW = 1.02, IH = 1.52, IR = 0.26, ID = 0.05;
  const islandGeo = new THREE.ExtrudeGeometry(roundedRect(IW, IH, IR), {
    depth: ID - 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 2, curveSegments: 12,
  });
  const islandMesh = new THREE.Mesh(islandGeo, [
    new THREE.MeshStandardMaterial({ color: 0x0f1230, metalness: 0.4, roughness: 0.12 }),
    new THREE.MeshStandardMaterial({ color: 0x2b2f4a, metalness: 1, roughness: 0.3 }),
  ]);
  island.add(islandMesh);
  const ringGeo = new THREE.CylinderGeometry(0.265, 0.275, 0.05, 40, 1, true);
  const ringCap = new THREE.RingGeometry(0.218, 0.27, 40);
  const lensGeo = new THREE.CircleGeometry(0.22, 40);
  const lensMat = new THREE.MeshBasicMaterial({ map: lensTex, toneMapped: false });
  [[-0.14, 0.36], [-0.14, -0.3]].forEach(([x, y]) => {
    const ring = new THREE.Mesh(ringGeo, metalLight); ring.rotation.x = Math.PI / 2; ring.position.set(x, y, ID + 0.02);
    const cap = new THREE.Mesh(ringCap, metalLight); cap.position.set(x, y, ID + 0.046);
    const lens = new THREE.Mesh(lensGeo, lensMat); lens.position.set(x, y, ID + 0.04);
    island.add(ring, cap, lens);
  });
  const flash = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffe2a8, emissiveIntensity: 0.25, roughness: 0.2 }));
  flash.position.set(0.3, 0.36, ID + 0.001);
  const sensor = new THREE.Mesh(new THREE.CircleGeometry(0.04, 20), new THREE.MeshBasicMaterial({ color: 0x050508 }));
  sensor.position.set(0.3, 0.08, ID + 0.001);
  island.add(flash, sensor);
  // La isla va en la tapa trasera, arriba a la izquierda vista desde atrás
  island.rotation.y = Math.PI;
  island.position.set(PW / 2 - 0.2 - IW / 2, PH / 2 - 0.22 - IH / 2, -PD / 2 - 0.002);
  phone.add(island);

  // Botones (volumen y encendido) en el canto derecho
  [[1.02, 0.74], [0.16, 0.42]].forEach(([y, h]) => {
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, h - 0.07, 4, 10), metalLight);
    b.scale.set(0.8, 1, 1.25);
    b.position.set(PW / 2 + 0.006, y, 0);
    phone.add(b);
  });
  // Líneas de antena
  const antMat = new THREE.MeshStandardMaterial({ color: 0x8a8fa8, metalness: 0.4, roughness: 0.6 });
  [-1, 1].forEach((sx) => [-1, 1].forEach((sy) => {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.028, PD * 0.62), antMat);
    a.position.set(sx * (PW / 2 + 0.0015), sy * (PH / 2 - 0.52), 0);
    phone.add(a);
  }));
  // Canto inferior: USB-C, bocina y micrófono
  const usb = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.2, 4, 10), black);
  usb.rotation.z = Math.PI / 2; usb.scale.set(1, 1, 0.9);
  usb.position.set(0, -PH / 2 + 0.012, 0);
  phone.add(usb);
  const holeGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.03, 10);
  for (let i = 0; i < 6; i++) {
    const h = new THREE.Mesh(holeGeo, black); h.position.set(0.42 + i * 0.075, -PH / 2 + 0.006, 0); phone.add(h);
  }
  const mic = new THREE.Mesh(holeGeo, black); mic.position.set(-0.5, -PH / 2 + 0.006, 0); phone.add(mic);
  const micTop = new THREE.Mesh(holeGeo, black); micTop.position.set(0.45, PH / 2 - 0.006, 0); phone.add(micTop);

  // ── Documentos que orbitan ────────────────────────────────────────────────
  function docTexture(label, c1, c2) {
    return canvasTex(256, 320, (g) => {
      const grd = g.createLinearGradient(0, 0, 256, 320); grd.addColorStop(0, c1); grd.addColorStop(1, c2);
      g.fillStyle = grd; g.beginPath(); g.roundRect(0, 0, 256, 320, 34); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(186, 0); g.lineTo(256, 70); g.lineTo(186, 70); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(34, 200 + i * 22, i === 3 ? 110 : 188, 9, 5); g.fill(); }
      g.font = '800 92px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffffff';
      g.fillText(label, 128, 120);
    });
  }
  const DOCS = [['W', '#3b82f6', '#1e40af'], ['X', '#22c55e', '#15803d'], ['P', '#fb923c', '#c2410c'], ['PDF', '#f43f5e', '#9f1239']];
  const docGeo = new THREE.BoxGeometry(0.92, 1.15, 0.05);
  const faceGeo = new THREE.PlaneGeometry(0.92, 1.15);
  const docs = DOCS.map(([label, c1, c2], i) => {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(docGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color(c2), roughness: 0.35, metalness: 0.1 }));
    const face = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: docTexture(label, c1, c2), transparent: true, toneMapped: false }));
    face.position.z = 0.026;
    g.add(slab, face);
    g.userData = { phase: (i / DOCS.length) * Math.PI * 2, speed: 0.22 + i * 0.015, tilt: (i % 2 ? 1 : -1) * 0.35 };
    world.add(g);
    return g;
  });

  // ── Anillos de luz ────────────────────────────────────────────────────────
  function ring(radius, tube, c1, c2) {
    const geo = new THREE.TorusGeometry(radius, tube, 6, 160);
    const cols = []; const a = new THREE.Color(c1), b = new THREE.Color(c2), tmp = new THREE.Color();
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      tmp.copy(a).lerp(b, (Math.sin(Math.atan2(p.getY(i), p.getX(i))) + 1) / 2); cols.push(tmp.r, tmp.g, tmp.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  }
  const ring1 = ring(3.25, 0.012, 0x00f0ff, 0x7c4dff); ring1.rotation.x = Math.PI * 0.42; world.add(ring1);
  const ring2 = ring(3.7, 0.008, 0x9d4edd, 0x2979ff); ring2.rotation.set(Math.PI * 0.5, 0.35, 0); world.add(ring2);

  // ── Polvo de estrellas ────────────────────────────────────────────────────
  const N = WEAK ? 120 : SMALL ? 170 : 700;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(N * 3), pCol = new Float32Array(N * 3);
  const palette = [new THREE.Color(0x00f0ff), new THREE.Color(0x2979ff), new THREE.Color(0x9d4edd), new THREE.Color(0xffffff)];
  for (let i = 0; i < N; i++) {
    const r = 3 + Math.random() * 7, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    pPos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.7, r * Math.sin(ph) * Math.sin(th) - 2], i * 3);
    const c = palette[i % palette.length]; pCol.set([c.r, c.g, c.b], i * 3);
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const dot = canvasTex(32, 32, (g) => {
    const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  });
  const stars = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.07, map: dot, vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(stars);

  // ── Interacción ───────────────────────────────────────────────────────────
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }, spin = { v: 0, angle: 0 };
  let dragging = false, lastX = 0, lastDragAt = -10, scrollP = 0, stageTop = 0, stageH = 1;

  window.addEventListener('pointermove', (e) => {
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    if (dragging) { spin.v = (e.clientX - lastX) * 0.012; lastX = e.clientX; }
  }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); stage.classList.add('is-grabbing'); });
  const endDrag = () => { if (dragging) lastDragAt = clockT; dragging = false; stage.classList.remove('is-grabbing'); };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  const measure = () => { const r = stage.getBoundingClientRect(); stageTop = r.top + window.scrollY; stageH = Math.max(1, r.height); };
  window.addEventListener('scroll', () => { scrollP = Math.max(0, Math.min(1, (window.scrollY - stageTop) / stageH)); }, { passive: true });

  let lastW = 0, lastH = 0;
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h || (w === lastW && h === lastH)) return;
    lastW = w; lastH = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = w / h < 0.8 ? 13.2 : 12;
    camera.updateProjectionMatrix();
    measure();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  // Ciclo de pantallas
  let idx = 0, mixT = 1, nextAt = 3.4;
  function nextScreen(t) {
    const nx = (idx + 1) % SCREENS.length;
    // Si la siguiente aún no termina de bajar, espera un poco sin cortar la animación
    if (!tex(nx).userData.ok) { nextAt = t + 0.5; return; }
    screenMat.uniforms.tA.value = tex(idx);
    idx = nx;
    screenMat.uniforms.tB.value = tex(idx);
    mixT = 0; nextAt = t + 3.8;
    tex((idx + 1) % SCREENS.length); // va pidiendo la que sigue
    stage.dispatchEvent(new CustomEvent('screenchange', { detail: idx }));
  }

  let visible = true, running = !document.hidden;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { threshold: 0.01 }).observe(stage);
  document.addEventListener('visibilitychange', () => { running = !document.hidden; });

  // Ajuste automático de calidad: si no llega a ~50 fps baja la resolución;
  // si aun así no llega a ~40, dibuja a 30 cuadros fijos (más parejo que a saltos)
  let fpsFrames = 0, fpsTime = 0, tunes = 0, cap30 = false, acc = 0;
  function tune(dt) {
    if (tunes >= 3) return;
    fpsFrames++; fpsTime += dt;
    if (fpsTime < 1.5) return;
    const fps = fpsFrames / fpsTime;
    fpsFrames = 0; fpsTime = 0; tunes++;
    if (fps < 50 && dpr > 1) {
      dpr = Math.max(1, dpr * 0.75);
      renderer.setPixelRatio(dpr); lastW = 0; resize();
    } else if (fps < 40) {
      cap30 = true; stars.visible = false;
    }
  }

  const ease = (x) => 1 - Math.pow(1 - x, 3);
  const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const INTRO = 1.4;
  let nextShow = 9, showStart = -1, clockT = 0;
  const clock = new THREE.Clock(false);

  function frame() {
    requestAnimationFrame(frame);
    if (!visible || !running) { if (clock.running) clock.getDelta(); return; }
    if (!clock.running) { clock.start(); setTimeout(() => tex(1), 1500); }
    const raw = clock.getDelta();
    if (cap30) { acc += raw; if (acc < 1 / 31) return; acc = 0; }
    const t = clock.elapsedTime, dt = Math.min(cap30 ? 1 / 30 : raw, 0.05);
    clockT = t;
    if (!cap30) tune(dt);

    pointer.x += (pointer.tx - pointer.x) * 0.08;
    pointer.y += (pointer.ty - pointer.y) * 0.08;

    // Entrada: el teléfono aparece pequeño y crece girando hacia el frente
    const intro = ease(Math.min(1, t / INTRO));
    const s = 0.55 + 0.45 * intro;
    phone.scale.setScalar(s);

    // Vuelta completa de vez en cuando para mostrar la cámara trasera
    let show = 0;
    if (showStart < 0 && t > nextShow && !dragging && t - lastDragAt > 4) showStart = t;
    if (showStart >= 0) {
      const p = (t - showStart) / 2.6;
      if (p >= 1) { showStart = -1; nextShow = t + 12; } else show = easeInOut(p) * Math.PI * 2;
    }

    if (!dragging) spin.v *= 0.94;
    spin.angle += spin.v;
    if (!dragging && Math.abs(spin.v) < 0.002) spin.angle += (0 - spin.angle) * 0.025;
    phone.rotation.y = (1 - intro) * -1.4 + spin.angle + show + Math.sin(t * 0.6) * 0.2 + pointer.x * 0.25 + scrollP * 1.1;
    phone.rotation.x = Math.sin(t * 0.5) * 0.05 - pointer.y * 0.1 + scrollP * 0.22;
    phone.position.y = Math.sin(t * 1.1) * 0.07;
    world.rotation.z = pointer.x * -0.03;

    docs.forEach((d) => {
      const u = d.userData, a = u.phase + t * u.speed;
      d.position.set(Math.cos(a) * 3.1 * s, Math.sin(a * 1.3) * 1.25 + u.tilt, Math.sin(a) * 1.9);
      d.rotation.set(Math.sin(t + u.phase) * 0.25, -a + Math.PI / 2 + 0.6, u.tilt * 0.4);
    });
    ring1.rotation.z = t * 0.12; ring2.rotation.z = -t * 0.08;
    stars.rotation.y = t * 0.02 + pointer.x * 0.05; stars.rotation.x = pointer.y * 0.03;

    if (t > nextAt) nextScreen(t);
    if (mixT < 1) mixT = Math.min(1, mixT + dt * 1.3);
    screenMat.uniforms.uMix.value = 1.15 - mixT * 1.3;
    screenMat.uniforms.uShine.value = ((t * 0.35) % 2.4) - 0.4;

    renderer.render(scene, camera);
  }

  // Prepara los sombreadores en segundo plano antes de mostrar el 3D
  const ready = () => {
    if (REDUCED) renderer.render(scene, camera); else frame();
    requestAnimationFrame(() => stage.classList.add('is-3d-ready'));
  };
  (renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve()).then(ready, ready);
}
