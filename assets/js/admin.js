// Panel de Emma Magic Party. Datos en la base de EBM (tablas emma_*), protegidos por login y RLS.
const SUPABASE_URL = 'https://rhjbpkaesobsbnkvioyh.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MlzXIojQfbcUDiHUGJ_4wg_lcWCmJ27';
const CLIENT_SLUG = 'emma-magic-party';
const BUCKET = 'emma-galeria';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => (Math.round(Number(n || 0) * 100) / 100).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €';
const eur2 = n => Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const cap1 = t => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
const fmtD = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => s ? cap1(new Date(s + 'T00:00:00').toLocaleDateString('es-ES', o)) : '';
const hhmm = t => (t || '').slice(0, 5);
const digits = s => String(s || '').replace(/\D/g, '');
const normPhone = s => { let d = digits(s); if (d.startsWith('0034')) d = d.slice(4); if (d.length === 11 && d.startsWith('34')) d = d.slice(2); return d; };
const waLink = (phone, text) => `https://wa.me/34${normPhone(phone)}?text=${encodeURIComponent(text || '')}`;
const pubUrl = p => !p ? '' : /^https?:/.test(p) ? p : `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${p}`;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const GROUPS = { lunes_jueves: 'Lunes a jueves', viernes_visperas: 'Viernes y vísperas de festivo', finde_festivos: 'Sábados, domingos y festivos', nochebuena: 'Nochebuena y Nochevieja', navidad: 'Navidad y Año Nuevo' };
const ST = { pendiente: ['pend', 'Pendiente'], confirmada: ['conf', 'Confirmada'], cancelada: ['canc', 'Cancelada'] };

const S = { res: [], plans: [], packs: [], events: [], coupons: [], gallery: [], videos: [], invoices: [], sigs: [], invs: [], fest: new Set(), owner: {}, rules: { deposit: 50, cleaning: 30, extra_hour: 25, capacity: 52 }, clientId: null, view: 'resumen' };

const NAV = [
  ['resumen', '🏠', 'Resumen'], ['reservas', '🎉', 'Reservas'], ['calendario', '📅', 'Calendario'], ['clientes', '👨‍👩‍👧', 'Clientes'],
  ['precios', '🎁', 'Tarifas y packs'], ['eventos', '👑', 'Eventos'], ['cupones', '🏷️', 'Cupones'], ['galeria', '🖼️', 'Galería web'],
  ['invitaciones', '💌', 'Invitaciones'], ['contratos', '✍️', 'Contratos'], ['facturas', '🧾', 'Facturas'], ['impuestos', '💶', 'Impuestos'], ['estadisticas', '📊', 'Estadísticas'],
];
const TABS = ['resumen', 'reservas', 'calendario', 'clientes'];

