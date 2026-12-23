// All surfaces are painted here at start-up: colour, relief, gloss and paint mask per layer.
import * as THREE from 'three';
import { L, G, rng } from './layers.js';

export const U = { night: { value: 0 }, time: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) }, wet: { value: 0 } };

function painter(S) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c.getContext('2d', { willReadFrequently: true }); };
  const C = mk(), D = mk(), H = mk();             // colour, data (r paint mask, g roughness), height
  let r = rng(1);
  const P = {
    S, C, D, H, r: () => r(), seed: n => { r = rng(n); },
    // o: c colour, t takes the building's paint, h height, g roughness
    path(f, o) {
      if (o.c) { C.fillStyle = o.c; C.beginPath(); f(C); C.fill(); }
      if (o.t !== undefined || o.g !== undefined) { D.fillStyle = `rgb(${(o.t || 0) * 255 | 0},${(o.g ?? .9) * 255 | 0},0)`; D.beginPath(); f(D); D.fill(); }
      if (o.h !== undefined) { const v = o.h * 255 | 0; H.fillStyle = `rgb(${v},${v},${v})`; H.beginPath(); f(H); H.fill(); }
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
  stucco(P) { P.base('#f2efe8', 1, .92); P.noise(260, .05, .05, [70, 60, 45]); P.noise(500, .04, .006, [40, 30, 20], .16); P.streaks(16, .07); P.grain(9); },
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
  brick(P, a = '#a4462f') { P.base('#b6a797', 0, .95, .3); const n = 26, m = 8; for (let j = 0; j < n; j++) for (let i = -1; i < m; i++) { const l = 31 + P.r() * 13, x = (i + (j & 1) * .5) / m; P.rect(x + .0045, j / n + .0045, 1 / m - .009, 1 / n - .009, { c: `hsl(${11 + P.r() * 7},${62 + P.r() * 12}%,${l + 6}%)`, t: 0, g: .85, h: .6 + P.r() * .15 }); if (x < 0) P.rect(x + 1.0045, j / n + .0045, 1 / m - .009, 1 / n - .009, { c: `hsl(12,55%,${l + 6}%)`, t: 0, g: .85, h: .65 }); } P.streaks(12, .12); P.grain(12); },
  brickGothic(P) { PAINT.brick(P); P.arch(.2, .1, .6, .78, { c: '#8e3a27', t: 0, g: .8, h: .95 }); P.arch(.255, .16, .49, .7, { c: '#efe7d8', t: 0, g: .8, h: .35 }); win(P, .28, .19, .44, .66, { arch: 1, mull: 1, tr: .42, frame: '#ece6d8' }); P.rect(.18, .87, .64, .04, { c: '#c9bba4', t: 0, g: .8, h: 1 }); P.rect(0, .965, 1, .035, { c: '#7f3524', t: 0, g: .8, h: .95 }); },
  tiles(P) { P.base('#6d6d6d', 1, .8, .1); const n = 10, m = 8; for (let j = 0; j < n; j++) for (let i = -1; i <= m; i++) { const v = 205 + P.r() * 50 | 0, x = (i + (j & 1) * .5) / m, y = j / n; P.path(c => { const S = P.S; c.moveTo((x + .006) * S, y * S); c.lineTo((x + .006) * S, (y + .075) * S); c.ellipse((x + .5 / m) * S, (y + .075) * S, (.5 / m - .006) * S, .03 * S, 0, Math.PI, 0, true); c.lineTo((x + 1 / m - .006) * S, y * S); }, { c: `rgb(${v},${v},${v})`, t: 1, g: .72, h: .5 + .3 * P.r() }); P.shade(x, y, 1 / m, .02, .4); } P.noise(60, .12, .06, [30, 40, 20]); },
  bitumen(P) { P.base('#d8d8d6', 1, .95); P.noise(160, .04, .12, [40, 40, 40]); P.noise(700, .14, .005, [30, 30, 30], .2); P.rect(0, .49, 1, .006, { c: '#8a8a88', t: 1, g: .9, h: .3 }); P.grain(16); },
  plaster(P) { P.base('#f4f1ea', 1, .9); P.noise(180, .035, .09, [90, 70, 50]); P.noise(400, .05, .008, [50, 40, 30], .18); P.streaks(46, .22, '46,42,38'); P.noise(24, .06, .05, [60, 58, 54]); P.grain(9); },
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
  inRoll(P) { P.base('#d8d0c0', .7, .9, .7); P.rect(.04, .28, .92, .72, { c: '#cfd4d6', t: .8, g: .45, h: .3 }); for (let i = 0; i < 24; i++) { P.rect(.04, .28 + i * .03, .92, .015, { c: '#aab0b3', t: .8, g: .45, h: .5 }); } P.streaks(30, .2, '90,60,30'); },
  inStrip(P) { P.base('#efeae0', 1, .7, .7); P.rect(0, .24, 1, .5, { c: '#26343c', t: 0, g: .05, h: .25 }); P.shade(0, .24, 1, .12, .5); for (const x of [0, .33, .66]) P.rect(x, .24, .014, .5, { c: '#d3d6d6', t: 0, g: .4, h: .5 }); P.rect(0, .74, 1, .03, { c: '#fff', t: 1, g: .8, h: .95 }); P.streaks(18, .16); },
  inTerrace(P) { P.base('#d6cdbf', 1, .95); P.noise(130, .05, .13, [60, 55, 48]); for (let i = 0; i < 4; i++) { P.rect(i / 4, 0, .006, 1, { c: '#8b8376', t: 1, g: .95, h: .3 }); P.rect(0, i / 4, 1, .006, { c: '#8b8376', t: 1, g: .95, h: .3 }); } P.noise(50, .08, .04, [40, 38, 34]); P.grain(14); },
  inArch(P) { PAINT.plaster(P); P.arch(.17, .12, .66, .88, { c: '#fffaf0', t: 1, g: .8, h: .8 }); P.arch(.24, .19, .52, .81, { c: '#3a2f2a', t: 0, g: .8, h: .08 }); win(P, .3, .36, .4, .5, { arch: 1, mull: 1, tr: .4, frame: '#7a5336' }); P.rect(0, .02, 1, .05, { c: '#fff', t: 1, g: .8, h: .95 }); P.rect(.2, .86, .6, .14, { c: '#f3ecdc', t: 1, g: .8, h: .7 }); },
  frieze(P) {                                              // painted stucco figures for gopuram tiers
    P.base('#d9c9a4', .2, .8, .3); P.rect(0, .9, 1, .1, { c: '#4a90a4', t: 0, g: .7, h: .9 }); P.rect(0, 0, 1, .07, { c: '#c8553d', t: 0, g: .7, h: 1 }); P.rect(0, .07, 1, .03, { c: '#f0d060', t: 0, g: .6, h: .9 });
    const col = ['#3f8f8a', '#e0a63c', '#c4503c', '#5b8fc9', '#d98a9a', '#7cb06a', '#f1e3c0', '#8a5fa8'];
    for (let i = 0; i < 6; i++) { const x = (i + .5) / 6, c = col[P.r() * 8 | 0], d = col[P.r() * 8 | 0], sk = ['#6fa7c9', '#d9a477', '#8fc08a', '#e6c08e'][P.r() * 4 | 0]; P.rect(x - .078, .14, .018, .76, { c: '#e7d8b2', t: 0, g: .7, h: .75 }); P.rect(x - .06, .14, .12, .76, { c: '#6e5a48', t: 0, g: .9, h: .12 }); P.poly([[x - .045, .88], [x - .028, .52], [x + .028, .52], [x + .045, .88]], { c, t: 0, g: .6, h: .7 }); P.rect(x - .028, .36, .056, .18, { c: sk, t: 0, g: .6, h: .85 }); P.rect(x - .05, .38, .1, .03, { c: sk, t: 0, g: .6, h: .8 }); P.circ(x, .3, .028, { c: sk, t: 0, g: .6, h: .95 }); P.poly([[x - .028, .28], [x, .17], [x + .028, .28]], { c: d, t: 0, g: .4, h: 1 }); P.rect(x - .03, .5, .06, .025, { c: d, t: 0, g: .5, h: .9 }); }
  },
  wood(P) { P.base('#7a4f30', .3, .6); for (let i = 0; i < 40; i++) { const x = P.r(); P.rect(x, 0, .004 + P.r() * .01, 1, { c: `rgba(40,20,8,${P.r() * .35})` }); } for (let i = 0; i < 5; i++) P.rect(i / 5, 0, .008, 1, { c: '#2a170b', t: 0, g: .8, h: .2 }); },
  corrugated(P) { P.base('#e4e6e6', 1, .5); for (let i = 0; i < 16; i++) { const g = P.H.createLinearGradient(i / 16 * P.S, 0, (i + 1) / 16 * P.S, 0); g.addColorStop(0, '#222'); g.addColorStop(.5, '#ddd'); g.addColorStop(1, '#222'); P.H.fillStyle = g; P.H.fillRect(i / 16 * P.S, 0, P.S / 16 + 1, P.S); } P.noise(60, .16, .08, [120, 70, 30]); },
  stone(P) { P.base('#eeeeec', 1, .7); P.noise(900, .13, .006, [40, 40, 45], .1); P.noise(500, .15, .005, [255, 255, 255]); P.grain(20); },
  hedge(P) { P.base('#26391b', .25, .9, .1); for (let i = 0; i < 2600; i++) { const l = 14 + P.r() * 26, x = P.r(), y = P.r(), q = .012 + P.r() * .014; P.path(c => c.ellipse(x * P.S, y * P.S, q * P.S, q * .5 * P.S, P.r() * 6, 0, 7), { c: `hsl(${85 + P.r() * 25},${36 + P.r() * 18}%,${l}%)`, h: .2 + P.r() * .8 }); } },
  slats(P) { P.base('#e8e8e6', 1, .5); for (let i = 0; i < 12; i++) P.rect(0, i / 12, 1, .025, { c: '#8a8a88', t: 1, g: .5, h: .2 }); },
};
const GROUND = {
  asphalt(P) { P.base('#8d8a86', 1, .93); P.noise(150, .05, .14, [40, 40, 42]); P.noise(5200, .32, .0035, [35, 35, 38], .3); P.noise(3200, .25, .003, [220, 218, 212], .3); P.C.strokeStyle = 'rgba(30,30,32,.35)'; P.C.lineWidth = 1.2 * P.S / 512; for (let i = 0; i < 4; i++) { P.C.beginPath(); let x = P.r() * P.S, y = P.r() * P.S; P.C.moveTo(x, y); for (let k = 0; k < 14; k++) P.C.lineTo(x += (P.r() - .5) * P.S * .09, y += (P.r() - .3) * P.S * .06); P.C.stroke(); } P.grain(26); },
  slab(P) {                                                // Berlin pavement: granite-look slabs in a diagonal band
    P.base('#77746c', 0, .9, .15); const n = 4; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = 172 + P.r() * 26 | 0; P.rect(i / n + .004, j / n + .004, 1 / n - .008, 1 / n - .008, { c: `rgb(${v},${v - 3},${v - 10})`, t: 0, g: .85, h: .6 + P.r() * .1 }); } P.noise(900, .16, .004, [60, 58, 54], .08); P.noise(30, .12, .05, [50, 48, 44]); P.grain(16);
  },
  paver(P) { P.base('#7b6d5e', 0, .95, .15); const n = 8; for (let j = 0; j < n; j++) for (let i = -1; i < n; i++) { const red = ((i + j) & 3) === 0, l = 52 + P.r() * 12; P.rect((i + (j & 1) * .5) / n + .004, j / n + .004, 1 / n - .008, 1 / n - .008, { c: red ? `hsl(12,38%,${l - 10}%)` : `hsl(36,14%,${l}%)`, t: 0, g: .9, h: .5 + P.r() * .2 }); } P.noise(90, .18, .07, [90, 70, 50]); P.grain(20); },
  grass(P) { P.base('#4c6428', .3, .95, .3); P.noise(120, .2, .1, [120, 120, 40]); for (let i = 0; i < 9000; i++) { const x = P.r() * P.S, y = P.r() * P.S, a = P.r() * 6.3, q = P.S * (.008 + P.r() * .014); P.C.strokeStyle = `hsla(${70 + P.r() * 34},${36 + P.r() * 22}%,${18 + P.r() * 28}%,.8)`; P.C.lineWidth = 1.3 * P.S / 512; P.C.beginPath(); P.C.moveTo(x, y); P.C.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); P.C.stroke(); } P.noise(1500, .3, .006, [20, 30, 5], .3); },
  sand(P) { P.base('#dcc08c', .6, .97); P.noise(260, .1, .06, [150, 110, 60], .1); P.noise(3000, .18, .004, [110, 80, 45], .15); P.grain(22); },
  dirt(P) { P.base('#a5988a', .6, .97); P.noise(220, .16, .1, [110, 98, 84], .1); P.noise(1500, .4, .005, [90, 75, 60], .3); P.noise(700, .4, .005, [215, 205, 190], .3); P.noise(40, .22, .06, [96, 104, 52]); P.grain(26); },
  cobble(P) { P.base('#55524c', 0, .95, .05); const n = 12; for (let j = 0; j < n; j++) for (let i = -1; i < n; i++) { const v = 112 + P.r() * 48 | 0; P.path(c => c.roundRect?.((i + (j & 1) * .5 + .06) / n * P.S, (j + .06) / n * P.S, .88 / n * P.S, .88 / n * P.S, .02 * P.S), { c: `rgb(${v},${v - 4},${v - 12})`, t: 0, g: .8, h: .6 + P.r() * .3 }); } P.grain(20); },
  ballast(P) { P.base('#4c463f', 0, .95, .1); for (let i = 0; i < 2600; i++) { const v = 80 + P.r() * 80 | 0; P.path(c => c.ellipse(P.r() * P.S, P.r() * P.S, .012 * P.S, .008 * P.S, P.r() * 6, 0, 7), { c: `rgb(${v},${v - 8},${v - 18})`, h: P.r() }); } },
};

