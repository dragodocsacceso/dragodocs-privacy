/* =========================================================
   DragoDocs AI — Panel de Afiliados / Creadores (lógica)
   ---------------------------------------------------------
   Panel SIMPLE: el creador entra con CORREO (o CÓDIGO) + CONTRASEÑA
   y ve cuántas compras se han hecho con su código, lo que lleva
   ganado, su ranking y un historial básico (fecha, hora, producto,
   estado).

   Dos tipos de cuenta:
   - Con su correo real (altas desde el 30-nov-2026): entra con su
     correo y crea o recupera su contraseña con el enlace que le manda
     Firebase («¿Es tu primera vez o se te olvidó la contraseña?»).
   - Con código (altas anteriores): correo sintético
     <codigo>@<AFFILIATE_EMAIL_DOMAIN>; la contraseña la asigna el equipo.
   Modo DEMO (?demo=1): datos de ejemplo sin tocar Firebase.
   ========================================================= */

import { firebaseConfig, AFFILIATE_EMAIL_DOMAIN, FIREBASE_SDK_VERSION } from './firebase-config.js';

const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
const PARAMS = new URLSearchParams(location.search);
const DEMO = PARAMS.get('demo') === '1';
const IS_CONFIGURED = !!firebaseConfig.appId && !firebaseConfig.appId.startsWith('REEMPLAZA');
const SHARE_BASE = `${location.origin}${location.pathname.replace(/afiliados\.html$/, '')}`;

// ── Referencias del DOM ──────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const views = {
  auth: $('authView'),
  loading: $('loadingView'),
  dashboard: $('dashboardView'),
};

let fb = null; // { app, auth, db, authMod, fsMod }

// ── Utilidades ───────────────────────────────────────────────────────────────
function showView(name) {
  Object.entries(views).forEach(([k, el]) => el.classList.toggle('is-hidden', k !== name));
}

function toDate(v) {
  if (!v) return null;
  if (typeof v.toDate === 'function') return v.toDate();
  if (typeof v === 'number') return new Date(v);
  if (v instanceof Date) return v;
  if (v.seconds) return new Date(v.seconds * 1000);
  return null;
}

function fmtDate(d) {
  return d ? d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
}
function fmtTime(d) {
  return d ? d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : '—';
}

// La comisión llega en "micros" y siempre se liquida en MXN. La moneda que pagó
// el comprador se conserva aparte únicamente como dato de la venta.
function fmtMoney(micros, currency) {
  const val = (Number(micros) || 0) / 1e6;
  try {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: currency || 'MXN', maximumFractionDigits: 0 }).format(val);
  } catch {
    return '$' + val.toFixed(0) + ' ' + (currency || 'MXN');
  }
}

