// Surfaces are composed here at start-up: photographed plaster, brick, stone and asphalt, with windows and trim painted on top.
// Each layer carries colour, relief, gloss and a paint mask.
import * as THREE from 'three';
import { L, G, rng } from './layers.js';

export const U = { night: { value: 0 }, time: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) }, wet: { value: 0 }, grime: { value: 1 }, relief: { value: 1 } };

const PHOTOS = ['asphalt', 'slab', 'paver', 'grass', 'sand', 'dirt', 'cobble', 'ballast', 'stucco', 'plaster', 'brick', 'tiles', 'wood', 'corrugated', 'shutter', 'concrete'];
async function loadPhotos() { const one = n => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(Error(n)); i.src = `assets/surfaces/${n}.webp`; }); return Object.fromEntries(await Promise.all(PHOTOS.map(async n => [n, await Promise.all([one(n), one(n + '_n')])]))); }

function painter(S, photos) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c.getContext('2d', { willReadFrequently: true }); };
  const C = mk(), D = mk(), H = mk(), M = mk();   // colour, data (r paint mask, g roughness, b photo relief on), height, photo relief
  C.imageSmoothingQuality = M.imageSmoothingQuality = 'high';
  let r = rng(1);
  const P = {
    S, C, D, H, M, r: () => r(), seed: n => { r = rng(n); },
    // o: c colour, t takes the building's paint, h height, g roughness
    path(f, o) {
      if (o.c) { C.fillStyle = o.c; C.beginPath(); f(C); C.fill(); }
      if (o.t !== undefined || o.g !== undefined) { D.fillStyle = `rgb(${(o.t || 0) * 255 | 0},${(o.g ?? .9) * 255 | 0},0)`; D.beginPath(); f(D); D.fill(); }
      if (o.h !== undefined) { const v = o.h * 255 | 0; H.fillStyle = `rgb(${v},${v},${v})`; H.beginPath(); f(H); H.fill(); }
    },
    // fill the layer with a photographed surface, repeated rep times
    photo(name, rep, t, h = .5, flat = 0, soft = 1) {
      const [a, b] = photos[name], q = S / rep; for (let i = 0; i < rep; i++) for (let j = 0; j < rep; j++) { C.drawImage(a, i * q, j * q, q, q); M.drawImage(b, i * q, j * q, q, q); }
      if (flat) {   // take out the large stains, because they give the repeats away, and calm the contrast
        const s = document.createElement('canvas'), n = 5; s.width = s.height = n * 3; const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) x.drawImage(C.canvas, 0, 0, S, S, i * n, j * n, n, n);
        const l = document.createElement('canvas'); l.width = l.height = S; const y = l.getContext('2d', { willReadFrequently: true }); y.imageSmoothingQuality = 'high'; y.drawImage(s, n, n, n, n, 0, 0, S, S); const B = y.getImageData(0, 0, S, S).data, I = C.getImageData(0, 0, S, S), A = I.data, m = [0, 0, 0];
        for (let i = 0; i < A.length; i += 4) for (let k = 0; k < 3; k++) m[k] += A[i + k]; for (let k = 0; k < 3; k++) m[k] /= A.length / 4; for (let i = 0; i < A.length; i += 4) for (let k = 0; k < 3; k++) A[i + k] = m[k] + (A[i + k] - m[k] - (B[i + k] - m[k]) * flat) * soft; C.putImageData(I, 0, 0);
      }
      const m = M.getImageData(0, 0, S, S), d = new ImageData(S, S), e = d.data, f = m.data; for (let i = 0; i < e.length; i += 4) { e[i] = t * 255; e[i + 1] = f[i + 2]; e[i + 2] = 255; e[i + 3] = 255; } D.putImageData(d, 0, 0); const v = h * 255 | 0; H.fillStyle = `rgb(${v},${v},${v})`; H.fillRect(0, 0, S, S);
    },
    rect(x, y, w, h, o) { P.path(c => c.rect(x * S, y * S, w * S, h * S), o); },
    poly(pts, o) { P.path(c => pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0] * S, p[1] * S)), o); },
    circ(x, y, q, o) { P.path(c => c.arc(x * S, y * S, q * S, 0, 7), o); },
    arch(x, y, w, h, o) { P.path(c => { const R = w / 2; c.moveTo(x * S, (y + h) * S); c.lineTo(x * S, (y + R) * S); c.arc((x + R) * S, (y + R) * S, R * S, Math.PI, 0); c.lineTo((x + w) * S, (y + h) * S); }, o); },
    noise(n, a, sz, col = [0, 0, 0], onH = 0) {
      for (let i = 0; i < n; i++) { const x = r() * S, y = r() * S, q = sz * S * (.3 + r()), al = a * r(); for (const dx of [0, S, -S]) for (const dy of [0, S, -S]) { if (x + dx < -q || x + dx > S + q || y + dy < -q || y + dy > S + q) continue; C.fillStyle = `rgba(${col},${al})`; C.beginPath(); C.ellipse(x + dx, y + dy, q, q * (.4 + r() * .6), 0, 0, 7); C.fill(); if (onH) { const v = r() * 255 | 0; H.fillStyle = `rgba(${v},${v},${v},${onH})`; H.beginPath(); H.arc(x + dx, y + dy, q, 0, 7); H.fill(); } } }
    },
    streaks(n, a, col = '40,36,30') { for (let i = 0; i < n; i++) { const x = r() * S, y = r() * S * .6, w = (2 + r() * 10) * S / 512, h = S * (.1 + r() * .5), g = C.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, `rgba(${col},${a * r()})`); g.addColorStop(1, `rgba(${col},0)`); C.fillStyle = g; C.fillRect(x, y, w, h); } },
    grain(a) { const d = C.getImageData(0, 0, S, S), q = d.data; for (let i = 0; i < q.length; i += 4) { const v = (r() - .5) * a; q[i] += v; q[i + 1] += v; q[i + 2] += v; } C.putImageData(d, 0, 0); },
    base(c, t, g, h = .5) { P.rect(0, 0, 1, 1, { c, t, g, h }); },
    shade(x, y, w, h, a, v = true) { const g = v ? C.createLinearGradient(0, y * S, 0, (y + h) * S) : C.createLinearGradient(x * S, 0, (x + w) * S, 0); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); C.fillStyle = g; C.fillRect(x * S, y * S, w * S, h * S); },
  };
  return P;
}

