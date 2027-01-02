// The interactive scenes of the site: the square that turns with the sun, the living rooms and the lit windows.
{
const L = window.L, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), R = Math.PI / 180, mod = (a, n) => ((a % n) + n) % n;
const hhmm = h => { const m = Math.round(mod(h, 24) * 12) * 5; return `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}`; };
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]), num = n => String(n).replace('.', L.lang === 'en' ? '.' : ',');
const BS = ['levante', 'mediodia', 'poniente'], living = b => { const u = Sun.units(b).find(q => !q.top); return Sun.plan(u.type, b, u.m).rooms.find(r => /living/.test(r.t)); };
const join = a => a.length < 2 ? a[0] : `${a.slice(0, -1).join(', ')} ${L.and} ${a.at(-1)}`;

// One photograph, decoded in a thread of its own (Safari decodes on the page's thread and would stop the scroll) and handed over in pieces
const SLICE = `onmessage = async ({ data: { id, url } }) => { try { const r = await fetch(url); if (!r.ok) throw 0; const im = await createImageBitmap(await r.blob()), W = im.width, H = im.height; postMessage({ id, W, H });
  for (let y = 0; y < H; y += 512) for (let x = 0; x < W; x += 512) { const q = await createImageBitmap(im, x, y, Math.min(512, W - x), Math.min(512, H - y)); postMessage({ id, q, x, y }, [q]); } im.close(); postMessage({ id, end: 1 }); } catch { postMessage({ id, bad: 1 }); } }`;
const jobs = new Map(), hands = []; let turn = 0, rolling = -1e4, wanted = false, opened = false, need = false, asked = 0, gate = 0;   // need: the square is waiting for a photograph; asked: a button of the room is; rolling: when the camera last moved. A photograph for later waits until it stands still, and not for ever, unless the scene is waiting for it (wanted)
// big: the finest version of a picture that is already there; it has a thread of its own and gives way to everything else
// hot(): the visitor is waiting for this very photograph, so the others wait for it
const photo = (url, open, piece, big, hot = () => false) => new Promise((yes, no) => {
  const hand = hands[big ? 1 : 0] ||= (() => { const h = new Worker(URL.createObjectURL(new Blob([SLICE], { type: 'text/javascript' }))); h.onmessage = ({ data: d }) => jobs.get(d.id)?.(d); h.onerror = () => { for (const f of jobs.values()) f({ bad: 1 }); }; return h; })(), stay = () => held < 3000 && !hot() && (asked > 0 || need || (big || !wanted) && performance.now() - rolling < 120);
  const id = ++turn, line = []; let busy = false, held = 0; const next = async () => { if (busy) return; busy = true; while (line.length) { const d = line.shift(); try { if (d.bad) throw 0; if (d.end) { jobs.delete(id); yes(); } else if (d.q) { while (stay()) { held += 40; await new Promise(f => setTimeout(f, 40)); } const now = performance.now(), hurry = hot() || !big && wanted || !opened;   // for later: one piece at a time among all the photographs, so that the graphics card never has a queue of them when the camera sets off again
        if (!hurry && gate > now) { gate += 18; await new Promise(f => setTimeout(f, gate - 18 - now)); while (stay()) { held += 40; await new Promise(f => setTimeout(f, 40)); } } else gate = now + 18; piece(d.q, d.x, d.y); await new Promise(f => setTimeout(f, 6)); } else open(d.W, d.H); } catch (e) { jobs.delete(id); no(e); return; } } busy = false; };
  jobs.set(id, d => { line.push(d); next(); }); hand.postMessage({ id, url: new URL(url, location.href).href });
});
// ---------- panorama viewer: mixes two photographs taken in different directions and hours ----------
// iPhone: Safari paints a plain strip behind the clock with the colour of what is fixed to the top of the screen. An unseen hair there follows the sky or the ceiling
// at the top of the scene (the page itself keeps its colour: changing it would paint the whole of it again); the colours come from src/tones.json (render/tones.py), because reading them back from the picture would hold the camera up
const tint = (() => {
  const world = $('.world'); if (!world || !L.tone || !CSS.supports('-webkit-touch-callout', 'none') || !matchMedia('(pointer:coarse)').matches) return () => {};
  const cap = document.createElement('i'); cap.className = 'cap'; cap.setAttribute('aria-hidden', true); document.body.append(cap); let t = -1e3, was = null, tm = 0;
  const put = c => { if (was && c && was.every((v, i) => Math.abs(v - c[i]) < 3)) return; was = c; cap.style.backgroundColor = c ? `rgb(${c})` : ''; };
  return (c, dark = 0) => { const n = performance.now(); clearTimeout(tm); if (n - t < 90) { tm = setTimeout(() => tint(c, dark), 100); return; } t = n; if (world.getBoundingClientRect().bottom < innerHeight - 40) return put(null); if (!c) return;
    const h = $('header.top')?.classList.contains('off') ? 0 : .55, k = 1 - (1 - h) * (1 - dark); put(c.map((v, i) => Math.round(v * (1 - k) + [16, 13, 26][i] * k))); };
})(), hue = (k, i = 0) => { const h = L.tone?.[k]; if (!h) return null; i = clamp(Math.round(i), 0, h.length / 6 - 1) * 6; return [0, 2, 4].map(j => parseInt(h.slice(i + j, i + j + 2), 16)); }, mixed = (a, b, m) => a && b ? a.map((v, i) => v + (b[i] - v) * m) : a || b;
class Pano {
  constructor(cv, { span, lat, file, low }) {   // low: { lat, file } another picture, of what lies further down
    this.cv = cv; this.low = low; this.floor = new Map(); this.span = span * R; this.lat = lat.map(v => v * R); this.file = file; this.tex = new Map(); this.wait = new Map(); this.onload = () => {};
    const g = this.g = ['webgl2', 'webgl'].reduce((c, n) => c || cv.getContext(n, { alpha: true, premultipliedAlpha: true, antialias: false }), null); if (!g) return;
    const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); return o; }, p = this.p = g.createProgram();
    g.attachShader(p, sh(g.VERTEX_SHADER, 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}'));
    g.attachShader(p, sh(g.FRAGMENT_SHADER, `precision highp float;varying vec2 v;uniform sampler2D A,B,C,D;uniform float ya,yb,m,sp,alpha,lc,ld;uniform vec2 lat,low;uniform vec4 fr;
      vec2 uv(vec2 r,float y){float lo=atan(r.x)+y;return vec2(lo/sp+.5,(lat.y-atan(r.y,length(vec2(r.x,1.))))/(lat.y-lat.x));}
      vec3 at(sampler2D T,sampler2D F,vec2 a,vec2 r,float on){vec3 c=texture2D(T,clamp(a,.001,.999)).rgb;float la=atan(r.y,length(vec2(r.x,1.)));
        return mix(c,texture2D(F,clamp(vec2(a.x,(low.y-la)/(low.y-low.x)),.002,.998)).rgb,on*clamp((lat.x+.04-la)/.035,0.,1.));}
      void main(){vec2 r=vec2(mix(fr.x,fr.y,v.x*.5+.5),mix(fr.z,fr.w,v.y*.5+.5)),a=uv(r,ya),b=uv(r,yb);float k=m;
      if(a.x<0.||a.x>1.)k=1.;else if(b.x<0.||b.x>1.)k=0.;
      gl_FragColor=vec4(mix(at(A,C,a,r,lc),at(B,D,b,r,ld),k),1.)*alpha;}`));
    g.linkProgram(p); g.useProgram(p); const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'a'); g.vertexAttribPointer(g.getAttribLocation(p, 'a'), 2, g.FLOAT, false, 0, 0);
    this.u = {}; for (const n of ['A', 'B', 'C', 'D', 'ya', 'yb', 'm', 'sp', 'alpha', 'lc', 'ld', 'low', 'lat', 'fr']) this.u[n] = g.getUniformLocation(p, n);
    g.uniform1i(this.u.A, 0); g.uniform1i(this.u.B, 1); g.uniform1i(this.u.C, 3); g.uniform1i(this.u.D, 4); g.uniform2f(this.u.low, ...(this.low?.lat || [0, 1]).map(v => v * R)); g.uniform1f(this.u.sp, this.span); g.uniform2f(this.u.lat, ...this.lat);
  }
  size() { const r = Math.min(devicePixelRatio, 2), w = Math.round(this.cv.clientWidth * r), h = Math.round(this.cv.clientHeight * r); if (w && (this.cv.width !== w || this.cv.height !== h)) { this.cv.width = w; this.cv.height = h; } }
  load(k) {   // resolves once the photograph is on the GPU; keeps the five used last
    if (!this.g || k === undefined || this.tex.has(k)) return Promise.resolve(); if (this.wait.has(k)) return this.wait.get(k);
    const p = (async () => {   // decoded away from the page and handed to the GPU in strips, so that the scroll never waits
      const g = this.g, big = String(k).endsWith('@'), put = async url => { let t, W, H; const at = () => { g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, t); };
      await photo(url, (w, h) => { W = w; H = h; t = g.createTexture(); at(); if (g.texStorage2D) g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, W, H); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, W, H, 0, g.RGBA, g.UNSIGNED_BYTE, null); for (const [a, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, v); },
        (q, x, y) => { at(); g.texSubImage2D(g.TEXTURE_2D, 0, x, y, g.RGBA, g.UNSIGNED_BYTE, q); q.close(); }, big, () => (asked > 0 || need) && this.hot === k); return t; };
      const f = this.low && !String(k).endsWith('@') && !this.floor.has(k) && put(this.low.file(k)).then(q => this.floor.set(k, q), () => {}), t = await put(this.file(k)); await f; this.tex.set(k, t); const same = [...this.tex.keys()].filter(q => String(q).endsWith('@') === big); if (same.length > (big ? 2 : 8)) { const old = same.find(q => q !== k && !this.used?.includes(q) && !this.keep?.includes(q.replace('@', ''))); if (old !== undefined) { g.deleteTexture(this.tex.get(old)); this.tex.delete(old); } } this.onload(k); })().catch(() => { (this.gone ||= new Set()).add(k); }).finally(() => this.wait.delete(k)); this.wait.set(k, p); return p;
  }
  // k@ is the 8192 pixel version of photograph k; two fit in memory, so they are asked for once the view has rested a moment
  sharp(k) { return this.tex.has(k + '@') ? k + '@' : k; }
  fine(k) { if (!this.g) return; if (this.big === undefined) { this.size(); this.big = (this.low || this.g.getParameter(this.g.MAX_TEXTURE_SIZE) >= 8192 && this.cv.width > 900) && !navigator.connection?.saveData; } if (!this.big) return; const q = k + '@'; if (this.tex.has(q) || this.wait.has(q) || this.gone?.has(q)) return; if (performance.now() - rolling < 700) { clearTimeout(this.ft); this.ft = setTimeout(() => this.fine(k), 750); return; } return this.load(q); }   // making room for one holds the camera up, so never while it moves
  rest(...ks) { clearTimeout(this.rt); this.rt = setTimeout(async () => { for (const k of ks) await this.fine(k); }, this.low ? 900 : 180); }
  stir() { clearTimeout(this.rt); }
  draw(ka, kb, m, da, db, fr, alpha = 1) {   // da, db: angle of the view against the centre of each photograph
    const g = this.g; if (!g) return false; let a = this.tex.get(ka), b = this.tex.get(kb); if (!a && !b) return false; if (!a) { a = b; ka = kb; da = db; m = 1; } if (!b) { b = a; kb = ka; db = da; m = 0; }
    for (const [k, t] of [[ka, a], [kb, b]]) if (this.tex.has(k)) { this.tex.delete(k); this.tex.set(k, t); } this.used = [ka, kb];
    this.size(); if (alpha < 1) { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); } else g.disable(g.BLEND);   // less than 1: over what is already drawn
    g.viewport(0, 0, this.cv.width, this.cv.height); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, a); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, b);
    for (const [n, k, on] of [[3, ka, this.u.lc], [4, kb, this.u.ld]]) { const f = this.floor.get(typeof k === 'string' ? +k.replace('@', '') : k); g.uniform1f(on, f ? 1 : 0); g.activeTexture(g.TEXTURE0 + n); g.bindTexture(g.TEXTURE_2D, f || a); } g.uniform1f(this.u.ya, da * R); g.uniform1f(this.u.yb, db * R); g.uniform1f(this.u.m, m); g.uniform1f(this.u.alpha, alpha); g.uniform4f(this.u.fr, ...fr); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); return true;
  }
}
// what a 16:9 picture shows when it covers the stage: H = width at distance 1, c = height of its centre
const cover = (A, H, c) => { const V0 = H * 9 / 16, h = A < 16 / 9 ? V0 * A : H, V = A < 16 / 9 ? V0 : H / A; return [-h / 2, h / 2, c - V / 2, c + V / 2]; }, blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), ease = t => t * t * (3 - 2 * t);
const COVER = { square: [1.956, .28], room: [1.69, -.085] };

