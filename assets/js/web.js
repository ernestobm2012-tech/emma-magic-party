// Web pública de Emma Magic Party. Datos en la base de EBM (tablas emma_*).
// La clave "publishable" es pública: el acceso lo protegen las reglas (RLS) de la base.
const SUPABASE_URL = 'https://rhjbpkaesobsbnkvioyh.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MlzXIojQfbcUDiHUGJ_4wg_lcWCmJ27';
const WA = '34653548310';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => (Math.round(Number(n || 0) * 100) / 100).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €';
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const GROUPS = {
  lunes_jueves: { title: 'De lunes a jueves', icon: '🌤️', tag: 'Tarifa de lunes a jueves' },
  viernes_visperas: { title: 'Viernes y vísperas de festivo', icon: '🎉', tag: 'Tarifa de viernes y vísperas de festivo' },
  finde_festivos: { title: 'Sábados, domingos y festivos', icon: '👑', tag: 'Tarifa de sábado, domingo o festivo' },
};

let RULES = { deposit: 50, cleaning: 30, extra_hour: 25, capacity: 52 };
let PLANS = [], PACKS = [], FESTIVOS = new Set();
let selectedDate = null, coupon = null;

const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const pubUrl = p => !p ? '' : /^https?:/.test(p) ? p : `${SUPABASE_URL}/storage/v1/object/public/emma-galeria/${p}`;

function dayGroupFor(s) {
  const dow = new Date(s + 'T00:00:00').getDay();
  if (dow === 0 || dow === 6 || FESTIVOS.has(s)) return 'finde_festivos';
  if (dow === 5 || FESTIVOS.has(addDays(s, 1))) return 'viernes_visperas';
  return 'lunes_jueves';
}
const splitHours = r => (r || '').split(/\s*[-–a]\s+|\s*-\s*/).map(x => x.trim()).filter(Boolean);

async function safe(fn, label) { try { await fn(); } catch (e) { console.error('Error cargando ' + label, e); } }

async function loadRules() {
  const { data } = await db.rpc('emma_public_rules');
  if (data) RULES = { ...RULES, ...data };
  $('extraHourTxt').textContent = eur(RULES.extra_hour); $('depTxt').textContent = eur(RULES.deposit);
  $('cleanTxt').textContent = eur(RULES.cleaning); $('capTxt').textContent = RULES.capacity;
  document.querySelectorAll('.exh').forEach(e => e.textContent = eur(RULES.extra_hour));
  document.querySelectorAll('.cln').forEach(e => e.textContent = eur(RULES.cleaning));
  document.querySelectorAll('.depn').forEach(e => e.textContent = eur(RULES.deposit));
  document.querySelectorAll('.capn').forEach(e => e.textContent = RULES.capacity);
  ['guests', 'kids'].forEach(id => $(id).max = RULES.capacity);
}

async function loadPlans() {
  const { data } = await db.from('emma_pricing_plans').select('*').eq('active', true).order('sort_order');
  PLANS = data || [];
  $('tarifas-grid').innerHTML = Object.entries(GROUPS).map(([k, g]) => {
    const rows = PLANS.filter(p => p.day_group === k);
    if (!rows.length) return '';
    return `<div class="tf"><h3>${g.icon} ${g.title}</h3>${rows.map(p => `<div class="row"><div><b>${esc(p.label)}</b><small>${esc(p.hours_range)}</small></div><span class="p">${eur(p.price)}</span></div>`).join('')}</div>`;
  }).join('') || '<div class="loading">Consulta las tarifas por WhatsApp.</div>';
}

async function loadPacks() {
  const { data } = await db.from('emma_packs').select('*').eq('active', true).order('sort_order');
  PACKS = data || [];
  if (!PACKS.length) { $('packs').classList.add('hidden'); return; }
  $('packs-grid').innerHTML = PACKS.map((p, i) => {
    const opts = Array.isArray(p.options) ? p.options : [];
    return `<div class="pack ${p.tag ? 'top' : ''}">${p.tag ? `<span class="tag">⭐ ${esc(p.tag)}</span>` : ''}<h3>${esc(p.name)}</h3><div class="sub">${esc(p.subtitle || '')}</div>
      <div class="body">${opts.map(o => `${o.title ? `<span class="optt">${esc(o.title)}</span>` : ''}<ul class="items">${(o.items || []).map(it => `<li>${esc(it)}</li>`).join('')}</ul>`).join('')}</div>
      <div class="price"><b>${p.price != null ? eur(p.price) : 'Consultar'}</b><small>sala incluida</small></div>
      <button type="button" class="btn ${i === 0 ? 'btn-pink' : 'btn-lila'}" data-pack="${p.id}" style="justify-content:center">Reservar con este pack</button></div>`;
  }).join('');
}