// a casement window set deep into the wall
function win(P, x, y, w, h, { frame = '#f4f2ea', mull = 1, tr = .3, f = .018, glass = '#28323a', depth = .12, arch = 0 } = {}) {
  const A = arch ? 'arch' : 'rect';
  P[A](x - .012, y - .012, w + .024, h + .012, { c: '#8d877b', t: .2, g: .9, h: depth });
  P.shade(x - .012, y - .012, w + .024, .06, .55);
  P[A](x, y, w, h, { c: frame, t: 0, g: .55, h: depth + .07 });
  P[A](x + f, y + f, w - 2 * f, h - 2 * f, { c: glass, t: 0, g: .05, h: depth });
  P.shade(x + f, y + f, w - 2 * f, h * .3, .45);
  const F = { c: frame, t: 0, g: .55, h: depth + .06 };
  for (let i = 1; i <= mull; i++) P.rect(x + w * i / (mull + 1) - f * .5, y + f, f, h - 2 * f, F);
  if (tr) P.rect(x + f, y + h * tr, w - 2 * f, f, F);
}

const PAINT = {
  stucco(P) { P.photo('stucco', 1, 1, .5, .95, .55); P.streaks(8, .05); },
  alt(P, k) {
    PAINT.stucco(P);
    const x = .28, w = .44, y = .2, h = .6, tr = { t: 1, g: .85, h: .78, c: '#fbf8f1' };
    P.rect(x - .06, y - .03, w + .12, h + .05, { ...tr, h: .66 });
    if (k === 0) { P.rect(x - .1, y - .075, w + .2, .045, tr); P.poly([[x - .11, y - .075], [x + w / 2, y - .165], [x + w + .11, y - .075]], tr); P.poly([[x - .03, y - .085], [x + w / 2, y - .135], [x + w + .03, y - .085]], { ...tr, h: .58, c: '#e6e1d6' }); }
    if (k === 1) { P.rect(x - .1, y - .095, w + .2, .035, { ...tr, h: .9 }); P.rect(x - .06, y - .06, w + .12, .03, { ...tr, h: .7 }); P.rect(x + w / 2 - .035, y - .07, .07, .07, { ...tr, h: .95 }); }
    if (k === 2) P.path(c => { const S = P.S; c.ellipse((x + w / 2) * S, y * S, (w / 2 + .08) * S, .1 * S, 0, Math.PI, 0); }, tr);
    P.rect(x - .09, y + h, w + .18, .035, { ...tr, h: .92 }); P.shade(x - .09, y + h + .035, w + .18, .05, .35);
    P.rect(x - .02, y + h + .06, w + .04, .09, { ...tr, h: .6, c: '#ece7dc' });
    win(P, x, y, w, h, { mull: 1, tr: .27, arch: 0 });
  },
  altPediment(P) { PAINT.alt(P, 0); }, altLintel(P) { PAINT.alt(P, 1); }, altArch(P) { PAINT.alt(P, 2); },
  altDoor(P) { PAINT.stucco(P); win(P, .25, .12, .5, .86, { mull: 1, tr: .22 }); },
  rust(P) { PAINT.stucco(P); for (let i = 0; i < 9; i++) { P.rect(0, i / 9, 1, .014, { c: '#a8a294', t: 1, g: .95, h: .28 }); const o = i & 1 ? .25 : 0; for (const X of [o, o + .5]) P.rect(X, i / 9, .01, 1 / 9, { c: '#aea89a', t: 1, g: .95, h: .28 }); } P.rect(0, .9, 1, .1, { c: '#b9b4a8', t: .3, g: .9, h: .72 }); P.streaks(20, .1); },
  altGround(P) { PAINT.rust(P); P.rect(.24, .14, .52, .64, { c: '#f8f4ea', t: 1, g: .85, h: .7 }); win(P, .28, .18, .44, .56, { mull: 1, tr: .28 }); P.rect(.21, .765, .58, .035, { c: '#fbf8f1', t: 1, g: .85, h: .9 }); },
  altEntry(P) {
    PAINT.rust(P); P.arch(.12, .06, .76, .94, { c: '#f6f2e8', t: 1, g: .85, h: .78 }); P.arch(.19, .12, .62, .88, { c: '#2c1d14', t: 0, g: .5, h: .1 });
    P.arch(.23, .15, .54, .3, { c: '#28323a', t: 0, g: .06, h: .12 }); for (const x of [.23, .505]) { P.rect(x, .42, .265, .56, { c: '#6b3f24', t: 0, g: .45, h: .3 }); P.rect(x + .03, .45, .205, .25, { c: '#28323a', t: 0, g: .06, h: .22 }); P.rect(x + .03, .75, .205, .18, { c: '#5a331c', t: 0, g: .45, h: .2 }); } P.rect(.47, .66, .02, .1, { c: '#c9a75a', t: 0, g: .3, h: .5 });
  },
  mod60(P) { PAINT.stucco(P); win(P, .12, .24, .76, .5, { mull: 2, tr: 0, f: .02 }); P.rect(.1, .74, .8, .025, { c: '#d6d4cc', t: 0, g: .5, h: .85 }); P.rect(0, .985, 1, .015, { c: '#bdb8aa', t: 1, g: .9, h: .4 }); },
  shopGlass(P) {
    P.base('#3a3b3d', 0, .4, .5); P.rect(0, 0, 1, .26, { c: '#4a4b4e', t: 0, g: .5, h: .7 }); P.rect(.02, .29, .96, .62, { c: '#2a3034', t: 0, g: .04, h: .2 });
    for (let i = 0; i < 9; i++) { const x = .06 + P.r() * .8, h = .1 + P.r() * .22; P.C.fillStyle = `hsl(${P.r() * 360},45%,${30 + P.r() * 30}%)`; P.C.globalAlpha = .55; P.C.fillRect(x * P.S, (.9 - h) * P.S, (.04 + P.r() * .08) * P.S, h * P.S); P.C.globalAlpha = 1; }
    P.shade(.02, .29, .96, .2, .5); P.rect(0, .91, 1, .09, { c: '#77746c', t: 0, g: .8, h: .6 }); for (const x of [0, .97]) P.rect(x, .26, .03, .74, { c: '#55565a', t: 0, g: .35, h: .75 });
  },
  curtain(P) { P.base('#9fb0b8', .35, .3, .5); P.rect(.03, .05, .94, .62, { c: '#2b3b46', t: 0, g: .04, h: .3 }); P.rect(.03, .7, .94, .27, { c: '#c8cdcf', t: .8, g: .3, h: .45 }); P.rect(.49, .05, .02, .62, { c: '#c2c8ca', t: 0, g: .3, h: .6 }); },
  brick(P) { P.photo('brick', 3, 0); P.streaks(10, .1); },
  brickGothic(P) { PAINT.brick(P); P.arch(.2, .1, .6, .78, { c: '#8e3a27', t: 0, g: .8, h: .95 }); P.arch(.255, .16, .49, .7, { c: '#efe7d8', t: 0, g: .8, h: .35 }); win(P, .28, .19, .44, .66, { arch: 1, mull: 1, tr: .42, frame: '#ece6d8' }); P.rect(.18, .87, .64, .04, { c: '#c9bba4', t: 0, g: .8, h: 1 }); P.rect(0, .965, 1, .035, { c: '#7f3524', t: 0, g: .8, h: .95 }); },
  tiles(P) { P.photo('tiles', 1, 1); },
  bitumen(P) { P.photo('concrete', 1, 1); P.noise(160, .05, .12, [40, 40, 40]); P.rect(0, .49, 1, .006, { c: '#8a8a88', t: 1, g: .9, h: .3 }); P.streaks(12, .12); },
  plaster(P) { P.photo('plaster', 1, 1, .5, .95, .45); P.streaks(18, .14, '46,42,38'); P.noise(16, .05, .05, [60, 58, 54]); },
  inWindow(P, k = 0) {
    PAINT.plaster(P); const x = .24, y = .28, w = .52, h = .42;
    P.rect(x - .05, y - .05, w + .1, h + .1, { c: '#fffdf6', t: k === 2 ? .3 : 1, g: .8, h: .62 }); win(P, x, y, w, h, { mull: 2, tr: 0, frame: k ? '#5b3a22' : ['#7a4a2a', '#e8e6df'][0], depth: .1, glass: '#1f2a30' });
    if (k === 1) for (let i = 0; i < 3; i++) for (const q of [0]) { const X = x + .01 + i * w / 3; if (i === 1) continue; P.rect(X, y + .01, w / 3 - .02, h - .02, { c: '#3f7a63', t: 0, g: .6, h: .42 }); for (let s = 0; s < 9; s++) P.rect(X + .015, y + .03 + s * h / 10, w / 3 - .05, .012, { c: '#2c5a48', t: 0, g: .6, h: .3 }); }
    if (k !== 1) { for (let i = 1; i < 10; i++) P.rect(x + w * i / 10 - .003, y, .006, h, { c: '#e9e6dc', t: 0, g: .4, h: .4 }); for (const e of [.25, .5, .75]) P.rect(x, y + h * e, w, .008, { c: '#e9e6dc', t: 0, g: .4, h: .42 }); }
    P.rect(x - .06, y + h + .02, w + .12, .025, { c: '#eee8da', t: 1, g: .85, h: .85 }); P.streaks(20, .22, '46,42,38');
  },
  inShutter(P) { PAINT.inWindow(P, 1); },
  inBalcony(P) { PAINT.plaster(P); win(P, .08, .3, .32, .4, { mull: 1, tr: 0, frame: '#6a4326', glass: '#1f2a30' }); P.rect(.52, .16, .36, .84, { c: '#fffdf6', t: 1, g: .8, h: .62 }); P.rect(.56, .2, .28, .8, { c: '#6d4024', t: 0, g: .5, h: .2 }); for (const x of [.575, .71]) for (const y of [.24, .62]) P.rect(x, y, .115, .32, { c: '#57311a', t: 0, g: .5, h: .1 }); P.streaks(18, .2); },
  inGround(P) { PAINT.plaster(P); win(P, .07, .34, .34, .34, { mull: 1, tr: 0, frame: '#6a4326', glass: '#1c2429' }); for (let i = 1; i < 7; i++) P.rect(.07 + .34 * i / 7, .34, .006, .34, { c: '#d9d5c8', t: 0, g: .4, h: .4 }); P.rect(.53, .2, .38, .8, { c: '#fffdf6', t: 1, g: .8, h: .64 }); P.rect(.56, .23, .32, .77, { c: '#2a211b', t: 0, g: .7, h: .1 }); for (let i = 0; i < 9; i++) P.rect(.565 + i * .035, .23, .01, .77, { c: '#3d6f8f', t: 0, g: .4, h: .4 }); for (const y of [.35, .6, .85]) P.rect(.56, y, .32, .015, { c: '#3d6f8f', t: 0, g: .4, h: .45 }); P.rect(0, .84, .53, .16, { c: '#a99a86', t: .4, g: .85, h: .6 }); P.streaks(18, .2); },
  inShop(P) {
    P.base('#d8d0c0', .7, .9, .7); P.rect(.03, .28, .94, .72, { c: '#1d1712', t: 0, g: .8, h: .05 });
    for (let s = 0; s < 5; s++) { const y = .34 + s * .115; P.rect(.05, y + .085, .9, .012, { c: '#7d6a4f', t: 0, g: .7, h: .3 }); let x = .06; while (x < .92) { const w = .022 + P.r() * .05, h = .04 + P.r() * .045; P.rect(x, y + .085 - h, Math.min(w, .94 - x), h, { c: `hsl(${P.r() * 360},${50 + P.r() * 35}%,${38 + P.r() * 26}%)`, t: 0, g: .5, h: .25 }); x += w + .006; } }
    P.shade(.03, .28, .94, .34, .75); P.rect(0, .9, 1, .1, { c: '#8f8674', t: 0, g: .85, h: .75 }); P.C.fillStyle = 'rgba(255,235,180,.5)'; P.C.fillRect(.3 * P.S, .3 * P.S, .4 * P.S, .012 * P.S);
  },
  inRoll(P) { P.base('#d8d0c0', .7, .9, .7); P.photo('shutter', 1, .8, .4); P.rect(0, 0, 1, .28, { c: '#d8d0c0', t: .7, g: .9, h: .7 }); for (const x of [0, .96]) P.rect(x, .28, .04, .72, { c: '#d8d0c0', t: .7, g: .9, h: .7 }); P.streaks(30, .2, '90,60,30'); },
  inStrip(P) { P.base('#efeae0', 1, .7, .7); P.rect(0, .24, 1, .5, { c: '#26343c', t: 0, g: .05, h: .25 }); P.shade(0, .24, 1, .12, .5); for (const x of [0, .33, .66]) P.rect(x, .24, .014, .5, { c: '#d3d6d6', t: 0, g: .4, h: .5 }); P.rect(0, .74, 1, .03, { c: '#fff', t: 1, g: .8, h: .95 }); P.streaks(18, .16); },
  inTerrace(P) { P.photo('concrete', 1, 1); P.noise(90, .07, .13, [60, 55, 48]); for (let i = 0; i < 4; i++) { P.rect(i / 4, 0, .006, 1, { c: '#8b8376', t: 1, g: .95, h: .3 }); P.rect(0, i / 4, 1, .006, { c: '#8b8376', t: 1, g: .95, h: .3 }); } P.noise(50, .08, .04, [40, 38, 34]); },
  inArch(P) { PAINT.plaster(P); P.arch(.17, .12, .66, .88, { c: '#fffaf0', t: 1, g: .8, h: .8 }); P.arch(.24, .19, .52, .81, { c: '#3a2f2a', t: 0, g: .8, h: .08 }); win(P, .3, .36, .4, .5, { arch: 1, mull: 1, tr: .4, frame: '#7a5336' }); P.rect(0, .02, 1, .05, { c: '#fff', t: 1, g: .8, h: .95 }); P.rect(.2, .86, .6, .14, { c: '#f3ecdc', t: 1, g: .8, h: .7 }); },
  frieze(P) {                                              // painted stucco figures for gopuram tiers
    P.base('#d9c9a4', .2, .8, .3); P.rect(0, .9, 1, .1, { c: '#4a90a4', t: 0, g: .7, h: .9 }); P.rect(0, 0, 1, .07, { c: '#c8553d', t: 0, g: .7, h: 1 }); P.rect(0, .07, 1, .03, { c: '#f0d060', t: 0, g: .6, h: .9 });
    const col = ['#3f8f8a', '#e0a63c', '#c4503c', '#5b8fc9', '#d98a9a', '#7cb06a', '#f1e3c0', '#8a5fa8'];
    for (let i = 0; i < 6; i++) { const x = (i + .5) / 6, c = col[P.r() * 8 | 0], d = col[P.r() * 8 | 0], sk = ['#6fa7c9', '#d9a477', '#8fc08a', '#e6c08e'][P.r() * 4 | 0]; P.rect(x - .078, .14, .018, .76, { c: '#e7d8b2', t: 0, g: .7, h: .75 }); P.rect(x - .06, .14, .12, .76, { c: '#6e5a48', t: 0, g: .9, h: .12 }); P.poly([[x - .045, .88], [x - .028, .52], [x + .028, .52], [x + .045, .88]], { c, t: 0, g: .6, h: .7 }); P.rect(x - .028, .36, .056, .18, { c: sk, t: 0, g: .6, h: .85 }); P.rect(x - .05, .38, .1, .03, { c: sk, t: 0, g: .6, h: .8 }); P.circ(x, .3, .028, { c: sk, t: 0, g: .6, h: .95 }); P.poly([[x - .028, .28], [x, .17], [x + .028, .28]], { c: d, t: 0, g: .4, h: 1 }); P.rect(x - .03, .5, .06, .025, { c: d, t: 0, g: .5, h: .9 }); }
  },
  wood(P) { P.photo('wood', 1, .3); },
  corrugated(P) { P.photo('corrugated', 1, 1); P.noise(60, .16, .08, [120, 70, 30]); },
  stone(P) { P.base('#eeeeec', 1, .7); P.noise(900, .13, .006, [40, 40, 45], .1); P.noise(500, .15, .005, [255, 255, 255]); P.grain(20); },
  hedge(P) { P.base('#26391b', .25, .9, .1); for (let i = 0; i < 2600; i++) { const l = 14 + P.r() * 26, x = P.r(), y = P.r(), q = .012 + P.r() * .014; P.path(c => c.ellipse(x * P.S, y * P.S, q * P.S, q * .5 * P.S, P.r() * 6, 0, 7), { c: `hsl(${85 + P.r() * 25},${36 + P.r() * 18}%,${l}%)`, h: .2 + P.r() * .8 }); } },
  slats(P) { P.base('#e8e8e6', 1, .5); for (let i = 0; i < 12; i++) P.rect(0, i / 12, 1, .025, { c: '#8a8a88', t: 1, g: .5, h: .2 }); },
};
PAINT.deck = P => GROUND.asphalt(P);
const GROUND = {
  asphalt(P) { P.photo('asphalt', 1, 1, .5, .8); P.C.strokeStyle = 'rgba(24,24,26,.42)'; for (let i = 0; i < 5; i++) { P.C.lineWidth = (.7 + P.r()) * P.S / 512; P.C.beginPath(); let x = P.r() * P.S, y = P.r() * P.S; P.C.moveTo(x, y); for (let k = 0; k < 22; k++) P.C.lineTo(x += (P.r() - .5) * P.S * .05, y += P.r() * P.S * .03); P.C.stroke(); } },
  slab(P) { P.photo('slab', 1, 0); }, paver(P) { P.photo('paver', 1, 0); }, grass(P) { P.photo('grass', 2, .3, .5, .9); }, sand(P) { P.photo('sand', 1, .6, .5, .8); }, dirt(P) { P.photo('dirt', 1, .6, .5, .8); }, cobble(P) { P.photo('cobble', 1, 0); }, ballast(P) { P.photo('ballast', 1, 0); },
};