function statusBadge(status) {
  const map = {
    paid: ['paid', 'Pagada'],
    pending: ['pending', 'Registrada'],
    refunded: ['refunded', 'Reembolsada'],
  };
  const [cls, label] = map[status] || ['pending', 'Registrada'];
  return `<span class="badge ${cls}">${label}</span>`;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// ── Carga perezosa del SDK de Firebase ───────────────────────────────────────
async function loadFirebase() {
  if (fb) return fb;
  const [appMod, authMod, fsMod] = await Promise.all([
    import(`${CDN}/firebase-app.js`),
    import(`${CDN}/firebase-auth.js`),
    import(`${CDN}/firebase-firestore.js`),
  ]);
  const app = appMod.initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  const db = fsMod.getFirestore(app);
  fb = { app, auth, db, authMod, fsMod };
  return fb;
}

// ── Login ────────────────────────────────────────────────────────────────────
function showLoginError(msg) {
  $('loginErrorText').textContent = msg;
  $('loginError').classList.remove('is-hidden');
}
function clearLoginError() { $('loginError').classList.add('is-hidden'); }
function setLoginLoading(loading) {
  const btn = $('loginBtn');
  btn.disabled = loading;
  btn.innerHTML = loading ? '<span class="btn-spinner"></span>' : 'Entrar';
}

function mapAuthError(err) {
  switch (err && err.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'Correo, código o contraseña incorrectos.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
    case 'auth/network-request-failed':
      return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
    case 'auth/operation-not-allowed':
      return 'El acceso por contraseña no está habilitado en Firebase todavía.';
    default:
      return 'No se pudo iniciar sesión. Inténtalo de nuevo.';
  }
}

async function handleLogin(e) {
  e.preventDefault();
  clearLoginError();
  const login = $('codeInput').value.trim();
  const password = $('passwordInput').value;
  if (!login || !password) { showLoginError('Escribe tu correo (o tu código) y tu contraseña.'); return; }
  if (!IS_CONFIGURED) {
    showLoginError('La conexión con Firebase aún no está configurada. Consulta AFILIADOS-SETUP.md.');
    return;
  }
  setLoginLoading(true);
  try {
    await loadFirebase();
    await fb.authMod.signInWithEmailAndPassword(fb.auth, loginEmail(login), password);
  } catch (err) {
    setLoginLoading(false);
    showLoginError(mapAuthError(err));
  }
}

// Con «@» es el correo real del creador; si no, es un código y se usa su correo sintético.
function loginEmail(login) {
  return login.includes('@')
    ? login.toLowerCase()
    : `${login.toLowerCase()}@${AFFILIATE_EMAIL_DOMAIN}`;
}

// ── Crear / recuperar contraseña (cuentas con correo real) ───────────────────
function showResetMessage(msg, isError) {
  const box = $('resetMessage');
  $('resetMessageText').textContent = msg;
  box.classList.toggle('is-error', !!isError);
  box.classList.toggle('is-info', !isError);
  box.classList.remove('is-hidden');
}

function setResetLoading(loading) {
  const btn = $('resetBtn');
  btn.disabled = loading;
  btn.textContent = loading ? 'Enviando…' : 'Enviarme el enlace';
}

function toggleReset() {
  const form = $('resetForm');
  const open = form.classList.toggle('is-hidden') === false;
  $('resetToggle').setAttribute('aria-expanded', String(open));
  if (open) {
    const typed = $('codeInput').value.trim();
    if (typed.includes('@') && !$('resetEmailInput').value) $('resetEmailInput').value = typed;
    $('resetEmailInput').focus();
  }
}

async function handleReset(e) {
  e.preventDefault();
  $('resetMessage').classList.add('is-hidden');
  const email = $('resetEmailInput').value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showResetMessage('Escribe un correo válido.', true);
    return;
  }
  if (email.endsWith(`@${AFFILIATE_EMAIL_DOMAIN}`)) {
    showResetMessage('Ese no es un correo real. Si entras con tu código, escríbenos y te asignamos una contraseña nueva.', true);
    return;
  }
  if (!IS_CONFIGURED) {
    showResetMessage('La conexión con Firebase aún no está configurada.', true);
    return;
  }
  setResetLoading(true);
  try {
    await loadFirebase();
    fb.auth.languageCode = 'es';
    const back = { url: `${location.origin}${location.pathname}` };
    try {
      await fb.authMod.sendPasswordResetEmail(fb.auth, email, back);
    } catch (err) {
      // Si el dominio del sitio no está autorizado para volver al panel, se manda sin el botón de regreso.
      if (err && /continue-uri|unauthorized-domain/.test(err.code || '')) {
        await fb.authMod.sendPasswordResetEmail(fb.auth, email);
      } else {
        throw err;
      }
    }
    showResetSent();
  } catch (err) {
    const code = err && err.code;
    if (code === 'auth/user-not-found') showResetSent(); // no revelar qué correos están registrados
    else if (code === 'auth/too-many-requests') showResetMessage('Demasiados intentos. Espera unos minutos e inténtalo de nuevo.', true);
    else if (code === 'auth/network-request-failed') showResetMessage('Sin conexión. Revisa tu internet e inténtalo de nuevo.', true);
    else if (code === 'auth/invalid-email') showResetMessage('Escribe un correo válido.', true);
    else showResetMessage('No se pudo enviar el enlace. Inténtalo de nuevo en unos minutos.', true);
  } finally {
    setResetLoading(false);
  }
}