// ---------- reels: the camera moves with the scroll, forwards and backwards ----------
// The pictures are rendered one by one, with the camera and the distance of every point. Between two of them the page moves each point to where the camera
// would see it from the exact position of the scroll, so that the movement is as fine as the screen allows and not as fine as the number of pictures.
const REELS = window.REELS || {}, GOP = 6, CODEC = { hi: 'avc1.640033', d: 'avc1.640028', m: 'avc1.640033', lo: 'avc1.640028', ml: 'avc1.64001f' }, SIZE = { hi: [3840, 2160], d: [1920, 1080], m: [1620, 2160], lo: [1280, 720], ml: [540, 720] }, SMALL = t => t === 'lo' || t === 'ml';   // ml: lo for upright phones
// How fast this visitor's connection is, in bytes per second, from the reels as they arrive: the best of the last few moments, since other downloads share the line.
const speed = { on: 0, t: 0, n: 0, last: [], note(t) { if (this.n > 2e5) this.last = [...this.last.slice(-5), this.n / Math.max(20, t - this.t) * 1e3]; this.t = t; this.n = 0; },
  open() { if (!this.on++) { this.t = performance.now(); this.n = 0; } }, add(n) { const t = performance.now(); this.n += n; if (t - this.t >= 250) this.note(t); }, shut() { if (!--this.on) this.note(performance.now()); }, get now() { return this.last.length ? Math.max(...this.last) : 0; } };