function bake(set, names, S, strength, photos, relief) {
  const n = names.length, Hs = relief && new Uint8Array(S * S * n), A = new Uint8Array(S * S * 4 * n), N = new Uint8Array(S * S * 4 * n), P = painter(S, photos);
  const sm = document.createElement('canvas'); sm.width = sm.height = 32; const sx = sm.getContext('2d'), bl = document.createElement('canvas'); bl.width = bl.height = S; const bx = bl.getContext('2d', { willReadFrequently: true });
  return { step(i) {
    P.seed(i * 977 + 5); P.C.globalAlpha = 1; set[names[i]](P);
    const c = P.C.getImageData(0, 0, S, S).data, d = P.D.getImageData(0, 0, S, S).data, h = P.H.getImageData(0, 0, S, S).data, m = P.M.getImageData(0, 0, S, S).data;
    sx.imageSmoothingEnabled = bx.imageSmoothingEnabled = true; sx.drawImage(P.H.canvas, 0, 0, 32, 32); bx.drawImage(sm, 0, 0, S, S); const b = bx.getImageData(0, 0, S, S).data;
    const o = i * S * S * 4, k = strength * S / 512;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const p = (y * S + x) * 4, q = o + ((S - 1 - y) * S + x) * 4, xl = (y * S + ((x + S - 1) % S)) * 4, xr = (y * S + ((x + 1) % S)) * 4, yu = (((y + S - 1) % S) * S + x) * 4, yd = (((y + 1) % S) * S + x) * 4;
      A[q] = c[p]; A[q + 1] = c[p + 1]; A[q + 2] = c[p + 2]; A[q + 3] = d[p]; if (Hs) Hs[q >> 2] = h[p];
      const ph = d[p + 2] > 128 ? 1 : 0; N[q] = Math.max(0, Math.min(255, 128 + (h[xl] - h[xr]) * k + ph * (m[p] - 128))); N[q + 1] = Math.max(0, Math.min(255, 128 + (h[yd] - h[yu]) * k + ph * (m[p + 1] - 128))); N[q + 2] = d[p + 1]; N[q + 3] = Math.max(90, Math.min(255, 255 - (b[p] - h[p]) * .75));
    }
  }, done(aniso) {
    const hs = Hs && new THREE.DataArrayTexture(Hs, S, S, n); if (hs) { hs.format = THREE.RedFormat; hs.wrapS = hs.wrapT = THREE.RepeatWrapping; hs.minFilter = hs.magFilter = THREE.LinearFilter; hs.unpackAlignment = 1; hs.needsUpdate = true; }
    return [...[A, N].map((D, e) => { const t = new THREE.DataArrayTexture(D, S, S, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (!e) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }), hs];
  } };
}

