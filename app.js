{
const L = window.L, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hhmm = h => { const m = Math.round(h * 12) * 5; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const store = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} } };

// ---------- plan ----------
const box = $('#unit');
if (box) {
  const B = L.b, U = Sun.units(B), svg = $('.plan', box), st = { u: null, day: 'spring', hour: L.hour, room: null }; if (B === 'mediodia') st.day = 'winter';
  const nm = r => L.rooms[r.t], stage = box.closest('.stage'), sheet = $('.sheet', box), world = $('.world'), marks = $$('.near a, .ids a', stage), dec = L.lang === 'en' ? '.' : ',';
  function base() {   // as large as the sheet allows; the names keep one size on the screen. A plan too wide for a phone slides sideways
    const u = st.u, p = st.p = Sun.plan(u.type, B, u.m), W = sheet.clientWidth, H = sheet.clientHeight; if (!W || !H) return; const w = p.w + 3.2, h = p.depth + Sun.B[B].terrace + 2.6, px = Math.max(Math.min(W / w, H / h), Math.min(H / h, 21)), d = drawPlan(u, B, p, { names: L.rooms, unit: dec, fs: Math.min(.66, Math.max(.34, 13 / px)), terrace: 1, edge: u.x === 0 && !u.top ? 1 : -1 }), k = Math.max(Math.min(W / d.box[2], H / d.box[3]), Math.min(H / d.box[3], 21));
    svg.setAttribute('viewBox', d.box.join(' ')); svg.style.width = Math.floor(d.box[2] * k) + 'px'; svg.style.height = Math.floor(d.box[3] * k) + 'px'; svg.setAttribute('aria-label', `${L.flat} ${u.id}`); svg.innerHTML = d.svg; sheet.classList.toggle('wide', d.box[2] * k > W + 2); mark();
  }
  function sun() {
    const p = st.p; let lit = []; const rays = $('.rays', svg);
    const all = p.rooms.map((r, i) => { const q = Sun.patches(B, r, st.day, st.hour); if (q.length) lit.push(nm(r)); const o = Sun.glow(B, r, st.day, st.hour).toFixed(3); return q.map(a => `<g clip-path="url(#k${i})" opacity="${o}"><polygon class="sun" points="${a.map(z => z.map(v => v.toFixed(2)).join()).join(' ')}"/></g>`).join(''); }).join(''); if (rays) rays.innerHTML = all;
    const h = hhmm(st.hour); $('#ph').textContent = h; $('#pt').setAttribute('aria-valuetext', h); lit = [...new Set(lit)].map(q => q.toLowerCase());
    $('.now', box).textContent = Sun.pos(st.day, st.hour).alt < 0 ? fill(L.night, { h }) : lit.length ? fill(L.sunnow, { h, r: lit.join(', ') }) : fill(L.nosun, { h });
  }
  const mark = () => { $$('[data-r]', svg).forEach(e => e.classList.toggle('on', +e.dataset.r === st.room)); const r = st.p.rooms[st.room]; $('.tip', box).textContent = r ? fill(L.roomSun, { r: nm(r), n: String(Sun.hours(B, r, st.day).n).replace('.', dec), d: L.season[st.day] }) : L.tipR; };
  function show(id) {
    const u = U.find(q => q.id === id); if (!u) return; const p = Sun.plan(u.type, B, u.m), free = u.s === 'o'; st.u = u; st.room = null; box.hidden = false; stage.dispatchEvent(new CustomEvent('flat', { detail: u.id }));
    $('#un').textContent = `${u.top ? L.pent : L.flat} ${u.id}`; $('#us').className = 'st ' + u.s; $('#us').textContent = L.st[u.s];
    $('.fx', box).textContent = [`${L.floor} ${u.f}`, `${p.beds} ${p.beds > 1 ? L.bedn : L.bed1}`, `${p.baths} ${p.baths > 1 ? L.bathn : L.bath1}`, `${p.area}\u00a0${L.usable}`, `${p.terrace}\u00a0${L.terr}`].join(' · ');
    $('#go').hidden = !free; $('#gone').hidden = free; $$('.near a, .ids a, .near image', stage).forEach(a => { const on = (a.dataset.u || a.dataset.g) === u.id; a.classList.toggle('on', on); if (a.dataset.u) a.setAttribute('aria-current', on); }); store.set('flat', { b: B, u: u.id }); base(); sun(); sheet.scrollLeft = 0;
  }
  const put = h => { try { history.replaceState(null, '', h || location.pathname + location.search); } catch {} };
  const shut = back => { if (box.hidden) return; const id = st.u.id; box.hidden = true; stage.dispatchEvent(new CustomEvent('flat', { detail: '' })); $$('.near a, .ids a', stage).forEach(a => { a.classList.remove('on'); a.removeAttribute('aria-current'); }); put(''); if (back) $(`.ids [data-u="${id}"]`, stage)?.focus({ preventScroll: true }); };
  marks.forEach(a => a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); show(a.dataset.u); put('#p' + a.dataset.u); $('#un').focus({ preventScroll: true }); }));
  // a window under the pointer and its name in the list point at each other
  for (const [t, v] of [['pointerover', 1], ['pointerout', 0]]) marks.forEach(a => a.addEventListener(t, e => { if (e.pointerType === 'mouse') marks.forEach(q => q.dataset.u === a.dataset.u && q.classList.toggle('hot', !!v)); }));
  $('.x', box).onclick = () => shut(true); $('.near', stage).addEventListener('click', e => { if (!e.target.closest('a')) shut(); }); addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dialog[open]')) shut(true); });
  svg.addEventListener('click', e => { const g = e.target.closest('[data-r]'); if (g) { st.room = +g.dataset.r === st.room ? null : +g.dataset.r; mark(); } });
  svg.addEventListener('keydown', e => { if (/^(Enter| )$/.test(e.key) && e.target.dataset.r) { e.preventDefault(); st.room = +e.target.dataset.r; mark(); } });
  $('#pt').addEventListener('input', e => { st.hour = +e.target.value; sun(); }); $(`#d-${st.day}`).checked = true; $$('[name=day]', box).forEach(r => r.addEventListener('change', () => { st.day = r.value; sun(); mark(); }));
  new ResizeObserver(() => { if (st.u && !box.hidden) { base(); sun(); } }).observe(sheet);
  const hash = () => { const h = location.hash.match(/^#p(\w+)$/); if (!h || !U.some(q => q.id === h[1])) return; world.walk?.go(world.walk.PICK, false); show(h[1]); }; hash(); addEventListener('hashchange', hash);
}

// ---------- forms: price request (dialog) and viewing ----------
async function send(form, data) {   // L.endpoint empty = demonstration: nothing leaves the browser
  if (!L.endpoint) return 'demo';
  try { const r = await fetch(L.endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); return r.ok ? 'ok' : 'fail'; } catch { return 'fail'; }
}
const F = L.form, tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function check(f) {
  const bad = [], t = (id, ok, msg) => { const i = f.elements[id]; if (!i) return; i.closest('.fld').querySelector('em').textContent = ok ? '' : msg; i.setAttribute('aria-invalid', !ok); if (!ok) bad.push(i); };
  t('date', f.elements.date?.value >= tomorrow(), F.eDate); t('name', f.elements.name.value.trim(), F.eName); t('mail', /^\S+@\S+\.\S+$/.test(f.elements.mail.value.trim()), F.eMail); bad[0]?.focus(); return !bad.length;
}
for (const f of $$('form[data-send]')) f.addEventListener('submit', async e => {
  e.preventDefault(); if (!check(f)) return; const d = Object.fromEntries(new FormData(f)); d.kind = f.dataset.send; if (d.kind === 'price') d.flat = f.dataset.flat; d.page = L.lang;
  const b = $('[type=submit]', f); b.disabled = true; const r = await send(f, d); b.disabled = false; const o = $('.res', f);
  if (r === 'fail') { o.innerHTML = '<p class="err" role="alert"></p>'; o.firstChild.textContent = F.fail; return; }
  const w = document.createElement('div'); w.className = 'done'; w.tabIndex = -1; const h = document.createElement('h3'); h.textContent = r === 'ok' ? F.ok : F.demo; w.append(h);
  const dl = document.createElement('dl'), line = (a, v) => { if (!v) return; const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = v; dl.append(x, y); };
  if (d.kind === 'price') line(L.flat, d.flat); else { line(F.b, L.names[d.b]); line(F.how, F[d.how]); line(F.date, new Date(d.date + 'T12:00').toLocaleDateString(L.lang, { weekday: 'long', day: 'numeric', month: 'long' })); line(F.time, d.time); }
  line(F.name, d.name); line(F.mail, d.mail); const p = document.createElement('p'); p.textContent = d.kind === 'price' ? F.priceB : F.after; w.append(dl, p); o.replaceChildren(w); w.focus();
});
const dlg = $('#ask');
if (dlg) {
  $$('[data-ask]').forEach(b => b.addEventListener('click', () => { const s = b.closest('#card,#unit') ? store.get('flat') : null, n = s ? `${L.names[s.b]} ${s.u}` : ''; const f = $('form', dlg); f.dataset.flat = s ? n : f.elements.flat?.value || ''; $('h2', dlg).textContent = n ? fill(L.askU, { u: n }) : L.ask; const q = $('.which', dlg); if (q) q.hidden = !!s; $('.res', dlg).replaceChildren(); dlg.showModal(); }));
  $('.x', dlg).onclick = () => dlg.close(); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); const w = $('.which', dlg); if (w) w.onchange = e => { $('form', dlg).dataset.flat = e.target.value; };
}
const vf = $('form[data-send=visit]');
if (vf) {
  // Best slot: the one with the most sun on the living-room floor that day; if none reaches it, on the facade.
  const best = (b, date) => {
    const at = new Date(`${date || tomorrow()}T12:00Z`), off = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }).format(at) - 12;
    Sun.DAYS.visit = { doy: Math.round((at - Date.UTC(at.getUTCFullYear(), 0, 0, 12)) / 864e5), tz: off };
    const u = Sun.units(b)[0], room = Sun.plan(u.type, b, u.m).rooms.find(r => r.t === 'living'), hour = h => +h.slice(0, 2) + h.slice(3) / 60;
    const floor = h => Sun.patches(b, room, 'visit', hour(h)).reduce((a, q) => a + Math.abs(q[2][1] - q[1][1]) * (q[1][0] - q[0][0]), 0);
    const wall = h => { const p = Sun.pos('visit', hour(h)), k = Math.PI / 180; return p.alt < 1 ? -1 : Math.cos(p.alt * k) * Math.cos((p.az - Sun.B[b].face) * k); };
    const f = slots.some(h => floor(h) > 0) ? floor : wall; return slots.reduce((a, h) => f(h) > f(a) + .01 ? h : a);
  };
  let mine = false; const slots = ['10:00', '11:30', '13:00', '16:30', '18:00', '19:00'], tm = { get value() { return vf.elements.time?.value || ''; } }, slot = $('.slots', vf), dt = vf.elements.date; dt.min = tomorrow(); dt.value = tomorrow();
  const s = store.get('flat'); if (s) { vf.elements.b.value = s.b; vf.elements.flat.value = s.u; }
  const opts = () => { const b = vf.elements.b.value, k = best(b, dt.value), was = tm.value; $('#vimg').src = `${L.root}img/int-${b}.webp?v=${L.v}`; const pick = mine ? was : k; slot.replaceChildren($('legend', slot)); slot.insertAdjacentHTML('beforeend', slots.map(h => `<label class="chip${h === k ? ' best' : ''}"><input type="radio" name="time" value="${h}"${h === pick ? ' checked' : ''}><span>${h}${h === k ? ` <small>${F.best}</small>` : ''}</span></label>`).join('')); if (s && s.b !== b) vf.elements.flat.value = ''; zone(); };
  const zone = () => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone, o = $('#zone'); o.textContent = ''; if (!dt.value || !z) return; const g = new Date(`${dt.value}T${tm.value}:00Z`), f = t => new Date(g.toLocaleString('en-US', { timeZone: t })) - new Date(g.toLocaleString('en-US', { timeZone: 'UTC' })), a = new Date(g - f('Europe/Madrid')); if (f(z) !== f('Europe/Madrid')) o.textContent = fill(F.yours, { h: a.toLocaleString(L.lang, { timeZone: z, weekday: 'short', hour: '2-digit', minute: '2-digit' }), z: z.replace(/_/g, ' ') }); };
  $$('[name=b]', vf).forEach(r => r.addEventListener('change', opts)); slot.onchange = () => { mine = true; zone(); }; dt.onchange = opts; opts();
}
}

// no zooming into the pictures with two fingers or the trackpad; the keyboard zoom of the browser stays
{
  const vv = window.visualViewport, zoomed = () => (vv?.scale || 1) > 1.01, pic = e => !zoomed() && e.target.closest?.('.world,img,canvas,.fac,.nx') && e.cancelable && e.preventDefault();
  vv?.addEventListener('resize', () => document.documentElement.classList.toggle('zoomed', zoomed()));
  addEventListener('wheel', e => { if (e.ctrlKey) pic(e); }, { passive: false }); for (const t of ['gesturestart', 'gesturechange']) addEventListener(t, pic, { passive: false });
}
