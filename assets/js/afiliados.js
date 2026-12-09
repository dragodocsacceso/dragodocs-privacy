/* =========================================================
   DragoDocs AI — Panel de Afiliados / Creadores (lógica)
   ---------------------------------------------------------
   El creador entra con CORREO (o CÓDIGO) + CONTRASEÑA y ve sus
   compras, ganancias, lo que tiene por cobrar y la fecha de su
   próximo pago, con gráficas (barras por plan y ganancia acumulada,
   dona de planes, estados, mapa de horarios) y el ranking.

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
  btn.innerHTML = loading ? '<span class="btn-spinner"></span>' : 'Entrar a mi panel';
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

// ── Reglas de pago (las mismas de PAGOS-Y-CREADORES) ─────────────────────────
const HOLD_DAYS = 30;          // garantía antes de liberar una comisión
const PAY_DAY = 20;            // día del mes en que se paga
const MIN_PAYOUT_MXN = 100;    // mínimo para pagar; si no se llega, se acumula
const DAY = 86400000;
const COLORS = { monthly: '#00e5ff', yearly: '#a78bfa', earn: '#34d399', pending: '#fbbf24', paid: '#34d399', refunded: '#ff6b81' };

let STATE = null;              // { profile, purchases (normalizadas), rank, totalCreators, leaders }
const UI = { metric: 'sales', range: '30', filter: 'all', shown: 25 };

// ── Carga de datos del creador ───────────────────────────────────────────────
async function fetchAffiliateData(uid) {
  const { doc, getDoc, collection, query, where, getDocs, orderBy, limit } = fb.fsMod;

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
  let rank = null, totalCreators = null, leaders = [];
  try {
    const lbSnap = await getDocs(query(collection(fb.db, 'leaderboard'), orderBy('salesCount', 'desc'), limit(200)));
    const rows = lbSnap.docs.map((d) => ({ code: d.id, name: d.data().name || d.id, sales: Number(d.data().salesCount) || 0 }));
    const idx = rows.findIndex((r) => r.code === profile.code);
    if (idx >= 0) { rank = idx + 1; totalCreators = rows.length; }
    leaders = rows;
  } catch { /* ranking opcional */ }

  return { profile, purchases, rank, totalCreators, leaders };
}

// ── Normalización ────────────────────────────────────────────────────────────
function planOf(p) {
  const id = String(p.productId || p.product || '').toLowerCase();
  return /year|anual|annual/.test(id) ? 'yearly' : 'monthly';
}
function normalize(raw) {
  return raw.map((p) => {
    const date = toDate(p.createdAt) || toDate(p.purchaseTimeMillis) || new Date();
    const status = ['paid', 'pending', 'refunded'].includes(p.status) ? p.status : 'pending';
    const plan = planOf(p);
    const release = new Date(date.getTime() + HOLD_DAYS * DAY);
    return {
      date, status, plan, release,
      commission: (Number(p.commissionMicros) || 0) / 1e6,
      planLabel: plan === 'yearly' ? 'Premium anual' : 'Premium mensual',
    };
  }).sort((a, b) => b.date - a.date);
}

// ── Formatos ─────────────────────────────────────────────────────────────────
const MXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const money = (v) => MXN.format(Math.round(v || 0));
const monthsShort = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fmtDay = (d) => `${d.getDate()} ${monthsShort[d.getMonth()]}`;
const fmtLong = (d) => d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const svgEl = (tag, attrs = {}, text) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  if (text != null) el.textContent = text;
  return el;
};
const valid = (list) => list.filter((p) => p.status !== 'refunded');

function niceMax(v) {
  if (v <= 0) return 4;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * pow;
}

// ── Cálculo del próximo pago ─────────────────────────────────────────────────
function payoutPlan(list, now = new Date()) {
  const pending = list.filter((p) => p.status === 'pending');
  const released = pending.filter((p) => p.release <= now);
  const held = pending.filter((p) => p.release > now);
  // Cada comisión se paga el día 20 del mes siguiente al mes en que se libera.
  // Si esa fecha ya pasó (pago aún no marcado), cuenta para el siguiente día 20.
  const upcoming = new Date(now.getFullYear(), now.getMonth() + (now.getDate() > PAY_DAY ? 1 : 0), PAY_DAY);
  const payDateOf = (p) => {
    const d = new Date(p.release.getFullYear(), p.release.getMonth() + 1, PAY_DAY);
    return d < upcoming ? upcoming : d;
  };
  const groups = new Map();
  pending.forEach((p) => {
    const k = payDateOf(p).getTime();
    groups.set(k, (groups.get(k) || 0) + p.commission);
  });
  const dates = [...groups.keys()].sort((a, b) => a - b);
  let carry = 0, next = null;
  for (const k of dates) {
    carry += groups.get(k);
    if (carry >= MIN_PAYOUT_MXN) { next = { date: new Date(k), amount: carry }; break; }
  }
  const sum = (arr) => arr.reduce((s, p) => s + p.commission, 0);
  return {
    pendingTotal: sum(pending), releasedTotal: sum(released), heldTotal: sum(held),
    next, firstDate: dates.length ? new Date(dates[0]) : null, firstAmount: dates.length ? groups.get(dates[0]) : 0,
  };
}