function showResetSent() {
  showResetMessage('Si ese correo está registrado como creador, en unos minutos te llegará un correo de DragoDocs AI con un enlace para crear tu contraseña. Revisa también la carpeta de Spam o Promociones. Después vuelve aquí y entra con tu correo y tu contraseña nueva.', false);
}

// ── Carga de datos del creador ───────────────────────────────────────────────
async function fetchAffiliateData(uid) {
  const { doc, getDoc, collection, query, where, getDocs, orderBy } = fb.fsMod;

  const profSnap = await getDoc(doc(fb.db, 'affiliates', uid));
  if (!profSnap.exists()) throw new Error('Perfil de creador no encontrado.');
  const profile = { uid, ...profSnap.data() };

  const purSnap = await getDocs(query(
    collection(fb.db, 'purchases'),
    where('affiliateUid', '==', uid),
    orderBy('createdAt', 'desc'),
  ));
  const purchases = purSnap.docs.map((d) => d.data());

  // Ranking por NÚMERO de compras (colección pública). Si falla, no bloquea.
  let rank = null, totalCreators = null;
  try {
    const lbSnap = await getDocs(query(
      collection(fb.db, 'leaderboard'),
      orderBy('salesCount', 'desc'),
    ));
    const codes = lbSnap.docs.map((d) => d.id);
    const idx = codes.indexOf(profile.code);
    if (idx >= 0) { rank = idx + 1; totalCreators = codes.length; }
  } catch { /* ranking opcional */ }

  return { profile, purchases, rank, totalCreators };
}

// ── Render del dashboard ─────────────────────────────────────────────────────
function renderDashboard(data) {
  const { profile, purchases, rank, totalCreators } = data;

  // Cabecera
  $('creatorName').textContent = profile.name || profile.code || 'Creador';
  if (profile.photoUrl) $('creatorAvatar').src = profile.photoUrl;
  $('creatorRank').textContent = rank
    ? `Ranking global: #${rank}${totalCreators ? ' de ' + totalCreators : ''}`
    : 'Ranking global: sin datos';

  // Código + enlace
  $('codeValue').textContent = profile.code || '—';
  $('shareLink').value = `${SHARE_BASE}?ref=${encodeURIComponent(profile.code || '')}`;

  // Resumen: veces que se usó el código + ganancias (comisión) + ranking.
  $('statTotalSales').textContent = purchases.length;
  const totalCommission = purchases.reduce((s, p) => s + (Number(p.commissionMicros) || 0), 0);
  const currency = (purchases.find((p) => p.commissionCurrency) || {}).commissionCurrency || 'MXN';
  $('statEarnings').textContent = fmtMoney(totalCommission, currency);
  $('statRank').textContent = rank ? `#${rank}` : '—';

  // Historial básico (fecha, hora, producto, estado)
  const body = $('historyBody');
  const empty = $('historyEmpty');
  if (!purchases.length) {
    body.innerHTML = '';
    empty.classList.remove('is-hidden');
  } else {
    empty.classList.add('is-hidden');
    body.innerHTML = purchases.map((p) => {
      const d = toDate(p.createdAt) || toDate(p.purchaseTimeMillis);
      return `<tr>
        <td class="num">${fmtDate(d)}</td>
        <td class="num">${fmtTime(d)}</td>
        <td>${escapeHtml(p.product || p.productId || 'Premium')}</td>
        <td>${statusBadge(p.status)}</td>
      </tr>`;
    }).join('');
  }

  showView('dashboard');
}

