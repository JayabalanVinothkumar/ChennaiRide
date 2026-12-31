// Turns one map tile into geometry. Runs off the main thread so riding never stutters.
import earcut from '../lib/earcut.js';
import { L, G, T, rng } from './layers.js';

class Buf {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.i = []; this.k = 0; }
  v(x, y, z, nx, ny, nz, u, v, c, l) { this.p.push(x, y, z); this.n.push(nx * 127, ny * 127, nz * 127, 0); this.u.push(u, v); this.c.push(c[0], c[1], c[2], 255); this.l.push(l); return this.k++; }
  // corners: left-bottom, right-bottom, right-top, left-top as seen from the front
  quad(a, b, c, d, n, u0, v0, u1, v1, col, l) {
    const k = this.k;
    this.v(...a, ...n, u0, v0, col, l); this.v(...b, ...n, u1, v0, col, l); this.v(...c, ...n, u1, v1, col, l); this.v(...d, ...n, u0, v1, col, l);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  out() {
    if (!this.i.length) return null;
    return { p: new Float32Array(this.p), n: new Int8Array(this.n), u: new Float32Array(this.u), c: new Uint8Array(this.c), l: new Uint8Array(this.l), i: this.k > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i) };
  }
}

const hex = s => { const n = parseInt(s.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const pal = a => a.map(hex);
const PAINT_IN = pal(['#e8dcc0', '#f0e6d2', '#f4f0e4', '#eeeade', '#e6e0d0', '#f7f4ea', '#e4d8c4', '#f0ead8', '#d9d4c8', '#f3c98b', '#e9a66b', '#f2d36b', '#9fd0c5', '#a9c9e8', '#d7b3d8', '#f1b7b0', '#b9d89a', '#f5f1e6', '#dcd6c8', '#c8dce0', '#e2876a', '#7fb8b0', '#efe0a0', '#ffffff', '#cfc4b0']);
const PAINT_DE = pal(['#e9dfc6', '#efe6d0', '#e3c98f', '#d9b98a', '#d6d2c4', '#c9c4b4', '#e7d3b1', '#dcc1a0', '#ece9df', '#cdbfa3', '#e2b98f', '#d0c9bb', '#bfc4b8', '#e8d6a6']);
const ROOF_DE = pal(['#a2523a', '#8d4632', '#6b3f34', '#4b4a4c', '#5a5554', '#b05c3f']);
const AWN = pal(['#d8483a', '#2b7a4b', '#1f5fa8', '#e0a126', '#7b3f98', '#e8e2d0', '#c23a6b']);
const WHITE = [255, 255, 255], shade = (c, f) => [Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f)];

function ring(r, st) {
  const o = []; let x = 0, z = 0;
  for (let i = 0; i < r.length; i += st) { x += r[i]; z += r[i + 1]; o.push([x / 10, z / 10, st > 2 ? r[i + 2] : 0]); }
  return o;
}
function fill(B, rings, y, layer, col, scale, ox, oz, yb) {   // flat polygon with holes, facing up
  const f = [], h = [];
  rings.forEach((r, i) => { if (i) h.push(f.length / 2); for (const p of r) f.push(p[0], p[1]); });
  const t = earcut(f, h), k = B.k;
  for (let i = 0; i < f.length; i += 2) B.v(f[i], yb ? yb(i / 2) : y, f[i + 1], 0, 1, 0, (f[i] + ox) * scale, (f[i + 1] + oz) * scale, col, layer);
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [t[i], t[i + 1], t[i + 2]];
    const s = (f[b * 2 + 1] - f[a * 2 + 1]) * (f[c * 2] - f[a * 2]) - (f[b * 2] - f[a * 2]) * (f[c * 2 + 1] - f[a * 2 + 1]);
    s > 0 ? B.i.push(k + a, k + b, k + c) : B.i.push(k + a, k + c, k + b);
  }
}
// box standing on a wall: o = origin on the wall, r = unit vector to the right, n = outward
function wbox(B, ox, oz, r, n, x0, x1, y0, y1, d0, d1, col, l, faces = 31, us = 1) {
  const P = (x, y, d) => [ox + r[0] * x + n[0] * d, y, oz + r[1] * x + n[1] * d], N = [n[0], 0, n[1]], R = [r[0], 0, r[1]];
  const w = (x1 - x0) * us, h = (y1 - y0) * us, d = (d1 - d0) * us;
  if (faces & 1) B.quad(P(x0, y0, d1), P(x1, y0, d1), P(x1, y1, d1), P(x0, y1, d1), N, 0, 0, w, h, col, l);
  if (faces & 2) B.quad(P(x0, y1, d1), P(x1, y1, d1), P(x1, y1, d0), P(x0, y1, d0), [0, 1, 0], 0, 0, w, d, col, l);
  if (faces & 4) B.quad(P(x0, y0, d0), P(x1, y0, d0), P(x1, y0, d1), P(x0, y0, d1), [0, -1, 0], 0, 0, w, d, shade(col, .8), l);
  if (faces & 8) B.quad(P(x0, y0, d0), P(x0, y0, d1), P(x0, y1, d1), P(x0, y1, d0), [-R[0], 0, -R[2]], 0, 0, d, h, col, l);
  if (faces & 16) B.quad(P(x1, y0, d1), P(x1, y0, d0), P(x1, y1, d0), P(x1, y1, d1), R, 0, 0, d, h, col, l);
}