// ── Render principal ────────────────────────────────────────────────────────
function renderDashboard(data) {
  STATE = { ...data, purchases: normalize(data.purchases) };
  const { profile, rank, totalCreators } = STATE;
  const list = STATE.purchases;

  // Cabecera
  $('creatorName').textContent = profile.name || profile.code || 'Creador';
  if (profile.photoUrl) $('creatorAvatar').src = profile.photoUrl;
  $('creatorRank').textContent = rank ? `Ranking: #${rank}${totalCreators ? ' de ' + totalCreators : ''}` : 'Ranking: sin datos';
  $('creatorRankBadge').textContent = rank ? `#${rank}` : '—';
  $('lastUpdate').textContent = 'Actualizado ' + new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

  // Código + enlace
  $('codeValue').textContent = profile.code || '—';
  const link = `${SHARE_BASE}descuento.html?ref=${encodeURIComponent(profile.code || '')}`;
  $('shareLink').value = link;
  $('waShare').href = 'https://wa.me/?text=' + encodeURIComponent(
    `Usa mi código ${profile.code || ''} en DragoDocs AI y paga Premium más barato: $150 al mes o $1,500 al año. ${link}`);

  showView('dashboard'); // antes de dibujar: las gráficas miden su contenedor visible
  renderKpis(list);
  renderMainChart();
  renderDonut(list);
  renderStatus(list);
  renderPayout(list);
  renderHeatmap(list);
  renderLeaders();
  renderHistory();
}

