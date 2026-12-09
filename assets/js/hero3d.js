/* =========================================================
   DragoDocs AI — Escena 3D de la portada (Three.js)
   Teléfono con pantallas reales de la app, documentos que
   orbitan, anillos de luz y polvo de estrellas. Reacciona al
   ratón, al dedo y al desplazamiento. Si el navegador no tiene
   WebGL o el usuario pidió menos movimiento, se queda la imagen
   fija del teléfono (respaldo en HTML).
   ========================================================= */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const stage = document.getElementById('heroStage');
const canvas = document.getElementById('hero3d');
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

if (stage && canvas && webglOk()) start();

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0.2, 11.5);

  // Luces de color de la marca
  scene.add(new THREE.AmbientLight(0x8890ff, 0.35));
  const keyLight = new THREE.PointLight(0x00f0ff, 40, 30); keyLight.position.set(-5, 4, 6); scene.add(keyLight);
  const rimLight = new THREE.PointLight(0x9d4edd, 60, 30); rimLight.position.set(5, -2, -3); scene.add(rimLight);
  const fill = new THREE.DirectionalLight(0xffffff, 1.2); fill.position.set(2, 5, 8); scene.add(fill);

  const world = new THREE.Group();
  scene.add(world);

  // ── Teléfono ───────────────────────────────────────────────────────────────
  const phone = new THREE.Group();
  world.add(phone);
  const PW = 2.34, PH = 5.0, PD = 0.26;

  const body = new THREE.Mesh(
    new RoundedBoxGeometry(PW, PH, PD, 8, 0.34),
    new THREE.MeshPhysicalMaterial({
      color: 0x0a0b16, metalness: 0.7, roughness: 0.32,
      clearcoat: 1, clearcoatRoughness: 0.12, iridescence: 0.35, iridescenceIOR: 1.4,
    })
  );
  phone.add(body);

  // Marco brillante con degradado de la marca
  const bezel = new THREE.Mesh(
    new RoundedBoxGeometry(PW + 0.04, PH + 0.04, PD * 0.6, 8, 0.36),
    new THREE.MeshPhysicalMaterial({ color: 0x6a5cff, metalness: 1, roughness: 0.18, emissive: 0x1b1550, emissiveIntensity: 0.6 })
  );
  bezel.position.z = -0.02;
  phone.add(bezel);

  // Botones laterales
  const btnMat = new THREE.MeshStandardMaterial({ color: 0x2a2d4a, metalness: 0.9, roughness: 0.3 });
  [[0.9, 0.55], [0.25, 0.3]].forEach(([y, h]) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.06, h, 0.12, 2, 0.03), btnMat);
    b.position.set(PW / 2 + 0.03, y, 0); phone.add(b);
  });

  // Pantalla: forma redondeada con UV normalizadas
  const SW = PW - 0.16, SH = PH - 0.16, SR = 0.26;
  const shape = new THREE.Shape();
  const x0 = -SW / 2, y0 = -SH / 2;
  shape.moveTo(x0 + SR, y0);
  shape.lineTo(x0 + SW - SR, y0); shape.quadraticCurveTo(x0 + SW, y0, x0 + SW, y0 + SR);
  shape.lineTo(x0 + SW, y0 + SH - SR); shape.quadraticCurveTo(x0 + SW, y0 + SH, x0 + SW - SR, y0 + SH);
  shape.lineTo(x0 + SR, y0 + SH); shape.quadraticCurveTo(x0, y0 + SH, x0, y0 + SH - SR);
  shape.lineTo(x0, y0 + SR); shape.quadraticCurveTo(x0, y0, x0 + SR, y0);
  const screenGeo = new THREE.ShapeGeometry(shape, 12);
  const pos = screenGeo.attributes.position, uv = screenGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - x0) / SW, (pos.getY(i) - y0) / SH);

  const loader = new THREE.TextureLoader();
  const blank = new THREE.DataTexture(new Uint8Array([8, 8, 14, 255]), 1, 1); blank.needsUpdate = true;
  const textures = SCREENS.map((src) => {
    const t = loader.load(src, () => { if (REDUCED) renderer.render(scene, camera); });
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  });

  const screenMat = new THREE.ShaderMaterial({
    uniforms: {
      tA: { value: textures[0] || blank }, tB: { value: textures[0] || blank },
      uMix: { value: 0 }, uTime: { value: 0 }, uShine: { value: -1 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; uniform float uShine; varying vec2 vUv;
      void main(){
        // Transición tipo «barrido» diagonal entre pantallas
        float edge = smoothstep(uMix - 0.08, uMix + 0.08, (vUv.y * 0.75 + (1.0 - vUv.x) * 0.25));
        vec4 a = texture2D(tA, vUv); vec4 b = texture2D(tB, vUv);
        vec4 col = mix(a, b, edge);
        // Reflejo de vidrio que cruza la pantalla
        float d = abs((vUv.x + vUv.y * 0.6) - uShine);
        col.rgb += vec3(0.55, 0.8, 1.0) * smoothstep(0.09, 0.0, d) * 0.22;
        gl_FragColor = vec4(col.rgb, 1.0);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
  });
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.z = PD / 2 + 0.003;
  phone.add(screen);

  // Cámara frontal
  const punch = new THREE.Mesh(new THREE.CircleGeometry(0.055, 24), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  punch.position.set(0, SH / 2 - 0.13, PD / 2 + 0.006);
  phone.add(punch);

  // ── Documentos que orbitan ────────────────────────────────────────────────
  function docTexture(label, c1, c2) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 320;
    const g = cv.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 256, 320); grd.addColorStop(0, c1); grd.addColorStop(1, c2);
    g.fillStyle = grd; g.beginPath(); g.roundRect(0, 0, 256, 320, 34); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(186, 0); g.lineTo(256, 70); g.lineTo(186, 70); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(34, 200 + i * 22, i === 3 ? 110 : 188, 9, 5); g.fill(); }
    g.font = '800 92px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff'; g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = 12;
    g.fillText(label, 128, label.length > 1 ? 120 : 118);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  const DOCS = [
    ['W', '#3b82f6', '#1e40af'], ['X', '#22c55e', '#15803d'],
    ['P', '#fb923c', '#c2410c'], ['PDF', '#f43f5e', '#9f1239'],
  ];
  const docs = DOCS.map(([label, c1, c2], i) => {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(
      new RoundedBoxGeometry(0.92, 1.15, 0.07, 4, 0.1),
      new THREE.MeshPhysicalMaterial({ color: new THREE.Color(c2), metalness: 0.2, roughness: 0.25, clearcoat: 1, transmission: 0.0 })
    );
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.125), new THREE.MeshBasicMaterial({ map: docTexture(label, c1, c2), transparent: true, toneMapped: false }));
    face.position.z = 0.037;
    g.add(slab, face);
    g.userData = { phase: (i / DOCS.length) * Math.PI * 2, speed: 0.22 + i * 0.015, tilt: (i % 2 ? 1 : -1) * 0.35 };
    world.add(g);
    return g;
  });

  // ── Anillos de luz ────────────────────────────────────────────────────────
  function ring(radius, tube, c1, c2) {
    const geo = new THREE.TorusGeometry(radius, tube, 16, 240);
    const cols = []; const a = new THREE.Color(c1), b = new THREE.Color(c2), tmp = new THREE.Color();
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const ang = Math.atan2(p.getY(i), p.getX(i));
      tmp.copy(a).lerp(b, (Math.sin(ang) + 1) / 2); cols.push(tmp.r, tmp.g, tmp.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  }
  const ring1 = ring(3.25, 0.012, 0x00f0ff, 0x7c4dff); ring1.rotation.x = Math.PI * 0.42; world.add(ring1);
  const ring2 = ring(3.7, 0.008, 0x9d4edd, 0x2979ff); ring2.rotation.set(Math.PI * 0.5, 0.35, 0); world.add(ring2);

  // Halo detrás del teléfono
  const haloTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d'); const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, 'rgba(124,77,255,0.75)'); r.addColorStop(0.35, 'rgba(41,121,255,0.35)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.scale.set(9, 9, 1); halo.position.z = -1.5; world.add(halo);

  // ── Polvo de estrellas ────────────────────────────────────────────────────
  const N = window.innerWidth < 700 ? 380 : 900;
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
  const dot = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
  })();
  const stars = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.07, map: dot, vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(stars);

  // ── Interacción ───────────────────────────────────────────────────────────
  const pointer = { x: 0, y: 0 }, spin = { v: 0, angle: 0 };
  let dragging = false, lastX = 0, scrollP = 0;

  window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    if (dragging) { spin.v = (e.clientX - lastX) * 0.012; lastX = e.clientX; }
  }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); stage.classList.add('is-grabbing'); });
  const endDrag = () => { dragging = false; stage.classList.remove('is-grabbing'); };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  window.addEventListener('scroll', () => {
    const r = stage.getBoundingClientRect();
    scrollP = Math.max(0, Math.min(1, -r.top / Math.max(1, r.height)));
  }, { passive: true });

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = w / h < 0.8 ? 12.6 : 11.5;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  // Ciclo de pantallas
  let idx = 0, mixT = 1, nextAt = 3.2;
  function nextScreen(t) {
    screenMat.uniforms.tA.value = textures[idx];
    idx = (idx + 1) % textures.length;
    screenMat.uniforms.tB.value = textures[idx];
    mixT = 0; nextAt = t + 3.6;
    stage.dispatchEvent(new CustomEvent('screenchange', { detail: idx }));
  }

  let visible = true, running = true;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { threshold: 0.01 }).observe(stage);
  document.addEventListener('visibilitychange', () => { running = !document.hidden; });

  const clock = new THREE.Clock();
  function frame() {
    requestAnimationFrame(frame);
    if (!visible || !running) { clock.getDelta(); return; }
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;

    // Giro: inercia del arrastre + vaivén suave + desplazamiento de la página
    if (!dragging) spin.v *= 0.94;
    spin.angle += spin.v;
    if (!dragging && Math.abs(spin.v) < 0.002) spin.angle += (0 - spin.angle) * 0.02; // vuelve al frente
    phone.rotation.y = spin.angle + Math.sin(t * 0.6) * 0.22 + pointer.x * 0.25 + scrollP * 1.2;
    phone.rotation.x = Math.sin(t * 0.5) * 0.05 - pointer.y * 0.12 + scrollP * 0.25;
    phone.position.y = Math.sin(t * 1.1) * 0.08;
    world.rotation.z = pointer.x * -0.03;

    docs.forEach((d) => {
      const u = d.userData, a = u.phase + t * u.speed;
      d.position.set(Math.cos(a) * 3.1, Math.sin(a * 1.3) * 1.25 + u.tilt, Math.sin(a) * 1.9);
      d.rotation.set(Math.sin(t + u.phase) * 0.25, -a + Math.PI / 2 + 0.6, u.tilt * 0.4);
    });
    ring1.rotation.z = t * 0.12; ring2.rotation.z = -t * 0.08;
    stars.rotation.y = t * 0.02 + pointer.x * 0.05; stars.rotation.x = pointer.y * 0.03;

    // Pantallas
    if (t > nextAt) nextScreen(t);
    if (mixT < 1) { mixT = Math.min(1, mixT + dt * 1.3); }
    screenMat.uniforms.uMix.value = 1.15 - mixT * 1.3;
    screenMat.uniforms.uShine.value = ((t * 0.35) % 2.4) - 0.4;

    renderer.render(scene, camera);
  }

  if (REDUCED) {
    renderer.render(scene, camera);
  } else {
    frame();
  }
  stage.classList.add('is-3d-ready');
}