// ---------------------------------------------------------------- shop signs
const TA = [['முருகன் காபி', 'Murugan Coffee'], ['அன்னம் உணவகம்', 'Annam Mess'], ['மலர் பூக்கடை', 'Malar Flowers'], ['வெற்றி மொபைல்ஸ்', 'Vetri Mobiles'], ['தாமரை சில்க்ஸ்', 'Thamarai Silks'], ['செல்வம் நகைகள்', 'Selvam Jewellers'], ['கடல் மீன் கடை', 'Kadal Fish Stall'], ['ஆனந்தம் ஸ்வீட்ஸ்', 'Anandam Sweets'], ['அருவி புத்தகம்', 'Aruvi Books'], ['நிலா ஸ்டுடியோ', 'Nila Studio'], ['குமரன் டிபன்', 'Kumaran Tiffin'], ['பசுமை மருந்தகம்', 'Pasumai Pharmacy'], ['வானவில் பெயிண்ட்ஸ்', 'Vaanavil Paints'], ['தென்றல் ஃபேன்ஸ்', 'Thendral Fans'], ['மணி சைக்கிள்', 'Mani Cycle Works'], ['இளநீர் கடை', 'Tender Coconut'], ['ராகம் மியூசிக்', 'Raagam Music'], ['அமுதம் பால்', 'Amudham Milk'], ['சூரியா எலக்ட்ரிகல்ஸ்', 'Suriya Electricals'], ['பொன்னி அரிசி', 'Ponni Rice'], ['ஜீவா டெய்லர்', 'Jeeva Tailors'], ['ஒளி ஆப்டிக்ஸ்', 'Oli Optics'], ['நந்தினி ஜூஸ்', 'Nandini Juice'], ['கோலம் கிராஃப்ட்', 'Kolam Crafts'], ['பாரதி பிரிண்டர்ஸ்', 'Bharathi Printers'], ['அலை ஐஸ்கிரீம்', 'Alai Ice Cream'], ['சங்கம் ஹார்டுவேர்', 'Sangam Hardware'], ['தேன் பேக்கரி', 'Then Bakery'], ['வைகை டிராவல்ஸ்', 'Vaigai Travels'], ['கவிதை கஃபே', 'Kavithai Café'], ['செம்பருத்தி சலூன்', 'Sembaruthi Salon'], ['மெட்ராஸ் பரோட்டா', 'Madras Parotta']];
const DE = ['Bäckerei Linde', 'Späti am Eck', 'Apotheke', 'Blumen Rosa', 'Café Steglitz', 'Buchhandlung', 'Friseur Haargenau', 'Optik Klar', 'Eisdiele Venezia', 'Weinladen', 'Fahrrad Werkstatt', 'Döner & Grill', 'Obst & Gemüse', 'Reinigung', 'Schuhmacher', 'Drogerie', 'Kiez-Kneipe', 'Teeladen', 'Uhren & Schmuck', 'Papier & Stift', 'Feinkost', 'Goldschmiede', 'Naturkost', 'Spielwaren', 'Pizzeria Sole', 'Reisebüro', 'Zeitungen & Tabak', 'Schneiderei', 'Musikhaus', 'Küchenstudio', 'Antiquariat', 'Mode & Mehr'];
export function signAtlas(big) {
  const W = big ? 2048 : 1024, c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d'), cw = W / 4, ch = W / 16, r = rng(42);
  const bg = ['#8c1d18', '#0d4a86', '#13694a', '#f3c400', '#ffffff', '#512b7c', '#d35400', '#101010', '#b0122e', '#0f7c8a'], fg = { '#f3c400': '#7c0a0a', '#ffffff': '#9b1313' };
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const fit = (s, f, px, w) => { do { x.font = f.replace('$', px); px--; } while (x.measureText(s).width > w && px > 6); };
  TA.forEach(([t, e], i) => { const X = i % 4 * cw, Y = (i >> 2) * ch, b = bg[r() * bg.length | 0]; x.fillStyle = b; x.fillRect(X, Y, cw, ch); x.strokeStyle = fg[b] || '#f7dc6f'; x.lineWidth = W / 700; x.strokeRect(X + 5, Y + 5, cw - 10, ch - 10); x.fillStyle = fg[b] || '#fff'; fit(t, "800 $px 'Anek Tamil'", ch * .5, cw * .9); x.fillText(t, X + cw / 2, Y + ch * .4); fit(e, "600 $px 'Anek Tamil'", ch * .25, cw * .8); x.fillText(e.toUpperCase(), X + cw / 2, Y + ch * .78); });
  const db = ['#2f3b3a', '#7a1f1f', '#1f4d3a', '#e9e2d0', '#20344f', '#c9a227', '#f5f3ee', '#5b3b27'];
  DE.forEach((t, k) => { const i = k + 32, X = i % 4 * cw, Y = (i >> 2) * ch, b = db[r() * db.length | 0], lt = ['#e9e2d0', '#f5f3ee', '#c9a227'].includes(b); x.fillStyle = b; x.fillRect(X, Y, cw, ch); x.fillStyle = t === 'Apotheke' ? '#e2001a' : lt ? '#2a2420' : '#f6f0e0'; if (t === 'Apotheke') { x.fillStyle = '#fff'; x.fillRect(X, Y, cw, ch); x.fillStyle = '#d4001a'; } fit(t, k % 3 ? "700 $px 'Anek Tamil'" : 'italic 700 $px Georgia, serif', ch * .55, cw * .86); x.fillText(t, X + cw / 2, Y + ch * .54); });
  x.fillStyle = '#f7f6f2'; x.fillRect(0, 15 * ch, W, ch); x.fillStyle = '#14233f'; x.font = `800 ${ch * .8}px 'Anek Tamil'`; for (let i = 0; i < 10; i++) x.fillText(i, (i + .5) * W / 16, 15.55 * ch);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const ARR = `
uniform highp sampler2DArray tA, tN; uniform float uNight, uTime;
varying float vLay; varying vec2 vST; varying vec3 vWP;
vec4 nrm; float dimAO;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vno(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 bump(vec3 N, vec3 pos, vec2 uv, vec2 n, float s){
  vec3 q0=dFdx(pos), q1=dFdy(pos); vec2 a=dFdx(uv), b=dFdy(uv);
  vec3 q1p=cross(q1,N), q0p=cross(N,q0); vec3 T=q1p*a.x+q0p*b.x, B=q1p*a.y+q0p*b.y;
  float d=max(dot(T,T),dot(B,B)); float k = d==0.?0.:inversesqrt(d);
  return normalize(T*(n.x*k*s)+B*(n.y*k*s)+N);
}`;
const WET = `
uniform float uWet;
// rain left on level ground: x damp, y standing water
vec2 rainOn(vec3 p, float hollow){ if (uWet < .01) return vec2(0.); float n = vno(p.xz*.13 + 3.)*.62 + vno(p.xz*.47)*.28 + vno(p.xz*1.9)*.1; return uWet*vec2(.72 + .28*n, smoothstep(.51, .57, n + hollow)); }
// how much of the picture behind is mirrored: kept in the alpha channel for the lens stage
float mirror(vec3 view, vec3 N, float wet, float pud){ float c = max(0., dot(view, N)); return clamp((.03 + .97*pow(1. - c, 4.2))*mix(.34*wet, 1., pud), 0., .92)*step(.01, wet); }`;
const RELIEF = `
uniform highp sampler2DArray tH; uniform float uRelief; uniform vec3 uSun;
float deep(vec2 p, float l, vec2 gx, vec2 gy){ return clamp(.5 - textureGrad(tH, vec3(p, l), gx, gy).r, 0., .5)*.44; }`;
function arrayMaterial(tex, ground, relief) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 1 }), deep = !ground && relief;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tA: { value: tex[0] }, tN: { value: tex[1] }, tH: { value: tex[2] }, uNight: U.night, uTime: U.time, uWet: U.wet, uGrime: U.grime, uRelief: U.relief, uSun: U.sun });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lay; varying float vLay; varying vec2 vST; varying vec3 vWP, vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWN = mat3(modelMatrix)*normal; vLay = lay; vST = uv; vWP = (modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + ARR + (ground ? WET : 'varying vec3 vWN; uniform float uGrime;' + (deep ? RELIEF : '')))
      .replace('#include <color_fragment>', `
        float ly = floor(vLay+.5), camD = length(vViewPosition), sunIn = 1.; vec2 st = vST;
        ${ground ? 'vec4 tx = texture(tA, vec3(st, ly)); nrm = texture(tN, vec3(st, ly));' : `
        vec3 Nf = normalize(cross(dFdx(vWP), dFdy(vWP))); bool upright = abs(Nf.y) < .3;
        ${deep ? `
        vec2 gx = dFdx(vST), gy = dFdy(vST);
        if (uRelief > .5 && camD < 46. && upright && (ly > .5 && ly < 9.5 || ly > 10.5 && ly < 11.5 || ly > 14.5 && ly < 23.5)) {
          // look into the wall: windows, doors and mouldings get real depth, and the sun throws the shadow of the reveal
          vec3 Tw = normalize(cross(vec3(0.,1.,0.), Nf)), V = normalize(vWP - cameraPosition), ax = dFdx(vWP), ay = dFdy(vWP); float a = dot(ax,Tw), b = ax.y, c = dot(ay,Tw), d = ay.y, det = a*d - b*c;
          if (abs(det) > 1e-9) {
            vec2 dU = (gx*d - gy*b)/det, dV = (gy*a - gx*c)/det, go = (dU*dot(V,Tw) + dV*V.y)/max(.2, -dot(V,Nf)); float far = 1. - smoothstep(30., 46., camD), z = 0., pz = 0., h = deep(st, ly, gx, gy)*far, jz = .2/12.;
            for (int i = 0; i < 12 && z < h; i++) { pz = z; z += jz; h = deep(vST + go*z, ly, gx, gy)*far; }
            if (z > 0.) { for (int i = 0; i < 6; i++) { float k = (pz + z)*.5; if (k < deep(vST + go*k, ly, gx, gy)*far) pz = k; else z = k; } st = vST + go*z; }
            float ln = dot(uSun, Nf);
            if (ln > .02 && z > .012) { vec2 up = (dU*dot(uSun,Tw) + dV*uSun.y)/max(.12, ln); float o = 0.; for (int i = 1; i <= 7; i++) { float q = z*(1. - float(i)/7.5); o = max(o, (q - deep(st + up*(z - q), ly, gx, gy)*far)*60.); } sunIn = 1. - clamp(o, 0., 1.); }
          }
        }
        vec4 tx = textureGrad(tA, vec3(st, ly), gx, gy); nrm = textureGrad(tN, vec3(st, ly), gx, gy);` : 'vec4 tx = texture(tA, vec3(st, ly)); nrm = texture(tN, vec3(st, ly));'}`}
        vec3 tint = pow(vColor.rgb, vec3(2.2));
        vec3 base = mix(tx.rgb, tx.rgb*tint*1.02, tx.a);
        ${ground ? `
          float big = vno(vWP.xz*.045)*.6 + vno(vWP.xz*.21)*.4; base *= mix(vec3(.8,.79,.77), vec3(1.14,1.13,1.1), big);
          if (ly < .5) {   // asphalt: repairs, oil, tyre marks, fine grain close up
            float pt = smoothstep(.62,.66, vno(vWP.xz*vec2(.11,.13)+7.)); base *= mix(1., .78, pt); base = mix(base, texture(tA, vec3(vST*.37, ly)).rgb*tint, .3);
            float oil = smoothstep(.7, .86, vno(vWP.xz*.62 + 31.))*vno(vWP.xz*2.7); base *= 1. - .34*oil; nrm.b = mix(nrm.b, .42, oil*.6);
          }
          if (ly > 2.5 && ly < 3.5) base = mix(base, base*texture(tA, vec3(vST*.19, ly)).rgb*3.2, .55);
          if (camD < 12.) { float k = 1. - smoothstep(4., 12., camD); vec2 q = vST*(ly < .5 ? 3.7 : 3.1) + .37; vec3 fine = texture(tA, vec3(q, ly)).rgb/max(vec3(.02), textureLod(tA, vec3(q, ly), 12.).rgb); if (ly < .5 || ly > 2.5) { base *= mix(vec3(1.), fine, .5*k); nrm.rg += (texture(tN, vec3(q, ly)).rg - .5)*.7*k; } }
          base *= tint / max(max(tint.r,tint.g),tint.b);
          vec2 rain = rainOn(vWP, (1. - nrm.a)*.25 - (vWP.y > .1 ? .12 : 0.) - (ly > 2.5 && ly < 5.5 ? .1 : 0.)); if (ly > 2.5 && ly < 3.5) rain *= vec2(.5, 0.);
          base *= mix(1., .4, rain.x)*mix(1., .5, rain.y);
          dimAO = nrm.a;` : `
          if (upright) {   // dirt where a wall gets it: splashes at the foot, runs below ledges, slow stains in between
            vec3 Nv = normalize(vWN); float al = vWP.x*Nv.z - vWP.z*Nv.x, run = vno(vec2(al*2.6, vWP.y*.16))*.6 + vno(vec2(al*7.3, vWP.y*.4 + 9.))*.4, foot = 1. - smoothstep(.1, 1.1, vWP.y + (vno(vec2(al*1.7, 3.)) - .5)*.9), slow = vno(vec2(al, vWP.y)*.23 + 5.);
            float g = uGrime*tx.a*(ly < .5 ? .4 : 1.); base *= 1. - g*(.42*smoothstep(.52, .84, run) + .16*slow); base = mix(base, base*vec3(.58,.51,.43), foot*.62*min(1., uGrime + .25));
          }
          if (camD < 16. && tx.a > .5 && nrm.b > .55) { float k = (1. - smoothstep(5., 16., camD)), f = 0.; vec2 q = vST*6.3 + .21; base *= mix(vec3(1.), texture(tA, vec3(q, f)).rgb/max(vec3(.02), textureLod(tA, vec3(q, f), 12.).rgb), .4*k); nrm.rg += (texture(tN, vec3(q, f)).rg - .5)*.6*k; }
          dimAO = nrm.a * mix(.62, 1., smoothstep(-.2, 2.4, vWP.y)); base *= .92 + .16*vno(vWP.xy*.35+vWP.z*.3);`}
        diffuseColor.rgb = base * dimAO; diffuseColor.a = 1.;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(nrm.b, .04, 1.);
        ${ground ? 'roughnessFactor = mix(roughnessFactor, .55, step(ly,.5)*.35); roughnessFactor = mix(mix(roughnessFactor, .46, rain.x*.85), .04, rain.y);' : ''}`)
      .replace('#include <normal_fragment_maps>', `{ float fade = 1. - smoothstep(${ground ? '18.,70.' : '60.,220.'}, camD); ${ground ? 'vec3 flatN = normal; ' : ''}normal = bump(normal, -vViewPosition, ${deep ? 'vST' : 'st'}, (nrm.rg*2.-1.), ${ground ? '.7' : '1.1'}*fade); ${ground ? 'normal = normalize(mix(normal, flatN, max(rain.y, rain.x*.55)));' : ''} }`)
      .replace('#include <lights_physical_fragment>', ground ? '#include <lights_physical_fragment>' : '#include <lights_physical_fragment>\nmaterial.specularColor = mix(material.specularColor, vec3(.2), glass); material.specularColorBlended = mix(material.specularColorBlended, vec3(.2), glass);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + (deep ? 'float sunK = mix(sunIn, 1., step(.9, uNight)); reflectedLight.directDiffuse *= sunK; reflectedLight.directSpecular *= sunK;' : ''))
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + (ground ? 'gl_FragColor.a = 1. - mirror(normalize(vViewPosition), normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz), rain.x, rain.y)*step(.9, abs(dot(normalize(vNormal), normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz))));' : ''))
      .replace('#include <emissivemap_fragment>', ground ? '' : `
        float glass = 1. - smoothstep(.10,.16, nrm.b);
        if (glass > .01) { vec2 pane = floor(st*vec2(4., 3.)) + floor(vWP.xz*.05)*7.; normal = normalize(normal + (viewMatrix*vec4(h21(pane) - .5, (h21(pane + 3.7) - .5)*1.4 + .02*sin(st.y*40. + pane.x), h21(pane + 9.1) - .5, 0.)).xyz*.05*glass); }
        if (glass > .01) {
          vec2 cell = floor(st); float rid = h21(cell + floor(vWP.xz*.05)*7.);
          vec3 Vw = normalize(vWP - cameraPosition); vec3 Tw = normalize(cross(vec3(0,1,0), Nf));
          vec3 rd = vec3(dot(Vw,Tw), Vw.y, max(.12,-dot(Vw,Nf))); vec2 f = fract(st); rd.xy /= vec2(2.8, 3.2);
          vec3 rp = vec3(f, 0.), inv = 1./rd; vec3 tt = (step(0., rd)*vec3(1.,1.,1.25) - rp)*inv; tt.z = 1.25*inv.z*2.2;
          float t = min(tt.x, min(tt.y, tt.z)); vec3 hp = rp + rd*t;
          vec3 wallc = mix(vec3(.55,.5,.42), vec3(.36,.42,.46), rid); vec3 room = t==tt.y ? (rd.y>0. ? vec3(.7) : vec3(.28,.2,.14)) : t==tt.z ? wallc*(.55 + .45*step(.35, fract(hp.x*2.+rid))) : wallc*.7;
          room *= .22 * (1. - .4*clamp(hp.z,0.,1.));
          float cur = step(.5, fract(rid*7.)) * step(abs(f.x-.5), .24) * step(.5 - fract(rid*13.)*.3, abs(f.x-.5)*2.2); room = mix(room, vec3(.5,.47,.42)*.55*(.8 + .2*sin(f.x*190.)), cur*.8);
          diffuseColor.rgb = mix(diffuseColor.rgb*.35, room, glass * (1.-smoothstep(60.,140.,camD))*.9);
          float on = step(.42, fract(rid*31.7)); vec3 warm = mix(vec3(1.,.58,.25), vec3(.95,.82,.66), step(.75, fract(rid*5.3)));
          totalEmissiveRadiance += uNight * glass * on * warm * mix(.5, room.r*4.+.25, 1.-smoothstep(40.,90.,camD)) * mix(.45, 1.1, fract(rid*17.3));
        }`);
  };
  m.customProgramCacheKey = () => (ground ? 'g' : 'w') + (deep ? 'd' : ''); return m;
}
// sand blown over the edge of a street, or the dirt that gathers along a kerb
function vergeMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tA: { value: tex[0] }, tN: { value: tex[1] }, uWet: U.wet });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lay; varying float vLay; varying vec2 vST; varying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLay = lay; vST = uv; vWP = (modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + ARR + WET).replace('#include <color_fragment>', `
        float ly = floor(vLay+.5), n = vno(vWP.xz*.42)*.45 + vno(vWP.xz*1.7)*.3 + vno(vWP.xz*6.)*.17 + vno(vWP.xz*31.)*.08; vec2 q = vWP.xz*.16; nrm = texture(tN, vec3(q, ly)); vec3 c = texture(tA, vec3(q, ly)).rgb;
        float a = smoothstep(.0, .42, n*1.5 - .22 - vST.y*1.02 + (dot(c, vec3(.333)) - .25)*.6); vec3 tint = pow(vColor.rgb, vec3(2.2)); float big = vno(vWP.xz*.045)*.6 + vno(vWP.xz*.21)*.4; diffuseColor.rgb = c*tint*nrm.a*mix(vec3(.8,.79,.77), vec3(1.14,1.13,1.1), big)*mix(1., .5, uWet); diffuseColor.a = a*vST.x*(1. - .55*uWet); if (diffuseColor.a < .01) discard;`)
      .replace('#include <normal_fragment_maps>', 'normal = bump(normal, -vViewPosition, vWP.xz*.17, nrm.rg*2.-1., .6*(1. - smoothstep(12., 50., length(vViewPosition))));');
  };
  m.customProgramCacheKey = () => 'verge'; return m;
}