function bake(set, names, S, strength, tick) {
  const n = names.length, A = new Uint8Array(S * S * 4 * n), N = new Uint8Array(S * S * 4 * n), P = painter(S);
  const sm = document.createElement('canvas'); sm.width = sm.height = 32; const sx = sm.getContext('2d'), bl = document.createElement('canvas'); bl.width = bl.height = S; const bx = bl.getContext('2d', { willReadFrequently: true });
  return { step(i) {
    P.seed(i * 977 + 5); P.C.globalAlpha = 1; set[names[i]](P);
    const c = P.C.getImageData(0, 0, S, S).data, d = P.D.getImageData(0, 0, S, S).data, h = P.H.getImageData(0, 0, S, S).data;
    sx.imageSmoothingEnabled = bx.imageSmoothingEnabled = true; sx.drawImage(P.H.canvas, 0, 0, 32, 32); bx.drawImage(sm, 0, 0, S, S); const b = bx.getImageData(0, 0, S, S).data;
    const o = i * S * S * 4, k = strength * S / 512;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const p = (y * S + x) * 4, q = o + ((S - 1 - y) * S + x) * 4, xl = (y * S + ((x + S - 1) % S)) * 4, xr = (y * S + ((x + 1) % S)) * 4, yu = (((y + S - 1) % S) * S + x) * 4, yd = (((y + 1) % S) * S + x) * 4;
      A[q] = c[p]; A[q + 1] = c[p + 1]; A[q + 2] = c[p + 2]; A[q + 3] = d[p];
      N[q] = Math.max(0, Math.min(255, 128 + (h[xl] - h[xr]) * k)); N[q + 1] = Math.max(0, Math.min(255, 128 + (h[yd] - h[yu]) * k)); N[q + 2] = d[p + 1]; N[q + 3] = Math.max(90, Math.min(255, 255 - (b[p] - h[p]) * .75));
    }
  }, done(aniso) {
    return [A, N].map((D, e) => { const t = new THREE.DataArrayTexture(D, S, S, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (!e) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; });
  } };
}