// ---------- utilidades de interfaz ----------
function saved(t) { const s = $('saved'); s.textContent = '✓ ' + t; s.classList.add('on'); clearTimeout(saved.t); saved.t = setTimeout(() => s.classList.remove('on'), 2600); }
function fail(e) { console.error(e); alert('No se ha podido guardar: ' + (e?.message || e)); }
function openModal(html) { $('modal').innerHTML = `<button type="button" class="close" data-close>✕</button>` + html; $('ov').classList.add('on'); $('modal').scrollTop = 0; }
function closeModal() { $('ov').classList.remove('on'); }
$('ov').addEventListener('click', e => { if (e.target.id === 'ov' || e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
function toast(k, t, p) { $('toastK').textContent = k; $('toastT').textContent = t; $('toastP').textContent = p; $('toast').classList.add('on'); setTimeout(() => $('toast').classList.remove('on'), 7000); }

function dayGroupFor(s) {
  const md = s.slice(5);
  if (md === '12-24' || md === '12-31') return 'nochebuena';
  if (md === '12-25' || md === '01-01') return 'navidad';
  const dow = new Date(s + 'T00:00:00').getDay();
  if (dow === 0 || dow === 6 || S.fest.has(s)) return 'finde_festivos';
  if (dow === 5 || S.fest.has(addDays(s, 1))) return 'viernes_visperas';
  return 'lunes_jueves';
}
const planOf = r => S.plans.find(p => p.id === r.pricing_plan_id);
const packOf = r => S.packs.find(p => p.id === r.pack_id);
const evOf = r => r.event_id ? S.events.find(e => e.id === r.event_id) : null;
const plz = r => `${r.event_adults || 0} adulto + peque${r.event_companions ? ` · ${r.event_companions} acomp.` : ''}`;
function priceParts(r) {
  const ev = evOf(r);
  if (r.event_id) {
    const a = Number(r.event_adults || 0), c = Number(r.event_companions || 0);
    const pa = Number(ev?.price_adult || 0), pc = Number(ev?.price_companion || 0);
    const calc = a * pa + c * pc;
    return { ev, a, c, pa, pc, base: calc, eh: 0, cl: 0, disc: 0, calc, total: r.manual_price != null ? Number(r.manual_price) : calc };
  }
  const plan = planOf(r), pack = packOf(r);
  const base = pack ? Number(pack.price || 0) : Number(plan?.price || 0);
  const eh = Number(r.extra_hours || 0) * Number(plan?.extra_hour ?? S.rules.extra_hour);
  const cl = r.wants_cleaning ? Number(S.rules.cleaning) : 0;
  const disc = Number(r.discount_amount || 0);
  const calc = Math.max(0, base + eh + cl - disc);
  return { plan, pack, base, eh, cl, disc, calc, total: r.manual_price != null ? Number(r.manual_price) : calc };
}
const resTitle = r => r.event_id ? `🎟️ ${evOf(r)?.title || (r.event_type || 'Evento').replace(/^Evento: /, '')} · ${r.full_name}` : r.birthday_child ? `${r.event_type || 'Fiesta'} · ${r.birthday_child}` : `${r.event_type || 'Fiesta'} · ${r.full_name}`;
const sigOf = r => S.sigs.find(s => s.reservation_id === r.id);
const invOf = r => S.invoices.find(i => i.reservation_id === r.id);
const chip = st => `<span class="chip ${ST[st]?.[0] || ''}">${ST[st]?.[1] || esc(st)}</span>`;

// ---------- carga de datos ----------
async function loadAll() {
  const q = (t, f) => f(db.from(t).select('*')).then(r => { if (r.error) throw r.error; return r.data || []; });
  const [res, plans, packs, events, coupons, gallery, videos, invoices, sigs, invs, fest, sets] = await Promise.all([
    q('emma_reservations', x => x.order('event_date')), q('emma_pricing_plans', x => x.order('sort_order')), q('emma_packs', x => x.order('sort_order')),
    q('emma_events', x => x.order('event_date')), q('emma_coupons', x => x.order('created_at', { ascending: false })),
    q('emma_gallery_images', x => x.order('sort_order').order('created_at')), q('emma_videos', x => x.order('created_at', { ascending: false })),
    q('emma_invoices', x => x.order('issue_date', { ascending: false })), q('emma_contract_signatures', x => x), q('emma_invitation_creations', x => x),
    q('emma_festivos', x => x), q('emma_settings', x => x),
  ]);
  Object.assign(S, { res, plans, packs, events, coupons, gallery, videos, invoices, sigs, invs });
  S.fest = new Set(fest.map(f => f.event_date));
  sets.forEach(s => { if (s.key === 'owner') S.owner = s.value; if (s.key === 'rules') S.rules = { ...S.rules, ...s.value }; });
  if (!S.clientId) { const { data } = await db.from('clients').select('id').eq('slug', CLIENT_SLUG).maybeSingle(); S.clientId = data?.id || null; }
}

// ---------- navegación ----------
function buildNav() {
  $('nav').innerHTML = NAV.map(([k, e, l]) => `<a href="#${k}" data-v="${k}"><span class="e">${e}</span>${l}${k === 'reservas' ? '<span class="n" id="nPend" hidden></span>' : ''}</a>`).join('');
  $('tabbar').innerHTML = TABS.map(k => { const n = NAV.find(x => x[0] === k); return `<a href="#${k}" data-v="${k}"><span class="e">${n[1]}</span>${n[2]}</a>`; }).join('') + `<a href="#" id="moreBtn"><span class="e">☰</span>Más</a>`;
  $('moreList').innerHTML = NAV.filter(n => !TABS.includes(n[0])).map(([k, e, l]) => `<a href="#${k}" data-v="${k}"><span class="e">${e}</span>${l}</a>`).join('');
  $('moreBtn').onclick = e => { e.preventDefault(); $('more').hidden = false; };
  $('more').onclick = e => { if (e.target.id === 'more' || e.target.closest('a')) $('more').hidden = true; };
}
function go() {
  const v = (location.hash.slice(1) || 'resumen').split('?')[0];
  S.view = VIEWS[v] ? v : 'resumen';
  document.querySelectorAll('[data-v]').forEach(a => a.classList.toggle('on', a.dataset.v === S.view));
  const pend = S.res.filter(r => r.status === 'pendiente').length;
  const n = $('nPend'); if (n) { n.hidden = !pend; n.textContent = pend; }
  $('main').innerHTML = VIEWS[S.view]();
  AFTER[S.view]?.();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', go);
async function refresh(msg) { await loadAll(); go(); if (msg) saved(msg); }

// ---------- vistas ----------
const VIEWS = {}, AFTER = {};

// ---------- avisos al móvil (push con la función push de EBM) ----------
const PUSH_FN = `${SUPABASE_URL}/functions/v1/push`;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushOK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...b].map(c => c.charCodeAt(0))); };
async function pushCall(action, body) {
  const { data: { session } } = await db.auth.getSession();
  const r = await fetch(`${PUSH_FN}?action=${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'No se ha podido');
  return j;
}
async function currentSub() {
  if (!pushOK) return null;
  try { return await Promise.race([navigator.serviceWorker.getRegistration().then(reg => reg ? reg.pushManager.getSubscription() : null), new Promise(r => setTimeout(() => r(null), 3000))]); } catch (_) { return null; }
}
async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Has dicho que no a los avisos. Puedes activarlos en los ajustes del navegador.');
  const reg = await navigator.serviceWorker.register('sw-admin.js'); await navigator.serviceWorker.ready;
  const { key } = await (await fetch(`${PUSH_FN}?action=key`)).json();
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) });
  await pushCall('subscribe', { subscription: sub.toJSON() });
}
async function renderPushCard() {
  const el = $('pushCard'); if (!el) return;
  const box = (txt, btns = '') => `<div class="card" style="margin-bottom:16px;display:flex;gap:14px;align-items:center;flex-wrap:wrap;border-left:5px solid var(--pink)"><div style="font-size:1.8rem">🔔</div><div style="flex:1;min-width:200px">${txt}</div>${btns}</div>`;
  if (isIOS && !isStandalone) { el.innerHTML = box('<b>Recibe un aviso en el móvil con cada reserva nueva.</b><br><span style="color:var(--ink-s);font-weight:600">En iPhone, primero instala el panel: pulsa el botón Compartir de Safari (el cuadrado con la flecha) y elige «Añadir a pantalla de inicio». Luego ábrelo desde ese icono y activa aquí los avisos.</span>'); return; }
  if (!pushOK) { el.innerHTML = box('<b>Avisos al móvil</b><br><span style="color:var(--ink-s);font-weight:600">Este navegador no permite avisos. Prueba con Chrome en Android o instala el panel en el iPhone.</span>'); return; }
  const sub = await currentSub();
  if (sub && Notification.permission === 'granted') {
    el.innerHTML = box('<b>Avisos activados en este dispositivo ✅</b><br><span style="color:var(--ink-s);font-weight:600">Te llegará un aviso con cada solicitud de reserva, cada plaza de evento y cada contrato firmado.</span>', '<div class="row-act"><button class="btn btn-ghost btn-s" id="pushTest">Mandar una prueba</button><button class="btn btn-ghost btn-s" id="pushOff">Quitar</button></div>');
    $('pushTest').onclick = async () => { try { await pushCall('test', { url: new URL('admin.html#resumen', location.href).href }); saved('Prueba enviada: te llegará en unos segundos'); } catch (e) { fail(e); } };
    $('pushOff').onclick = async () => { try { await pushCall('unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); saved('Avisos quitados en este dispositivo'); renderPushCard(); } catch (e) { fail(e); } };
    return;
  }
  el.innerHTML = box(`<b>Recibe un aviso en el móvil con cada reserva nueva</b><br><span style="color:var(--ink-s);font-weight:600">Solicitudes de reserva, plazas de eventos y contratos firmados. ${isStandalone ? '' : 'Consejo: instala antes el panel como app (menú del navegador › «Añadir a pantalla de inicio» o «Instalar»).'}</span>`, '<button class="btn btn-pink btn-s" id="pushOn">Activar avisos</button>');
  $('pushOn').onclick = async e => { e.target.disabled = true; e.target.textContent = 'Activando…'; try { await enablePush(); saved('Avisos activados'); await pushCall('test', { url: new URL('admin.html#resumen', location.href).href }).catch(() => {}); } catch (err) { alert(err.message || err); } renderPushCard(); };
}
AFTER.resumen = () => { renderPushCard().catch(() => {}); };

VIEWS.resumen = () => {
  const t = today(), now = new Date();
  const pend = S.res.filter(r => r.status === 'pendiente').sort((a, b) => a.created_at < b.created_at ? 1 : -1);
  const next = S.res.filter(r => r.status === 'confirmada' && r.event_date >= t).slice(0, 8);
  const mKey = t.slice(0, 7);
  const month = S.res.filter(r => r.status === 'confirmada' && r.event_date.startsWith(mKey));
  const h = now.getHours(), hi = h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
  const nameOf = (S.owner.name || 'Emma').split(' ')[0];
  return `<div class="top"><div><h1>¡${hi}, ${esc(nameOf)}! 👋</h1><p>${cap1(now.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }))}</p></div>
    <div class="row-act"><button class="btn btn-pink btn-s" data-act="newres">+ Reserva manual</button><a class="btn btn-ghost btn-s" href="./" target="_blank">Ver la web</a><button class="btn btn-ghost btn-s" data-act="pwd">🔑 Mi contraseña</button></div></div>
    <div id="pushCard"></div>
    <div class="kpis">
      <div class="kpi"><small>Solicitudes por contestar</small><b>${pend.length}</b><span>${pend.length ? 'contéstalas por WhatsApp' : 'todo al día'}</span></div>
      <div class="kpi"><small>Fiestas este mes</small><b>${month.length}</b><span>${MONTHS[now.getMonth()]}</span></div>
      <div class="kpi"><small>Ingresos del mes</small><b>${eur(month.reduce((a, r) => a + priceParts(r).total, 0))}</b><span>reservas confirmadas</span></div>
      <div class="kpi"><small>Próximas fiestas</small><b>${S.res.filter(r => r.status === 'confirmada' && r.event_date >= t).length}</b><span>desde hoy</span></div>
    </div>
    <div class="cols">
      <div class="card"><h3>📩 Solicitudes nuevas</h3><div class="list">${pend.length ? pend.map(resItem).join('') : '<p class="empty">No hay solicitudes pendientes.</p>'}</div></div>
      <div class="card"><h3>🎈 Próximas fiestas</h3><div class="list">${next.length ? next.map(resItem).join('') : '<p class="empty">No hay fiestas confirmadas próximamente.</p>'}</div>
        <h3 style="margin-top:18px">🔔 Avisos al móvil</h3><p style="color:var(--ink-s);font-weight:600;font-size:.9rem">Instala este panel en tu móvil (menú del navegador › «Añadir a pantalla de inicio») para tenerlo como una app.</p></div>
    </div>`;
};
function resItem(r) {
  const d = new Date(r.event_date + 'T00:00:00');
  const pk = packOf(r);
  return `<div class="it" data-res="${r.id}"><div class="dt"><b>${d.getDate()}</b><small>${MONTHS[d.getMonth()].slice(0, 3)}</small></div><div class="who"><b>${esc(resTitle(r))}</b><p>${r.event_id ? esc(plz(r)) : esc(planOf(r)?.label || '')} ${hhmm(r.start_time)}–${hhmm(r.end_time)}${pk ? ' · ' + esc(pk.name) : ''}${r.event_id ? '' : ' · ' + esc(r.full_name)}</p></div><span class="st">${chip(r.status)}</span></div>`;
}
document.addEventListener('click', e => { const it = e.target.closest('[data-res]'); if (it) openRes(it.dataset.res); });

// Reservas
let resFilter = 'todas', resMonth = today().slice(0, 7);
const FMAP = { pendientes: 'pendiente', confirmadas: 'confirmada', canceladas: 'cancelada' };
VIEWS.reservas = () => {
  const [y, m] = resMonth.split('-').map(Number);
  const list = S.res.filter(r => (resFilter === 'proximas' ? r.event_date >= today() : r.event_date.startsWith(resMonth)) && (!FMAP[resFilter] || r.status === FMAP[resFilter]));
  const inMonth = S.res.filter(r => r.event_date.startsWith(resMonth));
  const conf = inMonth.filter(r => r.status === 'confirmada');
  return `<div class="top"><div><h1>Reservas</h1><p>${cap1(MONTHS[m - 1])} ${y}</p></div><div class="row-act"><button class="btn btn-ghost btn-s" data-month="-1">‹</button><button class="btn btn-ghost btn-s" data-month="1">›</button><button class="btn btn-pink btn-s" data-act="newres">+ Reserva manual</button></div></div>
    <div class="kpis"><div class="kpi"><small>Ingresos del mes</small><b>${eur(conf.reduce((a, r) => a + priceParts(r).total, 0))}</b><span>confirmadas</span></div>
      <div class="kpi"><small>Confirmadas</small><b>${conf.length}</b><span>este mes</span></div>
      <div class="kpi"><small>Pendientes</small><b>${inMonth.filter(r => r.status === 'pendiente').length}</b><span>por contestar</span></div>
      <div class="kpi"><small>Con pack</small><b>${conf.filter(r => r.pack_id).length}</b><span>de ${conf.length} confirmadas</span></div></div>
    <div class="chips" style="margin-bottom:14px" id="resChips">${[['todas', 'Todas'], ['pendientes', 'Pendientes'], ['confirmadas', 'Confirmadas'], ['canceladas', 'Canceladas'], ['proximas', 'Próximas']].map(([k, l]) => `<button class="${resFilter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
    <div class="res">${list.length ? list.map(resCard).join('') : '<p class="empty">No hay reservas con este filtro.</p>'}</div>`;
};
AFTER.reservas = () => {
  $('resChips').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { resFilter = b.dataset.f; go(); } };
  document.querySelectorAll('[data-month]').forEach(b => b.onclick = () => { const [y, m] = resMonth.split('-').map(Number); const d = new Date(y, m - 1 + Number(b.dataset.month), 1); resMonth = ymd(d).slice(0, 7); go(); });
};
function resCard(r) {
  const p = priceParts(r), sig = sigOf(r);
  return `<div class="rc ${r.status === 'confirmada' ? 'c' : ''}" data-res="${r.id}" style="${r.status === 'cancelada' ? 'opacity:.6;border-left-color:#B8A9C9' : ''}"><div style="display:flex;justify-content:space-between;align-items:start;gap:8px"><h4>${esc(resTitle(r))}</h4>${chip(r.status)}</div>
    <div class="meta">${fmtD(r.event_date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${hhmm(r.start_time)}–${hhmm(r.end_time)} · ${esc(r.full_name)}</div>
    <div class="tags">${r.event_id ? `<span>🎟️ ${r.event_adults || 0} adulto + peque</span>${r.event_companions ? `<span>➕ ${r.event_companions} acompañante${r.event_companions > 1 ? 's' : ''}</span>` : ''}` : p.pack ? `<span>🎁 ${esc(p.pack.name)}${r.pack_option ? ' · ' + esc(r.pack_option) : ''}</span>` : `<span>🏠 ${esc(p.plan?.label || 'Sala')}</span>`}${r.extra_hours ? `<span>⏰ +${r.extra_hours} h</span>` : ''}${r.wants_cleaning ? '<span>🧹 Limpieza</span>' : ''}${(r.services || []).map(x => `<span>✨ ${esc(x)}</span>`).join('')}${r.guests_estimate && !r.event_id ? `<span>👥 ${r.guests_estimate}</span>` : ''}${r.deposit_paid ? '<span>🔒 Fianza</span>' : ''}${sig ? '<span>✍️ Firmado</span>' : ''}</div>
    <div class="ft"><span style="font-weight:700;color:var(--ink-s);font-size:.82rem">${r.source === 'web' ? 'Desde la web' : 'Apuntada a mano'}</span><b>${eur(p.total)}</b></div></div>`;
}

function waConfirm(r) {
  const d = fmtD(r.event_date, { weekday: 'long', day: 'numeric', month: 'long' });
  if (r.event_id) { const p = priceParts(r); return `¡Hola ${r.full_name.split(' ')[0]}! Soy Emma, de Emma Magic Party 🎈 Te confirmo tus plazas para «${p.ev?.title || 'el evento'}» el ${d}${r.start_time ? ` a las ${hhmm(r.start_time)}` : ''}: ${r.event_adults} ${r.event_adults == 1 ? 'entrada' : 'entradas'} de adulto + peque${r.event_companions ? ` y ${r.event_companions} ${r.event_companions == 1 ? 'acompañante' : 'acompañantes'}` : ''}. Total: ${eur(p.total)}. ¿Te paso cómo pagarlo?`; }
  return `Hola, ${r.full_name.split(' ')[0]}. Soy Emma, de Emma Magic Party 🎈 Te informo de que sí tengo libre el ${d} de ${hhmm(r.start_time)} a ${hhmm(r.end_time)} para tu ${(r.event_type || 'fiesta').toLowerCase()}. ¿Quieres que te informe de cómo dejar reservado tu día?`;
}
function waReject(r) {
  const d = fmtD(r.event_date, { weekday: 'long', day: 'numeric', month: 'long' });
  if (r.event_id) return `¡Hola ${r.full_name.split(' ')[0]}! Soy Emma, de Emma Magic Party. Siento decirte que para «${evOf(r)?.title || 'el evento'}» del ${d} ya no me quedan plazas 😔 Si se libera alguna, te aviso la primera.`;
  return `¡Hola ${r.full_name.split(' ')[0]}! Soy Emma, de Emma Magic Party. Siento decirte que el ${d} ya lo tengo ocupado 😔 ¿Te viene bien otro día? Te miro encantada.`;
}

function openRes(id) {
  const r = S.res.find(x => x.id === id); if (!r) return;
  const p = priceParts(r), sig = sigOf(r), inv = invOf(r);
  const contractUrl = r.contract_token ? new URL(`contrato.html?t=${r.contract_token}`, location.href).href : '';
  openModal(`${chip(r.status)} ${r.source === 'web' ? '<span class="chip li">Desde la web</span>' : ''}
    <h2 style="margin-top:8px">${esc(resTitle(r))}</h2><p style="color:var(--ink-s);font-weight:700">${fmtD(r.event_date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${hhmm(r.start_time)}–${hhmm(r.end_time)} · ${GROUPS[dayGroupFor(r.event_date)]}</p>
    <div class="kv"><div><small>Contacto</small><b>${esc(r.full_name)}</b></div><div><small>Teléfono</small><b>${esc(r.phone)}</b></div>
      <div><small>Correo</small><b>${esc(r.email || '—')}</b></div><div><small>${r.event_id ? 'Evento' : 'Celebración'}</small><b>${esc(r.event_id ? (p.ev?.title || r.event_type) : (r.event_type || '—'))}</b></div>
      ${r.event_id ? `<div><small>Plazas</small><b>${esc(plz(r))}</b></div>` : `<div><small>Invitados</small><b>${r.guests_estimate || '—'}${r.kids_count ? ` (${r.kids_count} niños)` : ''}</b></div>`}${r.event_id && r.birthday_child ? `<div><small>Peques</small><b>${esc(r.birthday_child)}</b></div>` : ''}<div><small>Pedida el</small><b>${new Date(r.created_at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b></div></div>
    ${(r.services && r.services.length) ? `<div class="sec-t">Servicios que pide <small>(el precio se lo das tú)</small></div><p style="background:var(--pink-xs);border-radius:12px;padding:10px 12px;font-weight:600">${r.services.map(x => '✨ ' + esc(x)).join('<br>')}${r.decoration_notes ? `<br><br>🎈 <b>Decoración:</b> ${esc(r.decoration_notes)}` : ''}</p>` : ''}
    ${r.message ? `<div class="sec-t">Mensaje</div><p style="background:var(--pink-xs);border-radius:12px;padding:10px 12px;font-weight:600">${esc(r.message)}</p>` : ''}
    <div class="sec-t">Precio</div>
    <div>${r.event_id ? `<div class="tot-line"><span>Adulto + peque × ${p.a} (${eur(p.pa)})</span><span>${eur(p.a * p.pa)}</span></div>${p.c ? `<div class="tot-line"><span>Acompañantes × ${p.c} (${eur(p.pc)})</span><span>${eur(p.c * p.pc)}</span></div>` : ''}` : p.pack ? `<div class="tot-line"><span>${esc(p.pack.name)}${r.pack_option ? ' · ' + esc(r.pack_option) : ''} (sala incluida)</span><span>${eur(p.base)}</span></div>` : `<div class="tot-line"><span>Sala · ${esc(p.plan?.label || '')}</span><span>${eur(p.base)}</span></div>`}
      ${p.eh ? `<div class="tot-line"><span>Horas extra (${r.extra_hours})</span><span>${eur(p.eh)}</span></div>` : ''}${p.cl ? `<div class="tot-line"><span>Limpieza</span><span>${eur(p.cl)}</span></div>` : ''}${p.disc ? `<div class="tot-line"><span>Cupón ${esc(r.coupon_code || '')}</span><span>−${eur(p.disc)}</span></div>` : ''}
      <div class="tot-line big"><span>Total${r.manual_price != null ? ' (precio a mano)' : ''}</span><span>${eur(p.total)}</span></div></div>
    <div class="grid2" style="margin-top:10px"><label class="fld">Precio a mano (opcional)<input class="inp" id="mPrice" type="number" step="0.01" value="${r.manual_price ?? ''}" placeholder="${p.calc}"></label>
      <label class="fld">${r.event_id ? 'Cómo ha pagado' : 'Método de la fianza'}<select class="inp" id="mDepM"><option value="">—</option>${['Bizum', 'Efectivo', 'Transferencia'].map(m => `<option ${r.deposit_method === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label></div>
    <div class="toggle-row"><span>${r.event_id ? '💶 Plazas pagadas' : `🔒 Fianza de ${eur(planOf(r)?.deposit ?? S.rules.deposit)} pagada`}</span><label class="switch"><input type="checkbox" id="mDep" ${r.deposit_paid ? 'checked' : ''}><span></span></label></div>
    <div class="toggle-row" ${r.event_id ? 'hidden' : ''}><span>↩️ Fianza devuelta</span><label class="switch"><input type="checkbox" id="mDepR" ${r.deposit_returned ? 'checked' : ''}><span></span></label></div>
    <label class="fld" style="margin-top:8px">Notas internas<textarea class="inp" id="mNotes" rows="2">${esc(r.admin_notes || '')}</textarea></label>
    <div class="row-act" style="margin-top:10px"><button class="btn btn-lila btn-s" id="mSave">Guardar cambios</button></div>
    <div class="sec-t">Responder</div>
    <div class="row-act">
      ${r.status !== 'confirmada' ? `<button class="btn btn-pink btn-s" data-st="confirmada">✓ Confirmar</button>` : ''}${r.status !== 'pendiente' ? `<button class="btn btn-ghost btn-s" data-st="pendiente">Volver a pendiente</button>` : ''}${r.status !== 'cancelada' ? `<button class="btn btn-ghost btn-s" data-st="cancelada">Rechazar / anular</button>` : ''}
    </div>
    <div class="row-act" style="margin-top:8px"><a class="btn btn-wa btn-s" target="_blank" rel="noopener" href="${waLink(r.phone, waConfirm(r))}">💬 ${r.event_id ? 'Confirmar plazas' : 'Está libre'}</a><a class="btn btn-ghost btn-s" target="_blank" rel="noopener" href="${waLink(r.phone, waReject(r))}">💬 ${r.event_id ? 'No quedan plazas' : 'Está ocupado'}</a><a class="btn btn-ghost btn-s" href="tel:${normPhone(r.phone)}">📞 Llamar</a></div>
    <div class="sec-t">${r.event_id ? 'Factura' : 'Contrato y factura'}</div>
    <div class="row-act">${r.event_id ? "" : sig ? `<button class="btn btn-lila btn-s" data-act="viewsig" data-id="${r.id}">✍️ Ver contrato firmado</button>` : `<button class="btn btn-wa btn-s" data-act="sendcontract" data-id="${r.id}">💬 ${r.contract_token ? 'Reenviar' : 'Enviar'} contrato para firmar</button>`}
      ${contractUrl && !sig && !r.event_id ? `<button class="btn btn-ghost btn-s" data-copy="${esc(contractUrl)}">Copiar enlace</button>` : ''}
      ${inv ? `<button class="btn btn-ghost btn-s" data-act="printinv" data-id="${inv.id}">🧾 Factura ${esc(inv.invoice_number)}</button>` : `<button class="btn btn-ghost btn-s" data-act="newinv" data-id="${r.id}">🧾 Hacer factura</button>`}
      ${r.event_id ? `<button class="btn btn-ghost btn-s" data-act="editplaza" data-id="${r.id}">✏️ Cambiar plazas</button>` : `<button class="btn btn-ghost btn-s" data-act="editres" data-id="${r.id}">✏️ Cambiar fecha o turno</button>`}
      <button class="btn btn-ghost btn-s" data-act="delres" data-id="${r.id}" style="color:#B42318">Borrar</button></div>
    ${sig ? `<p style="color:#11706E;font-weight:800;margin-top:8px">Firmado el ${new Date(sig.signed_at).toLocaleString('es-ES')}</p>` : r.contract_sent_at ? `<p style="color:var(--ink-s);font-weight:700;margin-top:8px">Contrato enviado el ${new Date(r.contract_sent_at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}, pendiente de firma.</p>` : ''}`);
  $('mSave').onclick = async () => {
    const v = $('mPrice').value;
    const { error } = await db.from('emma_reservations').update({ manual_price: v === '' ? null : Number(v), deposit_paid: $('mDep').checked, deposit_returned: $('mDepR').checked, deposit_method: $('mDepM').value || null, admin_notes: $('mNotes').value.trim() || null }).eq('id', r.id);
    if (error) return fail(error); await refresh('Reserva guardada'); openRes(r.id);
  };
  $('modal').querySelectorAll('[data-st]').forEach(b => b.onclick = async () => {
    const st = b.dataset.st;
    if (st === 'confirmada' && !r.event_id) { const clash = S.res.find(x => x.id !== r.id && x.status === 'confirmada' && x.event_date === r.event_date && hhmm(x.start_time) < hhmm(r.end_time) && hhmm(r.start_time) < hhmm(x.end_time)); if (clash && !confirm(`Ojo: ese día ya tienes confirmada «${resTitle(clash)}» de ${hhmm(clash.start_time)} a ${hhmm(clash.end_time)}. ¿Confirmar igualmente?`)) return; }
    const { error } = await db.from('emma_reservations').update({ status: st }).eq('id', r.id);
    if (error) return fail(error); await refresh(st === 'confirmada' ? 'Reserva confirmada' : st === 'cancelada' ? 'Reserva anulada' : 'Reserva en pendiente'); openRes(r.id);
  });
}
document.addEventListener('click', async e => {
  const c = e.target.closest('[data-copy]'); if (c) { navigator.clipboard?.writeText(c.dataset.copy); saved('Enlace copiado'); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id;
  if (a === 'pwd') return pwdForm();
  if (a === 'newres') return resForm();
  if (a === 'newplaza') return evPlazaForm(id);
  if (a === 'editplaza') return evPlazaForm(null, S.res.find(r => r.id === id));
  if (a === 'editres') return resForm(S.res.find(r => r.id === id));
  if (a === 'delres') { if (!confirm('¿Borrar esta reserva? No se puede deshacer.')) return; const { error } = await db.from('emma_reservations').delete().eq('id', id); if (error) return fail(error); closeModal(); return refresh('Reserva borrada'); }
  if (a === 'sendcontract') return sendContract(id);
  if (a === 'viewsig') return printContract(id);
  if (a === 'newinv') return invForm(id);
  if (a === 'printinv') return printInvoice(id);
});

async function sendContract(id) {
  const r = S.res.find(x => x.id === id);
  let token = r.contract_token;
  if (!token) token = crypto.randomUUID ? crypto.randomUUID() : ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
  const { error } = await db.from('emma_reservations').update({ contract_token: token, contract_sent_at: new Date().toISOString() }).eq('id', id);
  if (error) return fail(error);
  const url = new URL(`contrato.html?t=${token}`, location.href).href;
  window.open(waLink(r.phone, `¡Hola ${r.full_name.split(' ')[0]}! Aquí tienes el contrato de tu reserva en Emma Magic Party para que lo firmes desde el móvil: ${url}`), '_blank');
  await refresh('Contrato preparado'); openRes(id);
}

// Reserva manual / cambiar fecha
function resForm(r) {
  const editing = !!r; const d0 = r?.event_date || today();
  openModal(`<h2>${editing ? 'Cambiar reserva' : 'Nueva reserva manual'}</h2><p style="color:var(--ink-s);font-weight:700">${editing ? 'Cambia la fecha, el turno o el pack.' : 'Para las que te piden por teléfono o en persona.'}</p>
    ${editing || !S.events.some(e => e.event_date >= today()) ? '' : `<button type="button" class="btn btn-lila btn-s" data-act="newplaza" style="margin-top:8px">🎟️ Es para un evento: apuntar plazas</button>`}
    <div class="grid2" style="margin-top:10px"><label class="fld">Fecha<input class="inp" type="date" id="fDate" value="${d0}"></label><label class="fld">Turno<select class="inp" id="fPlan"></select></label></div>
    <div class="grid2" style="margin-top:8px"><label class="fld">Pack (opcional)<select class="inp" id="fPack"><option value="">Solo la sala</option>${S.packs.map(p => `<option value="${p.id}" ${r?.pack_id === p.id ? 'selected' : ''}>${esc(p.name)} · ${eur(p.price)}</option>`).join('')}</select></label><label class="fld">Opción del pack<input class="inp" id="fPackOpt" value="${esc(r?.pack_option || '')}" placeholder="Opción 1"></label></div>
    <div class="grid2" style="margin-top:8px"><label class="fld">Hora de inicio<input class="inp" type="time" id="fSt" value="${hhmm(r?.start_time)}"></label><label class="fld">Hora de fin<input class="inp" type="time" id="fEn" value="${hhmm(r?.end_time)}"></label></div>
    ${editing ? '' : `<div class="grid2" style="margin-top:8px"><label class="fld">Nombre y apellidos<input class="inp" id="fName"></label><label class="fld">Teléfono<input class="inp" id="fPhone" type="tel"></label></div>
    <div class="grid3" style="margin-top:8px"><label class="fld">Celebración<select class="inp" id="fType">${['Cumpleaños', 'Baby shower', 'Bautizo', 'Comunión', 'Gender reveal', 'Aniversario', 'Reunión familiar', 'Reunión de amigos', 'Otro'].map(t => `<option>${t}</option>`).join('')}</select></label><label class="fld">¿Quién lo celebra?<input class="inp" id="fChild" placeholder="Lucas, 6 años"></label><label class="fld">Invitados<input class="inp" id="fGuests" type="number" min="1"></label></div>`}
    <div class="grid3" style="margin-top:8px"><label class="fld">Horas extra<input class="inp" id="fEh" type="number" min="0" value="${r?.extra_hours || 0}"></label><label class="fld">Limpieza<select class="inp" id="fCl"><option value="0">No</option><option value="1" ${r?.wants_cleaning ? 'selected' : ''}>Sí (${eur(S.rules.cleaning)})</option></select></label>${editing ? '' : `<label class="fld">Estado<select class="inp" id="fSt2"><option value="confirmada">Confirmada</option><option value="pendiente">Pendiente</option></select></label>`}</div>
    <p class="msg err" id="fMsg"></p><button class="btn btn-pink" id="fSave" style="width:100%;justify-content:center;margin-top:8px">Guardar</button>`);
  const fill = () => {
    const g = dayGroupFor($('fDate').value || today()); const opts = S.plans.filter(p => p.day_group === g && p.active);
    $('fPlan').innerHTML = opts.map(p => `<option value="${p.id}" data-h="${esc(p.hours_range)}" ${r?.pricing_plan_id === p.id ? 'selected' : ''}>${esc(p.label)} · ${esc(p.hours_range)} · ${eur(p.price)}</option>`).join('');
    setHours(!r);
  };
  const setHours = force => { const o = $('fPlan').selectedOptions[0]; if (!o) return; const [a, b] = o.dataset.h.split(/\s*-\s*/); if (force || !$('fSt').value) { $('fSt').value = a; $('fEn').value = b; } };
  $('fDate').onchange = fill; $('fPlan').onchange = () => setHours(true); fill();
  $('fSave').onclick = async () => {
    const row = { event_date: $('fDate').value, pricing_plan_id: $('fPlan').value || null, pack_id: $('fPack').value || null, pack_option: $('fPackOpt').value.trim() || null, start_time: $('fSt').value || null, end_time: $('fEn').value || null, extra_hours: Number($('fEh').value || 0), wants_cleaning: $('fCl').value === '1' };
    if (!row.event_date) return $('fMsg').textContent = 'Elige la fecha.';
    let q;
    if (editing) q = db.from('emma_reservations').update(row).eq('id', r.id);
    else {
      Object.assign(row, { full_name: $('fName').value.trim(), phone: $('fPhone').value.trim(), event_type: $('fType').value, birthday_child: $('fChild').value.trim() || null, guests_estimate: Number($('fGuests').value || 0) || null, status: $('fSt2').value, source: 'panel' });
      if (!row.full_name || digits(row.phone).length < 9) return $('fMsg').textContent = 'Escribe el nombre y un teléfono de 9 cifras.';
      q = db.from('emma_reservations').insert(row);
    }
    const { error } = await q; if (error) return fail(error); closeModal(); await refresh(editing ? 'Reserva cambiada' : 'Reserva apuntada');
  };
}

// Plazas de un evento apuntadas a mano (o cambiar las de una reserva de evento)
function evPlazaForm(eventId, r) {
  const editing = !!r;
  const evs = S.events.filter(e => e.event_date >= today() || e.id === (r?.event_id || eventId));
  if (!evs.length) return alert('No hay eventos próximos. Créalo primero en Eventos.');
  const e0 = r?.event_id || eventId || evs[0].id;
  openModal(`<h2>${editing ? 'Cambiar plazas' : '🎟️ Apuntar familia a un evento'}</h2><p style="color:var(--ink-s);font-weight:700">${editing ? esc(r.full_name) : 'Para las que te piden por teléfono, WhatsApp o en persona.'}</p>
    <label class="fld" style="margin-top:10px">Evento<select class="inp" id="pEv">${evs.map(e => `<option value="${e.id}" ${e.id === e0 ? 'selected' : ''}>${esc(e.title)} · ${fmtD(e.event_date, { day: 'numeric', month: 'short' })}</option>`).join('')}</select></label>
    <div class="grid2" style="margin-top:8px"><label class="fld"><span id="pAL">Adulto + peque</span><input class="inp" id="pA" type="number" min="1" value="${r?.event_adults || 1}" inputmode="numeric"></label><label class="fld"><span id="pCL">Acompañantes</span><input class="inp" id="pC" type="number" min="0" value="${r?.event_companions || 0}" inputmode="numeric"></label></div>
    <p id="pLeft" style="color:var(--ink-s);font-weight:700;margin-top:6px"></p>
    ${editing ? '' : `<div class="grid2" style="margin-top:8px"><label class="fld">Nombre y apellidos<input class="inp" id="pName"></label><label class="fld">Teléfono<input class="inp" id="pPhone" type="tel" inputmode="tel"></label></div>`}
    <label class="fld" style="margin-top:8px">Nombre y edad de los peques (opcional)<input class="inp" id="pKids" value="${esc(r?.birthday_child || '')}" placeholder="Lucía, 4 años · Hugo, 6 años"></label>
    ${editing ? '' : `<div class="grid2" style="margin-top:8px"><label class="fld">Estado<select class="inp" id="pSt"><option value="confirmada">Confirmada</option><option value="pendiente">Pendiente</option></select></label><label class="fld">¿Ya ha pagado?<select class="inp" id="pPaid"><option value="0">Todavía no</option><option value="1">Sí</option></select></label></div>`}
    <div class="tot-line big" style="margin-top:12px"><span>Total</span><span id="pTot"></span></div>
    <p class="msg err" id="pMsg"></p><button class="btn btn-pink" id="pSave" style="width:100%;justify-content:center;margin-top:8px">${editing ? 'Guardar cambios' : 'Apuntar'}</button>`);
  const cur = () => S.events.find(e => e.id === $('pEv').value);
  const left = e => { if (!e.capacity) return null; const used = evStats(e).plazas - (editing && r.event_id === e.id ? Number(r.event_adults || 0) : 0); return e.capacity - used; };
  const upd = () => {
    const e = cur(), a = Math.max(1, parseInt($('pA').value, 10) || 0), c = Math.max(0, parseInt($('pC').value, 10) || 0);
    $('pAL').textContent = `Adulto + peque (${eur(e.price_adult || 0)})`; $('pCL').textContent = `Acompañantes (${eur(e.price_companion || 0)})`;
    const l = left(e); $('pLeft').textContent = l == null ? 'Este evento no tiene límite de plazas.' : l <= 0 ? 'No quedan plazas libres en este evento.' : `Quedan ${l} ${l === 1 ? 'plaza' : 'plazas'} de adulto + peque.`;
    $('pTot').textContent = eur(a * Number(e.price_adult || 0) + c * Number(e.price_companion || 0));
  };
  ['pEv', 'pA', 'pC'].forEach(id => $(id).addEventListener('input', upd)); upd();
  $('pSave').onclick = async () => {
    const e = cur(), a = parseInt($('pA').value, 10) || 0, c = Math.max(0, parseInt($('pC').value, 10) || 0);
    if (a < 1) return $('pMsg').textContent = 'Pon al menos 1 adulto + peque.';
    const l = left(e); if (l != null && a > l && !confirm(`Con esto te pasas de las plazas del evento (quedan ${Math.max(0, l)}). ¿Apuntarla igualmente?`)) return;
    const row = { event_id: e.id, event_date: e.event_date, start_time: e.start_time, end_time: e.end_time, event_adults: a, event_companions: c, event_type: 'Evento: ' + e.title, birthday_child: $('pKids').value.trim() || null, guests_estimate: a * 2 + c, kids_count: a, pricing_plan_id: null, pack_id: null, extra_hours: 0, wants_cleaning: false };
    let q;
    if (editing) q = db.from('emma_reservations').update(row).eq('id', r.id);
    else {
      Object.assign(row, { full_name: $('pName').value.trim(), phone: $('pPhone').value.trim(), status: $('pSt').value, deposit_paid: $('pPaid').value === '1', source: 'panel' });
      if (!row.full_name || digits(row.phone).length < 9) return $('pMsg').textContent = 'Escribe el nombre y un teléfono de 9 cifras.';
      q = db.from('emma_reservations').insert(row);
    }
    const { error } = await q; if (error) return fail(error); closeModal(); await refresh(editing ? 'Plazas cambiadas' : 'Familia apuntada al evento');
    if (editing) openRes(r.id);
  };
}

// Cambiar la contraseña propia
function pwdForm() {
  openModal(`<h2>🔑 Cambiar mi contraseña</h2><p style="color:var(--ink-s);font-weight:700">Elige una que solo sepas tú, de al menos 8 caracteres.</p>
    <label class="fld" style="margin-top:10px">Nueva contraseña<input class="inp" type="password" id="pw1" autocomplete="new-password"></label>
    <label class="fld" style="margin-top:8px">Repítela<input class="inp" type="password" id="pw2" autocomplete="new-password"></label>
    <p class="msg err" id="pwMsg"></p><button class="btn btn-pink" id="pwSave" style="width:100%;justify-content:center;margin-top:8px">Guardar</button>`);
  $('pwSave').onclick = async () => {
    const a = $('pw1').value, b = $('pw2').value, m = $('pwMsg');
    if (a.length < 8) return m.textContent = 'Tiene que tener al menos 8 caracteres.';
    if (a !== b) return m.textContent = 'Las dos contraseñas no coinciden.';
    if (/^(12345678|123456789|1234567890|87654321|password|contraseña|00000000|11111111)$/i.test(a)) return m.textContent = 'Esa es demasiado fácil. Elige otra.';
    $('pwSave').disabled = true;
    const { error } = await db.auth.updateUser({ password: a });
    $('pwSave').disabled = false;
    if (error) return m.textContent = 'No se ha podido cambiar: ' + error.message;
    closeModal(); saved('Contraseña cambiada');
  };
}

// Calendario
let calM = today().slice(0, 7);
VIEWS.calendario = () => {
  const [y, m] = calM.split('-').map(Number); const first = new Date(y, m - 1, 1), off = (first.getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
  let h = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => `<div class="dn">${d}</div>`).join('') + '<div class="c"></div>'.repeat(off);
  for (let i = 1; i <= days; i++) {
    const k = `${calM}-${String(i).padStart(2, '0')}`;
    let c = `<div class="c ${k === today() ? 'today' : ''}" style="${S.fest.has(k) ? 'background:#FFFBEF' : ''}"><span class="n">${i}</span>`;
    S.events.filter(e => e.event_date === k).forEach(e => { const st = evStats(e); c += `<div class="ag e" data-evlist="${e.id}" style="cursor:pointer">🎉 ${st.n || e.capacity ? `${st.plazas}${e.capacity ? '/' + e.capacity : ''} · ` : ''}${esc(e.title)}</div>`; });
    S.res.filter(r => r.event_date === k && r.status !== 'cancelada' && !r.event_id).forEach(r => c += `<div class="ag ${r.status === 'confirmada' ? (hhmm(r.start_time) < '15:00' ? 'm' : 't') : ''}" data-res="${r.id}" style="${r.status === 'pendiente' ? 'background:var(--gold-s);color:#8A6200;border-left:3px solid var(--gold)' : ''}">${hhmm(r.start_time)} ${esc(r.birthday_child || r.full_name)}</div>`);
    h += c + '</div>';
  }
  const tail = (7 - ((off + days) % 7)) % 7; h += '<div class="c"></div>'.repeat(tail);
  return `<div class="top"><div><h1>Calendario</h1><p>Toca una fiesta para ver sus datos</p></div><div class="row-act"><span class="chip" style="background:#E3F4FF;color:#1B6A99">Mañana</span><span class="chip pk">Tarde</span><span class="chip pend">Pendiente</span><span class="chip li">Evento</span></div></div>
    <div class="agenda"><div class="ag-h"><button class="btn btn-ghost btn-s" data-cm="-1">‹</button><h2>${cap1(MONTHS[m - 1])} ${y}</h2><button class="btn btn-ghost btn-s" data-cm="1">›</button><button class="btn btn-pink btn-s" data-act="newres" style="margin-left:auto">+ Reserva</button></div><div class="mg">${h}</div></div>`;
};
AFTER.calendario = () => document.querySelectorAll('[data-cm]').forEach(b => b.onclick = () => { const [y, m] = calM.split('-').map(Number); calM = ymd(new Date(y, m - 1 + Number(b.dataset.cm), 1)).slice(0, 7); go(); });

// Clientes
let cliQ = '';
function clients() {
  const map = new Map();
  S.res.forEach(r => {
    const k = normPhone(r.phone) || r.full_name; const c = map.get(k) || { name: r.full_name, phone: r.phone, email: r.email, n: 0, spent: 0, last: '', all: 0 };
    c.all++; if (r.status === 'confirmada') { c.n++; c.spent += priceParts(r).total; if (r.event_date > c.last) c.last = r.event_date; }
    if (r.email && !c.email) c.email = r.email; c.name = r.full_name; map.set(k, c);
  });
  return [...map.values()].sort((a, b) => b.last.localeCompare(a.last));
}
VIEWS.clientes = () => {
  const all = clients(); const q = cliQ.toLowerCase();
  const list = all.filter(c => !q || c.name.toLowerCase().includes(q) || digits(c.phone).includes(digits(q) || '#'));
  return `<div class="top"><div><h1>Clientes</h1><p>Todas las familias que han reservado o pedido fecha</p></div><input class="inp search" id="cliQ" placeholder="🔍 Buscar por nombre o teléfono" value="${esc(cliQ)}" style="max-width:320px"></div>
    <div class="kpis"><div class="kpi"><small>Familias</small><b>${all.length}</b><span>en total</span></div><div class="kpi"><small>Repiten</small><b>${all.filter(c => c.n > 1).length}</b><span>2 o más fiestas</span></div>
      <div class="kpi"><small>Con fiesta confirmada</small><b>${all.filter(c => c.n).length}</b><span>clientes</span></div><div class="kpi"><small>Gastado en total</small><b>${eur(all.reduce((a, c) => a + c.spent, 0))}</b><span>reservas confirmadas</span></div></div>
    <div class="card"><table class="cards"><thead><tr><th>Familia</th><th>Teléfono</th><th>Fiestas</th><th>Última</th><th>Gastado</th><th></th></tr></thead><tbody>
    ${list.map(c => `<tr><td data-l="Familia"><b>${esc(c.name)}</b></td><td data-l="Teléfono">${esc(c.phone)}</td><td data-l="Fiestas">${c.n}${c.all > c.n ? ` <small style="color:var(--ink-s)">(${c.all} pedidas)</small>` : ''}</td><td data-l="Última">${c.last ? fmtD(c.last, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td><td data-l="Gastado"><b>${eur(c.spent)}</b></td><td data-l=""><div class="row-act"><a class="mini wa" target="_blank" rel="noopener" href="${waLink(c.phone, `¡Hola ${c.name.split(' ')[0]}! Soy Emma, de Emma Magic Party 🎈`)}">WhatsApp</a><a class="mini" href="tel:${normPhone(c.phone)}">Llamar</a></div></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Todavía no hay clientes.</td></tr>'}
    </tbody></table></div>`;
};
AFTER.clientes = () => { const i = $('cliQ'); i.oninput = () => { cliQ = i.value; const pos = i.selectionStart; go(); const n = $('cliQ'); n.focus(); n.setSelectionRange(pos, pos); }; };

// Tarifas y packs
VIEWS.precios = () => `<div class="top"><div><h1>Tarifas y packs</h1><p>Lo que cambies aquí sale en la web al momento</p></div></div>
  <div class="card" style="margin-bottom:16px"><h3>⚙️ Condiciones</h3><div class="grid3" style="grid-template-columns:repeat(4,1fr)">
    <label class="fld">Fianza (€)<input class="inp" id="rDep" type="number" value="${S.rules.deposit}"></label><label class="fld">Limpieza (€)<input class="inp" id="rCl" type="number" value="${S.rules.cleaning}"></label>
    <label class="fld">Hora extra (€)<input class="inp" id="rEh" type="number" value="${S.rules.extra_hour}"></label><label class="fld">Aforo (personas)<input class="inp" id="rCap" type="number" value="${S.rules.capacity}"></label></div>
    <button class="btn btn-lila btn-s" id="rSave" style="margin-top:10px">Guardar condiciones</button></div>
  <div class="cols3">${Object.entries(GROUPS).map(([g, t]) => `<div class="card"><h3>${t}</h3>${S.plans.filter(p => p.day_group === g).map(p => `<div class="pe" style="box-shadow:none;border:1px solid var(--line);padding:10px 12px;margin-bottom:8px" data-plan="${p.id}">
      <div class="grid2"><label class="fld">Turno<input class="inp" data-k="label" value="${esc(p.label)}"></label><label class="fld">Precio (€)<input class="inp" data-k="price" type="number" value="${p.price}"></label></div>
      <div class="grid2" style="margin-top:6px;align-items:end"><label class="fld">Horario<input class="inp" data-k="hours_range" value="${esc(p.hours_range)}"></label><div class="toggle-row" style="border:0">En la web<label class="switch"><input type="checkbox" data-k="active" ${p.active ? 'checked' : ''}><span></span></label></div></div></div>`).join('')}</div>`).join('')}</div>
  <button class="btn btn-lila btn-s" id="plSave" style="margin:12px 0 22px">Guardar tarifas</button>
  <div class="top"><div><h2 style="font-size:1.4rem">Packs</h2><p>El precio del pack incluye la sala. Una opción por bloque; escribe «Opción 1:» delante si hay varias.</p></div><button class="btn btn-pink btn-s" id="pkNew">+ Nuevo pack</button></div>
  <div class="pp">${S.packs.map(p => `<div class="pe" data-pack="${p.id}">
    <div class="grid2"><label class="fld">Nombre<input class="inp" data-k="name" value="${esc(p.name)}"></label><label class="fld">Precio (€)<input class="inp" data-k="price" type="number" value="${p.price ?? ''}"></label></div>
    <div class="grid2" style="margin-top:6px"><label class="fld">Subtítulo<input class="inp" data-k="subtitle" value="${esc(p.subtitle || '')}"></label><label class="fld">Etiqueta (opcional)<input class="inp" data-k="tag" value="${esc(p.tag || '')}" placeholder="El más especial"></label></div>
    <label class="fld" style="margin-top:6px">Qué incluye (una cosa por línea)<textarea class="inp" data-k="options" rows="7">${esc(optsToText(p.options))}</textarea></label>
    <div class="toggle-row" style="border:0">En la web<label class="switch"><input type="checkbox" data-k="active" ${p.active ? 'checked' : ''}><span></span></label></div>
    <div class="row-act"><button class="btn btn-lila btn-s" data-pksave="${p.id}">Guardar</button><button class="btn btn-ghost btn-s" data-pkdel="${p.id}" style="color:#B42318">Borrar</button></div></div>`).join('')}</div>`;
function optsToText(o) { return (Array.isArray(o) ? o : []).map(b => (b.title ? b.title + ':\n' : '') + (b.items || []).join('\n')).join('\n\n'); }
function textToOpts(t) {
  const blocks = []; let cur = null;
  t.split('\n').map(l => l.trim()).forEach(l => {
    if (!l) { if (cur && cur.items.length) cur = null; return; }
    const m = l.match(/^(Opci[oó]n\s*\d+)\s*:?\s*$/i);
    if (m) { cur = { title: m[1].replace(/^opci[oó]n/i, 'Opción'), items: [] }; blocks.push(cur); return; }
    if (!cur) { cur = { title: '', items: [] }; blocks.push(cur); }
    cur.items.push(l.replace(/^[-•·]\s*/, ''));
  });
  return blocks;
}
AFTER.precios = () => {
  $('rSave').onclick = async () => { const v = { ...S.rules, deposit: Number($('rDep').value), cleaning: Number($('rCl').value), extra_hour: Number($('rEh').value), capacity: Number($('rCap').value) }; const { error } = await db.from('emma_settings').upsert({ key: 'rules', value: v, updated_at: new Date().toISOString() }); if (error) return fail(error); refresh('Condiciones guardadas · la web ya está actualizada'); };
  $('plSave').onclick = async () => {
    for (const el of document.querySelectorAll('[data-plan]')) {
      const row = {}; el.querySelectorAll('[data-k]').forEach(i => row[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? Number(i.value) : i.value.trim());
      const { error } = await db.from('emma_pricing_plans').update(row).eq('id', el.dataset.plan); if (error) return fail(error);
    }
    refresh('Tarifas guardadas · la web ya está actualizada');
  };
  document.querySelectorAll('[data-pksave]').forEach(b => b.onclick = async () => {
    const el = b.closest('[data-pack]'); const row = {};
    el.querySelectorAll('[data-k]').forEach(i => row[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.dataset.k === 'options' ? textToOpts(i.value) : i.dataset.k === 'price' ? (i.value === '' ? null : Number(i.value)) : (i.value.trim() || null));
    const { error } = await db.from('emma_packs').update(row).eq('id', el.dataset.pack); if (error) return fail(error); refresh('Pack guardado · la web ya está actualizada');
  });
  document.querySelectorAll('[data-pkdel]').forEach(b => b.onclick = async () => { if (!confirm('¿Borrar este pack?')) return; const { error } = await db.from('emma_packs').delete().eq('id', b.dataset.pkdel); if (error) return fail(error); refresh('Pack borrado'); });
  $('pkNew').onclick = async () => { const { error } = await db.from('emma_packs').insert({ name: 'Pack nuevo', price: 0, active: false, sort_order: S.packs.length + 1, options: [{ title: '', items: ['Sala a partir de 5 horas'] }] }); if (error) return fail(error); refresh('Pack creado (oculto hasta que lo actives)'); };
};

// Eventos
function evStats(e) {
  const rs = S.res.filter(r => r.event_id === e.id && r.status !== 'cancelada');
  const sum = (l, k) => l.reduce((a, r) => a + Number(r[k] || 0), 0);
  const conf = rs.filter(r => r.status === 'confirmada');
  return { rs, n: rs.length, plazas: sum(rs, 'event_adults'), comps: sum(rs, 'event_companions'), pend: rs.filter(r => r.status === 'pendiente').length, money: conf.reduce((a, r) => a + priceParts(r).total, 0) };
}
function evList(id) {
  const e = S.events.find(x => x.id === id); if (!e) return; const st = evStats(e);
  const left = e.capacity ? Math.max(0, e.capacity - st.plazas) : null;
  openModal(`<h2>🎉 ${esc(e.title)}</h2><p style="color:var(--ink-s);font-weight:700">${fmtD(e.event_date, { weekday: 'long', day: 'numeric', month: 'long' })}${e.start_time ? ' · ' + hhmm(e.start_time) + '–' + hhmm(e.end_time) : ''}</p>
    <div class="kv"><div><small>Adulto + peque</small><b>${st.plazas}${e.capacity ? ' de ' + e.capacity : ''}</b></div><div><small>Acompañantes</small><b>${st.comps}</b></div><div><small>${left != null ? 'Quedan' : 'Por contestar'}</small><b>${left != null ? left + ' plazas' : st.pend}</b></div><div><small>Confirmado</small><b>${eur(st.money)}</b></div></div>
    <div class="row-act" style="margin-top:12px"><button class="btn btn-pink btn-s" data-act="newplaza" data-id="${e.id}">+ Apuntar familia</button></div>
    <div class="sec-t">Familias apuntadas</div>
    <div class="res">${st.rs.length ? st.rs.map(resCard).join('') : '<p class="empty">Todavía no se ha apuntado nadie.</p>'}</div>`);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-evlist]'); if (b) evList(b.dataset.evlist); });
VIEWS.eventos = () => `<div class="top"><div><h1>Eventos</h1><p>Las fiestas temáticas que salen en la web</p></div><button class="btn btn-pink btn-s" id="evNew">+ Nuevo evento</button></div>
  <div class="res">${S.events.map(e => `<div class="rc ${e.event_date >= today() ? 'c' : ''}" style="${e.active ? '' : 'opacity:.6'}"><div style="display:flex;justify-content:space-between;gap:8px"><h4>${esc(e.title)}</h4>${e.active ? '<span class="chip conf">En la web</span>' : '<span class="chip canc">Oculto</span>'}</div>
    <div class="meta">${fmtD(e.event_date, { weekday: 'long', day: 'numeric', month: 'long' })}${e.start_time ? ' · ' + hhmm(e.start_time) + '–' + hhmm(e.end_time) : ''}</div>
    <div class="tags">${e.price_adult != null ? `<span>👨‍👧 ${eur(e.price_adult)}</span>` : ''}${e.price_companion != null ? `<span>➕ ${eur(e.price_companion)}</span>` : ''}${e.image_path ? '<span>🖼️ Con foto</span>' : ''}${(st => `<span>🎟️ ${st.plazas}${e.capacity ? '/' + e.capacity : ''} plazas${st.comps ? ' + ' + st.comps + ' acomp.' : ''}</span>${st.pend ? `<span style="background:var(--gold-s);color:#8A6200">${st.pend} por contestar</span>` : ''}`)(evStats(e))}</div>
    <div class="ft"><span></span><div class="row-act">${e.event_date >= today() ? `<button class="mini" data-act="newplaza" data-id="${e.id}">+ Apuntar</button>` : ''}<button class="mini" data-evlist="${e.id}">Apuntados</button><button class="mini" data-ev="${e.id}">Editar</button><button class="mini rd" data-evdel="${e.id}">Borrar</button></div></div></div>`).join('') || '<p class="empty">No hay eventos.</p>'}</div>`;
AFTER.eventos = () => {
  $('evNew').onclick = () => evForm();
  document.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => evForm(S.events.find(e => e.id === b.dataset.ev)));
  document.querySelectorAll('[data-evdel]').forEach(b => b.onclick = async () => { if (!confirm('¿Borrar este evento?')) return; const { error } = await db.from('emma_events').delete().eq('id', b.dataset.evdel); if (error) return fail(error); refresh('Evento borrado'); });
};
function evForm(e) {
  openModal(`<h2>${e ? 'Editar evento' : 'Nuevo evento'}</h2>
    <label class="fld" style="margin-top:10px">Título<input class="inp" id="eT" value="${esc(e?.title || '')}" placeholder="¡Nos visita Papá Noel!"></label>
    <div class="grid3" style="margin-top:8px"><label class="fld">Fecha<input class="inp" type="date" id="eD" value="${e?.event_date || ''}"></label><label class="fld">Empieza<input class="inp" type="time" id="eS" value="${hhmm(e?.start_time)}"></label><label class="fld">Termina<input class="inp" type="time" id="eE" value="${hhmm(e?.end_time)}"></label></div>
    <div class="grid2" style="margin-top:8px"><label class="fld">Precio adulto + peque (€)<input class="inp" type="number" id="eA" value="${e?.price_adult ?? ''}"></label><label class="fld">Precio acompañante (€)<input class="inp" type="number" id="eC" value="${e?.price_companion ?? ''}"></label></div>
    <label class="fld" style="margin-top:8px">Plazas (entradas de adulto + peque) · vacío = sin límite<input class="inp" type="number" min="1" id="eCap" value="${e?.capacity ?? ''}" placeholder="Sin límite"></label>
    <label class="fld" style="margin-top:8px">Qué incluye<textarea class="inp" id="eI" rows="3">${esc(e?.includes || '')}</textarea></label>
    <div class="fld" style="margin-top:8px">Foto del evento <small style="font-weight:600;color:var(--ink-s)">(la que sale en su tarjeta de la web: una princesa, Papá Noel…)</small>
      <div id="eFp" style="margin:6px 0">${e?.image_path ? `<img src="${esc(pubUrl(e.image_path))}" alt="" style="width:120px;height:150px;object-fit:cover;object-position:center 20%;border-radius:14px;display:block">` : '<span style="color:var(--ink-s);font-weight:600">Todavía no tiene foto: saldrá un dibujo.</span>'}</div>
      <input class="inp" type="file" id="eF" accept="image/*">
      ${e?.image_path ? '<label style="display:flex;gap:8px;align-items:center;margin-top:6px;font-weight:600"><input type="checkbox" id="eRm"> Quitar la foto actual</label>' : ''}</div>
    <div class="toggle-row">Mostrar en la web<label class="switch"><input type="checkbox" id="eOn" ${e?.active !== false ? 'checked' : ''}><span></span></label></div>
    <button class="btn btn-pink" id="eSave" style="width:100%;justify-content:center;margin-top:10px">Guardar</button>`);
  $('eF').onchange = () => { const f = $('eF').files[0]; if (f) $('eFp').innerHTML = `<img src="${URL.createObjectURL(f)}" alt="" style="width:120px;height:150px;object-fit:cover;object-position:center 20%;border-radius:14px;display:block">`; };
  $('eSave').onclick = async () => {
    const row = { title: $('eT').value.trim(), event_date: $('eD').value, start_time: $('eS').value || null, end_time: $('eE').value || null, price_adult: $('eA').value === '' ? null : Number($('eA').value), price_companion: $('eC').value === '' ? null : Number($('eC').value), includes: $('eI').value.trim() || null, active: $('eOn').checked, capacity: $('eCap').value === '' ? null : Number($('eCap').value) };
    if (!row.title || !row.event_date) return alert('Pon el título y la fecha.');
    const f = $('eF').files[0]; if (f) { const path = await upload(await shrink(f), 'eventos'); if (!path) return; row.image_path = path; } else if ($('eRm')?.checked) row.image_path = null;
    const { error } = e ? await db.from('emma_events').update(row).eq('id', e.id) : await db.from('emma_events').insert(row);
    if (error) return fail(error); closeModal(); refresh('Evento guardado · ya sale en la web');
  };
}
async function upload(file, folder) {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await db.storage.from(BUCKET).upload(path, file, { cacheControl: '31536000', upsert: false });
  if (error) { fail(error); return null; } return path;
}

// Cupones
const CT = { porcentaje: 'Porcentaje', fijo: 'Cantidad fija', precio_final: 'Precio final', hora_extra: 'Hora extra gratis' };
const CA = { todos: 'Todos los días', entre_semana: 'Lunes a jueves', finde: 'Viernes, fines de semana y festivos' };
VIEWS.cupones = () => `<div class="top"><div><h1>Cupones de descuento</h1><p>Se aplican solos al pedir fecha en la web</p></div></div>
  <div class="cols"><div class="card"><table class="cards"><thead><tr><th>Código</th><th>Descuento</th><th>Cuándo</th><th>Caduca</th><th>Usos</th><th></th></tr></thead><tbody>
  ${S.coupons.map(c => `<tr style="${c.active ? '' : 'opacity:.55'}"><td data-l="Código"><b>${esc(c.code)}</b><br><small style="color:var(--ink-s);font-weight:700">${esc(c.description || '')}</small></td><td data-l="Descuento">${c.discount_type === 'porcentaje' ? c.discount_value + ' %' : c.discount_type === 'hora_extra' ? '1 hora extra' : eur(c.discount_value) + (c.discount_type === 'precio_final' ? ' (precio final)' : '')}</td><td data-l="Cuándo">${CA[c.applies_to] || c.applies_to}</td><td data-l="Caduca">${c.expires_at ? fmtD(c.expires_at, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td><td data-l="Usos">${S.res.filter(r => (r.coupon_code || '').toUpperCase() === c.code.toUpperCase()).length}</td>
    <td data-l=""><div class="row-act"><button class="mini" data-cpon="${c.id}">${c.active ? 'Desactivar' : 'Activar'}</button><button class="mini rd" data-cpdel="${c.id}">Borrar</button></div></td></tr>`).join('') || '<tr><td colspan="6" class="empty">No hay cupones.</td></tr>'}
  </tbody></table></div>
  <div class="card"><h3>Nuevo cupón</h3><label class="fld">Código<input class="inp" id="cC" placeholder="NAVIDAD10" style="text-transform:uppercase"></label>
    <div class="grid2" style="margin-top:8px"><label class="fld">Tipo<select class="inp" id="cT">${Object.entries(CT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><label class="fld">Valor<input class="inp" id="cV" type="number" step="0.01" placeholder="10"></label></div>
    <div class="grid2" style="margin-top:8px"><label class="fld">Vale para<select class="inp" id="cA">${Object.entries(CA).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><label class="fld">Caduca (opcional)<input class="inp" id="cE" type="date"></label></div>
    <label class="fld" style="margin-top:8px">Descripción (opcional)<input class="inp" id="cD" placeholder="Para el AMPA del colegio"></label>
    <button class="btn btn-pink btn-s" id="cSave" style="margin-top:10px;width:100%;justify-content:center">Crear cupón</button></div></div>`;
AFTER.cupones = () => {
  $('cSave').onclick = async () => { const row = { code: $('cC').value.trim().toUpperCase(), discount_type: $('cT').value, discount_value: Number($('cV').value || 0), applies_to: $('cA').value, expires_at: $('cE').value || null, description: $('cD').value.trim() || null }; if (!row.code) return alert('Escribe el código.'); const { error } = await db.from('emma_coupons').insert(row); if (error) return fail(error); refresh('Cupón creado'); };
  document.querySelectorAll('[data-cpon]').forEach(b => b.onclick = async () => { const c = S.coupons.find(x => x.id === b.dataset.cpon); const { error } = await db.from('emma_coupons').update({ active: !c.active }).eq('id', c.id); if (error) return fail(error); refresh(c.active ? 'Cupón desactivado' : 'Cupón activado'); });
  document.querySelectorAll('[data-cpdel]').forEach(b => b.onclick = async () => { if (!confirm('¿Borrar este cupón?')) return; const { error } = await db.from('emma_coupons').delete().eq('id', b.dataset.cpdel); if (error) return fail(error); refresh('Cupón borrado'); });
};

// Galería
const SECTIONS = { fiestas: 'Así son nuestras fiestas', sala: 'La sala (las 3 primeras salen arriba)', animacion: 'Servicios extra · Animación y pintacaras', princesas: 'Servicios extra · Personajes de princesas', superheroes: 'Servicios extra · Personajes de superhéroes', dj: 'Servicios extra · Animación con DJ', catering: 'Servicios extra · Catering', decoracion: 'Servicios extra · Decoración' };
VIEWS.galeria = () => `<div class="top"><div><h1>Galería de la web</h1><p>Sube o quita fotos y vídeos cuando quieras, también desde el móvil</p></div><span class="chip conf">${S.gallery.length} fotos publicadas</span></div>
  <div class="up" style="margin-bottom:16px"><span class="big">📷</span><div style="flex:1;min-width:180px"><b style="font-family:Fredoka;color:var(--lila-d);font-size:1.1rem">Añadir fotos a la web</b><div style="font-weight:700;color:var(--ink-s);font-size:.88rem">Elige la sección y las fotos (puedes elegir varias)</div></div>
    <select class="inp" id="gSec" style="width:auto">${Object.entries(SECTIONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><label class="btn btn-pink btn-s" style="cursor:pointer">Subir fotos<input type="file" id="gFile" accept="image/*" multiple></label></div>
  <p class="msg ok" id="gMsg"></p>
  ${Object.entries(SECTIONS).map(([k, v]) => `<h3 style="font-size:1.1rem;margin:14px 0 10px">${v}</h3><div class="gsec">${S.gallery.filter(g => g.section === k).map(g => `<div class="gi"><img src="${esc(pubUrl(g.image_path))}" alt="" loading="lazy"><button class="x" data-gdel="${g.id}" aria-label="Quitar">✕</button><span class="cap">${esc(g.caption || '')}</span></div>`).join('') || '<p class="empty">Sin fotos.</p>'}</div>`).join('')}
  <div class="card" style="margin-top:20px"><h3>🎬 Vídeos de YouTube</h3><div class="grid2"><input class="inp" id="vUrl" placeholder="Enlace de YouTube"><div class="row-act"><input class="inp" id="vCap" placeholder="Descripción (opcional)"><button class="btn btn-lila btn-s" id="vAdd">Añadir</button></div></div>
    <div class="list" style="margin-top:8px">${S.videos.map(v => `<div class="it" style="cursor:default"><img src="https://i.ytimg.com/vi/${esc(v.youtube_id)}/default.jpg" alt="" style="width:80px;border-radius:8px"><div class="who"><b>${esc(v.caption || v.youtube_id)}</b></div><button class="mini rd st" data-vdel="${v.id}">Quitar</button></div>`).join('') || '<p class="empty">Sin vídeos.</p>'}</div></div>`;
AFTER.galeria = () => {
  $('gFile').onchange = async () => {
    const files = [...$('gFile').files]; if (!files.length) return; const sec = $('gSec').value;
    for (let i = 0; i < files.length; i++) { $('gMsg').textContent = `Subiendo ${i + 1} de ${files.length}…`; const path = await upload(await shrink(files[i]), sec); if (!path) return; const { error } = await db.from('emma_gallery_images').insert({ section: sec, image_path: path, sort_order: 100 + i }); if (error) return fail(error); }
    refresh(files.length > 1 ? 'Fotos subidas · ya se ven en la web' : 'Foto subida · ya se ve en la web');
  };
  document.querySelectorAll('[data-gdel]').forEach(b => b.onclick = async () => {
    if (!confirm('¿Quitar esta foto de la web?')) return; const g = S.gallery.find(x => x.id === b.dataset.gdel);
    const { error } = await db.from('emma_gallery_images').delete().eq('id', g.id); if (error) return fail(error);
    if (!/^https?:/.test(g.image_path)) await db.storage.from(BUCKET).remove([g.image_path]);
    refresh('Foto quitada de la web');
  });
  $('vAdd').onclick = async () => { const u = $('vUrl').value.trim(); const m = u.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/) || u.match(/^([\w-]{11})$/); if (!m) return alert('Ese enlace de YouTube no es válido.'); const { error } = await db.from('emma_videos').insert({ youtube_id: m[1], caption: $('vCap').value.trim() || null }); if (error) return fail(error); refresh('Vídeo añadido'); };
  document.querySelectorAll('[data-vdel]').forEach(b => b.onclick = async () => { const { error } = await db.from('emma_videos').delete().eq('id', b.dataset.vdel); if (error) return fail(error); refresh('Vídeo quitado'); });
};
// Reduce las fotos grandes del móvil antes de subirlas (máx. 1600 px).
function shrink(file) {
  return new Promise(res => {
    if (!/^image\/(jpeg|png|webp)/.test(file.type)) return res(file);
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height)); if (k === 1 && file.size < 900000) return res(file);
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob(b => res(new File([b], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' })), 'image/jpeg', .85);
    }; img.onerror = () => res(file); img.src = URL.createObjectURL(file);
  });
}

// Invitaciones
const DESIGNS = [['princesas', '👑', 'Princesas', 'linear-gradient(160deg,#E2468A,#6B3A9C)'], ['superheroes', '🕷️', 'Superhéroes', 'linear-gradient(160deg,#2B6CB0,#C53030)'], ['babyshower', '🍼', 'Baby shower', 'linear-gradient(160deg,#9AD0EC,#F5B5C8)'], ['navidad', '🎅', 'Navidad', 'linear-gradient(160deg,#C53030,#2F855A)'], ['globos', '🎈', 'Globos', 'linear-gradient(160deg,#E8B53C,#E2468A)'], ['bautizo', '🕊️', 'Bautizo y comunión', 'linear-gradient(160deg,#B794F4,#22A9A6)'], ['genderreveal', '💕', 'Gender reveal', 'linear-gradient(160deg,#F6AD55,#ED64A6)'], ['elegante', '✨', 'Elegante', 'linear-gradient(160deg,#6B3A9C,#2B2350)']];
VIEWS.invitaciones = () => {
  const month = S.invs.filter(i => i.created_at.slice(0, 7) === today().slice(0, 7)).length;
  const url = new URL('invitacion.html', location.href).href;
  return `<div class="top"><div><h1>Invitaciones</h1><p>Cada familia con la reserva confirmada crea gratis su invitación desde la web, buscando su reserva por el teléfono</p></div><a class="btn btn-ghost btn-s" href="invitacion.html" target="_blank">Abrir la página</a></div>
    <div class="kpis"><div class="kpi"><small>Creadas este mes</small><b>${month}</b><span>invitaciones</span></div><div class="kpi"><small>En total</small><b>${S.invs.length}</b><span>invitaciones</span></div></div>
    <div class="card"><h3>Diseños disponibles</h3><div class="inv-grid">${DESIGNS.map(d => `<div class="dz" style="background:${d[3]}"><span class="e">${d[1]}</span>${d[2]}<small>${S.invs.filter(i => i.design_id === d[0]).length} creadas</small></div>`).join('')}</div>
    <p style="margin-top:12px;color:var(--ink-s);font-weight:700;font-size:.9rem">Para mandarle el enlace a una familia: <a href="#" data-copy="${esc(url)}" style="color:var(--pink-d)">copiar el enlace de las invitaciones</a>. En la reserva confirmada, el botón «Está libre» de WhatsApp también se lo puedes añadir.</p></div>`;
};

// Contratos
VIEWS.contratos = () => {
  const list = S.res.filter(r => r.status !== 'cancelada' && r.event_date >= addDays(today(), -60)).sort((a, b) => a.event_date.localeCompare(b.event_date));
  const st = r => sigOf(r) ? '<span class="chip conf">✓ Firmado</span>' : r.contract_sent_at ? '<span class="chip pend">Pendiente de firma</span>' : '<span class="chip canc">Sin enviar</span>';
  return `<div class="top"><div><h1>Contratos</h1><p>Se rellenan solos con los datos de la reserva y la familia los firma desde el móvil</p></div><span class="chip conf">${S.sigs.length} firmados</span></div>
    <div class="card"><table class="cards"><thead><tr><th>Familia</th><th>Fiesta</th><th>Enviado</th><th>Estado</th><th></th></tr></thead><tbody>
    ${list.map(r => { const s = sigOf(r); return `<tr><td data-l="Familia"><b>${esc(r.full_name)}</b></td><td data-l="Fiesta">${esc(r.birthday_child || r.event_type || '')} · ${fmtD(r.event_date)}</td><td data-l="Enviado">${r.contract_sent_at ? new Date(r.contract_sent_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '—'}</td><td data-l="Estado">${st(r)}</td>
      <td data-l=""><div class="row-act">${s ? `<button class="mini" data-act="viewsig" data-id="${r.id}">Ver / imprimir</button>` : `<button class="mini wa" data-act="sendcontract" data-id="${r.id}">${r.contract_sent_at ? 'Reenviar' : 'Enviar'} por WhatsApp</button>`}</div></td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">No hay reservas recientes.</td></tr>'}
    </tbody></table></div>
    <div class="card" style="margin-top:14px"><h3>🔒 Qué queda registrado</h3><p style="font-weight:700;color:var(--ink-s);font-size:.9rem">El contrato con los datos de la familia (DNI, domicilio, teléfono y correo), su firma dibujada y su nombre, la fecha y la hora de la firma y el navegador desde el que firmó.</p></div>`;
};

// Facturas
let invQ = '';
VIEWS.facturas = () => `<div class="top"><div><h1>Facturas</h1><p>Hazlas desde la reserva («Hacer factura») o aquí a mano</p></div><button class="btn btn-pink btn-s" data-act="newinv">+ Nueva factura</button></div>
  <div class="card"><table class="cards"><thead><tr><th>Nº</th><th>Cliente</th><th>Fecha</th><th>Base</th><th>IVA</th><th>Total</th><th></th></tr></thead><tbody>
  ${S.invoices.map(i => { const base = i.total_amount / (1 + i.iva_rate / 100); return `<tr><td data-l="Nº"><b>${esc(i.invoice_number)}</b></td><td data-l="Cliente">${esc(i.client_name || '')}</td><td data-l="Fecha">${fmtD(i.issue_date, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td data-l="Base">${eur2(base)}</td><td data-l="IVA">${eur2(i.total_amount - base)}</td><td data-l="Total"><b>${eur2(i.total_amount)}</b></td><td data-l=""><div class="row-act"><button class="mini" data-act="printinv" data-id="${i.id}">Ver / PDF</button><button class="mini rd" data-invdel="${i.id}">Borrar</button></div></td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">Todavía no hay facturas.</td></tr>'}
  </tbody></table></div>`;
AFTER.facturas = () => document.querySelectorAll('[data-invdel]').forEach(b => b.onclick = async () => { if (!confirm('¿Borrar esta factura? Solo si te has equivocado: las facturas emitidas deben conservarse.')) return; const { error } = await db.from('emma_invoices').delete().eq('id', b.dataset.invdel); if (error) return fail(error); refresh('Factura borrada'); });
function nextInvoiceNumber() {
  const y = new Date().getFullYear(); const nums = S.invoices.map(i => i.invoice_number).filter(n => n.startsWith(y + '-')).map(n => Number(n.split('-')[1]) || 0);
  return `${y}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0')}`;
}
function invForm(resId) {
  const r = S.res.find(x => x.id === resId); const s = r ? sigOf(r) : null; const p = r ? priceParts(r) : null;
  const concept = r && r.event_id ? `ENTRADAS «${(p.ev?.title || '').toUpperCase()}». ${p.a} adulto + peque${p.c ? ', ' + p.c + ' acompañante(s)' : ''}. ${fmtD(r.event_date, { day: 'numeric', month: 'long', year: 'numeric' })}.` : r ? `ALQUILER SALA DE EVENTOS. ${p.pack ? p.pack.name + (r.pack_option ? ' (' + r.pack_option + ')' : '') + '. ' : ''}${fmtD(r.event_date, { day: 'numeric', month: 'long', year: 'numeric' })}, ${hhmm(r.start_time)}–${hhmm(r.end_time)}.` : 'ALQUILER SALA DE EVENTOS.';
  openModal(`<h2>Nueva factura</h2>
    <div class="grid2" style="margin-top:10px"><label class="fld">Número<input class="inp" id="iN" value="${nextInvoiceNumber()}"></label><label class="fld">Fecha<input class="inp" type="date" id="iD" value="${today()}"></label></div>
    <div class="grid2" style="margin-top:8px"><label class="fld">Cliente<input class="inp" id="iC" value="${esc(s?.client_full_name || r?.full_name || '')}"></label><label class="fld">DNI / NIF<input class="inp" id="iDni" value="${esc(s?.client_dni || '')}"></label></div>
    <div class="grid2" style="margin-top:8px"><label class="fld">Dirección<input class="inp" id="iA" value="${esc(s?.client_address || '')}"></label><label class="fld">Población<input class="inp" id="iT" value="${esc(s?.client_town || '')}"></label></div>
    <div class="grid2" style="margin-top:8px"><label class="fld">Teléfono<input class="inp" id="iP" value="${esc(r?.phone || '')}"></label><label class="fld">Correo<input class="inp" id="iE" value="${esc(s?.client_email || r?.email || '')}"></label></div>
    <label class="fld" style="margin-top:8px">Concepto<textarea class="inp" id="iCo" rows="2">${esc(concept)}</textarea></label>
    <div class="grid3" style="margin-top:8px"><label class="fld">Total con IVA (€)<input class="inp" type="number" step="0.01" id="iTo" value="${p ? p.total : ''}"></label><label class="fld">IVA (%)<input class="inp" type="number" id="iIva" value="21"></label><label class="fld">Forma de pago<select class="inp" id="iPm"><option>Bizum</option><option>Efectivo</option><option>Transferencia</option><option>Tarjeta</option></select></label></div>
    <button class="btn btn-pink" id="iSave" style="width:100%;justify-content:center;margin-top:10px">Crear factura</button>`);
  $('iSave').onclick = async () => {
    const row = { invoice_number: $('iN').value.trim(), issue_date: $('iD').value, reservation_id: r?.id || null, client_name: $('iC').value.trim(), client_dni: $('iDni').value.trim() || null, client_address: $('iA').value.trim() || null, client_town: $('iT').value.trim() || null, client_phone: $('iP').value.trim() || null, client_email: $('iE').value.trim() || null, concept: $('iCo').value.trim(), total_amount: Number($('iTo').value || 0), iva_rate: Number($('iIva').value || 21), payment_method: $('iPm').value };
    if (!row.invoice_number || !row.client_name || !row.total_amount) return alert('Faltan el número, el cliente o el total.');
    const { data, error } = await db.from('emma_invoices').insert(row).select().single(); if (error) return fail(error);
    closeModal(); await refresh('Factura creada'); printInvoice(data.id);
  };
}
function ownerBlock() { const o = S.owner; return `<b>${esc(o.business || 'Emma Magic Party')}</b><br>${esc(o.name || '')}<br>NIF: ${esc(o.dni || '')}<br>${esc(o.address || '')}<br>${esc(o.postal_code || '')} ${esc(o.town || '')} (${esc(o.province || '')})<br>${esc(o.email || '')} · ${esc(o.phone || '')}`; }
function doPrint(html) { $('print').innerHTML = html; setTimeout(() => window.print(), 150); }
function printInvoice(id) {
  const i = S.invoices.find(x => x.id === id); if (!i) return; const base = i.total_amount / (1 + i.iva_rate / 100);
  const html = `<div class="inv-doc" style="box-shadow:none;max-width:760px;margin:0 auto;font-size:.95rem"><div class="h"><div><h4>Factura ${esc(i.invoice_number)}</h4><div>Fecha: ${fmtD(i.issue_date, { day: '2-digit', month: '2-digit', year: 'numeric' })}</div></div><img src="assets/img/logo-300.png?v=2" alt=""></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:14px"><div>${ownerBlock()}</div><div><b>${esc(i.client_name)}</b><br>${i.client_dni ? 'NIF: ' + esc(i.client_dni) + '<br>' : ''}${esc(i.client_address || '')}<br>${esc(i.client_town || '')}<br>${esc(i.client_phone || '')} ${esc(i.client_email || '')}</div></div>
    <table><thead><tr><th>Concepto</th><th style="text-align:right">Importe</th></tr></thead><tbody><tr><td>${esc(i.concept)}</td><td style="text-align:right">${eur2(base)}</td></tr></tbody></table>
    <div class="tot"><span>Base imponible ${eur2(base)}</span><span>IVA ${i.iva_rate} % ${eur2(i.total_amount - base)}</span><b>Total ${eur2(i.total_amount)}</b></div><p style="margin-top:14px;color:#666">Forma de pago: ${esc(i.payment_method || '')}</p></div>`;
  openModal(html + `<div class="row-act" style="margin-top:12px"><button class="btn btn-pink btn-s" id="pBtn">🖨️ Imprimir o guardar en PDF</button></div>`);
  $('pBtn').onclick = () => doPrint(html);
}

// Impuestos
let taxQ = Math.floor(new Date().getMonth() / 3) + 1, taxY = new Date().getFullYear();
VIEWS.impuestos = () => {
  const inQ = S.invoices.filter(i => { const d = new Date(i.issue_date + 'T00:00:00'); return d.getFullYear() === taxY && Math.floor(d.getMonth() / 3) + 1 === taxQ; });
  const sum = arr => arr.reduce((a, i) => { const b = i.total_amount / (1 + i.iva_rate / 100); a.b += b; a.v += i.total_amount - b; a.t += Number(i.total_amount); return a; }, { b: 0, v: 0, t: 0 });
  const s = sum(inQ); const months = [0, 1, 2].map(k => (taxQ - 1) * 3 + k);
  return `<div class="top"><div><h1>Impuestos</h1><p>Para tu gestoría, calculado con tus facturas</p></div><div class="chips">${[1, 2, 3, 4].map(q => `<button class="${q === taxQ ? 'on' : ''}" data-tq="${q}">${q}T</button>`).join('')}<select class="inp" id="taxY" style="width:auto;padding:6px 10px">${[taxY - 1, taxY, taxY + 1].map(y => `<option ${y === taxY ? 'selected' : ''}>${y}</option>`).join('')}</select></div></div>
    <div class="kpis" style="grid-template-columns:repeat(3,1fr)"><div class="kpi"><small>Base imponible</small><b>${eur(s.b)}</b><span>${inQ.length} facturas</span></div><div class="kpi"><small>IVA repercutido</small><b>${eur(s.v)}</b><span>a declarar en el modelo 303</span></div><div class="kpi"><small>Total facturado</small><b>${eur(s.t)}</b><span>${taxQ}.º trimestre ${taxY}</span></div></div>
    <div class="card"><h3>Por mes</h3><table class="cards"><thead><tr><th>Mes</th><th>Facturas</th><th>Base</th><th>IVA</th><th>Total</th></tr></thead><tbody>${months.map(mm => { const a = inQ.filter(i => new Date(i.issue_date + 'T00:00:00').getMonth() === mm); const x = sum(a); return `<tr><td data-l="Mes"><b>${cap1(MONTHS[mm])}</b></td><td data-l="Facturas">${a.length}</td><td data-l="Base">${eur2(x.b)}</td><td data-l="IVA">${eur2(x.v)}</td><td data-l="Total">${eur2(x.t)}</td></tr>`; }).join('')}</tbody></table>
    <button class="btn btn-lila btn-s" id="taxCsv" style="margin-top:12px">⬇️ Descargar listado para la gestoría (CSV)</button></div>`;
};
AFTER.impuestos = () => {
  document.querySelectorAll('[data-tq]').forEach(b => b.onclick = () => { taxQ = Number(b.dataset.tq); go(); });
  $('taxY').onchange = () => { taxY = Number($('taxY').value); go(); };
  $('taxCsv').onclick = () => {
    const rows = S.invoices.filter(i => { const d = new Date(i.issue_date + 'T00:00:00'); return d.getFullYear() === taxY && Math.floor(d.getMonth() / 3) + 1 === taxQ; });
    const csv = ['Número;Fecha;Cliente;NIF;Base;IVA %;IVA;Total;Forma de pago', ...rows.map(i => { const b = i.total_amount / (1 + i.iva_rate / 100); return [i.invoice_number, i.issue_date, i.client_name, i.client_dni || '', b.toFixed(2), i.iva_rate, (i.total_amount - b).toFixed(2), Number(i.total_amount).toFixed(2), i.payment_method || ''].map(v => String(v).replace(/;/g, ',')).join(';'); })].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = `facturas-${taxY}-${taxQ}T.csv`; a.click();
  };
};

// Estadísticas
let statP = 365;
VIEWS.estadisticas = () => {
  const from = addDays(today(), -statP);
  const conf = S.res.filter(r => r.status === 'confirmada' && r.event_date >= from && r.event_date <= today());
  const money = conf.reduce((a, r) => a + priceParts(r).total, 0);
  const fams = new Set(conf.map(r => normPhone(r.phone))).size;
  const byMonth = Array.from({ length: 12 }, (_, k) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11 + k); const key = ymd(d).slice(0, 7); return [MONTHS[d.getMonth()].slice(0, 3), S.res.filter(r => r.status === 'confirmada' && r.event_date.startsWith(key)).reduce((a, r) => a + priceParts(r).total, 0)]; });
  const mx = Math.max(1, ...byMonth.map(x => x[1]));
  const count = (arr, f) => { const m = {}; arr.forEach(r => { const k = f(r); if (k) m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const hb = rows => { const m = Math.max(1, ...rows.map(r => r[1])); return rows.slice(0, 7).map(r => `<div class="hb" title="${esc(r[0])}: ${r[1]}"><span>${esc(r[0])}</span><div class="t"><i style="width:${r[1] / m * 100}%"></i></div><b>${r[1]}</b></div>`).join('') || '<p class="empty">Sin datos todavía.</p>'; };
  const dows = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  return `<div class="top"><div><h1>Estadísticas</h1><p>Solo cuentan las reservas confirmadas</p></div><div class="chips">${[[30, '30 días'], [90, '90 días'], [365, 'Último año'], [3650, 'Todo']].map(([d, l]) => `<button class="${statP === d ? 'on' : ''}" data-sp="${d}">${l}</button>`).join('')}</div></div>
    <div class="kpis"><div class="kpi"><small>Fiestas</small><b>${conf.length}</b><span>confirmadas</span></div><div class="kpi"><small>Familias distintas</small><b>${fams}</b><span>clientes</span></div><div class="kpi"><small>Dinero ganado</small><b>${eur(money)}</b><span>con IVA</span></div><div class="kpi"><small>Ticket medio</small><b>${eur(conf.length ? money / conf.length : 0)}</b><span>por fiesta</span></div></div>
    <div class="cols"><div class="card"><h3>💶 Ingresos por mes</h3><div class="bars">${byMonth.map((x, k) => `<div title="${x[0]}: ${eur(x[1])}"><em>${x[1] && (k === 11 || x[1] === mx) ? (x[1] >= 1000 ? (x[1] / 1000).toFixed(1).replace('.', ',') + ' k' : Math.round(x[1])) : ''}</em><i class="${k === 11 ? 'cur' : ''}" style="height:${x[1] / mx * 82}%"></i></div>`).join('')}</div><div class="blab">${byMonth.map(x => `<span>${x[0]}</span>`).join('')}</div></div>
      <div class="card"><h3>🎉 Lo que más os piden</h3>${hb(count(conf, r => r.event_type))}<h3 style="margin-top:16px">🎁 Packs</h3>${hb(count(conf, r => packOf(r)?.name || 'Solo la sala'))}</div></div>
    <div class="cols3" style="margin-top:16px"><div class="card"><h3>📅 Día de la semana</h3>${hb(count(conf, r => dows[new Date(r.event_date + 'T00:00:00').getDay()]))}</div>
      <div class="card"><h3>🏆 Clientes que más repiten</h3>${hb(clients().filter(c => c.n > 1).map(c => [c.name, c.n]))}</div>
      <div class="card"><h3>🌐 Visitas a la web</h3><div id="webStats"><p class="empty">Cargando…</p></div></div></div>`;
};
AFTER.estadisticas = async () => {
  document.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { statP = Number(b.dataset.sp); go(); });
  const PAGE = { '/': 'Portada', '/invitacion.html': 'Crear invitación', '/contrato.html': 'Contrato', '/privacidad.html': 'Privacidad', '/aviso-legal.html': 'Aviso legal', '/cookies.html': 'Cookies' };
  const REF = r => r === '(directo)' ? 'Directo (enlace, WhatsApp, escribir la web)' : r;
  const list = (rows, label) => rows && rows.length ? rows.map(r => `<div class="hb"><span>${esc(label(r))}</span><div class="t"><i style="width:${r.visits / Math.max(1, ...rows.map(x => x.visits)) * 100}%"></i></div><b>${r.visits}</b></div>`).join('') : '<p class="empty">Sin datos todavía.</p>';
  try {
    const call = (from) => db.rpc('client_web_stats', { p_client: S.clientId, p_from: from, p_to: today() });
    const [per, tot] = await Promise.all([call(addDays(today(), -statP)), call('2020-01-01')]);
    if (per.error) throw per.error; if (tot.error) throw tot.error;
    const d = per.data || {}, t = tot.data || {};
    const lbl = statP >= 3650 ? 'Desde el principio' : `Últimos ${statP} días`;
    $('webStats').innerHTML = `<div class="kpis" style="grid-template-columns:1fr 1fr;margin:0 0 12px"><div class="kpi" style="box-shadow:none;padding:0"><small>${lbl}</small><b>${d.visits ?? 0}</b><span>páginas vistas · ${d.people ?? 0} visitantes</span></div><div class="kpi" style="box-shadow:none;padding:0"><small>Desde el principio</small><b>${t.visits ?? 0}</b><span>páginas vistas · ${t.people ?? 0} visitantes</span></div></div>
      <small style="color:var(--ink-s)">Un visitante que vuelve otro día se cuenta otra vez (no se guarda nada para reconocerle).</small>
      <h4 style="margin:14px 0 6px">Páginas más vistas</h4>${list(d.pages, r => PAGE[r.path] || r.path)}
      <h4 style="margin:14px 0 6px">De dónde llegan</h4>${list(d.referrers, r => REF(r.ref))}
      <h4 style="margin:14px 0 6px">Desde qué aparato</h4>${list(d.devices, r => r.device)}`;
  } catch (e) { $('webStats').innerHTML = '<p class="empty">No se han podido cargar las visitas.</p>'; }
};

// Contrato firmado (imprimir)
function printContract(id) {
  const r = S.res.find(x => x.id === id), s = sigOf(r); if (!s) return; const p = priceParts(r); const o = S.owner;
  const html = `<div style="max-width:760px;margin:0 auto;font-size:.92rem;line-height:1.5;color:#222"><div style="text-align:center"><img src="assets/img/logo-300.png?v=2" style="width:90px;border-radius:50%" alt=""><h2 style="margin:8px 0">Contrato de arrendamiento de sala de eventos</h2></div>
    <p>En Leganés, a ${new Date(s.signed_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>
    <p><b>Arrendadora:</b> ${esc(o.name)} (${esc(o.business)}), DNI ${esc(o.dni)}, domicilio fiscal en ${esc(o.address)}, ${esc(o.town)}.</p>
    <p><b>Arrendatario:</b> ${esc(s.client_full_name)}, DNI ${esc(s.client_dni)}, domicilio en ${esc(s.client_address)}, ${esc(s.client_town)}. Correo ${esc(s.client_email || '')}, teléfono ${esc(s.client_phone || '')}.</p>
    <p><b>Fecha del evento:</b> ${fmtD(r.event_date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, de ${hhmm(r.start_time)} a ${hhmm(r.end_time)} horas. <b>Precio:</b> ${eur2(p.total)} (IVA incluido)${p.pack ? ', ' + esc(p.pack.name) : ''}. <b>Fianza:</b> ${eur(planOf(r)?.deposit ?? S.rules.deposit)}.</p>
    <p>El arrendatario aceptó las condiciones del contrato publicadas en el enlace de firma (estipulaciones 1 a 8, prohibiciones, causas de no devolución de la fianza, videovigilancia y protección de datos).</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:20px"><div><b>Por la parte arrendadora</b><br>${esc(o.business)}<br>${esc(o.name)}</div><div><b>Por la parte arrendataria</b><br><img src="${esc(s.signature_image || '')}" alt="" style="max-width:240px;max-height:90px;display:block"><br>${esc(s.signature_typed_name || s.client_full_name)} · DNI ${esc(s.client_dni)}</div></div>
    <p style="margin-top:16px;font-size:.78rem;color:#666">Firmado electrónicamente el ${new Date(s.signed_at).toLocaleString('es-ES')}. Navegador: ${esc((s.user_agent || '').slice(0, 140))}</p></div>`;
  openModal(html + `<div class="row-act" style="margin-top:12px"><button class="btn btn-pink btn-s" id="pcBtn">🖨️ Imprimir o guardar en PDF</button></div>`);
  $('pcBtn').onclick = () => doPrint(html);
}

// ---------- acceso ----------
async function start() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) { $('login').hidden = false; $('app').hidden = true; return; }
  try { await loadAll(); } catch (e) { console.error(e); $('login').hidden = false; $('app').hidden = true; $('lMsg').textContent = 'Este usuario no tiene acceso al panel de Emma Magic Party.'; await db.auth.signOut(); return; }
  $('login').hidden = true; $('app').hidden = false; $('who').textContent = session.user.email;
  buildNav(); go();
  // Avisa de solicitudes nuevas mientras el panel está abierto
  let known = new Set(S.res.map(r => r.id));
  setInterval(async () => {
    const { data } = await db.from('emma_reservations').select('id,full_name,event_date,event_type,birthday_child,status').order('created_at', { ascending: false }).limit(10);
    const fresh = (data || []).filter(r => !known.has(r.id));
    if (fresh.length) { fresh.forEach(r => known.add(r.id)); const r = fresh[0]; toast('Nueva solicitud desde la web · ahora', resTitle(r), fmtD(r.event_date, { weekday: 'long', day: 'numeric', month: 'long' })); refresh(); }
  }, 60000);
}
$('loginForm').onsubmit = async e => {
  e.preventDefault(); $('lMsg').textContent = '';
  const { error } = await db.auth.signInWithPassword({ email: $('lEmail').value.trim(), password: $('lPass').value });
  if (error) { $('lMsg').textContent = 'Correo o contraseña incorrectos.'; return; }
  start();
};
$('lForgot').onclick = async e => {
  e.preventDefault(); const email = $('lEmail').value.trim(); if (!email) { $('lMsg').textContent = 'Escribe tu correo y vuelve a pulsar.'; return; }
  await db.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] }); $('lMsg').className = 'msg ok'; $('lMsg').textContent = 'Te hemos enviado un correo para elegir una contraseña nueva.';
};
const logout = async e => { e.preventDefault(); await db.auth.signOut(); location.reload(); };
$('logout').onclick = logout; $('mLogout').onclick = logout;
db.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') { const p = prompt('Escribe tu nueva contraseña (mínimo 8 caracteres):'); if (p && p.length >= 8) db.auth.updateUser({ password: p }).then(({ error }) => alert(error ? 'No se pudo cambiar.' : 'Contraseña cambiada.')); } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw-admin.js').catch(() => {});
start();