// road paint: worn through to the asphalt, with grain
export function wornPaint(m) {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; float ph(vec2 p){ p=mod(p, 251.); vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float pn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ph(i),ph(i+vec2(1,0)),f.x),mix(ph(i+vec2(0,1)),ph(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float near = 1. - smoothstep(12., 45., length(vViewPosition)), g = mix(.5, pn(vWP.xz*85.), near), b = pn(vWP.xz*.7)*.6 + pn(vWP.xz*3.1)*.4, w = smoothstep(.62, .95, b*.75 + g*.5);
        diffuseColor.rgb = mix(diffuseColor.rgb*(.72 + .22*b + .14*g), vec3(.1,.1,.102), w*.8); }`);
  }; m.customProgramCacheKey = () => 'paint'; return m;
}

export async function makeMaterials(q, tick) {
  const S = q.tex, photos = await loadPhotos(), wn = Object.keys(L), gn = Object.keys(G), pause = () => new Promise(r => setTimeout(r));
  const w = bake(PAINT, wn, S, 1.1, photos, q.relief), g = bake(GROUND, gn, Math.min(1024, S * 2), .8, photos), n = wn.length + gn.length;
  for (let i = 0; i < n; i++) { i < wn.length ? w.step(i) : g.step(i - wn.length); if (i % 3 === 2) { tick(i / n); await pause(); } }
  const wall = arrayMaterial(w.done(q.aniso), false, q.relief), gt = g.done(q.aniso), ground = arrayMaterial(gt, true, q.relief), verge = vergeMaterial(gt);
  const sign = new THREE.MeshStandardMaterial({ map: signAtlas(q.tex > 256), roughness: .5, emissive: 0xffffff, emissiveIntensity: 0 }); sign.emissiveMap = sign.map;
  const mark = wornPaint(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const water = new THREE.MeshStandardMaterial({ color: 0x24403f, roughness: .08, metalness: 0, envMapIntensity: 1.2 });
  water.onBeforeCompile = s => {
    s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uTime; varying vec3 vWP;
      float wh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float wn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y); }
      float wv(vec2 p){ float t=uTime; return wn(p*.22+t*.18)*.62+wn(p*.8-t*.3)*.28+wn(p*2.3+vec2(t*.7,-t*.4))*.1; }`)
      .replace('#include <normal_fragment_maps>', `{ vec2 p=vWP.xz; float e=.12, h0=wv(p), k=.55/(1.+length(vViewPosition)*.045); vec3 nw=normalize(vec3(-(wv(p+vec2(e,0.))-h0)/e*k, 1., -(wv(p+vec2(0.,e))-h0)/e*k)); normal = normalize((viewMatrix*vec4(nw,0.)).xyz); }`);
  };
  return { wall, ground, verge, sign, mark, water, tex: null };
}