// ---------------------------------------------------------------- shop signs
const TA = [['முருகன் காபி', 'Murugan Coffee'], ['அன்னம் உணவகம்', 'Annam Mess'], ['மலர் பூக்கடை', 'Malar Flowers'], ['வெற்றி மொபைல்ஸ்', 'Vetri Mobiles'], ['தாமரை சில்க்ஸ்', 'Thamarai Silks'], ['செல்வம் நகைகள்', 'Selvam Jewellers'], ['கடல் மீன் கடை', 'Kadal Fish Stall'], ['ஆனந்தம் ஸ்வீட்ஸ்', 'Anandam Sweets'], ['அருவி புத்தகம்', 'Aruvi Books'], ['நிலா ஸ்டுடியோ', 'Nila Studio'], ['குமரன் டிபன்', 'Kumaran Tiffin'], ['பசுமை மருந்தகம்', 'Pasumai Pharmacy'], ['வானவில் பெயிண்ட்ஸ்', 'Vaanavil Paints'], ['தென்றல் ஃபேன்ஸ்', 'Thendral Fans'], ['மணி சைக்கிள்', 'Mani Cycle Works'], ['இளநீர் கடை', 'Tender Coconut'], ['ராகம் மியூசிக்', 'Raagam Music'], ['அமுதம் பால்', 'Amudham Milk'], ['சூரியா எலக்ட்ரிகல்ஸ்', 'Suriya Electricals'], ['பொன்னி அரிசி', 'Ponni Rice'], ['ஜீவா டெய்லர்', 'Jeeva Tailors'], ['ஒளி ஆப்டிக்ஸ்', 'Oli Optics'], ['நந்தினி ஜூஸ்', 'Nandini Juice'], ['கோலம் கிராஃப்ட்', 'Kolam Crafts'], ['பாரதி பிரிண்டர்ஸ்', 'Bharathi Printers'], ['அலை ஐஸ்கிரீம்', 'Alai Ice Cream'], ['சங்கம் ஹார்டுவேர்', 'Sangam Hardware'], ['தேன் பேக்கரி', 'Then Bakery'], ['வைகை டிராவல்ஸ்', 'Vaigai Travels'], ['கவிதை கஃபே', 'Kavithai Café'], ['செம்பருத்தி சலூன்', 'Sembaruthi Salon'], ['மெட்ராஸ் பரோட்டா', 'Madras Parotta']];
const DE = ['Bäckerei Linde', 'Späti am Eck', 'Apotheke', 'Blumen Rosa', 'Café Lepsius', 'Buchhandlung', 'Friseur Haargenau', 'Optik Klar', 'Eisdiele Venezia', 'Weinladen', 'Fahrrad Werkstatt', 'Döner & Grill', 'Obst & Gemüse', 'Reinigung', 'Schuhmacher', 'Drogerie', 'Kiez-Kneipe', 'Teeladen', 'Uhren & Schmuck', 'Papier & Stift', 'Feinkost', 'Goldschmiede', 'Naturkost', 'Spielwaren', 'Pizzeria Sole', 'Reisebüro', 'Zeitungen & Tabak', 'Schneiderei', 'Musikhaus', 'Küchenstudio', 'Antiquariat', 'Mode & Mehr'];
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
function arrayMaterial(tex, ground, high) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 1 });
  m.onBeforeCompile = s => {
    s.uniforms.tA = { value: tex[0] }; s.uniforms.tN = { value: tex[1] }; s.uniforms.uNight = U.night; s.uniforms.uTime = U.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lay; varying float vLay; varying vec2 vST; varying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLay = lay; vST = uv; vWP = (modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + ARR)
      .replace('#include <color_fragment>', `
        float ly = floor(vLay+.5); vec4 tx = texture(tA, vec3(vST, ly)); nrm = texture(tN, vec3(vST, ly));
        vec3 tint = pow(vColor.rgb, vec3(2.2));
        vec3 base = mix(tx.rgb, tx.rgb*tint*1.02, tx.a);
        ${ground ? `
          float big = vno(vWP.xz*.045)*.6 + vno(vWP.xz*.21)*.4; base *= mix(vec3(.8,.79,.77), vec3(1.14,1.13,1.1), big);
          if (ly < .5) { float pt = smoothstep(.62,.66, vno(vWP.xz*vec2(.11,.13)+7.)); base *= mix(1., .82, pt); base = mix(base, texture(tA, vec3(vST*.37, ly)).rgb*tint, .35); }
          if (ly > 2.5 && ly < 3.5) base = mix(base, base*texture(tA, vec3(vST*.19, ly)).rgb*3.2, .55);
          base *= tint / max(max(tint.r,tint.g),tint.b) * mix(1., max(max(tint.r,tint.g),tint.b), step(ly,.5)*0.);
          dimAO = nrm.a;` : `
          dimAO = nrm.a * mix(.62, 1., smoothstep(-.2, 2.4, vWP.y)); base *= .92 + .16*vno(vWP.xy*.35+vWP.z*.3);`}
        diffuseColor.rgb = base * dimAO; diffuseColor.a = 1.;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(nrm.b, .04, 1.);
        ${ground ? 'roughnessFactor = mix(roughnessFactor, .55, step(ly,.5)*.35);' : ''}`)
      .replace('#include <normal_fragment_maps>', `{ float fade = 1. - smoothstep(${ground ? '18.,70.' : '60.,220.'}, length(vViewPosition)); normal = bump(normal, -vViewPosition, vST, (nrm.rg*2.-1.), ${ground ? '.7' : '1.1'}*fade); }`)
      .replace('#include <emissivemap_fragment>', ground ? '' : `
        float glass = 1. - smoothstep(.10,.16, nrm.b);
        if (glass > .01) {
          vec2 cell = floor(vST); float rid = h21(cell + floor(vWP.xz*.05)*7.); float camd = length(vViewPosition);
          vec3 Vw = normalize(vWP - cameraPosition); vec3 Nw = normalize(cross(dFdx(vWP), dFdy(vWP))); vec3 Tw = normalize(cross(vec3(0,1,0), Nw));
          vec3 rd = vec3(dot(Vw,Tw), Vw.y, max(.12,-dot(Vw,Nw))); vec2 f = fract(vST); rd.xy /= vec2(2.8, 3.2);
          vec3 rp = vec3(f, 0.), inv = 1./rd; vec3 tt = (step(0., rd)*vec3(1.,1.,1.25) - rp)*inv; tt.z = 1.25*inv.z*2.2;
          float t = min(tt.x, min(tt.y, tt.z)); vec3 hp = rp + rd*t;
          vec3 wallc = mix(vec3(.55,.5,.42), vec3(.36,.42,.46), rid); vec3 room = t==tt.y ? (rd.y>0. ? vec3(.7) : vec3(.28,.2,.14)) : t==tt.z ? wallc*(.55 + .45*step(.35, fract(hp.x*2.+rid))) : wallc*.7;
          room *= .22 * (1. - .4*clamp(hp.z,0.,1.));
          float cur = step(.5, fract(rid*7.)) * step(abs(f.x-.5), .24) * step(.5 - fract(rid*13.)*.3, abs(f.x-.5)*2.2); room = mix(room, vec3(.5,.47,.42)*.55, cur*.8);
          diffuseColor.rgb = mix(diffuseColor.rgb*.35, room, glass * (1.-smoothstep(60.,140.,camd))*.9);
          float on = step(.42, fract(rid*31.7)); vec3 warm = mix(vec3(1.,.62,.28), vec3(.95,.85,.7), step(.75, fract(rid*5.3)));
          totalEmissiveRadiance += uNight * glass * on * warm * mix(.5, room.r*4.+.25, 1.-smoothstep(40.,90.,camd)) * .9;
        }`);
  };
  m.customProgramCacheKey = () => (ground ? 'g' : 'w') + high; return m;
}

export async function makeMaterials(q, tick) {
  const S = q.tex, wn = Object.keys(L), gn = Object.keys(G), pause = () => new Promise(r => setTimeout(r));
  const w = bake(PAINT, wn, S, 1.1), g = bake(GROUND, gn, S, .8), n = wn.length + gn.length;
  for (let i = 0; i < n; i++) { i < wn.length ? w.step(i) : g.step(i - wn.length); if (i % 3 === 2) { tick(i / n); await pause(); } }
  const wall = arrayMaterial(w.done(q.aniso), false, q.high), ground = arrayMaterial(g.done(q.aniso), true, q.high);
  const sign = new THREE.MeshStandardMaterial({ map: signAtlas(q.tex > 256), roughness: .5, emissive: 0xffffff, emissiveIntensity: 0 }); sign.emissiveMap = sign.map;
  const mark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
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
  return { wall, ground, sign, mark, water, tex: null };
}
