// Sun position, floor plans and direct-sun hours. Shared by the build (texts) and the browser (interactive plan).
globalThis.Sun = (() => {
  const R = Math.PI / 180, LAT = 40.42, LON = -3.70;
  const DAYS = { winter: { doy: 355, tz: 1 }, spring: { doy: 111, tz: 2 }, summer: { doy: 172, tz: 2 } };
  function pos(day, hour) {
    const { doy, tz } = DAYS[day], b = 2 * Math.PI * (doy - 81) / 364;
    const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
    const ha = R * 15 * (hour + (4 * (LON - 15 * tz) + eot) / 60 - 12), dec = R * 23.45 * Math.sin(R * 360 * (284 + doy) / 365), la = R * LAT;
    const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
    const az = Math.atan2(-Math.cos(dec) * Math.sin(ha), Math.sin(dec) * Math.cos(la) - Math.cos(dec) * Math.sin(la) * Math.cos(ha));
    return { az: (az / R + 360) % 360, alt: alt / R };
  }
  // Buildings: azimuth the main facade faces, terrace overhang and window head height, in metres.
  const B = {
    levante: { face: 90, over: 2.8, head: 3.08, W: 21, floors: 6, imgH: 1080, terrace: 2.3 },
    mediodia: { face: 180, over: 2.4, head: 3.14, W: 25, floors: 8, imgH: 1400, terrace: 1.9 },
    poniente: { face: 270, over: 1.2, head: 2.98, W: 21, floors: 7, imgH: 1260, terrace: .9, arch: 3.5 },
  };
  const F = 6.2, H = 1.4, K = 4.6;            // depth of front rooms, hallway, back rooms
  const row = (s, y, d) => { let x = 0; return s.split(' ').map(q => { const [t, w] = q.split(':'), r = { t, x: +x.toFixed(2), y, w: +w, d }; x += +w; return r; }); };
  const P = {
    L2: [10.5, 2, 'living:6.3 main:4.2', 'kitchen:3.6 bath:1.9 bath:1.8 bed:3.2'],
    LA: [21, 3, 'main:4.4 living:9.2 study:3.4 bed:4', 'dress:2.4 bath:2.6 bed:3.8 bath:2.2 kitchen:5.2 laundry:1.8 bath:3'],
    M3: [15, 3, 'living:7 main:4.2 bed:3.8', 'kitchen:4.2 bath:2.2 bath:2.2 dress:2.4 bed:4'],
    M2: [10, 2, 'main:4.1 living:5.9', 'bed:3.2 bath:1.8 bath:1.8 kitchen:3.2'],
    MA: [25, 4, 'bed:4.2 main:4.8 living:9 dining:3.6 study:3.4', 'bath:2.6 dress:2.6 bath:2.2 bed:4 bed:4 bath:2.2 kitchen:5.2 laundry:2.2'],
    P3: [14, 3, 'living:7 main:3.5 bed:3.5', 'kitchen:4.2 bath:2.2 bath:2.2 dress:2 bed:3.4'],
    P1: [7, 1, 'loft:7', 'main:3.9 bath:1.9 laundry:1.2'],
  };
  function plan(type, b, mirror) {
    const [w, beds, f, k] = P[type]; let rooms = [...row(f, 0, F), { t: 'hall', x: 0, y: F, w, d: H }, ...row(k, F + H, K)];
    if (mirror) rooms = rooms.map(r => ({ ...r, x: +(w - r.x - r.w).toFixed(2) }));
    for (const r of rooms) {
      r.win = [];
      if (r.y === 0) { if (B[b].arch) for (let x = r.x; x < r.x + r.w - 1; x += 3.5) r.win.push([x + .5, x + 3]); else r.win.push([r.x + .25, r.x + r.w - .25]); }
      else if (r.y > F && !/bath|dress|laundry/.test(r.t)) r.win.push([r.x + r.w * .2, r.x + r.w * .8]);
    }
    return { w, depth: F + H + K, beds, baths: rooms.filter(r => r.t === 'bath').length, rooms, area: Math.round(rooms.reduce((a, r) => a + (r.w - .15) * (r.d - .15), 0)), terrace: Math.round(w * B[b].terrace) };
  }
  // Sunlit patches on the floor of a room, as parallelograms in plan metres. y = 0 is the main facade.
  function patches(b, r, day, hour) {
    const s = pos(day, hour); if (s.alt < 1) return [];
    const back = r.y > 0, face = (B[b].face + (back ? 180 : 0)) % 360, rel = ((s.az - face + 540) % 360) - 180;
    if (Math.abs(rel) > 86) return [];
    const t = Math.tan(s.alt * R) / Math.cos(rel * R), depth = back ? 2.5 / t - .2 : B[b].head / t - B[b].over;
    if (depth < .25) return [];
    const D = Math.min(depth, r.d), sh = D * Math.tan(rel * R) * (back ? -1 : 1), y0 = back ? r.y + r.d : 0, y1 = back ? y0 - D : D;
    return r.win.map(([a, c]) => [[a, y0], [c, y0], [c + sh, y1], [a + sh, y1]])
      .filter(q => Math.max(...q.map(p => p[0])) > r.x + .1 && Math.min(...q.map(p => p[0])) < r.x + r.w - .1);
  }
  function hours(b, r, day) {
    let n = 0, from = 0, to = 0;
    for (let h = 6; h < 22.5; h += 1 / 12) if (patches(b, r, day, h).length) { n++; from ||= h; to = h; }
    return { n: Math.round(n / 6) / 2, from, to };
  }
  // How strongly the sun of a room is drawn at an hour, 0..1: it comes in and leaves little by little instead of from one moment to the next.
  const seen = new Map();
  function glow(b, r, day, hour) {
    const key = [b, r.t, r.x, r.y, r.w, r.d, day].join(); let L = seen.get(key);
    if (!L) { L = []; let a = null; for (let h = 5; h < 23; h += 1 / 30) { const on = patches(b, r, day, h).length > 0; if (on && a === null) a = h; if (!on && a !== null) { L.push([a, h - 1 / 30]); a = null; } } if (seen.size > 400) seen.clear(); seen.set(key, L); }
    const q = L.find(([f, t]) => hour >= f && hour <= t); if (!q) return 0;
    const x = Math.min(1, Math.min(hour - q[0], q[1] - hour) / Math.min(1.6, (q[1] - q[0]) * .45)); return x * x * (3 - 2 * x);
  }
  // Units: one entry per flat, bottom to top. o = available, r = reserved, x = sold. SAMPLE DATA.
  const STATUS = { levante: 'xo ox rx oo o', mediodia: 'xx xo ro ox oo ro o', poniente: 'xo xx or ox oo ro' };
  function units(b) {
    return STATUS[b].split(' ').flatMap((q, i) => {
      const f = i + 1, top = q.length === 1;
      const list = top ? [[b === 'levante' ? 'LA' : 'MA', 0]] : b === 'levante' ? [['L2', 0], ['L2', 1]] : b === 'mediodia' ? [['M3', 0], ['M2', 0]] : [['P3', 0], ['P1', 0]];
      let x = 0;
      return list.map(([type, m], j) => { const p = plan(type, b, m), u = { id: f + (top ? '' : 'AB'[j]), f, type, m, x, w: p.w, s: q[j], top }; x += p.w; return u; });
    });
  }
  return { pos, B, plan, patches, hours, glow, units, DAYS };
})();
