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
  const nm = r => L.rooms[r.t], hrs = n => `${String(n).replace('.', L.lang === 'en' ? '.' : ',')} h`;
  const furn = r => { const { t, x, y, w, d } = r, R = (a, b, c, e, q = .06) => `<rect class="f" x="${a}" y="${b}" width="${c}" height="${e}" rx="${q}"/>`, back = y > 0, cx = x + w / 2;
    if (t === 'main' || t === 'bed') { const bw = t === 'main' ? 1.8 : 1.4, by = back ? y + .2 : y + d - 2.3; return R(cx - bw / 2, by, bw, 2.05) + R(cx - bw / 2 + .1, back ? by + .1 : by + 1.55, bw / 2 - .15, .4) + R(cx + .05, back ? by + .1 : by + 1.55, bw / 2 - .15, .4); }
    if (t === 'living' || t === 'loft') return R(x + .5, y + 3.1, 2.7, .95, .2) + R(x + .5, y + 1.1, .85, .85, .2) + `<circle class="f" cx="${x + 1.9}" cy="${y + 2.2}" r=".5"/>` + R(x + w - 1.9, y + 1, 1, 2.3) + (t === 'loft' ? R(x + w - 3.6, y + d - .8, 3.3, .6) : '');
    if (t === 'kitchen') return R(x + .15, y + .15, w - .3, .6) + R(cx - 1, y + 1.9, 2, .9);
    if (t === 'bath') return R(x + .15, y + d - .95, w - .3, .75, .3) + `<circle class="f" cx="${x + .5}" cy="${y + 1.2}" r=".25"/>` + R(x + w - .75, y + .9, .5, .7, .2);
    if (t === 'dining') return R(cx - .5, y + 1.4, 1, 2.6); if (t === 'study') return R(x + .3, y + 1, .75, 1.8); if (t === 'dress') return R(x + .1, y + .1, .6, d - .2) + R(x + w - .7, y + .1, .6, d - .2); return ''; };
  function base() {
    const p = st.p = Sun.plan(st.u.type, B, st.u.m), T = Sun.B[B].terrace, Y = p.depth, VW = p.w + .8, VH = Y + T + 1.5;
    svg.setAttribute('viewBox', `-.4 -.4 ${VW} ${VH}`); const px = Math.min(svg.clientWidth / VW, (parseFloat(getComputedStyle(svg).maxHeight) || 1e4) / VH), fs = clamp((innerWidth < 821 ? 11.5 : 14) / px, .3, 1);
    svg.setAttribute('aria-label', `${L.flat} ${st.u.id}`);
    // the plan is stored with y growing away from the facade; the picture puts the facade at the bottom
    const door = r => { if (r.t === 'hall') return ''; const c = r.x + r.w * (r.y ? .78 : .22), y = r.y ? r.y : r.d; return `<path class="door" d="M${c - .42} ${y}h.84"/>`; };
    const wins = p.rooms.flatMap(r => r.win.map(([a, c]) => { const y = r.y ? Y : 0; return `<path class="g" d="M${a} ${y}H${c}"/><path class="g2" d="M${a} ${y}H${c}"/>`; })).join('');
    const lab = p.rooms.filter(r => Math.max(...nm(r).split(' ').map(q => q.length)) * fs * .56 < r.w - .15).map(r => { const words = nm(r), big = r.w > words.length * fs * .56 + .2, y = Y - (r.y + r.d * (r.t === 'hall' ? .5 : r.y ? .33 : .5)), x = r.x + r.w / 2; const ls = big ? [words] : words.split(' '); return ls.map((q, i) => `<text font-size="${fs}" x="${x}" y="${y + fs * .35 + i * fs * 1.1}">${q}</text>`).join(''); }).join('');
    svg.innerHTML = `<g transform="translate(0 ${Y}) scale(1 -1)"><rect class="te" x="0" y="${-T}" width="${p.w}" height="${T}"/>` + p.rooms.map((r, i) => `<clipPath id="c${i}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}"/></clipPath><g data-r="${i}" role="button" tabindex="0" aria-label="${nm(r)}"><rect class="rm t-${r.t}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}"/>${furn(r)}</g>`).join('') + `<g id="rays" pointer-events="none"></g>` + p.rooms.map(r => `<rect class="w" pointer-events="none" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}"/>`).join('') + p.rooms.map(door).join('') + wins + `</g>${lab}<text font-size="${fs}" x="${p.w / 2}" y="${Y + T / 2 + fs * .35}">${L.rooms.terrace}</text>` +
      `<g transform="translate(${p.w - .5} ${Y + T + .55})"><g transform="rotate(${-(Sun.B[B].face + 180)}) scale(.42)"><path d="M0-1 .55.8 0 .4-.55.8Z" fill="currentColor"/></g><text font-size="${fs}" x="-.75" y="${fs * .35}">N</text></g>`;
  }
  function sun() {
    const p = st.p; let lit = [];
    $('#rays').innerHTML = p.rooms.map((r, i) => { const q = Sun.patches(B, r, st.day, st.hour); if (q.length) lit.push(nm(r)); const o = Sun.glow(B, r, st.day, st.hour).toFixed(3); return q.map(a => `<g clip-path="url(#c${i})" opacity="${o}"><polygon class="sun" points="${a.map(z => z.map(v => v.toFixed(2)).join()).join(' ')}"/></g>`).join(''); }).join('');
    const h = hhmm(st.hour); $('#ph').textContent = h; $('#pt').setAttribute('aria-valuetext', h); lit = [...new Set(lit)].map(q => q.toLowerCase());
    $('.now', box).textContent = Sun.pos(st.day, st.hour).alt < 0 ? fill(L.night, { h }) : lit.length ? fill(L.sunnow, { h, r: lit.join(', ') }) : fill(L.nosun, { h });
  }
  function list() {
    $('#rlh').textContent = fill(L.roomsL, { d: L.season[st.day] });
    $('.rl', box).innerHTML = st.p.rooms.map((r, i) => [r, i]).filter(([r]) => r.t !== 'hall').map(([r, i]) => `<li><button type="button" data-r="${i}"><span>${nm(r)}, ${Math.round((r.w - .15) * (r.d - .15))} m²</span><b>${hrs(Sun.hours(B, r, st.day).n)}</b></button></li>`).join(''); mark();
  }
  const mark = () => $$('[data-r]', box).forEach(e => e.classList.toggle('on', st.room !== null && +e.dataset.r === st.room));
  function show(id, move) {
    const u = U.find(q => q.id === id) || U.find(q => q.s === 'o'); st.u = u; st.room = null; base(); sun(); list(); const p = st.p, free = u.s === 'o';
    $('#un').textContent = `${u.top ? L.pent : L.flat} ${u.id}`; $('#us').className = 'st ' + u.s; $('#us').textContent = L.st[u.s];
    $('.fx', box).textContent = [`${L.floor} ${u.f}`, `${p.beds} ${p.beds > 1 ? L.bedn : L.bed1}`, `${p.baths} ${p.baths > 1 ? L.bathn : L.bath1}`, `${p.area} ${L.usable}`, `${p.terrace} ${L.terr}`].join(' · ');
    $('#go').hidden = !free; $('#gone').hidden = free; $$('.fac a').forEach(a => { const on = a.dataset.u === u.id; a.classList.toggle('on', on); a.setAttribute('aria-current', on); }); store.set('flat', { b: B, u: u.id });
    if (move && innerWidth < 821) box.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  }
  $$('.fac a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); show(a.dataset.u, 1); try { history.replaceState(null, '', '#p' + a.dataset.u); } catch {} }));
  box.addEventListener('click', e => { const g = e.target.closest('[data-r]'); if (g) { st.room = +g.dataset.r === st.room ? null : +g.dataset.r; mark(); } });
  svg.addEventListener('keydown', e => { if (/^(Enter| )$/.test(e.key) && e.target.dataset.r) { e.preventDefault(); st.room = +e.target.dataset.r; mark(); } });
  $('#pt').addEventListener('input', e => { st.hour = +e.target.value; sun(); }); $(`#d-${st.day}`).checked = true; $$('[name=day]', box).forEach(r => r.addEventListener('change', () => { st.day = r.value; sun(); list(); }));
  let bw = innerWidth; addEventListener('resize', () => { if (innerWidth !== bw) { bw = innerWidth; base(); sun(); mark(); } });
  const hash = m => { const h = location.hash.match(/^#p(\w+)$/); show(h?.[1], 0); if (h && m) setTimeout(() => $('#planos').scrollIntoView(), 60); }; hash(1); addEventListener('hashchange', () => hash(1));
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