async function loadEvents() {
  const today = ymd(new Date());
  const { data } = await db.from('emma_events').select('*').eq('active', true).gte('event_date', today).order('event_date');
  if (!data || !data.length) return;
  $('eventos').hidden = false;
  $('evs').innerHTML = data.map((e, i) => {
    const d = new Date(e.event_date + 'T00:00:00');
    const when = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    const hrs = e.start_time ? ` · ${e.start_time.slice(0, 5)}${e.end_time ? '–' + e.end_time.slice(0, 5) : ''}` : '';
    const msg = encodeURIComponent(`Hola, quiero reservar plaza para «${e.title}» (${when}).`);
    const img = e.image_path ? `<div class="im"><img src="${esc(pubUrl(e.image_path))}" alt="" loading="lazy" style="object-position:center 20%"></div>` : `<div class="im frozen">${i % 2 ? '❄️' : '🎈'}</div>`;
    return `<div class="ev">${img}<div class="bd"><span class="date">📅 <span style="text-transform:capitalize">${when}</span>${hrs}</span><h3>${esc(e.title)}</h3><p class="inc">${esc(e.includes || '')}</p>
      <div class="row">${e.price_adult != null ? `<div class="pr"><b>${eur(e.price_adult)}</b><small>adulto + peque</small></div>` : ''}${e.price_companion != null ? `<div class="pr"><b>${eur(e.price_companion)}</b><small>acompañante</small></div>` : ''}</div>
      <div class="lim">⏳ Plazas limitadas</div><a class="btn ${i % 2 ? 'btn-lila' : 'btn-pink'}" style="justify-content:center" target="_blank" rel="noopener" href="https://wa.me/${WA}?text=${msg}">Reservar plaza</a></div></div>`;
  }).join('');
}

async function loadGallery() {
  const { data } = await db.from('emma_gallery_images').select('*').order('sort_order').order('created_at');
  if (!data || !data.length) return;
  const fiestas = data.filter(g => g.section !== 'sala'), sala = data.filter(g => g.section === 'sala');
  if (fiestas.length) $('gal').innerHTML = fiestas.slice(0, 12).map(g => `<div><img src="${esc(pubUrl(g.image_path))}" alt="${esc(g.caption || '')}" loading="lazy"></div>`).join('');
  if (sala.length >= 3) $('salaGrid').innerHTML = sala.slice(0, 3).map(g => `<div class="sala-ph"><img src="${esc(pubUrl(g.image_path))}" alt="${esc(g.caption || '')}" loading="lazy"></div>`).join('');
}

async function loadVideos() {
  const { data } = await db.from('emma_videos').select('*').order('created_at', { ascending: false });
  if (!data || !data.length) return;
  $('videos').innerHTML = data.slice(0, 4).map(v => `<div class="v" data-yt="${esc(v.youtube_id)}"><img src="https://i.ytimg.com/vi/${esc(v.youtube_id)}/hqdefault.jpg" alt="${esc(v.caption || 'Vídeo')}" loading="lazy"><span>▶</span></div>`).join('');
  $('videos').addEventListener('click', e => {
    const v = e.target.closest('[data-yt]'); if (!v || v.querySelector('iframe')) return;
    v.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.dataset.yt)}?autoplay=1" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
  });
}

async function loadEventTypes() {
  const { data } = await db.from('emma_event_types').select('name').order('sort_order');
  const list = (data && data.length) ? data.map(d => d.name) : ['Cumpleaños', 'Baby shower', 'Bautizo', 'Comunión', 'Reunión familiar', 'Otro'];
  $('event_type').innerHTML = list.map(n => `<option>${esc(n)}</option>`).join('');
}

async function loadFestivos() {
  const { data } = await db.from('emma_festivos').select('event_date');
  FESTIVOS = new Set((data || []).map(r => r.event_date));
}