function periodSplit(list, days) {
  const now = Date.now();
  const cur = list.filter((p) => now - p.date.getTime() < days * DAY);
  const prev = list.filter((p) => { const age = now - p.date.getTime(); return age >= days * DAY && age < 2 * days * DAY; });
  return { cur, prev };
}
function deltaBadge(el, cur, prev) {
  if (!prev && !cur) { el.textContent = ''; el.className = 'kpi-delta'; return; }
  if (!prev) { el.textContent = 'nuevo'; el.className = 'kpi-delta up'; return; }
  const pct = Math.round(((cur - prev) / prev) * 100);
  el.textContent = `${pct > 0 ? '▲' : pct < 0 ? '▼' : '•'} ${Math.abs(pct)} %`;
  el.className = 'kpi-delta ' + (pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat');
  el.title = 'Últimos 30 días frente a los 30 anteriores';
}

function spark(svgId, values, color) {
  const svg = $(svgId); svg.innerHTML = '';
  const max = Math.max(1, ...values), w = 120, h = 36;
  const pts = values.map((v, i) => [ (i / Math.max(1, values.length - 1)) * w, h - (v / max) * (h - 4) - 2 ]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const gid = svgId + 'G';
  const defs = svgEl('defs'); const lg = svgEl('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
  lg.append(svgEl('stop', { offset: 0, 'stop-color': color, 'stop-opacity': 0.35 }), svgEl('stop', { offset: 1, 'stop-color': color, 'stop-opacity': 0 }));
  defs.append(lg); svg.append(defs);
  svg.append(svgEl('path', { d: d + ` L${w} ${h} L0 ${h} Z`, fill: `url(#${gid})` }));
  svg.append(svgEl('path', { d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
}

function renderKpis(list) {
  const ok = valid(list);
  const { cur, prev } = periodSplit(ok, 30);
  $('statTotalSales').textContent = ok.length;
  $('kpiSalesSub').textContent = `${cur.length} en los últimos 30 días` + (list.length - ok.length ? ` · ${list.length - ok.length} reembolsada(s)` : '');
  deltaBadge($('kpiSalesDelta'), cur.length, prev.length);

  const earn = ok.reduce((s, p) => s + p.commission, 0);
  const earnCur = cur.reduce((s, p) => s + p.commission, 0), earnPrev = prev.reduce((s, p) => s + p.commission, 0);
  $('statEarnings').textContent = money(earn);
  $('kpiEarnSub').textContent = `${money(earnCur)} en los últimos 30 días`;
  deltaBadge($('kpiEarnDelta'), earnCur, earnPrev);

  // Chispas: 12 semanas
  const weeks = 12, now = Date.now(), cnt = Array(weeks).fill(0), mon = Array(weeks).fill(0);
  ok.forEach((p) => { const w = Math.floor((now - p.date.getTime()) / (7 * DAY)); if (w < weeks) { cnt[weeks - 1 - w]++; mon[weeks - 1 - w] += p.commission; } });
  spark('sparkSales', cnt, COLORS.monthly);
  spark('sparkEarn', mon, COLORS.earn);

  const pay = payoutPlan(list);
  $('kpiPending').textContent = money(pay.pendingTotal);
  $('kpiPendingSub').textContent = `${money(pay.releasedTotal)} liberado · ${money(pay.heldTotal)} en garantía de ${HOLD_DAYS} días`;
  requestAnimationFrame(() => { $('kpiReleasedBar').style.width = pay.pendingTotal ? `${(pay.releasedTotal / pay.pendingTotal) * 100}%` : '0%'; });

  const paid = list.filter((p) => p.status === 'paid');
  $('kpiPaid').textContent = money(paid.reduce((s, p) => s + p.commission, 0));
  $('kpiPaidSub').textContent = paid.length ? `${paid.length} comisión(es) pagada(s)` : 'Tu primer pago llegará el día 20';
}

// ── Gráfica principal ───────────────────────────────────────────────────────
function buckets(list, range) {
  const now = new Date();
  const ok = valid(list);
  let unit, count, start;
  const oldest = ok.length ? ok[ok.length - 1].date : now;
  if (range === '7' || range === '30') { unit = 'day'; count = Number(range); start = startOfDay(new Date(now.getTime() - (count - 1) * DAY)); }
  else if (range === '90') { unit = 'week'; count = 13; start = startOfDay(new Date(now.getTime() - (count * 7 - 1) * DAY)); }
  else {
    unit = 'month';
    const months = range === '365' ? 12 : Math.max(3, (now.getFullYear() - oldest.getFullYear()) * 12 + now.getMonth() - oldest.getMonth() + 1);
    count = months; start = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
  }
  const bs = [];
  for (let i = 0; i < count; i++) {
    let from, to;
    if (unit === 'day') { from = new Date(start.getTime() + i * DAY); to = new Date(from.getTime() + DAY); }
    else if (unit === 'week') { from = new Date(start.getTime() + i * 7 * DAY); to = new Date(from.getTime() + 7 * DAY); }
    else { from = new Date(start.getFullYear(), start.getMonth() + i, 1); to = new Date(start.getFullYear(), start.getMonth() + i + 1, 1); }
    bs.push({ from, to, monthly: 0, yearly: 0, earn: 0, cum: 0 });
  }
  let cum = ok.filter((p) => p.date < start).reduce((s, p) => s + p.commission, 0);
  bs.forEach((b) => {
    ok.forEach((p) => { if (p.date >= b.from && p.date < b.to) { b[p.plan]++; b.earn += p.commission; } });
    cum += b.earn; b.cum = cum;
  });
  return { bs, unit, start };
}
function bucketLabel(b, unit, short) {
  if (unit === 'month') return monthsShort[b.from.getMonth()] + (short ? '' : ' ' + b.from.getFullYear());
  if (unit === 'week') return short ? fmtDay(b.from) : `${fmtDay(b.from)} – ${fmtDay(new Date(b.to.getTime() - DAY))}`;
  return short ? String(b.from.getDate()) : fmtLong(b.from);
}

function renderMainChart() {
  const host = $('mainChart'); host.innerHTML = '';
  const { bs, unit } = buckets(STATE.purchases, UI.range);
  const metric = UI.metric;
  const W = Math.max(240, host.clientWidth || 800), H = host.clientHeight || 330;
  const m = { l: 46, r: 58, t: 16, b: 34 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
  const defs = svgEl('defs');
  const mk = (id, a, b) => { const g = svgEl('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }); g.append(svgEl('stop', { offset: 0, 'stop-color': a }), svgEl('stop', { offset: 1, 'stop-color': b })); defs.append(g); };
  mk('gMon', '#00e5ff', '#2979ff'); mk('gYear', '#c4b5fd', '#7c4dff'); mk('gEarn', '#6ee7b7', '#059669');
  const ga = svgEl('linearGradient', { id: 'gArea', x1: 0, y1: 0, x2: 0, y2: 1 });
  ga.append(svgEl('stop', { offset: 0, 'stop-color': '#34d399', 'stop-opacity': 0.22 }), svgEl('stop', { offset: 1, 'stop-color': '#34d399', 'stop-opacity': 0 }));
  defs.append(ga); svg.append(defs);

  const barVal = (b) => metric === 'sales' ? b.monthly + b.yearly : b.earn;
  const rawMax = Math.max(...bs.map(barVal), metric === 'sales' ? 4 : 100);
  const maxBar = metric === 'sales' ? Math.ceil(rawMax * 1.1 / 4) * 4 : niceMax(rawMax);
  const maxCum = niceMax(Math.max(...bs.map((b) => b.cum), 100));
  const x = (i) => m.l + (i + 0.5) * (iw / bs.length);
  const yB = (v) => m.t + ih - (v / maxBar) * ih;
  const yC = (v) => m.t + ih - (v / maxCum) * ih;

  // Rejilla y ejes
  for (let k = 0; k <= 4; k++) {
    const v = (maxBar / 4) * k, y = yB(v);
    svg.append(svgEl('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: 'cg-grid' }));
    svg.append(svgEl('text', { x: m.l - 8, y: y + 4, 'text-anchor': 'end', class: 'cg-axis' }, metric === 'sales' ? String(+v.toFixed(1)) : money(v)));
    svg.append(svgEl('text', { x: W - m.r + 8, y: yC((maxCum / 4) * k) + 4, class: 'cg-axis cg-axis-r' }, money((maxCum / 4) * k)));
  }
  const step = Math.ceil(bs.length / Math.max(4, Math.floor(iw / 58)));
  bs.forEach((b, i) => { if (i % step === 0 || i === bs.length - 1) svg.append(svgEl('text', { x: x(i), y: H - 10, 'text-anchor': 'middle', class: 'cg-axis' }, bucketLabel(b, unit, true))); });

  // Promedio del periodo
  const total = bs.reduce((s, b) => s + barVal(b), 0);
  const avg = total / bs.length;
  if (avg > 0) {
    svg.append(svgEl('line', { x1: m.l, x2: W - m.r, y1: yB(avg), y2: yB(avg), class: 'cg-avg' }));
    svg.append(svgEl('text', { x: m.l + 6, y: yB(avg) - 6, class: 'cg-avg-label' }, `promedio ${metric === 'sales' ? avg.toFixed(1) : money(avg)}`));
  }

  // Resaltado de columna (debajo de las barras)
  const hl = svgEl('rect', { class: 'cg-col-hl', x: 0, y: m.t, width: 0, height: ih, rx: 8, opacity: 0 });
  svg.append(hl);

  // Barras
  const bw = Math.max(3, Math.min(34, (iw / bs.length) * 0.62));
  bs.forEach((b, i) => {
    const delay = `${Math.min(i * 18, 600)}ms`;
    if (metric === 'sales') {
      const h1 = ih * (b.monthly / maxBar), h2 = ih * (b.yearly / maxBar);
      if (b.monthly) svg.append(svgEl('rect', { class: 'cg-bar', x: x(i) - bw / 2, y: yB(b.monthly), width: bw, height: Math.max(0, h1), rx: Math.min(6, bw / 3), fill: 'url(#gMon)', style: `animation-delay:${delay}` }));
      if (b.yearly) svg.append(svgEl('rect', { class: 'cg-bar', x: x(i) - bw / 2, y: yB(b.monthly + b.yearly), width: bw, height: Math.max(0, h2 - 1.5), rx: Math.min(6, bw / 3), fill: 'url(#gYear)', style: `animation-delay:${delay}` }));
    } else if (b.earn) {
      svg.append(svgEl('rect', { class: 'cg-bar', x: x(i) - bw / 2, y: yB(b.earn), width: bw, height: ih * (b.earn / maxBar), rx: Math.min(6, bw / 3), fill: 'url(#gEarn)', opacity: 0.85, style: `animation-delay:${delay}` }));
    }
  });

  // Ganancia acumulada (eje derecho)
  const pts = bs.map((b, i) => [x(i), yC(b.cum)]);
  const smooth = pts.map((p, i) => {
    if (!i) return `M${p[0]} ${p[1]}`;
    const q = pts[i - 1], cx = (q[0] + p[0]) / 2;
    return `C${cx} ${q[1]} ${cx} ${p[1]} ${p[0]} ${p[1]}`;
  }).join(' ');
  svg.append(svgEl('path', { d: `${smooth} L${pts[pts.length - 1][0]} ${m.t + ih} L${pts[0][0]} ${m.t + ih} Z`, fill: 'url(#gArea)', class: 'cg-area' }));
  const line = svgEl('path', { d: smooth, class: 'cg-line' });
  svg.append(line);

  // Interacción
  const cross = svgEl('line', { class: 'cg-cross', y1: m.t, y2: m.t + ih, x1: 0, x2: 0, opacity: 0 });
  const dot = svgEl('circle', { class: 'cg-dot', r: 5, cx: 0, cy: 0, opacity: 0 });
  svg.append(cross, dot);
  const tip = $('chartTip');
  const colW = iw / bs.length;
  bs.forEach((b, i) => {
    const hit = svgEl('rect', { class: 'cg-hit', x: m.l + i * colW, y: m.t, width: colW, height: ih + m.b });
    const show = () => {
      hl.setAttribute('x', m.l + i * colW + 2); hl.setAttribute('width', colW - 4); hl.setAttribute('opacity', 1);
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('opacity', 1);
      dot.setAttribute('cx', x(i)); dot.setAttribute('cy', yC(b.cum)); dot.setAttribute('opacity', 1);
      tip.innerHTML = `<div class="tt-date">${escapeHtml(bucketLabel(b, unit, false))}</div>
        <div class="tt-row"><span><i style="background:${COLORS.monthly}"></i>Mensual</span><b>${b.monthly}</b></div>
        <div class="tt-row"><span><i style="background:${COLORS.yearly}"></i>Anual</span><b>${b.yearly}</b></div>
        <hr><div class="tt-row"><span>Ganado en el periodo</span><b>${money(b.earn)}</b></div>
        <div class="tt-row"><span><i style="background:${COLORS.earn}"></i>Acumulado</span><b>${money(b.cum)}</b></div>`;
      const hostR = host.getBoundingClientRect(), panelR = host.parentElement.getBoundingClientRect();
      const px = (x(i) / W) * hostR.width + hostR.left - panelR.left;
      const tw = tip.offsetWidth || 200;
      tip.style.left = `${Math.min(panelR.width - tw - 10, Math.max(10, px + 14 > panelR.width - tw - 10 ? px - tw - 14 : px + 14))}px`;
      tip.style.top = `${hostR.top - panelR.top + 10}px`;
      tip.classList.add('is-on');
    };
    hit.addEventListener('pointerenter', show);
    hit.addEventListener('pointerdown', show);
    svg.append(hit);
  });
  svg.addEventListener('pointerleave', () => { tip.classList.remove('is-on'); cross.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); hl.setAttribute('opacity', 0); });
  host.append(svg);
  try { line.style.setProperty('--len', line.getTotalLength()); } catch { line.style.setProperty('--len', 3000); }

  // Leyenda y resumen con comparación
  $('chartLegend').innerHTML = (metric === 'sales'
    ? `<span><i style="background:linear-gradient(#00e5ff,#2979ff)"></i>Plan mensual</span><span><i style="background:linear-gradient(#c4b5fd,#7c4dff)"></i>Plan anual</span>`
    : `<span><i style="background:linear-gradient(#6ee7b7,#059669)"></i>Comisión del periodo</span>`)
    + `<span><i class="line" style="background:#34d399"></i>Ganancia acumulada (eje derecho)</span><span><i class="line" style="background:#ffc531"></i>Promedio</span>`;

  const rangeLabel = { '7': 'los últimos 7 días', '30': 'los últimos 30 días', '90': 'los últimos 90 días', '365': 'los últimos 12 meses', all: 'todo el historial' }[UI.range];
  const ok = valid(STATE.purchases);
  const inRange = ok.filter((p) => p.date >= bs[0].from);
  const earnIn = inRange.reduce((s, p) => s + p.commission, 0);
  let cmp = '';
  if (UI.range !== 'all') {
    const days = UI.range === '365' ? 365 : Number(UI.range);
    const { prev } = periodSplit(ok, days);
    if (prev.length) {
      const pct = Math.round(((inRange.length - prev.length) / prev.length) * 100);
      cmp = ` · <strong style="color:${pct >= 0 ? '#34d399' : '#ff8a9b'}">${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)} %</strong> frente al periodo anterior`;
    }
  }
  const best = bs.reduce((a, b) => (barVal(b) > barVal(a) ? b : a), bs[0]);
  $('chartSummary').innerHTML = `En ${rangeLabel}: <strong>${inRange.length} compra(s)</strong> y <strong>${money(earnIn)}</strong> de comisión${cmp}`
    + (barVal(best) ? ` · mejor ${unit === 'day' ? 'día' : unit === 'week' ? 'semana' : 'mes'}: <strong>${escapeHtml(bucketLabel(best, unit, false))}</strong>` : '');
}

// ── Dona de planes ──────────────────────────────────────────────────────────
function renderDonut(list) {
  const ok = valid(list);
  const mon = ok.filter((p) => p.plan === 'monthly'), yr = ok.filter((p) => p.plan === 'yearly');
  const svg = $('donut'); svg.innerHTML = '';
  const r = 76, C = 2 * Math.PI * r, total = ok.length || 1;
  svg.append(svgEl('circle', { cx: 100, cy: 100, r, fill: 'none', stroke: 'rgba(255,255,255,0.06)', 'stroke-width': 22 }));
  const gap = ok.length && mon.length && yr.length ? 6 : 0;
  const a1 = (mon.length / total) * C, a2 = (yr.length / total) * C;
  const c1 = svgEl('circle', { class: 'seg-arc', cx: 100, cy: 100, r, stroke: COLORS.monthly, 'stroke-dasharray': `0 ${C}` });
  const c2 = svgEl('circle', { class: 'seg-arc', cx: 100, cy: 100, r, stroke: COLORS.yearly, 'stroke-dasharray': `0 ${C}`, 'stroke-dashoffset': -a1 });
  svg.append(c1, c2);
  svg.append(svgEl('text', { x: 100, y: 104, class: 'donut-total' }, String(ok.length)));
  svg.append(svgEl('text', { x: 100, y: 126, class: 'donut-cap' }, ok.length === 1 ? 'compra' : 'compras'));
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (mon.length) c1.setAttribute('stroke-dasharray', `${Math.max(0, a1 - gap)} ${C}`);
    if (yr.length) c2.setAttribute('stroke-dasharray', `${Math.max(0, a2 - gap)} ${C}`);
  }));
  const pct = (n) => ok.length ? Math.round((n / ok.length) * 100) : 0;
  const sum = (a) => a.reduce((s, p) => s + p.commission, 0);
  $('donutLegend').innerHTML = `
    <li><i style="background:${COLORS.monthly}"></i><span>Premium mensual<small>${pct(mon.length)} % · ${money(sum(mon))} de comisión</small></span><b>${mon.length}</b></li>
    <li><i style="background:${COLORS.yearly}"></i><span>Premium anual<small>${pct(yr.length)} % · ${money(sum(yr))} de comisión</small></span><b>${yr.length}</b></li>
    <li><i style="background:linear-gradient(135deg,#fff3b0,#f59e0b)"></i><span>Comisión promedio<small>por compra válida</small></span><b>${money(ok.length ? sum(ok) / ok.length : 0)}</b></li>`;
}

function renderStatus(list) {
  const cnt = { paid: 0, pending: 0, refunded: 0 }, amt = { paid: 0, pending: 0, refunded: 0 };
  list.forEach((p) => { cnt[p.status]++; amt[p.status] += p.commission; });
  const total = list.length || 1;
  const names = { paid: 'Cobradas', pending: 'Por cobrar', refunded: 'Reembolsadas' };
  const bar = $('statusBar'); bar.innerHTML = '';
  ['paid', 'pending', 'refunded'].forEach((k) => {
    const s = document.createElement('span');
    s.style.background = COLORS[k]; s.style.width = '0%'; s.title = `${names[k]}: ${cnt[k]}`;
    bar.append(s);
    requestAnimationFrame(() => requestAnimationFrame(() => { s.style.width = `${(cnt[k] / total) * 100}%`; }));
  });
  $('statusLegend').innerHTML = ['paid', 'pending', 'refunded'].map((k) =>
    `<li><i style="background:${COLORS[k]}"></i>${names[k]}: <b>${cnt[k]}</b> · ${money(amt[k])}</li>`).join('');
}

// ── Próximo pago ────────────────────────────────────────────────────────────
function renderPayout(list) {
  const pay = payoutPlan(list);
  const svg = $('payoutRing'); svg.innerHTML = '';
  const defs = svgEl('defs'); const g = svgEl('linearGradient', { id: 'prGrad', x1: 0, y1: 0, x2: 1, y2: 1 });
  g.append(svgEl('stop', { offset: 0, 'stop-color': '#fff3b0' }), svgEl('stop', { offset: 0.5, 'stop-color': '#ffc531' }), svgEl('stop', { offset: 1, 'stop-color': '#f59e0b' }));
  defs.append(g); svg.append(defs);
  const r = 58, C = 2 * Math.PI * r;
  const progress = Math.min(1, pay.pendingTotal / MIN_PAYOUT_MXN);
  svg.append(svgEl('circle', { class: 'pr-bg', cx: 70, cy: 70, r }));
  const fg = svgEl('circle', { class: 'pr-fg', cx: 70, cy: 70, r, 'stroke-dasharray': C, 'stroke-dashoffset': C });
  svg.append(fg);
  svg.append(svgEl('text', { x: 70, y: 74, class: 'pr-txt' }, `${Math.round(progress * 100)} %`));
  svg.append(svgEl('text', { x: 70, y: 92, class: 'pr-sub' }, `del mínimo de ${money(MIN_PAYOUT_MXN)}`));
  requestAnimationFrame(() => requestAnimationFrame(() => fg.setAttribute('stroke-dashoffset', C * (1 - progress))));

  if (pay.next) {
    $('payoutAmount').textContent = money(pay.next.amount);
    $('payoutDate').textContent = 'Se paga el ' + fmtLong(pay.next.date);
    const days = Math.max(0, Math.ceil((pay.next.date - new Date()) / DAY));
    $('payoutNote').textContent = `Faltan ${days} día(s). Incluye las comisiones que terminan su garantía de ${HOLD_DAYS} días antes del corte.`;
  } else if (pay.pendingTotal > 0) {
    $('payoutAmount').textContent = money(pay.pendingTotal);
    $('payoutDate').textContent = 'Acumulando para el mínimo';
    $('payoutNote').textContent = `Te faltan ${money(MIN_PAYOUT_MXN - pay.pendingTotal)} para llegar al mínimo de ${money(MIN_PAYOUT_MXN)}. Lo que llevas no se pierde: se suma al siguiente corte.`;
  } else {
    $('payoutAmount').textContent = money(0);
    $('payoutDate').textContent = 'Sin comisiones pendientes';
    $('payoutNote').textContent = 'Comparte tu código: cada compra nueva aparecerá aquí con su fecha de pago.';
  }
}

// ── Mapa de calor día × hora ────────────────────────────────────────────────
function renderHeatmap(list) {
  const ok = valid(list);
  const days = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const slots = ['0–4', '4–8', '8–12', '12–16', '16–20', '20–24'];
  const grid = days.map(() => Array(6).fill(0));
  ok.forEach((p) => { const d = (p.date.getDay() + 6) % 7, s = Math.floor(p.date.getHours() / 4); grid[d][s]++; });
  const max = Math.max(1, ...grid.flat());
  let html = '<div></div>' + slots.map((s) => `<div class="hm-h">${s}</div>`).join('');
  grid.forEach((row, d) => {
    html += `<div class="hm-d">${days[d]}</div>`;
    row.forEach((v, s) => {
      const a = v / max;
      const bg = v ? `rgba(${Math.round(0 + 124 * a)}, ${Math.round(229 - 152 * a)}, 255, ${0.18 + a * 0.75})` : 'rgba(255,255,255,0.04)';
      html += `<div class="hm-c" style="background:${bg}" title="${days[d]} ${slots[s]} h: ${v} compra(s)">${v ? `<span>${v}</span>` : ''}</div>`;
    });
  });
  $('heatmap').innerHTML = html;
  let best = null;
  grid.forEach((row, d) => row.forEach((v, s) => { if (v && (!best || v > best.v)) best = { v, d, s }; }));
  const dayTotals = grid.map((r) => r.reduce((a, b) => a + b, 0));
  const bestDay = dayTotals.indexOf(Math.max(...dayTotals));
  $('heatBest').innerHTML = best
    ? `Tu mejor momento: <strong>${days[best.d]} de ${slots[best.s]} h</strong> (${best.v} compra${best.v > 1 ? 's' : ''}). Día más fuerte: <strong>${['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][bestDay]}</strong>.`
    : 'Cuando tengas ventas verás aquí los días y horas en que más compran con tu código.';
}

// ── Ranking ─────────────────────────────────────────────────────────────────
function renderLeaders() {
  const rows = STATE.leaders || [];
  const el = $('leaderList');
  if (!rows.length) { el.innerHTML = '<li class="leader-empty">El ranking aparecerá en cuanto haya ventas registradas.</li>'; return; }
  const me = STATE.profile.code;
  const top = rows.slice(0, 5);
  const myIdx = rows.findIndex((r) => r.code === me);
  if (myIdx >= 5) top.push(rows[myIdx]);
  const max = Math.max(1, ...rows.map((r) => r.sales));
  el.innerHTML = top.map((r) => {
    const pos = rows.indexOf(r) + 1;
    return `<li class="${r.code === me ? 'is-me' : ''}">
      <span class="leader-pos">${pos}</span>
      <div><div class="leader-name">${escapeHtml(r.name)}${r.code === me ? ' · tú' : ''}</div><div class="leader-track"><span style="width:${(r.sales / max) * 100}%"></span></div></div>
      <span class="leader-count">${r.sales}<small>compras</small></span>
    </li>`;
  }).join('');
}

// ── Historial ───────────────────────────────────────────────────────────────
function filtered() {
  return UI.filter === 'all' ? STATE.purchases : STATE.purchases.filter((p) => p.status === UI.filter);
}
function renderHistory() {
  const rows = filtered();
  const body = $('historyBody');
  $('historyEmpty').classList.toggle('is-hidden', rows.length > 0);
  if (!STATE.purchases.length) $('historyEmpty').textContent = 'Aún no hay compras registradas con tu código. Cuando alguien compre Premium con él, aparecerá aquí al momento.';
  else if (!rows.length) $('historyEmpty').textContent = 'No hay compras con este estado.';
  const now = new Date();
  body.innerHTML = rows.slice(0, UI.shown).map((p) => {
    const rel = p.status === 'refunded' ? '—' : (p.status === 'paid' ? 'Pagada' : (p.release <= now ? 'Liberada' : fmtDate(p.release)));
    return `<tr>
      <td class="num">${fmtDate(p.date)}</td>
      <td class="num">${fmtTime(p.date)}</td>
      <td><span class="plan-pill"><i style="background:${COLORS[p.plan]}"></i>${p.planLabel}</span></td>
      <td class="num">${p.status === 'refunded' ? '<s>' + money(p.commission) + '</s>' : money(p.commission)}</td>
      <td class="num">${rel}</td>
      <td>${statusBadge(p.status)}</td>
    </tr>`;
  }).join('');
  $('historyMore').classList.toggle('is-hidden', rows.length <= UI.shown);
}

function downloadCsv() {
  if (!STATE) return;
  const names = { paid: 'Cobrada', pending: 'Por cobrar', refunded: 'Reembolsada' };
  const lines = [['Fecha', 'Hora', 'Plan', 'Comision MXN', 'Se libera', 'Estado']];
  filtered().forEach((p) => lines.push([fmtDate(p.date), fmtTime(p.date), p.planLabel, String(Math.round(p.commission)), fmtDate(p.release), names[p.status]]));
  const csv = '﻿' + lines.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `ventas-${(STATE.profile.code || 'creador').toLowerCase()}.csv`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function wireDashboard() {
  document.querySelectorAll('[data-metric]').forEach((b) => b.addEventListener('click', () => {
    UI.metric = b.dataset.metric;
    document.querySelectorAll('[data-metric]').forEach((x) => x.classList.toggle('is-active', x === b));
    if (STATE) renderMainChart();
  }));
  document.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', () => {
    UI.range = b.dataset.range;
    document.querySelectorAll('[data-range]').forEach((x) => x.classList.toggle('is-active', x === b));
    if (STATE) renderMainChart();
  }));
  document.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => {
    UI.filter = b.dataset.filter; UI.shown = 25;
    document.querySelectorAll('[data-filter]').forEach((x) => x.classList.toggle('is-active', x === b));
    if (STATE) renderHistory();
  }));
  $('historyMoreBtn').addEventListener('click', () => { UI.shown += 25; renderHistory(); });
  $('csvBtn').addEventListener('click', downloadCsv);
  $('refreshBtn').addEventListener('click', async () => {
    if (DEMO) { renderDashboard(demoData()); return; }
    const user = fb && fb.auth.currentUser;
    if (user) onLoggedIn(user);
  });
  let rt = 0;
  let lastW = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => {
    const w = $('mainChart').clientWidth;
    if (STATE && w && w !== lastW && !$('dashboardView').classList.contains('is-hidden')) { lastW = w; renderMainChart(); }
  }, 150); });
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

  wireDashboard();
}