const PATIENCE = 9;   // seconds a visitor may wait for the 4K pictures of a reel; on a slower line the page takes the 1920x1080 ones
const FIRST = [0, 1, 2, 3, 4, 5, 6, 7];   // the pictures made ready before a reel begins
class Lens {   // the GPU side, one per canvas: keeps the last pictures and distances, and draws a view between two of them
  constructor(cv) {
    this.cv = cv; this.scale = 1; this.setup(); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.g = null; }); cv.addEventListener('webglcontextrestored', () => { this.setup(); dispatchEvent(new Event('resize')); });
  }
  setup() {
    const g = this.g = this.cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!g) return; this.pics = new Map(); this.deep = new Map(); this.free = {};
    const VS = '#version 300 es\nin vec2 a;out vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}', sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(o)); return o; };
    const prog = fs => { const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;precision highp sampler2D;in vec2 v;out vec4 o;' + fs)); g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); const u = {}; for (let i = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = g.getActiveUniform(p, i).name; u[n] = g.getUniformLocation(p, n); } return { p, u }; };
    this.copy = prog('uniform sampler2D A;void main(){o=texture(A,v);}');
    this.one = prog('uniform sampler2D A;uniform vec2 win,cr;uniform float ox;void main(){vec2 t=vec2((v.x-.5)*win.x+.5+ox,.5-(v.y-.5)*win.y);o=vec4(texture(A,vec2((t.x-.5)*cr.x+.5,t.y)).rgb,1.);}');
    this.two = prog(`uniform sampler2D A,B,ZA,ZB;uniform vec2 win,cra,crb;uniform vec3 da,db;uniform mat3 Ra,Rb;uniform vec4 la,lb;uniform vec3 S;uniform float X,ox;const float K=9./16.;
      float near(sampler2D Z,vec2 a,float m){float q=texelFetch(Z,ivec2(clamp(a,0.,.9999)*vec2(textureSize(Z,0))),0).r;return q*q*m;}
      vec3 at(float w,vec3 r,vec3 d,vec4 l){vec3 p=r-d*w;p.z=max(p.z,1e-4);return vec3((p.x/p.z-l.w)/l.x+.5,.5-(p.y/p.z-l.y)/l.x/K,w/p.z);}
      // walks along the line of sight of this pixel, from near to far, until it meets the first surface of the stored picture
      vec4 look(vec2 t,sampler2D I,sampler2D Z,vec3 d,mat3 R,vec4 l,vec2 cr){
        vec3 r=vec3((t.x-.5)*S.x+X,S.y+(.5-t.y)*S.x*K,1.)*R,c=d*R,a=vec3(.5),g;float top=l.z*1.25,hit=top,e=1e6;bool in_=false;vec2 px=vec2(960.,540.);
        float n=clamp(ceil(length((at(top,r,c,l).xy-at(0.,r,c,l).xy)*px)*.8),3.,30.);
        for(float i=1.;i<=n;i++){float w=top*(1.-i/n);vec3 p=at(w,r,c,l);bool on=near(Z,p.xy,l.z)>=p.z;
          if(on&&!in_){float x=hit,y=w;for(int j=0;j<5;j++){float h=(x+y)*.5;vec3 m=at(h,r,c,l);if(near(Z,m.xy,l.z)>=m.z)y=h;else x=h;}
            g=at(y,r,c,l);vec3 f=at(near(Z,g.xy,l.z)*y/max(g.z,1e-12),r,c,l);float o=length((f.xy-g.xy)*2.*px);if(o<e){e=o;a=o<1.5?f:g;}if(e<1.5)break;}   // otherwise it only passed behind something thin: go on
          in_=on;hit=w;}
        // nothing met: the line passed close behind something near and never came out before the background, so it is looked for from the far end
        if(e>=1.5)for(int s=0;s<3;s++){float y=s==0?1e-5:s==1?top*.012:top*.04;for(int j=0;j<5;j++){g=at(y,r,c,l);y=clamp(near(Z,g.xy,l.z)*y/max(g.z,1e-12),1e-5,top);}
          g=at(y,r,c,l);vec3 f=at(near(Z,g.xy,l.z)*y/max(g.z,1e-12),r,c,l);float o=length((f.xy-g.xy)*2.*px);if(o<e){e=o;a=f;}if(e<1.5)break;}
        vec2 q=vec2((a.x-.5)*cr.x+.5,a.y);float ok=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);return vec4(texture(I,clamp(q,0.,1.)).rgb,(exp(-e*.7)+1e-3)*(ok+1e-4));}
      void main(){vec2 t=vec2((v.x-.5)*win.x+.5+ox,.5-(v.y-.5)*win.y);vec4 a=look(t,A,ZA,da,Ra,la,cra),b=look(t,B,ZB,db,Rb,lb,crb);float x=a.a*(1.-S.z),y=b.a*S.z;o=vec4(mix(a.rgb,b.rgb,y/(x+y)),1.);}`);
    const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    this.raw = this.tex(g.LINEAR); this.fb = g.createFramebuffer(); g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
  }
  tex(f) { const g = this.g, t = g.createTexture(); g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, t); for (const [a, v] of [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, v); return t; }
  size() {   // canvas in device pixels; stored pictures are no larger than what the canvas shows of them
    const c = this.cv, r = Math.min(devicePixelRatio, 3) * this.scale, W = Math.min(3840, Math.round(c.clientWidth * r)), H = Math.round(c.clientHeight * W / Math.max(1, c.clientWidth)); if (!W || !H) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; this.fit = Math.min(1, Math.max(W, H * 16 / 9) / 3840); if (this.g) for (const [k, q] of this.pics) if (!SMALL(k.split('.')[1])) { this.g.deleteTexture(q.t); this.pics.delete(k); } this.free = {}; }
  }
  put(key, f, keep) {   // stores a decoded picture; keep(k) says how far a stored one is from being needed
    const g = this.g; if (!g || this.pics.has(key)) return; this.size(); const tier = key.split('.')[1], k = SMALL(tier) ? 1 : Math.min(1, (this.fit || 1) * (tier === 'd' ? 2 : 1)), w = Math.round(SIZE[tier][0] * k), h = Math.round(SIZE[tier][1] * k), max = SMALL(tier) ? 24 : 12, same = [...this.pics.keys()].filter(q => q.split('.')[1] === tier); let q;
    if (same.length >= max) { const far = same.sort((a, b) => keep(b) - keep(a))[0]; if (keep(far) < keep(key)) return; q = this.pics.get(far); this.pics.delete(far); }
    if (!q || q.w !== w || q.h !== h) { if (q) g.deleteTexture(q.t); q = { t: this.tex(g.LINEAR), w, h }; g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, w, h); }
    g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, this.raw); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, f);
    g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, q.t, 0); g.viewport(0, 0, w, h); g.useProgram(this.copy.p); g.uniform1i(this.copy.u.A, 4); g.drawArrays(g.TRIANGLES, 0, 3); g.bindFramebuffer(g.FRAMEBUFFER, null); this.pics.set(key, q);
  }
  far(key, bytes, w, h) { const g = this.g; if (!g || this.deep.has(key)) return; let t; if (this.deep.size >= 24) { const k = this.deep.keys().next().value; t = this.deep.get(k); this.deep.delete(k); g.deleteTexture(t); } t = this.tex(g.NEAREST); g.texImage2D(g.TEXTURE_2D, 0, g.R8, w, h, 0, g.RED, g.UNSIGNED_BYTE, bytes); this.deep.set(key, t); }
  bind(n, t, f) { const g = this.g; g.activeTexture(g.TEXTURE0 + n); g.bindTexture(g.TEXTURE_2D, t); }
  begin(P) { const g = this.g, W = this.cv.width, H = this.cv.height, A = W / H; g.viewport(0, 0, W, H); g.useProgram(P.p); g.uniform2f(P.u.win, Math.min(1, A / (16 / 9)), Math.min(1, 16 / 9 / A)); g.uniform1f(P.u.ox, (this.lean || 0) * (1 - Math.min(1, A / (16 / 9))) / 2); }   // lean: -1 shows the left end of a picture wider than the window, 0 its middle
  crop(key) { return key.includes('.m') ? [3840 / 1620, 1] : [1, 1]; }
  still(key) { const g = this.g, q = g && this.pics.get(key); if (!q) return false; this.begin(this.one); this.bind(0, q.t); g.uniform1i(this.one.u.A, 0); g.uniform2f(this.one.u.cr, ...this.crop(key)); g.drawArrays(g.TRIANGLES, 0, 3); return true; }
  between(ka, kb, za, zb, A, B, s) {   // A, B: camera, scale and sideways shift of each picture; s: where the view stands between them
    const g = this.g, q = g && [this.pics.get(ka), this.pics.get(kb), this.deep.get(za), this.deep.get(zb)]; if (!q || q.some(t => !t)) return false; const P = this.two, u = P.u, axes = c => { const h = c[3] * R, p = c[4] * R, f = [Math.sin(h) * Math.cos(p), Math.cos(h) * Math.cos(p), Math.sin(p)], r = [Math.cos(h), -Math.sin(h), 0]; return [r, [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], f]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const [k, t] of [[za, q[2]], [zb, q[3]]]) { this.deep.delete(k); this.deep.set(k, t); }
    const M = A.map((v, i) => v + (B[i] - v) * s), m = axes(M); this.begin(P); [q[0].t, q[1].t, q[2], q[3]].forEach((t, i) => { this.bind(i, t); g.uniform1i([u.A, u.B, u.ZA, u.ZB][i], i); });
    for (const [C, d, r, l] of [[A, u.da, u.Ra, u.la], [B, u.db, u.Rb, u.lb]]) { const x = axes(C), D = [C[0] - M[0], C[1] - M[1], C[2] - M[2]]; g.uniform3f(d, ...m.map(v => dot(D, v))); g.uniformMatrix3fv(r, false, x.flatMap(v => m.map(w => dot(v, w)))); g.uniform4f(l, C[5], C[6], C[7], C[8] || 0); }
    g.uniform2f(u.cra, ...this.crop(ka)); g.uniform2f(u.crb, ...this.crop(kb)); g.uniform3f(u.S, M[5], M[6], s); g.uniform1f(u.X, M[8] || 0); g.drawArrays(g.TRIANGLES, 0, 3); return true;
  }
}
class Track {   // one quality of one reel: decodes the pictures asked for, in the order asked
  constructor(name, tier, out, has) { this.most = Reel.most[name]; this.s = REELS[name][tier]; this.url = `${L.root}reel/${name}.${tier}.bin?v=${L.w[name]}`; this.tier = tier; this.out = out; this.stored = has; this.at = [0]; for (const n of this.s) this.at.push(this.at.at(-1) + n); this.got = 0; this.fed = -9; this.need = []; this.fly = new Map(); this.seq = 0; this.errs = 0; }
  load() {
    return this.ready ||= again(async () => { this.got = 0; const all = this.at[Math.min(this.most || 1e9, this.s.length)], r = await fetch(this.url, this.most ? { headers: { range: `bytes=0-${all - 1}` } } : {}); if (!r.ok) throw 0; this.buf = new Uint8Array(all); const rd = r.body.getReader(); speed.open(); try { for (;;) { const { done, value } = await rd.read(); if (done) break; speed.add(value.length); const q = value.subarray(0, all - this.got); this.buf.set(q, this.got); this.got += q.length; this.pump(); if (this.got >= all) { rd.cancel().catch(() => {}); break; } } } finally { speed.shut(); } }).catch(() => { this.dead = true; });
  }
  has(i) { return !this.dead && i >= 0 && i < this.s.length && this.got >= this.at[i + 1]; }
  ask(list) { this.need = list; this.pump(); }
  make() {
    const d = this.dec = new VideoDecoder({ error: () => { if (this.dec !== d) return; this.dec = null; this.fly.clear(); this.fed = -9; if (++this.errs > 4) this.dead = true; }, output: f => { const i = this.fly.get(f.timestamp); this.fly.delete(f.timestamp); if (i !== undefined && this.dec === d) this.out(f, i); f.close(); this.pump(); } });
    d.configure({ codec: CODEC[this.tier], codedWidth: SIZE[this.tier][0], codedHeight: SIZE[this.tier][1], optimizeForLatency: true });
  }
  pump() {
    if (this.dead) return; const flying = new Set(this.fly.values()), w = this.need.find(i => this.has(i) && !this.stored(i) && !flying.has(i)); if (w === undefined) { if (this.fly.size) this.settle(); return; }
    if (this.fly.size > 3) return; const key = Math.floor(w / GOP) * GOP, on = this.fed < w && this.fed >= key - 1; if (!on && this.fly.size) { this.settle(); return; }   // changing place: let the pictures on their way arrive first
    if (!this.dec || this.dec.state === 'closed') this.make();
    for (let i = on ? this.fed + 1 : key; i <= w; i++) { const t = ++this.seq * 1000; this.fly.set(t, i); this.dec.decode(new EncodedVideoChunk({ type: i % GOP ? 'delta' : 'key', timestamp: t, data: this.buf.subarray(this.at[i], this.at[i + 1]) })); this.fed = i; }
    this.settle(); if (this.fly.size < 3) this.pump();
  }
  settle() { clearTimeout(this.tm); this.tm = setTimeout(() => { if (this.fly.size && this.dec?.state === 'configured') { this.fed = -9; this.dec.flush().then(() => { this.fly.clear(); this.pump(); }, () => {}); } }, 60); }   // some decoders hold the last pictures back until told that no more are coming
  stop() { clearTimeout(this.tm); if (this.dec && this.dec.state !== 'closed') this.dec.close(); this.dec = null; this.fly.clear(); this.fed = -9; this.need = []; }
}
// a download that breaks off is tried again; without this the walk would stay shut until the page is loaded anew
const again = async f => { for (let n = 0; ; n++) try { return await f(); } catch (e) { if (n > 6) throw e; await new Promise(r => setTimeout(r, Math.min(8000, 400 * 2 ** n))); } };
class Reel {
  static most = {};   // name: how many pictures of it this page needs, when not all
  static tall(cv) { return innerWidth < 821 && cv.clientWidth / Math.max(1, cv.clientHeight) <= .75; }   // the upright pictures are 3:4 at the most; wider windows take the full ones
  constructor(name, cv) {
    const D = REELS[name]; this.name = name; this.cv = cv; this.n = D.n; this.f = D.f || Array.from({ length: D.lo.length }, (_, i) => i); this.shown = -1; this.sharp = false; this.pos = 0; this.off = 0; this.way = 1; this.dir = 1; this.lens = window.VideoDecoder && (cv.lens ||= new Lens(cv));
    if (this.lens?.g) {
      const fine = this.fine = Reel.tall(cv) ? 'm' : 'hi', tr = this.track = tier => new Track(name, tier, (f, i) => { if (Reel.on !== this && !this.early) return; this.lens.put(this.key(tier, i), f, k => this.away(k)); if (Reel.on === this) this.fresh?.(); else this.rehearse(); }, i => this.lens.pics?.has(this.key(tier, i)));
      this.small = fine === 'm' && D.ml ? 'ml' : 'lo'; this.lo = tr(this.small); this.hi = tr(fine); this.zt = fine === 'm' ? 'zs' : 'z'; this.zw = fine === 'm' ? 480 : 960; this.opening = new Set();
    } else { const v = this.v = document.createElement('video'), g = cv.getContext('2d'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.onseeked = () => { if (Reel.on === this && g) { const W = cv.width = Math.min(1920, cv.clientWidth * Math.min(devicePixelRatio, 2)), H = cv.height = W * cv.clientHeight / cv.clientWidth, k = Math.max(W / v.videoWidth, H / v.videoHeight); g.drawImage(v, (W - v.videoWidth * k) / 2, (H - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k); this.shown = this.want; this.drawn = true; } if (this.next !== this.want) this.seek(this.next); }; }
  }
  key(tier, i) { return `${this.name}.${tier}.${i}`; }
  away(k) { const [n, , i] = k.split('.'); if (n !== this.name) return 1e4; const d = (i - this.k) * this.dir; return d < -1 ? 40 - d : Math.abs(d); }   // pictures already passed go first
  load(full) {
    if (this.v) { if (!this.v.src) { this.v.src = `${L.root}reel/${this.name}.mp4?v=${L.w[this.name]}`; this.v.load(); } return; } this.lo.load(); if (full && !navigator.connection?.saveData) this.choose();
    if (REELS[this.name].z) this.zr ||= again(() => Promise.all([fetch(`${L.root}reel/${this.name}.json?v=${L.w[this.name]}`).then(r => r.json()), fetch(`${L.root}reel/${this.name}.${this.zt}.bin?v=${L.w[this.name]}`).then(async r => { if (!r.ok) throw 0; const all = [], rd = r.body.getReader(); speed.open(); try { for (;;) { const { done, value } = await rd.read(); if (done) return new Blob(all).arrayBuffer(); speed.add(value.length); all.push(value); } } finally { speed.shut(); } })])).then(([c, z]) => { const p = this.small === 'ml' && c.pcam; this.cam = p || c.cam; this.m = p ? c.pm : c.m; this.x = p ? c.px : c.x; this.zat = [0]; for (const n of c[this.zt]) this.zat.push(this.zat.at(-1) + n); this.zb = new Uint8Array(z); this.fresh?.(); }).catch(() => {});
  }
  choose() {   // 4K if it can be here in time, otherwise 1920x1080. The small pictures come first and tell how fast the line is
    return this.chosen ||= (async () => { if (this.fine === 'hi' && REELS[this.name].d) {
      let end = false; this.lo.ready.then(() => { end = true; }); while (!end && speed.last.length < 3) await new Promise(r => setTimeout(r, 60));
      if (speed.now && this.hi.at[Math.min(this.hi.most || 1e9, this.hi.s.length)] / speed.now > PATIENCE) { this.fine = 'd'; this.hi = this.track('d'); }
    } this.hi.load(); if (this.early) this.hi.ask(FIRST); this.fresh?.(); })();
  }
  prime() {   // while the visitor is looking at something else: the first pictures are decoded and drawn out of sight, because the first ones are slow, in Safari above all
    if (this.early || Reel.on === this || !this.lens?.g) return; if (Reel.soon && Reel.soon !== this && Reel.soon !== Reel.on) Reel.soon.sleep(); Reel.soon = this; this.early = true; this.k = 0; this.dir = 1; this.load(true); this.lens.size(); this.lo.ask([0, 1, 2]); this.hi.ask(FIRST); const again = () => { if (!this.early || Reel.on === this) return; if (!this.zb) return setTimeout(again, 200); Promise.all([0, 1, 2].map(i => this.open(i))).then(() => this.rehearse()); }; again();
  }
  rehearse() { if (!this.early || this.ran || Reel.on === this || !this.cam) return; for (const t of [this.fine, this.small]) if (this.lens.between(this.key(t, 0), this.key(t, 1), this.key('z', 0), this.key('z', 1), [...this.cam[this.f[0]], this.m[0]], [...this.cam[this.f[1]], this.m[1]], .5)) { this.ran = true; return; } }
  seek(i) { this.next = i; if (this.v.seeking || this.v.readyState < 1) return; this.want = i; this.v.currentTime = (i + .5) / 24; }
  async open(i) {   // unpacks the distances of one picture
    const k = this.key('z', i); if (!this.zb || i < 0 || i >= this.f.length || this.lens.deep?.has(k) || this.opening.has(i)) return; this.opening.add(i);
    try { const w = this.zw, h = w * 9 / 16, d = new Uint8Array(await new Response(new Blob([this.zb.subarray(this.zat[i], this.zat[i + 1])]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); for (let y = 0, o = 0; y < h; y++) { let a = 0; for (let x = 0; x < w; x++, o++) a = d[o] = a + d[o] & 255; } this.lens.far(k, d, w, h); this.fresh?.(); } catch {} this.opening.delete(i);
  }
  // The view comes to rest on a rendered picture. It is chosen while the scroll is still dying away, ahead of the camera if it is near, and the way to it is part of the same movement:
  // goal: where the scroll will leave the camera, 0..1; calm 0..1: how far the scroll has died away; dt in ms. False once it is there
  settle(goal, calm, dt) { const F = this.f, N = goal * (this.n - 1); let k = 0; while (k < F.length - 1 && F[k + 1] <= N) k++; const a = F[k], b = F[Math.min(k + 1, F.length - 1)], q = b > a ? (N - a) / (b - a) : 0, go = this.way > 0 ? q > .2 : q > .8, want = ((q < .002 ? N : go ? b : a) - N) * calm; this.off += (want - this.off) * (1 - Math.exp(-dt / 160)); if (Math.abs(want - this.off) < .004) this.off = want; return this.off !== want; }
  draw(t) {   // t: 0..1 along the reel. True once a picture of this reel is on the canvas
    if (Reel.on !== this) { Reel.on?.sleep(); Reel.on = this; this.early = false; this.shown = -1; this.sharp = false; this.drawn = false; this.off = 0; this.since = performance.now(); } this.load(true); const F = this.f, last = F.length - 1; let n = clamp(t * (this.n - 1) + this.off, 0, this.n - 1), k = 0; if (Math.abs(n - Math.round(n)) < .006) n = Math.round(n); while (k < last && F[k + 1] <= n) k++;
    if (Math.abs(n - this.pos) > .004) this.dir = n > this.pos ? 1 : -1; this.pos = n; this.k = k; const s = k < last ? clamp((n - F[k]) / (F[k + 1] - F[k]), 0, 1) : 0, a = k, b = Math.min(last, k + 1), exact = s < .002;
    if (this.v) { this.seek(s < .5 ? a : b); return this.drawn; } const l = this.lens; if (!l.g) return this.drawn; l.size();
    const next = this.dir > 0 ? [a, b, b + 1, b + 2, b + 3] : [b, a, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(q => a - q).filter(q => q >= (Math.floor(a / GOP) - (a % GOP < 4 ? 1 : 0)) * GOP)]; if (this.dir < 0) next.sort((x, y) => (Math.floor(y / GOP) - Math.floor(x / GOP)) || x - y);   // going back, the group of pictures before is decoded ahead of time
    const ask = next.filter(i => i >= 0 && i <= last); this.hi.ask(ask); if (!this.hi.has(a) || !this.hi.has(b) || this.hi.dead || !(l.pics.has(this.key(this.fine, a)) && l.pics.has(this.key(this.fine, b)))) this.lo.ask(ask); else this.lo.need = []; for (const i of ask) this.open(i);
    const cam = i => { const j = Math.floor(i), q = i - j, A = this.cam[j], B = this.cam[Math.min(j + 1, this.n - 1)]; return A.map((v, x) => v + (B[x] - v) * q); };
    for (const tier of [this.fine, this.small]) {
      const A = this.key(tier, a), B = this.key(tier, b); if (exact && l.still(A)) return this.done(a, tier, 0); if (!this.cam || exact || !l.pics.has(A) || !l.pics.has(B)) continue;
      if (l.between(A, B, this.key('z', a), this.key('z', b), [...cam(F[a]), this.m[a], this.x?.[a] || 0], [...cam(F[b]), this.m[b], this.x?.[b] || 0], s)) return this.done(a + s, tier, 1);
    }
    let best = null, far = 1e9; for (const q of l.pics.keys()) { const [nm, tier, i] = q.split('.'); if (nm !== this.name) continue; const e = Math.abs(i - a - s) + (SMALL(tier) ? .6 : 0); if (e < far) { far = e; best = q; } }   // nothing better yet: the nearest picture there is
    // a stored picture from far away would flash up as another place: what is on the screen stays until a near one is there
    if (best && (this.drawn ? far >= Math.abs(this.shown - a - s) : far - (SMALL(best.split('.')[1]) ? .6 : 0) >= (performance.now() - this.since > 1500 ? 1 : .35))) { this.late = true; return this.drawn; }
    if (best && l.still(best)) { const [, tier, i] = best.split('.'); this.done(+i, tier, 0); this.late = true; } return this.drawn;
  }
  done(i, tier, mid) { this.shown = i; this.sharp = !SMALL(tier); this.mid = mid; this.late = false; return this.drawn = true; }
  get waiting() { return !this.v && (this.late || !this.sharp && !this.hi.dead && this.hi.has(this.k)); }
  sleep() { this.early = this.ran = false; this.lo?.stop(); this.hi?.stop(); }
}
const reels = new Map(), reel = (name, cv) => { if (!REELS[name]) return null; if (!reels.has(name)) reels.set(name, new Reel(name, cv)); return reels.get(name); };
let tall = null; const reshape = cv => { const t = Reel.tall(cv); if (tall !== null && t !== tall) { reels.forEach(r => r.sleep()); reels.clear(); Reel.on = Reel.soon = null; } tall = t; };   // the window went from upright to wide or back: other pictures

// drag sideways with inertia; vertical movement still scrolls the page
function drag(el, move, end) {
  let id = null, x = 0, v = 0, t = 0, far = 0; const links = el.matches('.pan');   // on the facades a drag may start on a window; a tap still opens it
  el.addEventListener('pointerdown', e => { far = 0; if (e.button || e.target.closest(links ? 'button' : 'a,button,input,select,label')) return; id = e.pointerId; x = e.clientX; v = 0; t = e.timeStamp; if (!links) el.setPointerCapture(id); el.classList.add('grab'); });
  if (links) { el.addEventListener('click', e => { if (far > 6) { e.preventDefault(); e.stopPropagation(); } }, true); el.addEventListener('dragstart', e => e.preventDefault()); }
  el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const d = e.clientX - x, dt = Math.max(1, e.timeStamp - t); far += Math.abs(d); if (links && far > 6 && !el.hasPointerCapture(id)) el.setPointerCapture(id); v = v * .6 + d / dt * .4; x = e.clientX; t = e.timeStamp; move(d); });
  const up = e => { if (e.pointerId !== id) return; id = null; el.classList.remove('grab'); end(e.timeStamp - t > 90 ? 0 : v); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
const seen = (el, f) => new IntersectionObserver(([e]) => f(e.isIntersecting), { rootMargin: '200px' }).observe(el);

// ---------- the square: eight photographs, 45 degrees and some hours apart ----------
const HRS = [.4, 7.95, 10, 12, 14.2, 17.2, 19.8, 21.3, 24.4], hourAt = p => { const q = mod(p, 8), i = Math.floor(q); return HRS[i] + (HRS[i + 1] - HRS[i]) * (q - i); };
const KEY = p => { const q = mod(p, 8); return q < 1.1 || q > 6.95 ? 'noche' : q < 3 ? 'levante' : q < 5 ? 'mediodia' : 'poniente'; };
// upright phones see the buildings from further away, so that the words stand under them and not on them
const FAR = { K: 1.2, lo: -1.4, hi: 1, H: 1.98, c: .05 }, phone = cv => innerWidth < 820 && Reel.tall(cv);
function square(stage, start) {
  // phones keep all eight photographs, 3072 wide, so that turning never waits for one; the 4096 one follows where the visitor stops
  const cv = $('.sq', stage), far = phone(cv), P = new Pano(cv, { span: 180, lat: [-25, 50], file: k => `${L.root}img/plaza/${far ? String(k).endsWith('@') ? parseInt(k) : k + '-p' : String(k).replace('@', '-hd')}.webp?v=${L.v}`, low: far && { lat: [-58, -22], file: k => `${L.root}img/plaza/${k}-g.webp?v=${L.v}` } }), rng = $('.arc input', stage), dot = $('.arc .dot', stage), hr = $('.arc output', stage), txt = $$('[data-k]', stage), tabs = $$('[data-go]', stage);
  const S = { p: start, to: start, aim: start, turn: 0, edge: 0, lock: false, touched: false, key: '', on: true, hand: false, v: 0, loose: false, back: false, w: 1 }; let raf = 0, held = false; const view = () => S.p + (S.aim - S.p) * S.turn;
  const frame = () => { const A = cv.clientWidth / cv.clientHeight, C = cover(A, ...COVER.square); if (A >= 1) return C; return blend(P.low && phone(cv) ? [-FAR.K * A, FAR.K * A, FAR.lo, FAR.hi] : [-.825 * A, .825 * A, -.7, .95], C, S.edge); };   // edge: 1 = exactly the first picture of the walk
  const draw = () => {
    const at = view(), q = mod(at, 8), i = Math.floor(q), j = (i + 1) % 8, t = q - i, m = t * t * (3 - 2 * t); P.load(i); P.load(j); S.skin?.();
    if (!S.seen) { const k = t > .5 ? j : i; if (!P.tex.has(k)) return; S.seen = opened = true; cv.style.transition = 'opacity .5s'; setTimeout(() => { cv.style.transition = ''; }, 700); }   // the photograph under the opening picture first: a neighbour that arrives before it shows another hour
    if (P.draw(P.sharp(i), P.sharp(j), m, t * 45, (t - 1) * 45, frame())) cv.style.opacity = 1; if (S.p !== S.to || S.turn && S.turn < 1) P.stir(); else if (S.key !== '' && S.rested !== q) { S.rested = q; t ? P.rest(i, j) : P.rest(i); }
    const h = hourAt(S.hand ? S.to : at), up = (mod(h, 24) - 7.35) / 13.55, f = up >= 0 && up <= 1 ? up * Math.PI : Math.PI + mod(mod(h, 24) - 20.9, 24) / 10.45 * Math.PI, day = f <= Math.PI;
    dot.setAttribute('transform', `translate(${(200 - 168 * Math.cos(f)).toFixed(1)} ${(100 - (day ? 84 : 20) * Math.sin(f)).toFixed(1)})`); dot.classList.toggle('moon', !day); const hm = hhmm(h); if (hm !== S.hm) { S.hm = hm; hr.textContent = hm; rng.setAttribute('aria-valuetext', `${hm}, ${L.names[KEY(at)] || L.nightW}`); } rng.value = S.hand ? mod(S.to, 8) : q;
    const k = S.touched || start !== 2 || !txt.some(e => e.dataset.k === 'intro') ? KEY(S.tab ? S.to : at) : 'intro'; if (k !== S.key) { S.key = k; txt.forEach(e => { const on = e.dataset.k === k; e.classList.toggle('on', on); e.inert = !on; }); const c = k === 'intro' ? 'levante' : k; tabs.forEach(b => b.setAttribute('aria-current', b.dataset.go === c)); stage.dispatchEvent(new CustomEvent('building', { detail: c })); }
  };
  let last = 0, sun = null; const SPRING = 6.5, GLIDE = 5, free = () => { S.hand = S.tab = need = false; S.v = 0; };
  const tick = n => { raf = 0; const dt = n - last > 100 ? 16 : Math.min(80, n - last); last = n;
    if (S.hand || !held) {   // with the sun in the hand the camera follows it with some weight, so no hour is ever skipped. It sets off and stops softly, and never turns towards a photograph that is not here yet: it waits before it and goes on from there
      const d = Math.sign(S.to - S.p), w = S.hand ? SPRING : GLIDE; let goal = S.to; need = false;
      if (d) for (let k = d > 0 ? Math.floor(S.p) + 1 : Math.ceil(S.p) - 1, end = d > 0 ? Math.ceil(S.to) : Math.floor(S.to); d * (end - k) >= 0; k += d) { const q = mod(k, 8); if (P.g && !P.tex.has(q) && !P.gone?.has(q)) { need = true; P.hot = q; P.load(q); goal = d > 0 ? Math.max(S.p, k - 1) : Math.min(S.p, k + 1); break; } }
      for (let k = 0; k < 8; k++) { const e = dt / 8000; S.v = clamp(S.v + (w * w * (goal - S.p) - 2 * w * S.v) * e, -2.6, 2.6); S.p += S.v * e; } if (S.p !== S.to) rolling = n; }
    if (Math.abs(S.to - S.p) < .0008 && Math.abs(S.v) < .02) { S.p = S.to; S.v = 0; S.tab = need = false; if (sun === null) S.hand = false; } draw(); if (S.p !== S.to && S.on) kick(); };
  const kick = () => { raf ||= requestAnimationFrame(tick); }, go = (to, t = true, v = S.v) => { free(); S.v = v; S.touched ||= t; S.to = to; if (calm) S.p = to; kick(); }, next = d => (d > 0 ? Math.floor(S.to / 2 + .05) + 1 : Math.ceil(S.to / 2 - .05) - 1) * 2;
  const perPx = () => { const f = frame(); return (f[1] - f[0]) / cv.clientWidth / R / 45; };
  // the page may already be scrolled a little while the sun and the square are still in sight: then the hand takes over from the view as it is, and the page rolls back to the top by itself
  const take = () => { if (!S.lock) return; if (!S.loose) { S.p = S.to = view(); S.v = 0; S.turn = 0; } S.loose = true; S.w = 0; if (!S.back) { S.back = true; stage.dispatchEvent(new Event('home')); } };
  drag(cv.parentElement.querySelector('.ui.a') || stage, d => { take(); free(); held = true; S.touched = true; S.p -= d * perPx() * 1.25; S.to = S.p; kick(); }, v => { if (!held) return; held = false; go(S.p - v * 260 * perPx(), true, clamp(-v * 1250 * perPx(), -2.6, 2.6)); });
  stage.addEventListener('wheel', e => { if (sun !== null || held) { if (e.cancelable) e.preventDefault(); return; } if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.2 || S.lock) return; e.preventDefault(); S.hand = S.tab = false; S.touched = true; S.to += e.deltaX * perPx() * .9; kick(); }, { passive: false });
  const IDX = { levante: 2, mediodia: 4, poniente: 6, noche: 0 }, near = k => { const b = IDX[k], n = Math.round((S.to - b) / 8) * 8 + b; return n; };
  tabs.forEach(b => b.onclick = () => { take(); go(near(b.dataset.go)); S.tab = true; }); $$('[data-step]', stage).forEach(b => b.onclick = () => { take(); go(next(+b.dataset.step)); });
  rng.addEventListener('input', () => { take(); S.touched = true; const v = +rng.value, n = Math.round((S.to - v) / 8) * 8 + v; go(n); });
  // the sun under the hand: it takes the place on its path nearest to the hand, looking only onwards from where it is, so it never jumps from dusk to night; the keyboard keeps the slider
  const arc = $('.arc svg', stage), pad = rng.closest('label'), TAU = 2 * Math.PI; let f = 0, off = [0, 0];
  const spot = e => { const q = arc.getBoundingClientRect(), k = 400 / q.width; return [(e.clientX - q.left) * k, (e.clientY - q.top) * k]; }, place = a => [200 - 168 * Math.cos(a), 100 - (Math.sin(a) > 0 ? 84 : 20) * Math.sin(a)];
  const angle = () => { const h = mod(hourAt(S.hand ? S.to : view()), 24), up = (h - 7.35) / 13.55; return up >= 0 && up <= 1 ? up * Math.PI : Math.PI + mod(h - 20.9, 24) / 10.45 * Math.PI; };
  const stopOf = a => { a = mod(a, TAU); const h = .4 + mod((a <= Math.PI ? 7.35 + a / Math.PI * 13.55 : 20.9 + (a - Math.PI) / Math.PI * 10.45) - .4, 24); let i = 0; while (i < 7 && HRS[i + 1] <= h) i++; const v = i + (h - HRS[i]) / (HRS[i + 1] - HRS[i]); return Math.round((S.to - v) / 8) * 8 + v; };
  const reach = (x, y) => { const cost = a => { const [u, w] = place(a); return (u - x) ** 2 + .15 * (w - y) ** 2; }; let c = cost(f); for (let st = .05; st > .0005; st /= 2) for (const d of [st, -st]) for (let n = 0, k; n < 70 && (k = cost(f + d)) < c; n++) { c = k; f += d; } S.touched = true; S.hand = true; S.to = stopOf(f); if (calm) S.p = S.to; kick(); };
  const onPath = (e, r = 30) => { const [x, y] = spot(e), k = 400 / arc.getBoundingClientRect().width, [u, w] = place(angle()); if (Math.hypot(x - u, y - w) < 46 * k) return true; for (let a = 0; a < TAU; a += .04) { const [c, d] = place(a); if (Math.hypot(x - c, y - d) < r * k) return true; } return false; };
  pad.addEventListener('touchstart', e => { if (e.touches.length === 1 && e.cancelable && onPath(e.touches[0])) e.preventDefault(); }, { passive: false });
  pad.addEventListener('touchmove', e => { if (sun !== null && e.cancelable) e.preventDefault(); }, { passive: false });
  pad.addEventListener('pointerdown', e => { if (e.button || e.pointerType === 'touch' && !onPath(e)) return; e.preventDefault(); take(); rng.focus({ preventScroll: true, focusVisible: false }); sun = e.pointerId; pad.setPointerCapture(sun); pad.classList.add('grab'); held = false; const [x, y] = spot(e); f = angle(); const [u, w] = place(f);
    if (Math.hypot(x - u, y - w) < 34) { off = [u - x, w - y]; if (!S.hand) S.to = S.p; S.hand = true; } else { off = [0, 0]; const c = Math.acos(clamp((200 - x) / 168, -1, 1)); f = y > 104 ? TAU - c : c; reach(x, y); } });
  pad.addEventListener('pointermove', e => { if (e.pointerId !== sun) return; take(); const [x, y] = spot(e); reach(x + off[0], y + off[1]); });
  const drop = e => { if (e.pointerId !== sun) return; sun = null; held = false; pad.classList.remove('grab'); kick(); }; pad.addEventListener('pointerup', drop); pad.addEventListener('pointercancel', drop); pad.addEventListener('click', e => e.preventDefault());
  P.onload = kick; new ResizeObserver(kick).observe(cv); seen(stage, v => { S.on = v; if (v) kick(); });
  Promise.all([P.load(mod(start, 8)), P.load(mod(start - 1, 8))]).then(async () => { kick(); for (const k of [start + 1, start + 2, start - 2, start + 3, start + 4, start - 3]) await P.load(mod(k, 8)); });
  // the scroll takes the camera from wherever the visitor was looking to the front of building stop n, and gives it back on the way up
  // after the hand has let go of a scrolled page and the visitor scrolls on, the camera turns to the building little by little (S.w), and is there when the walk begins
  const face = (n, k, back) => {
    if (!k || back) { S.loose = false; S.w = 1; } else if (S.loose) { if (S.back || sun !== null || held || k < .01) { S.k = k; S.t = performance.now(); return; } const t = performance.now(); S.w = Math.max(S.w + Math.min(50, t - S.t) / 900, (k - S.k) / Math.max(.001, 1 - S.k)); S.t = t; if (S.w >= 1) { S.w = 1; S.loose = false; } }
    if (k > 0) { free(); S.to = S.p; S.aim = Math.round((S.p - n) / 8) * 8 + n; if (back) S.p = S.to = S.aim; } S.turn = k * S.w; };
  return { S, draw: kick, now: draw, at: view, go, face, P, holding: () => sun !== null || held, still: () => S.p === S.to && !held };
}

// ---------- the living rooms: three buildings, three moments, two seasons ----------
const HOURS = { a: 9.5, b: 14.5, c: 19.5 }, ARRIVE = { levante: 10, mediodia: 14.2, poniente: 19.8 }, DUSK = 20.9;
// between the hour by day and dusk the light passes through one more photograph, at this part of the way; Poniente is already lit by the last sun
const EVENING = { levante: ['levante_summer_19.5', .55], mediodia: ['mediodia_summer_19.5', .6] };
// on the home page each moment of the day has its building: the one with sun in the living room at that hour
const SUNNY = { a: { b: 'levante', m: null, d: 'spring' }, b: { b: 'mediodia', m: 'b', d: 'winter' }, c: { b: 'poniente', m: null, d: 'spring' } }, MOMENT = { levante: 'a', mediodia: 'b', poniente: 'c' };
function rooms(box, first, fixed) {
  const cv = $('.rm', box.closest('.stage')), P = new Pano(cv, { span: 180, lat: [-45, 35], file: k => `${L.root}img/room/${k.replace('@', '-hd')}.webp?v=${L.v}` }), S = { ...(fixed ? { b: first, m: null, d: 'spring' } : SUNNY[MOMENT[first]]), edge: 0, end: '', own: 0, mine: false, room: 0, yaw: 0, to: 0, mix: 1, lay: [], now: null }; let raf = 0, t0 = 0, was = 0, vis = false;
  // edge: how much of the arrival (or of dusk) is in the view. Once the visitor drags or picks a light, the room is theirs: own takes the arrival away little by little.
  // room: 0 where the camera has just come in, 1 a little further on, so that going back always ends in the very picture of the way in
  const edge = () => S.end === 'dusk' ? S.edge : S.edge * (1 - ease(S.own) * S.room), mine = () => { if (S.mine) return; S.mine = true; box.dispatchEvent(new Event('mine')); kick(); };
  const hour = () => S.m ? HOURS[S.m] : ARRIVE[S.b], arr = () => `${S.b}_spring_${ARRIVE[S.b]}`, dusk = () => `${S.b}_spring_${DUSK}`, key = () => !S.m ? `${S.b}_spring_${ARRIVE[S.b]}` : `${S.b}_${S.d}_${HOURS[S.m]}`, lit = b => Sun.patches(b, living(b), S.d, hour()).length > 0;
  const tail = k => { const b = k.split('_')[0]; return `${b}_spring_${S.end === 'dusk' ? DUSK : ARRIVE[b]}`; };   // what the camera arrives at or leaves from
  const way = (k, w, eve = true) => { const e = edge() * w, q = S.end === 'dusk' && EVENING[k.split('_')[0]]; if (!e || !S.end) return [k, k, 0]; const t = tail(k); if (!q || !eve || !P.tex.has(q[0])) return P.tex.has(t) ? [k, t, e] : [k, k, 0]; return e < q[1] ? [k, q[0], e / q[1]] : [q[0], P.tex.has(t) ? t : q[0], (e - q[1]) / (1 - q[1])]; };   // the two photographs to show now and how far between them
  const frame = () => { const A = cv.clientWidth / cv.clientHeight, C = cover(A, ...COVER.room); if (A >= 1) return C; return blend([-.71 * A, .71 * A, -.98, .44], C, edge()); }, lim = () => 89 - Math.atan(frame()[1]) / R;
  const draw = n => {
    raf = 0; const dt = Math.min(80, n - was); was = n; S.yaw += (S.to - S.yaw) * (1 - Math.exp(-dt / 140)); if (S.own !== (S.mine ? 1 : 0)) { S.own = S.mine ? calm ? 1 : Math.min(1, S.own + dt / 700) : 0; rolling = n; } const y = S.yaw * (1 - edge()); if (Math.abs(S.to - S.yaw) < .02) S.yaw = S.to;
    // every choice is a layer that comes in over the one before, wherever the scroll is; each has its own way in and way out
    // q.w: how much of the light the camera arrives with counts. If that photograph comes later than the layer, it comes in little by little
    // q.eve: whether the way to dusk passes through the evening photograph. Decided only at the ends of that way, where it changes nothing on the screen, so that one that arrives half way never makes the light jump
    for (const q of S.lay) if (q.eve === undefined || S.edge < .02 || S.edge > .98) q.eve = P.tex.has(EVENING[q.k.split('_')[0]]?.[0]); for (const q of S.lay) q.w = !P.tex.has(tail(q.k)) ? 0 : !S.seen || S.edge < .02 ? 1 : Math.min(1, q.w + dt / 900); for (const q of S.lay) q.o = calm ? 1 : Math.max(q.o, Math.min(1, (n - q.t) / 850), S.end === 'dusk' ? (S.edge - .85) / .15 : 0); const full = S.lay.findLastIndex(q => q.o === 1); if (full > 0) S.lay.splice(0, full); S.mix = S.lay.every(q => q.o === 1) ? 1 : 0;
    P.keep = [...others(), ...S.lay.flatMap(q => [q.k, tail(q.k), EVENING[q.k.split('_')[0]]?.[0]])]; S.lay.forEach((q, i) => { const [ka, kb, m] = way(q.k, q.w, q.eve); if (P.draw(P.sharp(ka), P.sharp(kb), m, y, y, frame(), i ? ease(q.o) : 1)) S.drawn = true; });
    if (S.mix < 1) rolling = n; if (S.mix === 1 && S.now && S.now !== key()) show();
    const idle = S.own === (S.mine ? 1 : 0) && S.mix === 1 && S.to === S.yaw && S.lay.every(q => q.w === 1 || !P.tex.has(tail(q.k))), mark = `${S.now}${edge()}`; if (!idle) { P.stir(); S.rested = ''; } else if (S.now && S.rested !== mark) { S.rested = mark; { const [ka, kb, m] = way(S.now, 1, S.lay.at(-1)?.eve); if (!fixed || S.mix === 1) P.rest(m > .5 ? kb : ka); } } if (vis && !idle) kick();
  };
  const kick = () => { raf ||= requestAnimationFrame(draw); };
  // what the three buttons show: here before anybody presses one, so that the light changes under the finger
  const others = () => ['a', 'b', 'c'].map(m => fixed ? `${S.b}_${S.d !== 'spring' ? S.d : S.b === 'mediodia' ? 'winter' : 'summer'}_${HOURS[m]}` : (({ b, m: h, d }) => h ? `${b}_${d}_${HOURS[h]}` : `${b}_spring_${ARRIVE[b]}`)(SUNNY[m]));
  const show = async () => { const k = key(), late = S.now && k !== S.now && !P.tex.has(k); if (late) { asked++; P.hot = k; } if (S.end) P.load(tail(k)); await P.load(k).finally(() => { if (late) asked--; }); if (k !== key() || k === S.now || S.lay.length > 2) return kick(); S.now = k; S.lay.push({ k, o: S.lay.length ? 0 : 1, w: P.tex.has(tail(k)) ? 1 : 0, t: performance.now() }); kick(); };   // with three on their way the last one waits
  const say = () => {
    const h = hhmm(hour()), on = BS.filter(lit), off = BS.filter(b => !lit(b)), nm = a => join(a.map(b => L.names[b])), alt = Sun.pos(S.d, hour()).alt, s = L.season2[S.d], T = L.game, hs = Sun.hours(S.b, living(S.b), S.d);
    if (!fixed) { const k = MOMENT[S.b]; const own = $('a[data-flats]', box); own.href = JSON.parse(own.dataset.flats)[S.b]; $('.ans', box).textContent = fill(T['sun' + k.toUpperCase()], { b: L.names[S.b], s: S.d === 'winter' ? T.monthW : T.monthS, f: hhmm(hs.from), t: hhmm(hs.to) }); $$('[data-m]', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.m === k)); return; }
    let a; if (fixed) a = alt < 0 ? T.dark : lit(S.b) ? T.hereYes : T.hereNo; else a = alt < 0 ? T.dark : !on.length ? T.none : off.length ? T.some : T.all; const o = { h, s, on: nm(on), off: nm(off), b: L.names[S.b], n: num(hs.n), f: hhmm(hs.from), t: hhmm(hs.to) };
    $('.ans', box).textContent = fill(on.length === 1 && !fixed && alt > 0 ? T.one : a, o); $('.ans2', box).textContent = fill(hs.n ? T.day : T.day0, o);
    $$('[data-m]', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.m === S.m));
  };
  const set = o => { Object.assign(S, o); if (o.d && o.d !== 'spring' && !S.m) S.m = { levante: 'a', mediodia: 'b', poniente: 'c' }[S.b]; if (S.m && S.d === 'spring') S.d = S.b === 'mediodia' ? 'winter' : 'summer'; say(); if (vis) { show().then(async () => { const b = S.b, go = async k => { if (k && S.b === b) await P.load(k); }; for (const k of others()) await go(k); await go(dusk()); if (!fixed) await go(EVENING[b]?.[0]); await go(arr()); }); } };
  $$('[data-m]', box).forEach(b => b.onclick = () => { mine(); set(fixed ? { m: b.dataset.m } : SUNNY[b.dataset.m]); });
  drag(box, d => { mine(); const f = frame(); S.to = clamp(S.to - d * (f[1] - f[0]) / cv.clientWidth / R, -lim(), lim()); S.yaw = S.to; kick(); }, v => { S.to = clamp(S.to - v * 14, -lim(), lim()); kick(); });
  P.onload = kick; new ResizeObserver(kick).observe(cv); say(); return { S, set, show, P, now: () => draw(performance.now()), ready: () => !!S.now && (!S.edge || P.tex.has(tail(S.now))), start() { if (!vis) { vis = true; set({}); P.load(arr()); } }, arr, dusk, stop() { vis = false; }, draw: kick, lit };
}

// ---------- one walk: the scroll moves the camera from the square into a flat, back out over the lit buildings, up to the night and down at dawn ----------
const world = $('.world');
if (world) {
  const stage = $('.stage', world), full = !!$('.ui.c', stage), cv = $('.fl', stage), uiA = $('.ui.a', stage), uiB = $('.ui.b', stage), uiC = $('.ui.c', stage), uiE = $('.ui.e', stage), start = { levante: 2, mediodia: 4, poniente: 6 }[L.b || 'levante'];
  // the page of one building has no square and no day in the room: that walk, with the building that has the best sun at each hour, is the home page
  const A = full ? square(stage, start) : { S: {}, still: () => true, holding: () => false, face() {} }, room = full ? rooms(uiB, 'levante', false) : { S: {} }, sq = $('.sq', stage), rm = $('.rm', stage), IDX = { levante: 2, mediodia: 4, poniente: 6 };
  // lengths in screens: into the flat, stay, back out, stay among the lit windows, up into the night; the texts then pass before the sky until dawn
  const T = { in: full ? 3.7 : 0, home: full ? 2.7 : 0, dusk: 1.9, out: full ? 3.7 : 2.9, lit: 1.6, up: .8 }, TURN = 1, P1 = T.in, P2 = P1 + T.home, P3 = P2 + T.out, P4 = P3 + T.lit, P5 = P4 + T.up, DAWN = 3.4, REST = .5,
    // the page of one building: it starts in its living room at nightfall, then out to the front of the terrace, a stay there, on into the square until the building stands at an angle, the choice of a flat, the end
    V = P3 + 1.1, NEAR = V + 2, FIN = NEAR + 2.3, STOP = 80 / 149, PICK = NEAR + .5, uiD = $('.ui.d', stage), uiG = $('.ui.g', stage), uiP = $('.ui.p', stage); if (!full) Reel.most[`${L.b}_out`] = 84; let open = 0, openTo = 0; let b = L.b || 'levante', pos = -1, raf = 0, pan = 0, panTo = 0;
  const has = k => !!REELS[`${k}_in`], vh = () => stage.offsetHeight, at = () => (scrollY - world.offsetTop) / vh(), end = () => world.offsetHeight / vh() - 1, go = (p, soft = true) => scrollTo({ top: world.offsetTop + p * vh(), behavior: soft && !calm ? 'smooth' : 'instant' });
  stage.addEventListener('building', e => { if (full && e.detail === 'noche') { const f = () => { if (!A.still()) return later(f); if (at() > .05 || cut) return; night(); reel(`${b}_up`, cv)?.load(true); reel('lift', cv)?.prime(); }; Reel.soon?.sleep(); later(f, 300); } });   // the short way to the lit windows starts here
  stage.addEventListener('building', e => { if (full && e.detail !== 'noche' && (at() < .05 || A.S.loose) && has(e.detail)) { b = e.detail; if (at() < .05) Reel.soon?.sleep(); ahead(); } });
  stage.addEventListener('home', () => { const y0 = at(), t0 = performance.now(); if (calm) { A.S.back = false; return go(0, false); } const step = n => { if (!A.S.back) return; const t = clamp((n - t0) / 450, 0, 1); go(y0 * (1 - ease(t)), false); if (t < 1) requestAnimationFrame(step); else A.S.back = false; }; requestAnimationFrame(step); });
  for (const e of ['wheel', 'touchmove', 'keydown']) addEventListener(e, () => { if (!A.holding()) A.S.back = false; }, { passive: true });
  const first = () => `${b}_${full ? 'in' : 'out'}`; let keen = false, soon = 0; const later = (f, ms = 200) => { clearTimeout(soon); soon = setTimeout(f, ms); }, ahead = () => { const f = () => { if (at() > .05) return; if (!A.still()) return later(f); const r = reel(first(), cv); if (!keen) return r?.load(); r?.prime(); if (!full) return; if (room.S.b !== b) room.set(SUNNY[MOMENT[b]]); room.P.load(room.arr()).then(() => { if (at() < .05) room.P.fine(room.arr()); }); }; later(f, 500); };   // nothing of it while the square turns; the visitor is here and still: get the way in ready
  // A scene that comes on does so over the one before, which goes a moment later: Safari shows a canvas or a picture that has just been uncovered some instants late, and what lies further down would flash up
  let on = 'sq', onAt = 0, wait = 0, shed = 0, top0 = 0; const ph = $('.ph', stage), E = full ? { sq, rm, fl: cv } : { fl: cv };
  const bare = () => { for (const k in E) if (k !== on && !(k === 'fl' && on === 'lit')) E[k].style.opacity = 0; ph.style.visibility = on === 'sq' ? '' : 'hidden'; };
  const layer = k => { if (k === on) { wait = 0; return; } const soft = (k !== 'sq') && (wait && performance.now() - wait > 150 || on === 'fl' && Reel.on?.late), was = on; stage.dataset.soft = soft ? k : ''; on = k; onAt = performance.now(); wait = 0;
    for (const q in E) E[q].style.zIndex = q === k ? 1 : 0; if (E[k]) E[k].style.opacity = 1; else E.fl.style.opacity = 1; if (box) { if (k === 'lit') { box.style.opacity = 1; box.style.zIndex = ''; } else if (k === 'sq') box.style.opacity = 0; else box.style.zIndex = -1; box.classList.toggle('all', k !== 'lit'); box.inert = k !== 'lit'; } clearTimeout(shed); shed = setTimeout(bare, soft ? 700 : 200); };
  // the camera sets off and stops softly, and in between the picture moves at one speed: "p" in reels.js, from render/pace.py
  const even = (name, x) => { return raw(name, glide(clamp(x, 0, 1))); }, raw = (name, x) => { const K = REELS[name]?.p; if (!K) return x; const n = K.length - 1, i = Math.min(n - 1, Math.floor(x * n)), u = x * n - i, m = j => j <= 0 ? K[1] - K[0] : j >= n ? K[n] - K[n - 1] : (K[j + 1] - K[j - 1]) / 2; return K[i] * (1 + 2 * u) * (1 - u) ** 2 + K[i + 1] * u * u * (3 - 2 * u) + m(i) * u * (1 - u) ** 2 + m(i + 1) * u * u * (u - 1); };
  // the first part of a reel, up to t = STOP, at the same even pace
  const part = (name, x) => { if (x >= 1) return STOP; let lo = 0, hi = 1; if (!part.u) { for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (raw(name, m) < STOP) lo = m; else hi = m; } part.u = lo; } return Math.min(STOP, raw(name, glide(clamp(x, 0, 1)) * part.u)); };
  const film = (name, f) => {   // f: the part of the reel that belongs to a place of the walk
    const r = reel(name, cv); if (!r) return false; r.fresh = kick; r.way = dirn; const t = clamp(f(pos), 0, 1), busy = Reel.on === r && !r.v && r.drawn && performance.now() - onAt > 180 && r.settle(cut ? t : clamp(f(goal), 0, 1), cut || calm ? 0 : quiet, step), ok = r.draw(t); if (ok) { layer('fl'); tint(shade(name, r.pos / 4), top0); } else wait ||= performance.now(); return !ok || r.waiting || busy || quiet < 1 || performance.now() - onAt < 220; };   // the view settles only once the canvas is surely on the screen (Safari shows it some instants late).   // true: ask again; until the first picture arrives the last one of the scene before stays, and it is the same view
  const glide = x => (x < .15 ? x * x / .3 : x > .85 ? .85 - (1 - x) ** 2 / .3 : x - .075) / .85;   // an even pace with a soft start and end: nightfall never hurries
  const sky = p => { const D = end() - REST - DAWN; return p < D ? NIGHT * (p - P5) / Math.max(.01, D - P5) : NIGHT + (1 - NIGHT) * (p - D) / DAWN; }, NIGHT = 40 / 179;   // render/walk.py: 40 pictures of night, then dawn
  const ui = (el, o) => { if (!el) return; el.style.opacity = o; el.style.visibility = o > .01 ? '' : 'hidden'; el.inert = o < (el === uiA ? .12 : .6); };
  let hold = 1;   // how much of the sideways look counts: none where the scene joins the ones before and after, all of it in between. The hand and the scroll never pull against each other
  const box = $('.pan', stage), size = () => { if (!box) return; const W = stage.clientWidth, H = stage.clientHeight; if (!full) { const m = far(), A = m ? .75 : 16 / 9, w = Math.max(W, H * A), h = w / A; Object.assign(box.style, { width: w + 'px', height: h + 'px', left: (W - w) / (m ? 2 : 4) + 'px', top: (H - h) / 2 + 'px' }); $('svg', box).setAttribute('viewBox', m ? '0 0 1620 2160' : '0 0 3840 2160'); for (const i of $$('image', box)) { i.setAttribute('width', m ? 1620 : 3840); i.setAttribute('height', 2160); } $$('a[data-u]', box).forEach(a => { for (const q of [$('polygon', a), $(`#q${a.dataset.u} polygon`, box)]) q.setAttribute('points', m ? a.dataset.m : a.dataset.d); }); return; } const z = far() ? FAR.H / 1.32 : 1, w = z > 1 ? H * 16 / 9 / z : Math.max(W, H * 16 / 9), h = w * 9 / 16, up = z > 1 ? (FAR.c + FAR.H * 9 / 32 - .145 - 1.32 * 9 / 32) / (1.32 * 9 / 16) : 0; box.style.width = w + 'px'; box.style.height = h + 'px'; box.style.top = (z > 1 ? up * h : (H - h) / 2) + 'px';
    for (const i of $$('img', box)) { i.style.width = i.style.height = z * 100 + '%'; i.style.left = (1 - z) * 50 + '%'; i.style.top = -up * 100 + '%'; } for (const i of $$('image', box)) for (const [k, v] of [['width', 3840 * z], ['height', 2160 * z], ['x', 1920 * (1 - z)], ['y', -2160 * up]]) i.setAttribute(k, v); box.style.left = (W - w) / 2 + 'px'; };
  // on phones the pictures of the lit buildings reach beyond the frame that the windows are measured in
  // the lit windows are laid out behind everything else while the visitor stands still in the room, or while the camera rests before the terrace on the page of a building: doing it on arrival would hold the camera up for a tenth of a second
  const under = () => { if (box && (quiet === 1 && on === 'rm' || !full && on === 'fl' && pos > P3 && pos < V) && box.ready === box.dataset.b && box.style.opacity !== '1') { box.style.zIndex = -1; box.style.opacity = 1; } };
  const far = () => phone(cv) && !!window.VideoDecoder && !!REELS[`${b}_${full ? 'out' : 'near'}`]?.ml;
  const room16 = () => Math.max(0, (box.offsetWidth - stage.clientWidth) / 2), slide = () => { pan = clamp(pan, -room16(), room16()); panTo = clamp(panTo, -room16(), room16()); box.style.transform = `translateX(${(pan * hold).toFixed(1)}px)`; };
  const night = () => { const f = far() ? '-m' : '', mine = b + f; if (box && box.dataset.b !== mine) { box.dataset.b = mine; size(); const dir = full ? 'end' : 'near'; $$('image', box).forEach(i => i.setAttribute('href', `${L.root}img/${dir}/${b}-1${f}.webp?v=${L.v}`)); [0, 1].forEach(n => { $$('img', box)[n].src = `${L.root}img/${dir}/${b}-${n}${f}.webp?v=${L.v}`; }); box.ready = ''; Promise.all($$('img', box).map(q => q.decode())).then(() => { if (box.dataset.b === mine) { box.ready = mine; kick(); } }, () => { box.ready = mine; }); } };
  const skin = () => { const q = mod(A.at(), 8), i = Math.floor(q), e = A.S.edge, c = k => mixed(hue(k, 0), hue(k, 1), e); tint(mixed(c(i), c((i + 1) % 8), ease(q - i)), 0); }, shade = (name, i) => hue(far() && L.tone?.[name + '_m'] ? name + '_m' : name, i);
  A.S.skin = () => { if (on === 'sq') skin(); };
  const VEIL = .2, SHADE = .42, scene = p => {   // VEIL: the even shade under the words on the page of a building, as in style.css
    // the words bring a soft shade with them, so they come and go over half a screen: faster reads as a change of light
    const f = (x, w) => ease(clamp(x / w, 0, 1)); ui(uiA, f(.36 - p, .36)); ui(uiB, f(p - P1 + .4, .5) * (full ? f(P2 - T.dusk + .5 - p, .6) : f(P2 - T.dusk + .05 - p, .4))); if (full) { ui(uiC, f(p - P3 + .42, .55) * f(P4 - .02 - p, .45)); ui(uiE, f(p - end() + REST, .45)); } else { ui(uiD, f(1.15 - p, .45)); ui(uiG, f(p - P3 + .35, .4) * f(V - .05 - p, .35)); ui(uiP, f(p - NEAR + .3, .35) * f(FIN + .3 - p, .3)); ui(uiE, f(p - FIN - .35, .4)); }
    top0 = full ? uiC.style.visibility !== 'hidden' ? .6 * uiC.style.opacity : 0 : VEIL * Math.max(uiD.style.opacity, 2 * uiG.style.opacity);
    A.S.lock = p > .02; A.S.edge = ease(clamp(p / TURN, 0, 1)); A.face(IDX[b], A.S.edge, p > TURN && KEY(A.S.p) !== b); stage.classList.toggle('inside', p > .3);
    if (p < P1) {
      if (p > .02) { reel(`${b}_in`, cv)?.load(true); if (p > .6) { if (room.S.b !== b) room.set(full ? SUNNY[MOMENT[b]] : { b, m: null, d: 'spring' }); room.S.end = 'arrive'; room.S.edge = 1; room.S.own = room.S.room = 0; room.S.mine = false; room.S.to = room.S.yaw = 0; room.start(); if (p > 1.4) room.P.fine(room.arr()); if (p > 2) reel(`${b}_out`, cv)?.load(); } }
      if (p <= TURN) { if (on !== 'sq') A.now(); layer('sq'); A.draw(); return A.S.loose && A.S.w > 0; } else return film(`${b}_in`, x => even(`${b}_in`, (x - TURN) / (P1 - TURN)));
    } else if (p < P2) {
      const x = p - P1, y = P2 - p; room.S.room = ease(clamp(x / .5, 0, 1)); room.start(); if (full && room.S.b !== b) b = room.S.b;
      const eve = y < T.dusk; room.S.end = eve ? 'dusk' : 'arrive'; const e = 1 - (eve ? glide(y / T.dusk) : ease(clamp(x / .7, 0, 1))); room.S.edge = e; room.S.seen = on === 'rm'; wanted = !room.ready();
      // the light of that hour is not here yet: from outside, the scene before stays; inside, it comes little by little once it is here
      if (wanted && on !== 'rm') { room.show(); wait ||= performance.now(); return true; } if (on !== 'rm') room.now(); if (y < 1 || x > .5) room.P.fine(room.dusk()); room.draw(); if (room.S.drawn) { layer('rm'); const k = `${b}_spring_`, e = room.S.edge, h = hue(room.S.now); tint(mixed(h, hue(k + (eve ? DUSK : ARRIVE[b])), e), top0); } { const o = reel(`${b}_out`, cv); o?.load(true); if (x > .3) o?.prime(); night(); under(); } return !room.S.drawn || wanted;
    } else if (!full) {
      const nr = `${b}_near`; if (p > .15) night(); if (cv.lens) cv.lens.lean = far() ? 0 : -.5 * ease(clamp((p - V) / (NEAR - V), 0, 1)); if (p < V) { if (p > P2 + .3) { reel(nr, cv)?.load(true); if (p > P3 + .02) reel(nr, cv)?.prime(); } under(); return film(`${b}_out`, x => part(`${b}_out`, (x - P2) / T.out)); }
      if (p < NEAR) return film(nr, x => even(nr, (x - V) / (NEAR - V)));
      const i = $$('img', box), ready = box.ready === box.dataset.b && i.every(q => q.complete && q.naturalWidth); if (!ready && on === 'sq') { wait ||= performance.now(); return true; } if (ready) layer('lit'); else if (film(nr, () => 1)) return true;
      // the picture gets a little darker, the lights of the neighbours go out and only the free flats of this building keep theirs. A flat is open: the other lights go out and the whole picture gets darker, evenly; both let go before the camera moves again
      open = calm ? openTo : open + clamp(openTo - open, -step / 600, step / 600); const o = ease(open) * f(p - NEAR, .3), come = f(p - NEAR, .3), last = +uiE.style.opacity, d = Math.max(SHADE * come, .64 * o, .64 * last); i[1].style.opacity = 1 - come; $('svg', box).style.opacity = come * (1 - last); $('.dim', box).style.opacity = d; tint(shade(nr, 99), d); return open !== openTo;
    } else if (p < P3) {
      night(); if (p < P3 - .15) pan = panTo = 0; const wait =
      film(`${b}_out`, x => even(`${b}_out`, (x - P2) / T.out)); if (p > P2 + 2) reel(`${b}_up`, cv)?.load(true); if (!box.dataset.went && p > P3 - .15) { box.dataset.went = 1; box.dispatchEvent(new Event('arrive')); } return wait;
    } else if (p < P4) { night(); const i = $$('img', box); hold = ease(clamp((p - P3) / .2, 0, 1)) * ease(clamp((P4 - p) / .35, 0, 1)); if (P4 - p < .3) box.dispatchEvent(new Event('leave')); if (box.ready === box.dataset.b && i.every(q => q.complete && q.naturalWidth)) layer('lit'); else if (film(`${b}_out`, () => 1)) return true; tint(shade(`${b}_out`, 99), top0); slide(); reel(`${b}_up`, cv)?.prime(); if (quiet === 1) { if (room.S.b !== b) room.set(SUNNY[MOMENT[b]]); room.start(); } if (Math.abs(pan - panTo) > .3) { pan += (panTo - pan) * .16; return true; } pan = panTo; }
    else if (p < P5) { reel('sky', cv)?.load(true); return film(`${b}_up`, x => (x - P4) / T.up); }
    else return film('sky', x => sky(clamp(x, P5, end())));
  };
  const tick = n => {
    raf = 0; if (cut) return jump(n); const s = clamp(at(), 0, end()), dt = Math.min(60, n - was); was = n; const old = pos;
    if (pos < 0 || calm || Math.abs(s - pos) >= 7) { pos = s; vel = 0; }
    else {   // the camera has some weight: it sets off and stops softly behind the finger, never overtakes it, and a flick does not throw it: it goes at its own pace and hurries only when left far behind. For pictures that are late it slows down for a moment
      const late = wait || on === 'fl' && Reel.on?.late, far = Math.abs(s - pos); lag = late ? lag + dt : Math.max(0, lag - dt / 4); brake += ((late && lag < 600 ? .15 : 1) - brake) * (1 - Math.exp(-dt / 60)); const most = ((pos < TURN ? 1.4 : 2) + 3 * Math.max(0, far - 3)) * brake;
      for (let k = 0, e = dt / 6000; k < 6; k++) { vel = clamp(vel + (W * W * (s - pos) - 2 * W * vel) * e, -most, most); pos += vel * e; }
      if (Math.abs(s - pos) < .00012 && Math.abs(vel) < .003) { pos = s; vel = 0; }
    }
    const p = pos, v = Math.abs(s - goal) / Math.max(8, dt) * 1e3; if (Math.abs(p - old) > 1e-5) dirn = p > old ? 1 : -1; if (Math.abs(s - goal) > 1e-5) hush = 0; else hush += dt; pushed += (v - pushed) * (1 - Math.exp(-dt / 90)); quiet = hush > 400 ? 1 : ease(clamp(1.15 - pushed / .5, 0, 1)); goal = s; step = dt; let q = p;
    if (Math.abs(vel) > .04) rolling = n; pace(dt, p !== old); if (calm) for (const [x, y] of full ? [[0, P1], [P2, P3], [P4, P5]] : [[0, P3], [V, NEAR]]) if (p > x && p < y) q = p < (x + y) / 2 ? x : y;   // no camera travel for those who ask for less motion
    if (calm) { goal = q; const keep = pos; pos = q; const more = scene(q); pos = keep; if (more) kick(); return; }
    const more = scene(q); if (p !== s || more) kick();
  }; let was = 0, vel = 0, goal = 0, dirn = 1, hush = 0, pushed = 0, quiet = 1, brake = 1, step = 16, slow = [], lag = 0; const W = 17;
  // a graphics card that cannot keep up draws fewer pixels; if that does not help, the browser itself is holding back and the picture stays sharp
  const pace = (dt, moving) => { const l = cv.lens; if (!l?.g || !moving || !Reel.on || dt >= 60 || slow === null) return; slow.push(dt); if (slow.length < 50) return; const m = slow.reduce((x, y) => x + y) / slow.length; slow = []; if (l.was && m > l.was * .85) { l.scale = 1; slow = null; } else if (m > 24 && l.scale > .5) { l.scale *= .75; l.was = m; } else l.was = 0; };
  const kick = () => { raf ||= requestAnimationFrame(tick); };
  // the short way, only from the button under the square at night: the camera looks up into the sky and comes down in front of the lit windows. The page is moved there while the sky is in view
  let cut = null; const still = e => { if (cut && e.cancelable) e.preventDefault(); };
  const short = () => { if (cut) return; run++; night(); box.dispatchEvent(new Event('leave')); pan = panTo = 0; cut = { was: performance.now(), a: 0, u: 0, late: 0, k0: clamp(at() / TURN, 0, 1) }; reel('lift', cv).load(true); reel(`${b}_up`, cv).load(true); for (const e of ['wheel', 'touchmove']) addEventListener(e, still, { passive: false }); kick(); };
  const UP = .4, jump = n => {
    const c = cut, dt = Math.min(40, Math.max(0, n - c.was)); c.was = n; step = dt; kick();
    if (c.a < 1) { c.a = Math.min(1, c.a + dt / 800); const k = Math.max(c.k0, ease(c.a)); A.S.lock = true; A.S.edge = k; A.face(0, k); layer('sq'); A.draw(); ui(uiA, 1 - ease(clamp(c.a / .7, 0, 1))); stage.classList.add('inside'); return; }
    const w = c.u, first = w < UP, name = first ? 'lift' : `${b}_up`; film(name, () => first ? (w / UP) ** 1.5 : (1 - (w - UP) / (1 - UP)) ** 2); if (!c.there && on === 'fl') { c.there = true; go(P3 + T.lit * .4, false); pos = goal = at(); vel = 0; }
    // the clock waits for the pictures, and not for ever
    const ok = Reel.on?.name === name && Reel.on.drawn && !Reel.on.late; if (ok || (c.late += dt) > 6000) c.u = Math.min(1, c.u + dt / 4200);   // through the empty sky quickly, down to the windows slowly
    ui(uiC, ease(clamp((c.u - .78) / .22, 0, 1)));
    if (c.u >= 1) { cut = null; for (const e of ['wheel', 'touchmove']) removeEventListener(e, still); go(P3 + T.lit * .4, false); pos = goal = at(); vel = 0; }
  };
  stage.addEventListener('flat', e => { openTo = e.detail ? 1 : 0; stage.classList.toggle('flat', !!e.detail); kick(); });
  // the visitor uses the room while the camera has only just come in: the page goes on a little, to where the room is all theirs
  if (full) uiB.addEventListener('mine', () => { const x = at() - P1; if (x < .5 && x > -.6) go(P1 + .5); });
  addEventListener('scroll', kick, { passive: true }); reshape(cv); addEventListener('resize', () => { size(); slideSafe(); reshape(cv); if (Reel.on) Reel.on.shown = -1; kick(); }); const slideSafe = () => box && slide(); size(); kick();
  if (!full) tint(shade(`${b}_out`, 0), VEIL); const warm = () => reel(first(), cv)?.load(); document.readyState === 'complete' ? setTimeout(warm, 600) : addEventListener('load', () => setTimeout(warm, 600)); for (const e of ['pointermove', 'touchstart', 'scroll']) addEventListener(e, () => { reel(first(), cv)?.load(true); if (!keen) { keen = true; ahead(); } }, { once: true, passive: true });
  $$('[data-enter]', stage).forEach(q => q.onclick = e => { e.preventDefault(); travel(P1 + .45, 5200); });
  // a click plays the walk at walking pace; any touch of the wheel or finger takes over
  function travel(to, ms) { if (calm) return go(to, false); const y0 = at(), t0 = performance.now(), my = ++run; const step = n => { if (my !== run) return; const t = Math.min(1, (n - t0) / ms); scrollTo({ top: world.offsetTop + (y0 + (to - y0) * ease(t)) * vh(), behavior: 'instant' }); if (t < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); } let run = 0; for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, () => run++, { passive: true });
  if (!full) $$('a[href="#planos"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); travel(PICK, 6500); }));
  if (full) {
    $$('a[href$="#disponibilidad"]').forEach(a => a.addEventListener('click', e => { if (a.pathname !== location.pathname) return; e.preventDefault(); if (uiA.contains(a) && !calm && REELS.lift) return short(); travel(P3 + T.lit * .4, at() > P2 - .5 ? 2600 : 8000); }));
    drag(box, d => { panTo = pan = clamp(pan + d / Math.max(.3, hold), -room16(), room16()); kick(); }, v => { panTo = clamp(pan + v * 220, -room16(), room16()); kick(); }); world.addEventListener('look', e => { const k = { levante: 1, mediodia: 0, poniente: -1 }[e.detail]; panTo = clamp(k * box.offsetWidth * .305, -room16(), room16()); kick(); });
  }
  if (full) uiB.addEventListener('click', e => { const t = e.target.closest('[data-m]'), t0 = performance.now(); if (!t || at() >= P1 && pos >= P1) return; e.stopPropagation(); go(P1 + .3); const w = () => { if (at() >= P1 && pos >= P1) t.click(); else if (performance.now() - t0 < 2500) requestAnimationFrame(w); }; w(); }, true);
  world.style.setProperty('--p5', P5); world.style.setProperty('--p3', P3); world.walk = { P1, P2, P3, P4, P5, V, NEAR, FIN, PICK, go, get reel() { return Reel.on; }, get pos() { return pos; }, end };
}

// ---------- lit windows: every light is a flat for sale ----------
const want = $('#want');
if (want) {
  const wins = $$('.pan a[data-u]'), head = $('#lit'), card = $('#card'), pbox = $('.pan'); let day = 0;
  const fits = (a, b, n) => a.dataset.s === 'o' && (!b || a.dataset.b === b) && (!n || (n === '3' ? +a.dataset.n > 2 : a.dataset.n === n));
  // the words of the sentence: a list opens over the word itself, with the chosen line on top of it
  const words = $$('.word', want).map(w => {
    const k = w.dataset.w, inp = $('input', w), btn = $('button', w), ul = $('ul', w), li = $$('li', ul), name = ul.getAttribute('aria-label'); let at = 0;
    const shut = back => { if (ul.hidden) return; ul.hidden = true; w.classList.remove('open'); want.classList.remove('busy'); btn.setAttribute('aria-expanded', false); if (back) btn.focus({ preventScroll: true }); }, focus = i => { at = mod(i, li.length); li[at].focus({ preventScroll: true }); };
    const open = () => { words.forEach(q => q.shut()); ul.hidden = false; w.classList.add('open'); want.classList.add('busy'); btn.setAttribute('aria-expanded', true); at = Math.max(0, li.findIndex(q => q.dataset.v === inp.value)); ul.style.translate = '0 0'; const r = btn.getBoundingClientRect(), u = ul.getBoundingClientRect(), s = li[at].getBoundingClientRect(), T = $('b', li[at]).getBoundingClientRect(), B = $('b', btn).getBoundingClientRect(); ul.style.translate = `${Math.round(clamp(B.left - T.left, 12 - u.left, innerWidth - 12 - u.right))}px ${Math.round(Math.max(B.top + B.height / 2 - T.top - T.height / 2, 70 - u.top))}px`; ul.style.setProperty('--o', `${s.top - u.top + s.height / 2}px`); focus(at); };
    const pick = v => { shut(true); if (inp.value === v) return; inp.value = v; want.dispatchEvent(new Event('change')); };
    btn.onclick = () => ul.hidden ? open() : shut(true); btn.onkeydown = e => { if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); open(); } };
    li.forEach((q, i) => { q.onclick = () => pick(q.dataset.v); q.onpointermove = e => { if (e.pointerType === 'mouse' && at !== i) focus(i); }; });
    ul.onkeydown = e => { const d = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: li.length - 1 }[e.key]; if (d !== undefined) { e.preventDefault(); focus(d); } else if (/^(Enter| )$/.test(e.key)) { e.preventDefault(); pick(li[at].dataset.v); } else if (e.key === 'Escape') { e.stopPropagation(); shut(true); } else if (e.key === 'Tab') shut(); };
    addEventListener('pointerdown', e => { if (!w.contains(e.target)) shut(); }); addEventListener('scroll', () => shut(), { passive: true });
    return { shut, sync(b, n) { li.forEach(q => { const v = q.dataset.v, on = v === inp.value, c = wins.filter(a => k === 'b' ? fits(a, v, n) : fits(a, b, v)).length; q.setAttribute('aria-selected', on); q.classList.toggle('no', !c); $('small', q).textContent = !c ? L.cnt0 : c === 1 ? L.cnt1 : fill(L.cnt, { n: c }); if (on) { $('b', btn).textContent = $('b', q).textContent; btn.setAttribute('aria-label', `${name}: ${$('b', q).textContent}`); } }); } };
  });
  const apply = () => { const b = want.elements.b.value, n = want.elements.n.value; let k = 0; wins.forEach((a, i) => { const ok = fits(a, b, n); a.classList.toggle('lit', ok); a.style.setProperty('--w', `${(i * 37 % 23) * 22}ms`); a.tabIndex = ok ? 0 : -1; a.setAttribute('aria-hidden', !ok); k += ok; }); pbox.classList.toggle('some', !!(b || n)); words.forEach(w => w.sync(b, n)); head.textContent = k ? fill(k === 1 ? L.litOne : L.litN, { n: k }) : L.litNone; if (card.dataset.u && !wins.find(a => a.dataset.u === card.dataset.u)?.classList.contains('lit')) close(); if (b) world.dispatchEvent(new CustomEvent('look', { detail: b })); };
  const close = () => { card.hidden = true; card.dataset.u = ''; wins.forEach(a => a.classList.remove('on')); cancelAnimationFrame(day); };
  const open = a => {
    const { b, u } = a.dataset, U = Sun.units(b).find(q => q.id === u), p = Sun.plan(U.type, b, U.m), d = b === 'mediodia' ? 'winter' : 'spring', Y = p.depth, svg = $('svg', card), hs = Sun.hours(b, p.rooms.find(r => /living|loft/.test(r.t)), d); wins.forEach(q => q.classList.toggle('on', q === a)); card.dataset.u = u; card.classList.toggle('l', b === 'poniente'); card.hidden = false;
    $('h3', card).textContent = `${L.names[b]} ${u}`; $('.fx', card).textContent = `${p.beds} ${p.beds > 1 ? L.bedn : L.bed1}, ${p.area} m², ${p.terrace} ${L.terr}`; $('.sn', card).textContent = fill(L.cardSun, { d: L.season[d], f: hhmm(hs.from), t: hhmm(hs.to) }); $('a', card).href = a.getAttribute('href');
    try { sessionStorage.setItem('flat', JSON.stringify({ b, u })); } catch {}
    svg.setAttribute('viewBox', `-.2 -.2 ${p.w + .4} ${Y + .4}`); svg.innerHTML = `<g transform="translate(0 ${Y}) scale(1 -1)">${p.rooms.map((r, i) => `<clipPath id="k${i}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}"/></clipPath><rect class="rm" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}"/>`).join('')}<g class="ry"></g>${p.rooms.map(r => `<rect class="w" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}"/>`).join('')}${p.rooms.flatMap(r => r.win.map(([x, z]) => `<path class="g" d="M${x} ${r.y ? Y : 0}H${z}"/>`)).join('')}</g>`;
    const ry = $('.ry', svg), out = $('output', card), t0 = performance.now(), T = p.rooms.map(r => Sun.hours(b, r, d)).filter(q => q.n), H0 = Math.min(...T.map(q => q.from)) - .1, H1 = Math.max(...T.map(q => q.to)) + .25; cancelAnimationFrame(day);   // the day begins as the sun starts to come in
    const run = n => { const h = calm ? (hs.from + hs.to) / 2 : H0 + ((n - t0) / 7000 % 1) * (H1 - H0); out.textContent = hhmm(h); ry.innerHTML = p.rooms.map((r, i) => Sun.patches(b, r, d, h).map(q => `<g clip-path="url(#k${i})" opacity="${Sun.glow(b, r, d, h).toFixed(3)}"><polygon class="sun" points="${q.map(z => z.map(v => v.toFixed(2)).join()).join(' ')}"/></g>`).join('')).join(''); if (!calm && !card.hidden) day = requestAnimationFrame(run); }; run(performance.now());
  };
  wins.forEach(a => a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); if (a.classList.contains('lit')) { open(a); if (innerWidth < 821) $('#card .btn').focus({ preventScroll: true }); } })); $('.x', card).onclick = () => { const a = wins.find(q => q.classList.contains('on')); close(); a?.focus(); }; addEventListener('keydown', e => { if (e.key === 'Escape' && !card.hidden) close(); });
  want.addEventListener('change', apply); want.addEventListener('submit', e => e.preventDefault());
  // arriving and leaving: every light on, exactly as in the pictures before and after
  pbox.addEventListener('arrive', () => want.elements.b.value && world.dispatchEvent(new CustomEvent('look', { detail: want.elements.b.value }))); pbox.addEventListener('leave', () => { if (!card.hidden) close(); if (want.elements.b.value || want.elements.n.value) { want.elements.b.value = want.elements.n.value = ''; apply(); } }); apply();
}
// header: gone while reading down, back when scrolling up
let y0 = scrollY; const top = $('header.top'); addEventListener('scroll', () => { const d = scrollY - y0; if (Math.abs(d) < 6) return; top.classList.toggle('off', d > 0 && scrollY > 120 && !top.contains(document.activeElement)); y0 = scrollY; }, { passive: true });
}