function build({ city, i, j, data: t, lod }) {
  const IN = city === 'chennai', ox = i * T, oz = j * T, W = new Buf(), S = new Buf(), Gd = new Buf(), M = new Buf(), Wa = new Buf(), Ve = new Buf();
  const edges = [], KW = IN ? .22 : .32, FLIP = false;
  const dec = a => a.map(r => ring(r, 2));

  // ---- ground
  const flat = (k, y, l, c, s) => { for (const p of t[k] || []) fill(Gd, dec(p), y, l, c, s, ox, oz); };
  flat('b0', -.03, IN ? G.dirt : G.grass, IN ? [228, 219, 204] : [214, 214, 205], IN ? .16 : .22);
  flat('r', 0, G.asphalt, IN ? [216, 212, 206] : [205, 206, 210], .2);
  flat('g', .02, G.grass, IN ? [225, 220, 170] : [240, 245, 225], .22);
  flat('g2', .02, G.grass, IN ? [190, 190, 140] : [180, 190, 160], .2);
  flat('n', 0, G.sand, IN ? [250, 240, 222] : [235, 225, 205], .15);
  flat('p', .03, IN ? G.paver : G.cobble, WHITE, .4);
  for (const p of t.s || []) {
    const rs = dec(p); fill(Gd, rs, .14, IN ? G.paver : G.slab, WHITE, IN ? .5 : .5, ox, oz);
    if (lod > 0) rs.forEach((r, ri) => { let sa = 0; for (let a = 0; a < r.length; a++) { const q = r[(a + 1) % r.length]; sa += r[a][0] * q[1] - q[0] * r[a][1]; } const rv = sa > 0 !== ri > 0; for (let a = 0; a < r.length; a++) {
      let A = r[a], Bq = r[(a + 1) % r.length]; if (onEdge(A, Bq)) continue; if (rv === FLIP) [A, Bq] = [Bq, A];
      const dx = Bq[0] - A[0], dz = Bq[1] - A[1], q = Math.hypot(dx, dz); if (q < .02) continue;
      const nseg = IN && q > 1.6 && lod > 1 ? Math.min(60, Math.round(q / .8)) : 1;
      for (let s = 0; s < nseg; s++) {
        const f0 = s / nseg, f1 = (s + 1) / nseg, c = IN ? (s & 1 ? [40, 40, 42] : [235, 228, 205]) : [188, 186, 180];
        const a0 = [A[0] + dx * f0, A[1] + dz * f0], a1 = [A[0] + dx * f1, A[1] + dz * f1];
        const kx = dz / q * KW, kz = -dx / q * KW, n0 = s ? 0 : KW * .5, n1 = s === nseg - 1 ? KW * .5 : 0, ux = dx / q, uz = dz / q, e0 = [a0[0] + kx - ux * n0, a0[1] + kz - uz * n0], e1 = [a1[0] + kx + ux * n1, a1[1] + kz + uz * n1];
        Gd.quad([e1[0], -.02, e1[1]], [e0[0], -.02, e0[1]], [e0[0], .14, e0[1]], [e1[0], .14, e1[1]], [dz / q, 0, -dx / q], 0, 0, q / nseg * .5, .08, c, G.slab);
        Gd.quad([e1[0], .142, e1[1]], [e0[0], .142, e0[1]], [a0[0], .142, a0[1]], [a1[0], .142, a1[1]], [0, 1, 0], 0, 0, q / nseg * .5, .08, c, G.slab);
      }
    } });
  }
  for (const p of t.w || []) {
    const rs = dec(p); fill(Wa, rs, -1.7, 0, WHITE, 1, ox, oz);
    for (const r of rs) for (let a = 0; a < r.length; a++) {      // banks
      const A = r[a], Bq = r[(a + 1) % r.length]; if (onEdge(A, Bq)) continue;
      const dx = Bq[0] - A[0], dz = Bq[1] - A[1], q = Math.hypot(dx, dz); if (q < .05) continue;
      const nx = -dz / q, nz = dx / q, f = 1.6;
      Gd.quad([A[0] + nx * f, -2.2, A[1] + nz * f], [Bq[0] + nx * f, -2.2, Bq[1] + nz * f], [Bq[0], .02, Bq[1]], [A[0], .02, A[1]], [nx * .8, .6, nz * .8], 0, 0, q * .3, .8, IN ? [190, 178, 158] : [170, 165, 150], IN ? G.dirt : G.cobble);
    }
  }
  // ---- loose dirt along the edges of the streets: u = strength, v = 0 at the edge, 1 on the inner side
  if (lod > 0) for (const p of t.r || []) dec(p).forEach((r, ri) => {
    const n = r.length; let sa = 0; for (let a = 0; a < n; a++) { const q = r[(a + 1) % n]; sa += r[a][0] * q[1] - q[0] * r[a][1]; } const g = sa > 0 === !ri ? 1 : -1, w = IN ? 2.2 : .8, col = IN ? [226, 217, 202] : [150, 140, 124], ly = G.dirt, st = IN ? 255 : 170;
    const N = r.map((A, a) => { const q = r[(a + 1) % n], d = Math.hypot(q[0] - A[0], q[1] - A[1]) || 1; return [-(q[1] - A[1]) / d * g, (q[0] - A[0]) / d * g]; });
    for (let a = 0; a < n; a++) { const A = r[a], C = r[(a + 1) % n], q = Math.hypot(C[0] - A[0], C[1] - A[1]); if (onEdge(A, C) || q < .05) continue;
      const mit = (u, v) => { let x = u[0] + v[0], z = u[1] + v[1], l = Math.hypot(x, z); if (l < .3) return v; x /= l; z /= l; const k = Math.min(1.6, 1 / Math.max(.3, x * v[0] + z * v[1])); return [x * k, z * k]; }, m0 = mit(N[(a + n - 1) % n], N[a]), m1 = mit(N[a], N[(a + 1) % n]), k = Ve.k, s = st / 255;
      Ve.v(A[0], .006, A[1], 0, 1, 0, s, 0, col, ly); Ve.v(C[0], .006, C[1], 0, 1, 0, s, 0, col, ly); Ve.v(C[0] + m1[0] * w, .006, C[1] + m1[1] * w, 0, 1, 0, s, 1, col, ly); Ve.v(A[0] + m0[0] * w, .006, A[1] + m0[1] * w, 0, 1, 0, s, 1, col, ly);
      g > 0 ? Ve.i.push(k, k + 2, k + 1, k, k + 3, k + 2) : Ve.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  });
  // ---- lane markings
  if (lod > 0) for (const d of t.d || []) {
    const solid = 0, pts = []; for (let k = 1; k < d.length; k += 2) pts.push([d[k] / 10, d[k + 1] / 10]);
    let ph = 0; const on = IN ? 3 : 4, off = IN ? 5 : 6;
    for (let k = 0; k + 1 < pts.length; k++) {
      const [A, C] = [pts[k], pts[k + 1]], q = Math.hypot(C[0] - A[0], C[1] - A[1]); if (q < .01) continue;
      const ux = (C[0] - A[0]) / q, uz = (C[1] - A[1]) / q, h = .07; let s = -ph;
      while (s < q) {
        const a = Math.max(0, s), b = Math.min(q, s + on);
        if (b > a) { const P = (e, o) => [A[0] + ux * e - uz * o, .012, A[1] + uz * e + ux * o]; M.quad(P(a, h), P(b, h), P(b, -h), P(a, -h), [0, 1, 0], 0, 0, 1, 1, IN && d[0] ? [240, 200, 90] : [235, 235, 230], 0); }
        s += on + off;
      }
      ph = (ph + q) % (on + off);
    }
  }
  for (const b of t.br || []) {                                    // bridge parapets
    for (let k = 0; k + 3 < b.length; k += 2) {
      const A = [b[k] / 10, b[k + 1] / 10], C = [b[k + 2] / 10, b[k + 3] / 10], q = Math.hypot(C[0] - A[0], C[1] - A[1]); if (q < .1) continue;
      const r = [(C[0] - A[0]) / q, (C[1] - A[1]) / q], n = [-r[1], r[0]];
      wbox(W, A[0], A[1], r, n, 0, q, -1.2, .35, -.15, .15, [205, 200, 190], L.stucco, 31, .3); wbox(W, A[0], A[1], r, [-n[0], -n[1]], 0, q, -1.2, .35, .14, .15, [205, 200, 190], L.stucco, 1, .3);
      wbox(W, A[0], A[1], r, n, 0, q, .95, 1.08, -.09, .09, IN ? [230, 225, 210] : [90, 110, 100], L.stucco, 31, .3);
      if (lod > 1) for (let s = .5; s < q; s += 1.1) wbox(W, A[0], A[1], r, n, s - .06, s + .06, .3, .96, -.06, .06, IN ? [230, 225, 210] : [90, 110, 100], L.stucco, 27, .3);
      edges.push(A[0] + ox, A[1] + oz, C[0] + ox, C[1] + oz);
    }
  }

  const wall = (l, r, y0, y1, n, u, v0, v1, c, lay, B = W) => B.quad([l[0], y0, l[1]], [r[0], y0, r[1]], [r[0], y1, r[1]], [l[0], y1, l[1]], [n[0], 0, n[1]], 0, v0, u, v1, c, lay);
  const cols = (l, r, a, b, q) => [[l[0] + (r[0] - l[0]) * a / q, l[1] + (r[1] - l[1]) * a / q], [l[0] + (r[0] - l[0]) * b / q, l[1] + (r[1] - l[1]) * b / q]];
  const at = (p, y) => [p[0], y, p[1]];
  // ---- buildings
  t.b.forEach((b, bi) => {
    const R = rng((i * 73856093) ^ (j * 19349663) ^ (bi * 83492791)), h = b[0] / 10, cls = b[1], m = b[3] || {}, base = (m.m || 0) / 10, rs = b[2].map(r => ring(r, 3));
    let area = 0; const r0 = rs[0]; for (let k = 0; k < r0.length; k++) { const q = r0[(k + 1) % r0.length]; area += r0[k][0] * q[1] - q[0] * r0[k][1]; } area = Math.abs(area) / 2;
    if (lod === 0 && (area < 40 || h < 3.2 && !IN)) return;
    if (IN) house(b, bi, R, h, cls, m, base, rs, area); else haus(b, bi, R, h, cls, m, base, rs, area);
    if (base < 2.5) for (const r of rs) for (let k = 0; k < r.length; k++) { const q = r[(k + 1) % r.length]; edges.push(r[k][0] + ox, r[k][1] + oz, q[0] + ox, q[1] + oz); }
  });

  function eachEdge(rs, f) {
    for (const r of rs) for (let k = 0; k < r.length; k++) {
      const A = r[k], C = r[(k + 1) % r.length], dx = C[0] - A[0], dz = C[1] - A[1], q = Math.hypot(dx, dz); if (q < .05) continue;
      f(C, A, q, [-dx / q, -dz / q], [dz / q, -dx / q], A[2]);          // left corner, right corner, length, right, outward, flag
    }
  }

  function sign(C, r, n, x0, x1, y0, y1, cell, d = .12) {
    const P = (x, y) => [C[0] + r[0] * x + n[0] * d, y, C[1] + r[1] * x + n[1] * d], cu = (cell % 4) / 4, cv = 1 - Math.floor(cell / 4 + 1) / 16;
    S.quad(P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1), [n[0], 0, n[1]], cu + .002, cv + .002, cu + .248, cv + .0605, WHITE, 0);
  }

  // ================= Berlin
  function haus(b, bi, R, h, cls, m, base, rs, area) {
    const old = !m.o && (cls === 1 || cls === 0) && h > 12.5 && h < 25 && R() < .86, small = h < 11, shed = cls === 6 || area < 40;
    const paint = m.f && m.f[0] === '#' && m.f.length === 7 ? hex(m.f) : PAINT_DE[R() * PAINT_DE.length | 0], roofc = ROOF_DE[R() * ROOF_DE.length | 0];
    const fh = old ? 3.7 : 3.05, gh = shed ? h : cls === 3 && h > 5 ? 4.6 : old ? 4 : Math.min(h, 3.1), nf = shed ? 0 : Math.max(0, Math.round((h - base - gh) / fh)), eh = nf ? (h - base - gh) / nf : 0;
    const upper = shed ? L.stucco : cls === 3 && area > 700 ? L.curtain : cls === 5 ? L.brickGothic : cls === 4 ? (R() < .5 ? L.brickGothic : L.mod60) : old ? [L.altPediment, L.altLintel, L.altArch, L.altLintel][R() * 4 | 0] : L.mod60;
    const brick = upper === L.brickGothic, tint = brick ? WHITE : paint, bw = old ? 2.55 : cls === 3 ? 3.4 : 3;
    const blind = brick ? L.brick : L.stucco, balc = R(), rail = R() < .5, erker = old && R() < .55, trim = shade(paint, 1.12);
    let front = 0;
    eachEdge(rs, (C, A, q, r, n, f) => {
      const nb = Math.max(1, Math.round(q / bw)), y1 = base + gh, w = q / nb;
      if (!f || q < 1.3 || shed) { wall(C, A, base, h, n, q / 3, 0, (h - base) / 3, f ? tint : shade(paint, .82), shed && cls === 6 ? L.slats : blind); return; }
      const shop = f === 3 && (cls === 3 || (old && (bi * 7 + (q | 0)) % 10 < 6) || cls === 0 && h > 9);
      if (gh > 2.6 || nf === 0) {
        if (shop && base < 1) {
          wall(C, A, 0, y1, n, nb, 0, 1, WHITE, L.shopGlass);
          if (lod > 0) for (let a = 0; a < nb; a += 2) { const e = Math.min(nb, a + 2); if (e - a < 1 || w * (e - a) < 2) continue; sign(C, r, n, a * w + .15, e * w - .15, y1 - .95, y1 - .28, 32 + (R() * 28 | 0)); if (lod > 1 && R() < .4) awning(C, r, n, a * w + .2, e * w - .2, y1 - 1.05, 1.3); }
        } else if (f === 2 && base < 1 && lod > 0 && nb > 1) {
          const d = nb >> 1;
          if (d) { const [p, s] = cols(C, A, 0, d * w, q); wall(p, s, base, y1, n, d, 0, 1, tint, old ? L.altGround : upper); }
          { const [p, s] = cols(C, A, d * w, d * w + w, q); wall(p, s, base, y1, n, 1, 0, 1, tint, L.altEntry); if (lod > 1) { wbox(W, C[0], C[1], r, n, d * w + .3, d * w + w - .3, 0, .16, 0, .8, [170, 168, 160], L.stone, 31, .4); if (m.n) number(C, r, n, d * w + w + .15, 2.35, m.n); } }
          if (d + 1 < nb) { const [p, s] = cols(C, A, d * w + w, q, q); wall(p, s, base, y1, n, nb - d - 1, 0, 1, tint, old ? L.altGround : upper); }
        } else wall(C, A, base, y1, n, nb, 0, 1, tint, old ? L.altGround : cls === 3 && f === 3 ? L.shopGlass : upper);
      }
      if (nf) wall(C, A, y1, h, n, nb, 0, nf, tint, upper);
      if (lod < 1) return;
      if (old && f > 1) {
        wbox(W, C[0], C[1], r, n, 0, q, y1 - .22, y1 + .06, 0, .2, trim, L.stucco, 7, .3);
        wbox(W, C[0], C[1], r, n, 0, q, h - .55, h - .18, 0, .3, trim, L.stucco, 7, .3); wbox(W, C[0], C[1], r, n, -.1, q + .1, h - .2, h + .08, 0, .55, trim, L.stucco, 31, .3);
      }
      if (lod < 2 || f < 1 || q < 5) return;
      if (old && f > 1 && front++ < 3 && nf > 1) {
        // projecting bays and stacked balconies, the signature of the street
        const slots = q > 17 ? [Math.round(nb * .22), Math.round(nb * .78) - 1] : [nb >> 1];
        for (const s of slots) {
          const x0 = s * w - .15, x1 = Math.min(q - .2, (s + 1) * w + (erker ? w * .5 : .15));
          if (erker) {
            const top = h + (R() < .45 ? 1.9 : -.2), B0 = y1 + .05, d = .95, P = (x, dd) => [C[0] + r[0] * x + n[0] * dd, C[1] + r[1] * x + n[1] * dd];
            wall(P(x0, d), P(x1, d), B0, h - .2, n, Math.max(1, Math.round((x1 - x0) / w)), 0, nf, tint, upper);
            wall(P(x0, 0), P(x0, d), B0, h - .2, [-r[0], -r[1]], .4, 0, nf, tint, L.stucco); wall(P(x1, d), P(x1, 0), B0, h - .2, r, .4, 0, nf, tint, L.stucco);
            wbox(W, C[0], C[1], r, n, x0 - .06, x1 + .06, B0 - .3, B0, 0, d + .08, trim, L.stucco, 31, .3); wbox(W, C[0], C[1], r, n, x0 - .1, x1 + .1, h - .25, h + .02, 0, d + .2, trim, L.stucco, 31, .3);
            if (top > h) { // curved gable as on the corner houses of Lepsiusstraße
              const mid = (x0 + x1) / 2, hw = (x1 - x0) / 2, seg = 8; let k = W.k; W.v(...at(P(mid, d - .15), h), n[0], 0, n[1], 0, 0, trim, L.stucco);
              for (let e = 0; e <= seg; e++) { const an = Math.PI * e / seg; W.v(...at(P(mid + Math.cos(an) * hw, d - .15), h + Math.sin(an) * hw * .95), n[0], 0, n[1], Math.cos(an), Math.sin(an), trim, L.stucco); }
              for (let e = 0; e < seg; e++) W.i.push(k, k + 1 + e, k + 2 + e);
              for (let e = 0; e < seg; e++) { const a0 = Math.PI * e / seg, a1 = Math.PI * (e + 1) / seg, p0 = P(mid + Math.cos(a0) * hw, d), p1 = P(mid + Math.cos(a1) * hw, d), q0 = P(mid + Math.cos(a0) * hw, d - 1.6), q1 = P(mid + Math.cos(a1) * hw, d - 1.6), Y0 = h + Math.sin(a0) * hw * .95, Y1 = h + Math.sin(a1) * hw * .95; W.quad(at(p1, Y1), at(p0, Y0), at(q0, Y0), at(q1, Y1), [0, 1, 0], 0, 0, 1, 1, roofc, L.bitumen); }
            }
          }
          const bs = erker ? s + 2 : s; if (bs * w + w > q - .3) continue;
          if (balc < .8) for (let e = 0; e < nf; e++) balcony(C, r, n, bs * w + .1, bs * w + w - .1 + (erker ? 0 : w * .4), y1 + e * eh, 1.2, rail, trim);
        }
      } else if (!old && cls < 3 && nf && f && (m.q || R() < .6)) for (let e = 0; e < nf; e++) for (let s = 1; s < nb; s += 3) balcony(C, r, n, s * w, s * w + w * 1.2, y1 + e * eh, 1.3, false, m.q ? hex(m.q) : shade(paint, .95));
      if (f === 2 && cls !== 3 && !shed && h > 6 && lod > 1) {     // front garden hedge
        const d = 2.1, half = q / 2; wbox(W, C[0], C[1], r, n, .4, half - 1.3, 0, 1.05, d, d + .55, [235, 240, 225], L.hedge, 31, .5); wbox(W, C[0], C[1], r, n, half + 1.3 + w * .5, q - .4, 0, 1.05, d, d + .55, [235, 240, 225], L.hedge, 31, .5);
      }
    });
    if (m.r) {
      const rh = m.r[0] / 10, inner = m.r.slice(1).map(r => ring(r, 2)), all = [...rs, ...inner.slice(0, 1)], f = [], hs = [], yy = [];
      rs.forEach((r, k) => { if (k) hs.push(f.length / 2); for (const p of r) { f.push(p[0], p[1]); yy.push(h); } });
      hs.push(f.length / 2); for (const p of inner[0]) { f.push(p[0], p[1]); yy.push(h + rh); }
      const tr = earcut(f, hs), tiled = roofc[0] > 100;
      for (let k = 0; k < tr.length; k += 3) {
        const P = [0, 1, 2].map(e => { const a = tr[k + e]; return [f[a * 2], yy[a], f[a * 2 + 1]]; });
        slope(P, tiled ? L.tiles : L.bitumen, roofc);
      }
      fill(W, inner, h + rh, L.bitumen, small ? roofc : [120, 118, 115], .25, 0, 0);
      if (lod > 0 && !small) eachEdge([rs[0]], (C, A, q, r, n, fl) => {
        if (fl < 1 || q < 7) return;
        for (let x = 2.4; x < q - 2.4; x += 3.6) if (R() < .7) {   // dormers
          const y = h + .35, dd = -.7; wbox(W, C[0], C[1], r, n, x - .75, x + .75, y, y + 1.7, dd - 2.2, dd, shade(paint, .95), L.stucco, 26, .3);
          const P = (e, v) => [C[0] + r[0] * e + n[0] * (dd + .02), v, C[1] + r[1] * e + n[1] * (dd + .02)];
          W.quad(P(x - .75, y), P(x + .75, y), P(x + .75, y + 1.7), P(x - .75, y + 1.7), [n[0], 0, n[1]], .18, .15, .82, .95, shade(paint, .95), L.mod60);
          wbox(W, C[0], C[1], r, n, x - .9, x + .9, y + 1.7, y + 1.85, dd - 2.3, dd + .15, roofc, L.bitumen, 31, .3);
        }
      });
      if (lod > 0) { const p = inner[0][0]; for (let k = 0; k < (small ? 1 : 3); k++) { const c = inner[0][(k * 3) % inner[0].length], g = [(c[0] * 3 + p[0]) / 4, (c[1] * 3 + p[1]) / 4]; wbox(W, g[0], g[1], [1, 0], [0, 1], -.5, .5, h + rh - .6, h + rh + 1.3, -.35, .35, [170, 110, 90], L.brick, 27, .5); wbox(W, g[0], g[1], [1, 0], [0, -1], -.5, .5, h + rh - .6, h + rh + 1.3, .34, .35, [170, 110, 90], L.brick, 1, .5); } }
    } else {
      fill(W, rs, h, L.bitumen, cls === 6 ? [130, 128, 122] : [165, 163, 158], .2, 0, 0);
      if (lod > 0 && !shed && h > 7) parapet(rs, h, .5, shade(tint, .9));
      if (lod > 1 && area > 500) for (let k = 0; k < Math.min(9, area / 400); k++) roofbox(rs[0], h, R, [190, 192, 194]);
    }
  }
  function slope(P, lay, col) {
    const [a, b, c] = P, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 1e-6) return;
    let o = [0, 1, 2]; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; o = [0, 2, 1]; } nx /= l; ny /= l; nz /= l;
    const hl = Math.hypot(nx, nz), tx = hl > .01 ? [-nz / hl, nx / hl] : [1, 0], k = W.k;
    for (const e of o) { const p = P[e], u = p[0] * tx[0] + p[2] * tx[1], v = hl > .01 ? p[1] / hl : p[0] * -tx[1] + p[2] * tx[0]; W.v(...p, nx, ny, nz, u * .4, v * .4, col, lay); }
    W.i.push(k, k + 1, k + 2);
  }
  function number(C, r, n, x, y, s) {
    const d = s.replace(/\D/g, ''), w = .2; wbox(W, C[0], C[1], r, n, x - .06, x + d.length * w + .06, y - .04, y + .34, 0, .05, [245, 245, 240], L.stucco, 31, .3);
    [...d].forEach((c, k) => { const cu = +c / 16, P = (e, v) => [C[0] + r[0] * e + n[0] * .06, v, C[1] + r[1] * e + n[1] * .06]; S.quad(P(x + k * w, y), P(x + k * w + w, y), P(x + k * w + w, y + .3), P(x + k * w, y + .3), [n[0], 0, n[1]], cu, .001, cu + 1 / 16, .0605, WHITE, 0); });
  }
  function balcony(C, r, n, x0, x1, y, d, rail, col) {
    wbox(W, C[0], C[1], r, n, x0, x1, y - .16, y, 0, d, col, L.stucco, 31, .3);
    if (rail) {
      for (const Y of [.45, .95]) wbox(W, C[0], C[1], r, n, x0, x1, y + Y, y + Y + .05, d - .05, d, [40, 42, 44], L.stone, 3, .3);
      for (let x = x0; x <= x1 + .01; x += (x1 - x0) / 9) wbox(W, C[0], C[1], r, n, x - .012, x + .012, y, y + .95, d - .04, d, [40, 42, 44], L.stone, 1, .3);
      wbox(W, C[0], C[1], r, n, x0, x0 + .04, y + .9, y + .97, 0, d, [40, 42, 44], L.stone, 27, .3); wbox(W, C[0], C[1], r, n, x1 - .04, x1, y + .9, y + .97, 0, d, [40, 42, 44], L.stone, 27, .3);
    } else { wbox(W, C[0], C[1], r, n, x0, x1, y, y + .95, d - .1, d, col, L.stucco, 7, .3); wbox(W, C[0], C[1], r, n, x0, x0 + .1, y, y + .95, 0, d, col, L.stucco, 27, .3); wbox(W, C[0], C[1], r, n, x1 - .1, x1, y, y + .95, 0, d, col, L.stucco, 27, .3); wbox(W, C[0], C[1], r, [-n[0], -n[1]], x0 + .1, x1 - .1, y, y + .95, -d + .1, -d + .11, shade(col, .85), L.stucco, 1, .3); }
    if ((x0 * 13 + y * 7 | 0) % 3 === 0) wbox(W, C[0], C[1], r, n, x0 + .15, x1 - .15, y + .8, y + 1.15, d - .05, d + .22, [225, 150 + (y * 30 | 0) % 90, 160], L.hedge, 31, .8);
  }
  function awning(C, r, n, x0, x1, y, d) {
    const P = (x, Y, dd) => [C[0] + r[0] * x + n[0] * dd, Y, C[1] + r[1] * x + n[1] * dd], c = AWN[(x0 * 31 + y * 17 + C[0] * 3 | 0) % AWN.length] || AWN[0], N = [n[0] * .5, .86, n[1] * .5];
    W.quad(P(x0, y - .55, d), P(x1, y - .55, d), P(x1, y, 0), P(x0, y, 0), N, 0, 0, (x1 - x0) * .6, .8, c, L.stucco); W.quad(P(x1, y - .57, d), P(x0, y - .57, d), P(x0, y - .02, 0), P(x1, y - .02, 0), [0, -1, 0], 0, 0, 1, 1, shade(c, .6), L.stucco);
    W.quad(P(x0, y - .8, d), P(x1, y - .8, d), P(x1, y - .55, d), P(x0, y - .55, d), [n[0], 0, n[1]], 0, 0, 1, .2, shade(c, .92), L.stucco);
  }
  function parapet(rs, h, ph, col) {
    eachEdge(rs, (C, A, q, r, n) => { wall(C, A, h, h + ph, n, q / 3, 0, ph / 3, col, L.stucco); if (lod > 1) { wbox(W, C[0], C[1], r, n, 0, q, h + ph - .01, h + ph, -.2, 0, shade(col, 1.05), L.stucco, 2, .3); const I = (p, d) => [p[0] - n[0] * d, p[1] - n[1] * d]; wall(I(A, .2), I(C, .2), h, h + ph, [-n[0], -n[1]], q / 3, 0, ph / 3, shade(col, .9), L.stucco); } });
  }
  function inside(r) { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; }
  function roofbox(r, h, R, col) { const c = inside(r), p = r[R() * r.length | 0], f = .25 + R() * .5, x = c[0] + (p[0] - c[0]) * f, z = c[1] + (p[1] - c[1]) * f, w = .8 + R() * 1.4, H = .8 + R(); for (const [a, n] of [[[1, 0], [0, 1]], [[-1, 0], [0, -1]]]) wbox(W, x, z, a, n, -w, w, h, h + H, a[0] > 0 ? -w * .6 : w * .59, w * .6, col, L.corrugated, a[0] > 0 ? 27 : 1, .5); }

  // ================= Chennai
  function house(b, bi, R, h, cls, m, base, rs, area) {
    const paint = m.f && m.f.length === 7 ? hex(m.f) : PAINT_IN[R() * PAINT_IN.length | 0], second = PAINT_IN[R() * PAINT_IN.length | 0], hut = h < 4.6 && area < 90, shed = cls === 6, big = area > 900 && h > 12, com = cls === 3 || big && R() < .5;
    const nf = Math.max(1, Math.round((h - base - .9) / 3.2)), top = shed || hut ? h : h - .9, eh = (top - base) / nf, bw = com ? 3.2 : 2.9;
    const upper = com ? L.inStrip : cls === 4 ? (R() < .3 ? L.inArch : L.inWindow) : [L.inWindow, L.inWindow, L.inShutter, L.inBalcony][R() * 4 | 0], tint = com ? shade(paint, .95) : paint, tiled = m.r && hut;
    let fr = 0;
    eachEdge(rs, (C, A, q, r, n, f) => {
      const nb = Math.max(1, Math.round(q / bw)), w = q / nb;
      if (!f || q < 1.3 || shed) { wall(C, A, base, top, n, q / 3, 0, (top - base) / 3, shade(paint, f ? 1 : .85), shed ? L.corrugated : L.plaster); return; }
      const y1 = base + eh, shop = f === 3 && base < 1 && (R() < .84);
      if (shop) {
        let a = 0; while (a < nb) {
          const e = Math.min(nb, a + 1 + (R() * 2 | 0)), [p, s] = cols(C, A, a * w, e * w, q), rl = R();
          wall(p, s, 0, y1, n, e - a, 0, 1, rl < .28 ? AWN[R() * 7 | 0] : WHITE, rl < .28 ? L.inRoll : rl < .8 ? L.inShop : L.shopGlass);
          if (lod > 0) { sign(C, r, n, a * w + .08, e * w - .08, y1 - .95, y1 + .1, R() * 32 | 0, .35); if (lod > 1) { wbox(W, C[0], C[1], r, n, a * w + .06, e * w - .06, y1 - .97, y1 + .12, 0, .34, [90, 90, 95], L.stucco, 30, .3); if (R() < .5) awning(C, r, n, a * w + .1, e * w - .1, y1 - 1, 1.5); } }
          a = e;
        }
      } else wall(C, A, base, y1, n, nb, 0, 1, tint, hut ? L.inGround : f > 1 ? L.inGround : upper);
      if (nf > 1) wall(C, A, y1, top, n, nb, 0, nf - 1, tint, upper);
      if (lod < 1 || q < 3) return;
      const band = shade(second, .95);
      if (f > 1 && !com && nf > 1) for (let e = 1; e < nf; e++) wbox(W, C[0], C[1], r, n, 0, q, y1 + (e - 1) * eh - .1, y1 + (e - 1) * eh + .08, 0, .12, band, L.stucco, 7, .3);
      if (lod < 2) return;
      if (!com && !hut) {                                          // concrete sunshades over each window
        for (let e = shop ? 1 : 0; e < nf && e < 7; e++) for (let s = 0; s < nb && s < 14; s++) wbox(W, C[0], C[1], r, n, s * w + w * .2, s * w + w * .8, base + e * eh + eh * .77, base + e * eh + eh * .77 + .09, 0, .55, shade(paint, .92), L.plaster, 31, .3);
      }
      if (f > 1 && fr++ < 2 && nf > 1 && !com && q > 5) {
        const s0 = R() * nb | 0, wide = R() < .5, x0 = wide ? .15 : s0 * w, x1 = wide ? q - .15 : Math.min(q - .1, s0 * w + w * 1.4), rail = R() < .55;
        for (let e = 1; e < nf && e < 9; e++) balcony(C, r, n, x0, x1, base + e * eh, 1.15, rail, band);
        if (wide && R() < .5) for (const x of [x0 + .15, x1 - .15]) wbox(W, C[0], C[1], r, n, x - .13, x + .13, 0, top, .85, 1.1, band, L.plaster, 27, .3);
      }
      if (com || nf > 2) for (let k = 0; k < 3; k++) if (R() < .5) { const s = R() * nb | 0, e = 1 + (R() * (nf - 1) | 0); wbox(W, C[0], C[1], r, n, s * w + .1, s * w + .95, base + e * eh + .15, base + e * eh + .75, .05, .4, [225, 225, 220], L.slats, 31, .8); }
    });
    if (tiled) {
      const rh = m.r[0] / 10, inn = ring(m.r[1], 2), f = [], yy = []; for (const p of rs[0]) { f.push(p[0], p[1]); yy.push(h - .1); } const hs = [f.length / 2]; for (const p of inn) { f.push(p[0], p[1]); yy.push(h + rh); }
      const tr = earcut(f, hs); for (let k = 0; k < tr.length; k += 3) slope([0, 1, 2].map(e => { const a = tr[k + e]; return [f[a * 2], yy[a], f[a * 2 + 1]]; }), L.tiles, [165, 82, 56]); fill(W, [inn], h + rh, L.tiles, [165, 82, 56], .4, 0, 0); return;
    }
    fill(W, rs, top, shed || hut && R() < .5 ? L.corrugated : L.inTerrace, shed ? [170, 175, 180] : hut ? [185, 180, 172] : [215, 208, 196], .22, 0, 0);
    if (shed || hut || lod < 1) return;
    parapet(rs, top, .9, shade(paint, .96));
    if (area > 45) {
      const c = inside(rs[0]), p = rs[0][R() * rs[0].length | 0], x = (c[0] + p[0]) / 2, z = (c[1] + p[1]) / 2;
      for (const [a, n, s] of [[[1, 0], [0, 1], 0], [[-1, 0], [0, -1], 1]]) wbox(W, x, z, a, n, -1.4, 1.4, top, top + 2.4, s ? 1.09 : -1.1, 1.1, shade(paint, .95), L.plaster, s ? 1 : 27, .3);
      const k = 1 + (area > 200) + (area > 600); for (let e = 0; e < k; e++) { const q = rs[0][R() * rs[0].length | 0], tx = c[0] + (q[0] - c[0]) * .55, tz = c[1] + (q[1] - c[1]) * .55; tank(tx, tz, R() < .5 && lod > 1 ? top + .9 : top, lod > 1 ? 10 : 6, R() < .8 ? [34, 34, 38] : [215, 212, 200]); }
      if (lod > 1 && R() < .5) for (let e = 0; e < 5; e++) { const x0 = x + 2 + e * .7; wbox(W, x0, z, [1, 0], [0, 1], -.02, .02, top, top + 1.2, 0, .05, [70, 70, 70], L.stone, 1, .3); }
    }
    if (h > 11 && area > 220 && R() < .16) {                        // hoardings
      let best = null; eachEdge([rs[0]], (C, A, q, r, n, f) => { if (f === 3 && q > 8 && (!best || q > best[2])) best = [C, A, q, r, n]; });
      if (best) { const [C, , q, r, n] = best, w = Math.min(q - 1, 12), x = (q - w) / 2; sign(C, r, n, x, x + w, h + 1, h + 1 + w * .28, R() * 32 | 0, -.6); wbox(W, C[0], C[1], r, [-n[0], -n[1]], x, x + w, h + 1, h + 1 + w * .28, .62, .7, [80, 82, 85], L.corrugated, 1, .5); for (let k = 0; k < 4; k++) wbox(W, C[0], C[1], r, n, x + k * w / 3 - .06, x + k * w / 3 + .06, h - .9, h + 1, -.75, -.63, [80, 82, 85], L.stone, 27, .3); }
    }
  }
  function tank(x, z, y, s, c) {
    const r = .62, H = 1.35; for (let k = 0; k < s; k++) { const a = k / s * 6.2832, b = (k + 1) / s * 6.2832, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      W.quad([x + cb * r, y, z + sb * r], [x + ca * r, y, z + sa * r], [x + ca * r, y + H, z + sa * r], [x + cb * r, y + H, z + sb * r], [(ca + cb) / 2, 0, (sa + sb) / 2], 0, 0, .3, .5, c, L.slats);
      W.quad([x + cb * r, y + H, z + sb * r], [x + ca * r, y + H, z + sa * r], [x + ca * .2, y + H + .3, z + sa * .2], [x + cb * .2, y + H + .3, z + sb * .2], [ca * .4, .9, sa * .4], 0, 0, .3, .2, c, L.stucco); }
  }
  const o = { wall: W.out(), sign: S.out(), ground: Gd.out(), mark: M.out(), verge: Ve.out(), water: Wa.out(), edges: new Float32Array(edges) };
  return o;
}
function onEdge(a, b) { const e = .12; return (a[0] < e && b[0] < e) || (a[0] > T - e && b[0] > T - e) || (a[1] < e && b[1] < e) || (a[1] > T - e && b[1] > T - e); }

onmessage = ({ data }) => {
  try {
    const r = build(data), tr = []; for (const k in r) { const g = r[k]; if (!g) continue; if (g.buffer) tr.push(g.buffer); else for (const a in g) tr.push(g[a].buffer); }
    postMessage({ id: data.id, ...r }, tr);
  } catch (e) { postMessage({ id: data.id, error: e.stack }); }
};