// ── Datos de demostración (?demo=1) ──────────────────────────────────────────
// Ventas de ejemplo con tendencia creciente, más ventas por la tarde-noche y fines
// de semana, algunos reembolsos y las más viejas ya pagadas. Sin tocar Firebase.
function demoData() {
  let seed = 20261208;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const now = Date.now();
  const purchases = [];
  for (let back = 160; back >= 0; back--) {
    const day = new Date(now - back * DAY);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    const trend = 0.6 + (160 - back) / 160 * 2.4;
    let n = Math.floor(rnd() * (trend + (weekend ? 0.8 : 0)) + (rnd() < 0.18 ? 1 : 0));
    for (let k = 0; k < n; k++) {
      const hourPick = rnd();
      const hour = hourPick < 0.08 ? 1 + Math.floor(rnd() * 5) : hourPick < 0.3 ? 9 + Math.floor(rnd() * 5) : hourPick < 0.55 ? 13 + Math.floor(rnd() * 5) : 18 + Math.floor(rnd() * 5);
      const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, Math.floor(rnd() * 60));
      if (d.getTime() > now) continue;
      const yearly = rnd() < 0.27;
      const rel = new Date(d.getTime() + HOLD_DAYS * DAY);
      const paidOn = new Date(rel.getFullYear(), rel.getMonth() + 1, PAY_DAY);
      const status = rnd() < 0.035 ? 'refunded' : paidOn.getTime() < now ? 'paid' : 'pending';
      purchases.push({
        productId: yearly ? 'dragodocs_premium_yearly_desc' : 'dragodocs_premium_monthly_desc',
        commissionMicros: yearly ? 200000000 : 20000000,
        commissionCurrency: 'MXN', status, createdAt: d.getTime(),
      });
    }
  }
  const leaders = [
    { code: 'MAESTRAANA', name: 'Maestra Ana', sales: 212 },
    { code: 'TECHLALO', name: 'Tech con Lalo', sales: 176 },
    { code: 'DRAGO10', name: 'Creador de Demostración', sales: purchases.filter((p) => p.status !== 'refunded').length },
    { code: 'APUNTESMX', name: 'Apuntes MX', sales: 98 },
    { code: 'PROFEDIGITAL', name: 'Profe Digital', sales: 61 },
    { code: 'CONTAFACIL', name: 'Conta Fácil', sales: 34 },
  ].sort((a, b) => b.sales - a.sales);
  const rank = leaders.findIndex((r) => r.code === 'DRAGO10') + 1;
  return {
    profile: { uid: 'demo', code: 'DRAGO10', name: 'Creador de Demostración' },
    purchases, rank, totalCreators: leaders.length, leaders,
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
    showView('auth');
    showLoginError('No se pudo conectar con el servidor. Revisa tu internet y recarga la página.');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