// ── Sesión ───────────────────────────────────────────────────────────────────
async function onLoggedIn(user) {
  showView('loading');
  try {
    const data = await fetchAffiliateData(user.uid);
    renderDashboard(data);
  } catch (err) {
    setLoginLoading(false);
    showView('auth');
    showLoginError('No se pudo cargar tu panel: ' + (err.message || 'error desconocido.'));
    try { await fb.authMod.signOut(fb.auth); } catch {}
  }
}

async function handleLogout() {
  if (fb) { try { await fb.authMod.signOut(fb.auth); } catch {} }
  setLoginLoading(false);
  $('loginForm').reset();
  showView('auth');
}

// ── Copiar / compartir ───────────────────────────────────────────────────────
async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch {}
    document.body.removeChild(ta);
  }
  if (btn) {
    const label = btn.querySelector('span');
    const original = label ? label.textContent : '';
    btn.classList.add('is-copied');
    if (label) label.textContent = '¡Copiado!';
    setTimeout(() => { btn.classList.remove('is-copied'); if (label) label.textContent = original; }, 1600);
  }
}

// ── Wiring de la UI ──────────────────────────────────────────────────────────
function wireUI() {
  const yearEl = $('currentYear');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  $('loginForm').addEventListener('submit', handleLogin);
  $('logoutBtn').addEventListener('click', handleLogout);
  $('resetToggle').addEventListener('click', toggleReset);
  $('resetForm').addEventListener('submit', handleReset);

  $('revealBtn').addEventListener('click', () => {
    const input = $('passwordInput');
    input.type = input.type === 'password' ? 'text' : 'password';
    $('revealBtn').setAttribute('aria-label', input.type === 'password' ? 'Mostrar contraseña' : 'Ocultar contraseña');
  });

  $('copyCodeBtn').addEventListener('click', () => copyText($('codeValue').textContent.trim(), $('copyCodeBtn')));
  $('copyLinkBtn').addEventListener('click', () => copyText($('shareLink').value, $('copyLinkBtn')));

  const ref = PARAMS.get('ref');
  if (ref && !DEMO) $('codeInput').value = ref.toUpperCase();
}

// ── Datos de demostración (?demo=1) ──────────────────────────────────────────
function demoData() {
  const now = Date.now();
  const day = 86400000;
  const products = ['Premium anual', 'Premium mensual'];
  const purchases = [];
  const offsets = [0, 0, 1, 2, 4, 9, 15, 22, 38, 51, 66, 80, 95, 120];
  offsets.forEach((off, i) => {
    const isYearly = (i % products.length) === 0;
    purchases.push({
      product: products[i % products.length],
      code: 'DRAGO10', affiliateUid: 'demo',
      // Comisión fija por primera compra pagada: $200 MXN el anual y $20 MXN el mensual.
      commissionMicros: isYearly ? 200000000 : 20000000,
      commissionCurrency: 'MXN',
      currency: 'MXN',
      status: i % 5 === 0 ? 'pending' : (i % 7 === 0 ? 'refunded' : 'paid'),
      createdAt: now - off * day - i * 3600000,
    });
  });
  return {
    profile: { uid: 'demo', code: 'DRAGO10', name: 'Creador de Demostración', photoUrl: 'assets/images/logo.png' },
    purchases,
    rank: 3, totalCreators: 27,
  };
}

// ── Init ─────────────────────────────────────────────────────────────────────
async function init() {
  wireUI();

  if (DEMO) {
    $('configBanner').classList.remove('is-hidden');
    renderDashboard(demoData());
    return;
  }

  if (!IS_CONFIGURED) {
    $('configBanner').classList.remove('is-hidden');
    showView('auth');
    return;
  }

  try {
    await loadFirebase();
    fb.authMod.onAuthStateChanged(fb.auth, (user) => {
      if (user) onLoggedIn(user);
      else { setLoginLoading(false); showView('auth'); }
    });
  } catch (err) {
    $('configBanner').classList.remove('is-hidden');
    showView('auth');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