// ---------- calendario (no enseña días ocupados: se pide la fecha y Emma confirma) ----------
const cal = { y: 0, m: 0, by: 0, bm: 0 };
function renderCal() {
  $('calLabel').textContent = `${MONTHS[cal.m]} ${cal.y}`;
  $('calPrev').disabled = cal.y === cal.by && cal.m === cal.bm;
  const first = new Date(cal.y, cal.m, 1), off = (first.getDay() + 6) % 7, days = new Date(cal.y, cal.m + 1, 0).getDate();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let h = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<div class="dn">${d}</div>`).join('') + '<div></div>'.repeat(off);
  for (let i = 1; i <= days; i++) {
    const d = new Date(cal.y, cal.m, i), k = ymd(d);
    if (d < today) { h += `<span class="d past">${i}</span>`; continue; }
    const g = dayGroupFor(k);
    const cls = ['d', k === ymd(today) ? 'today' : '', FESTIVOS.has(k) ? 'fest' : g === 'finde_festivos' ? 'we' : g === 'viernes_visperas' ? 'fri' : ''].join(' ');
    h += `<button type="button" class="${cls}" data-date="${k}" aria-label="${d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}">${i}</button>`;
  }
  $('cal').innerHTML = h;
}
function initCal() {
  const n = new Date(); cal.y = cal.by = n.getFullYear(); cal.m = cal.bm = n.getMonth();
  $('calPrev').onclick = () => { if (--cal.m < 0) { cal.m = 11; cal.y--; } renderCal(); };
  $('calNext').onclick = () => { if (++cal.m > 11) { cal.m = 0; cal.y++; } renderCal(); };
  $('cal').addEventListener('click', e => { const b = e.target.closest('[data-date]'); if (b) openModal(b.dataset.date); });
  $('cal').insertAdjacentHTML('afterend', `<div class="cal-legend"><span><i style="background:var(--pink-xs)"></i>Lunes a jueves</span><span><i style="background:#F3EDFB"></i>Viernes y vísperas</span><span><i style="background:var(--lila-s)"></i>Fin de semana</span><span><i style="background:var(--gold-s)"></i>Festivo</span></div>`);
  renderCal();
}

// ---------- ventana de reserva ----------
let presetPack = null;
function mode() { return document.querySelector('input[name="mode"]:checked').value; }

function renderPlanOptions() {
  const g = dayGroupFor(selectedDate);
  const rows = PLANS.filter(p => p.day_group === g);
  const pack = mode() === 'pack';
  $('turnLegend').textContent = pack ? '2. Horario de la fiesta' : '2. Turno';
  $('planOptions').innerHTML = rows.map((p, i) => `<label class="opt"><input type="radio" name="plan" value="${p.id}" ${i === 0 ? 'checked' : ''}><span class="t">${esc(p.label)}<small>${esc(p.hours_range)}</small></span>${pack ? '' : `<span class="a">${eur(p.price)}</span>`}</label>`).join('');
}
function renderPackOptions() {
  $('packOptions').innerHTML = PACKS.map((p, i) => `<label class="opt"><input type="radio" name="pack" value="${p.id}" ${(presetPack ? p.id === presetPack : i === 0) ? 'checked' : ''}><span class="t">${esc(p.name)}<small>${esc(p.subtitle || '')}</small></span><span class="a">${p.price != null ? eur(p.price) : 'Consultar'}</span></label>`).join('');
  renderPackSubOptions();
}
function renderPackSubOptions() {
  const p = selectedPack(); const opts = p && Array.isArray(p.options) ? p.options.filter(o => o.title) : [];
  $('packOptBlock').innerHTML = opts.length > 1 ? `<div class="opts" style="margin-top:8px">${opts.map((o, i) => `<label class="opt"><input type="radio" name="packopt" value="${esc(o.title)}" ${i === 0 ? 'checked' : ''}><span class="t">${esc(o.title)}<small>${esc((o.items || []).slice(1).join(' · '))}</small></span></label>`).join('')}</div>` : '';
}
const selectedPlan = () => PLANS.find(p => p.id === document.querySelector('input[name="plan"]:checked')?.value);
const selectedPack = () => mode() === 'pack' ? PACKS.find(p => p.id === document.querySelector('input[name="pack"]:checked')?.value) : null;

function computeDiscount(base, c) {
  if (!c) return 0;
  const v = Number(c.discount_value || 0);
  if (c.discount_type === 'porcentaje') return Math.round(base * v) / 100;
  if (c.discount_type === 'fijo') return Math.min(base, v);
  if (c.discount_type === 'precio_final') return Math.max(0, base - v);
  if (c.discount_type === 'hora_extra') return Number($('extra_hours').value) > 0 ? Number(RULES.extra_hour) : 0;
  return 0;
}
function couponFits(c) {
  const g = dayGroupFor(selectedDate);
  if (c.applies_to === 'entre_semana') return g === 'lunes_jueves';
  if (c.applies_to === 'finde') return g !== 'lunes_jueves';
  return true;
}
function totals() {
  const plan = selectedPlan(), pack = selectedPack();
  const base = pack ? Number(pack.price || 0) : Number(plan?.price || 0);
  const eh = Number($('extra_hours').value || 0) * Number(RULES.extra_hour);
  const cl = $('wants_cleaning').checked ? Number(RULES.cleaning) : 0;
  const disc = coupon ? (coupon.discount_type === 'hora_extra' ? computeDiscount(0, coupon) : computeDiscount(base, coupon)) : 0;
  return { plan, pack, base, eh, cl, disc, total: Math.max(0, base + eh + cl - disc) };
}
function updateSummary() {
  const t = totals();
  const rows = [];
  if (t.pack) rows.push([`${t.pack.name} (sala incluida)`, eur(t.base)]);
  else if (t.plan) rows.push([`Sala · ${t.plan.label} (${t.plan.hours_range})`, eur(t.base)]);
  if (t.eh) rows.push([`Horas extra (${$('extra_hours').value})`, eur(t.eh)]);
  if (t.cl) rows.push(['Servicio de limpieza', eur(t.cl)]);
  if (t.disc) rows.push([`Cupón ${coupon.code}`, '−' + eur(t.disc)]);
  $('sum').innerHTML = rows.map(r => `<div class="r"><span>${esc(r[0])}</span><span>${r[1]}</span></div>`).join('') +
    `<div class="r tot"><span>Total orientativo</span><span>${eur(t.total)}</span></div><div class="r" style="font-size:.84rem;color:var(--ink-s)"><span>Fianza (se devuelve después del evento)</span><span>${eur(RULES.deposit)}</span></div>`;
}

function openModal(date, packId) {
  selectedDate = date; coupon = null;
  const d = new Date(date + 'T00:00:00');
  const ds = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); $('modalDate').textContent = ds.charAt(0).toUpperCase() + ds.slice(1);
  $('modalDayTag').textContent = GROUPS[dayGroupFor(date)].tag + (FESTIVOS.has(date) ? ' · festivo' : '');
  $('bookingForm').reset(); $('formMsg').textContent = ''; $('formMsg').className = 'form-msg'; $('couponMsg').textContent = '';
  presetPack = packId || presetPack;
  if (presetPack) document.querySelector('input[name="mode"][value="pack"]').checked = true;
  $('packBlock').hidden = mode() !== 'pack';
  renderPackOptions(); renderPlanOptions(); updateSummary();
  $('bookingModal').hidden = false; document.body.style.overflow = 'hidden';
  $('bookingModal').scrollTop = 0;
}
function closeModal() { $('bookingModal').hidden = true; document.body.style.overflow = ''; presetPack = null; }

function okScreen(p) {
  const d = new Date(p.event_date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const msg = encodeURIComponent(`Hola Emma, soy ${p.full_name}. Acabo de pedir el ${d} en la web (${p.event_type}). ¿Está libre?`);
  $('bookingForm').innerHTML = `<div class="ok-box"><div class="big">🎉</div><h3>¡Solicitud enviada!</h3><p>Hemos recibido tu petición para el <b>${esc(d)}</b>. Emma te escribirá por WhatsApp para confirmarte si está libre y cómo dejar la fianza.</p><a class="btn btn-wa" target="_blank" rel="noopener" href="https://wa.me/${WA}?text=${msg}">💬 Escribir ahora a Emma</a></div>`;
}

function initForm() {
  $('modalClose').onclick = closeModal;
  $('bookingModal').addEventListener('click', e => { if (e.target.id === 'bookingModal') closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('bookingModal').hidden) closeModal(); });
  document.querySelectorAll('input[name="mode"]').forEach(r => r.addEventListener('change', () => { $('packBlock').hidden = mode() !== 'pack'; if (mode() !== 'pack') presetPack = null; renderPlanOptions(); updateSummary(); }));
  $('packOptions').addEventListener('change', () => { renderPackSubOptions(); updateSummary(); });
  $('planOptions').addEventListener('change', updateSummary);
  $('extra_hours').addEventListener('change', updateSummary);
  $('wants_cleaning').addEventListener('change', updateSummary);
  $('applyCoupon').onclick = async () => {
    const code = $('coupon_code').value.trim();
    if (!code) { coupon = null; $('couponMsg').textContent = ''; updateSummary(); return; }
    $('couponMsg').textContent = 'Comprobando…';
    const { data } = await db.rpc('emma_check_coupon', { p_code: code, p_date: selectedDate });
    const c = data && data[0];
    if (!c) { coupon = null; $('couponMsg').textContent = 'Ese cupón no existe o ha caducado.'; }
    else if (!couponFits(c)) { coupon = null; $('couponMsg').textContent = c.applies_to === 'entre_semana' ? 'Ese cupón solo vale de lunes a jueves.' : 'Ese cupón solo vale viernes, fines de semana y festivos.'; }
    else { coupon = c; $('couponMsg').textContent = '¡Cupón aplicado! ' + (c.description || ''); }
    updateSummary();
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pack]'); if (!b) return;
    presetPack = b.dataset.pack;
    document.getElementById('reservar').scrollIntoView({ behavior: 'smooth' });
    const hint = document.querySelector('.cal-hint'); if (hint) { hint.textContent = '👆 Ahora toca el día de tu fiesta.'; hint.style.color = 'var(--pink-d)'; }
  });
  $('bookingForm').addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('formMsg'); const err = t => { msg.textContent = t; msg.className = 'form-msg err'; };
    const t = totals();
    const phone = $('phone').value.replace(/\D/g, '');
    if (!$('full_name').value.trim()) return err('Escribe tu nombre.');
    if (phone.length < 9) return err('Escribe un teléfono válido (9 cifras).');
    if (!t.plan) return err('Elige un turno.');
    if (mode() === 'pack' && !t.pack) return err('Elige un pack.');
    const g = Number($('guests').value || 0); if (g > Number(RULES.capacity)) return err(`El aforo máximo es de ${RULES.capacity} personas.`);
    if (!$('privacy').checked) return err('Tienes que aceptar la política de privacidad.');
    const [st, en] = splitHours(t.plan.hours_range);
    const payload = {
      event_date: selectedDate, start_time: st || null, end_time: en || null, pricing_plan_id: t.plan.id,
      pack_id: t.pack ? t.pack.id : null, pack_option: t.pack ? (document.querySelector('input[name="packopt"]:checked')?.value || null) : null,
      event_type: $('event_type').value, full_name: $('full_name').value.trim(), phone: $('phone').value.trim(),
      email: $('email').value.trim() || null, guests_estimate: g || null, kids_count: Number($('kids').value || 0) || null,
      birthday_child: $('birthday_child').value.trim() || null, extra_hours: Number($('extra_hours').value || 0),
      wants_cleaning: $('wants_cleaning').checked, message: $('message').value.trim() || null,
      coupon_code: coupon ? coupon.code : null, discount_amount: t.disc,
    };
    if ($('website').value) { okScreen(payload); return; } // trampa para robots
    const btn = $('submitBtn'); btn.disabled = true; btn.textContent = 'Enviando…';
    const { error } = await db.from('emma_reservations').insert(payload);
    btn.disabled = false; btn.textContent = 'Enviar solicitud de reserva';
    if (error) { console.error(error); return err('No se ha podido enviar. Prueba otra vez o escríbenos por WhatsApp al 653 54 83 10.'); }
    okScreen(payload);
  });
}

document.getElementById('mapLoad')?.addEventListener('click', () => {
  const m = document.querySelector('.map');
  m.insertAdjacentHTML('afterbegin', '<iframe title="Mapa de Emma Magic Party" src="https://www.google.com/maps?q=Avenida%20de%20Pablo%20Iglesias%2010%2C%2028914%20Legan%C3%A9s&output=embed"></iframe>');
  document.getElementById('mapLoad').remove(); m.querySelector('.pin')?.remove();
});

document.addEventListener('click', e => {
  const s = e.target.closest('[data-social]');
  if (s) db.from('emma_social_clicks').insert({ network: s.dataset.social }).then(() => {});
});

(async () => {
  await safe(loadRules, 'reglas');
  await safe(loadFestivos, 'festivos');
  await safe(loadEventTypes, 'tipos de celebración');
  await safe(initCal, 'calendario');
  await safe(initForm, 'formulario');
  await Promise.all([safe(loadPlans, 'tarifas'), safe(loadPacks, 'packs'), safe(loadEvents, 'eventos'), safe(loadGallery, 'galería'), safe(loadVideos, 'vídeos')]);
})();
