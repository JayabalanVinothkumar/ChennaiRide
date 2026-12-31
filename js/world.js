// Streams the city around the rider and answers questions about it: road, height, walls, water.
import * as THREE from 'three';
import { Signs } from './signs.js';
import { Greens } from './greens.js';
import { L, G, T, rng } from './layers.js';
import { LB } from './buf.js';
import { buildLandmarks } from './landmarks.js';
import { leafTexture, leafMaterial, propMaterial } from './models.js';

const CARS = ['#e9e9e6', '#dddddc', '#a9adb0', '#7d8286', '#121315', '#5e1518', '#1a2f52', '#2f5273', '#c9c1b0', '#4a4e52', '#e4e4e2', '#1c3a30', '#8a2a1e', '#b3b6b8', '#1d1f22', '#55242c'].map(c => new THREE.Color(c)), WHITE = new THREE.Color(1, 1, 1);
const BRIGHT = ['#d8452e', '#1f6fb5', '#f0b323', '#2e8b57', '#f2efe6', '#7a3f9a', '#e07a2f', '#2aa0a8', '#c2255c', '#3a3f45', '#e8d44a', '#4c6ef5', '#b5d334', '#8c1d18', '#ffffff', '#111418'].map(c => new THREE.Color(c));
const ring = r => { const o = new Float32Array(r.length); let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { o[i] = (x += r[i]) / 10; o[i + 1] = (z += r[i + 1]) / 10; } return o; };
const inRing = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
const inPoly = (p, x, z) => p.length && inRing(p[0], x, z) && !p.slice(1).some(h => inRing(h, x, z));
export const polyList = a => (a || []).map(p => p.map(ring));

class Pool {
  constructor(scene, geo, mat, cap, shadow, depth) { this.m = new THREE.InstancedMesh(geo, mat, cap); this.m.frustumCulled = false; this.m.castShadow = shadow; this.m.receiveShadow = true; if (depth) this.m.customDepthMaterial = depth; this.cap = cap; this.n = 0; this.m.count = 0; scene.add(this.m); }
  add(M, col) { if (this.n >= this.cap) return; this.m.setMatrixAt(this.n, M); if (col) this.m.setColorAt(this.n, col); this.n++; }
  flush() { this.m.count = this.n; this.m.visible = this.n > 0; this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; this.n = 0; }
}

export class World {
  constructor(city, ix, mats, models, q, scene) {
    Object.assign(this, { city, ix, mats, models, q, IN: city === 'chennai' }); this.root = new THREE.Group(); scene.add(this.root);
    this.tiles = new Map(); this.jobs = new Map(); this.id = 0; this.px = 1e9; this.pz = 1e9; this.loads = 0;
    this.workers = Array.from({ length: q.workers }, () => { const w = new Worker(new URL('./tile-worker.js', import.meta.url), { type: 'module' }); w.busy = 0; w.onmessage = e => { w.busy--; this.built(e.data); }; w.onerror = e => console.error('worker', e.message); return w; });
    this.graph(); this.decks(); this.pools(); this.ground0();
    for (const [k, g] of buildLandmarks(ix.lm, (k, l) => this.face(k, l))) { const m = new THREE.Mesh(g, mats.wall); m.castShadow = m.receiveShadow = true; m.name = k; this.root.add(m); this.block(ix.lm[k], k); }
    this.signs = new Signs(this); this.greens = new Greens(this, q);
  }
  dispose() { this.workers.forEach(w => w.terminate()); this.root.traverse(o => { if (o.geometry && !o.keep) o.geometry.dispose(); }); this.root.removeFromParent(); this.dead = 1; }

  // ---------------------------------------------------------------- roads
  graph() {
    const ix = this.ix; this.E = ix.edges.map((e, i) => { const r = e[6], n = r.length / 2, p = new Float32Array(n * 2), s = new Float32Array(n); let x = 0, z = 0; for (let k = 0; k < n; k++) { x += r[k * 2]; z += r[k * 2 + 1]; p[k * 2] = x / 2; p[k * 2 + 1] = z / 2; if (k) s[k] = s[k - 1] + Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]); } return { i, c: e[0], w: e[1] / 2, ow: e[2], nm: e[3], a: e[4], b: e[5], p, s, len: s[n - 1] }; });
    this.N = []; for (const e of this.E) { (this.N[e.a] ||= []).push(e); (this.N[e.b] ||= []).push(e); }
    this.grid = new Map(); for (const e of this.E) for (let k = 0; k + 1 < e.s.length; k++) { const p = e.p, x0 = p[k * 2], z0 = p[k * 2 + 1], x1 = p[k * 2 + 2], z1 = p[k * 2 + 3]; for (let i = Math.min(x0, x1) >> 6; i <= Math.max(x0, x1) >> 6; i++) for (let j = Math.min(z0, z1) >> 6; j <= Math.max(z0, z1) >> 6; j++) { const key = i * 65536 + j; let g = this.grid.get(key); g || this.grid.set(key, g = []); g.push(e, k); } }
    ix.edges = null;
  }
  sample(e, d, o) { const s = e.s, n = s.length; d = Math.max(0, Math.min(e.len, d)); let k = 0; while (k < n - 2 && s[k + 1] < d) k++; const q = s[k + 1] - s[k] || 1, f = (d - s[k]) / q, p = e.p, i = k * 2; o.dx = (p[i + 2] - p[i]) / q; o.dz = (p[i + 3] - p[i + 1]) / q; o.x = p[i] + (p[i + 2] - p[i]) * f; o.z = p[i + 1] + (p[i + 3] - p[i + 1]) * f; return o; }
  nearest(x, z, max = 60, ok) {
    let best = null, bd = max; const R = Math.ceil(max / 64), i0 = x >> 6, j0 = z >> 6;
    for (let i = i0 - R; i <= i0 + R; i++) for (let j = j0 - R; j <= j0 + R; j++) { const g = this.grid.get(i * 65536 + j); if (!g) continue; for (let n = 0; n < g.length; n += 2) { const e = g[n], k = g[n + 1]; if (ok && !ok(e)) continue; const p = e.p, ax = p[k * 2], az = p[k * 2 + 1], dx = p[k * 2 + 2] - ax, dz = p[k * 2 + 3] - az, l2 = dx * dx + dz * dz || 1, f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), X = ax + dx * f, Z = az + dz * f, d = Math.hypot(x - X, z - Z); if (d < bd) { const l = Math.sqrt(l2); bd = d; best = { e, d, x: X, z: Z, dx: dx / l, dz: dz / l, s: e.s[k] + l * f }; } } }
    return best;
  }
  name(e) { return e && this.ix.names[e.nm] || ['', '']; }
  // A* over the street graph
  route(ax, az, bx, bz) {
    const ok = e => e.c > 0 && e.c < 10, A = this.nearest(ax, az, 200, ok), B = this.nearest(bx, bz, 260, ok); if (!A || !B) return null;
    if (A.e === B.e) return [[A.x, A.z], [B.x, B.z]];
    const pos = n => { const e = this.N[n][0], q = e.a === n ? 0 : e.p.length - 2; return [e.p[q], e.p[q + 1]]; }, g = new Map(), from = new Map(), H = [], push = (n, f) => { let i = H.length; H.push([f, n]); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break;[H[p], H[i]] = [H[i], H[p]]; i = p; } }, pop = () => { const r = H[0], l = H.pop(); if (H.length) { H[0] = l; let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break;[H[c], H[i]] = [H[i], H[c]]; i = c; } } return r; };
    const h = n => { const p = pos(n); return Math.hypot(p[0] - bx, p[1] - bz); }, cost = [9, 1, .92, .92, .95, 1, 1.05, 1.1, 1.05, 1.35, 1.5];
    for (const [n, d] of [[A.e.a, A.s], [A.e.b, A.e.len - A.s]]) { g.set(n, d); push(n, d + h(n)); }
    const done = new Set(); let end = null; while (H.length) { const [, n] = pop(); if (done.has(n)) continue; done.add(n); if (n === B.e.a || n === B.e.b) { end = n; break; } for (const e of this.N[n]) { if (e.c === 0) continue; const m = e.a === n ? e.b : e.a, d = g.get(n) + e.len * cost[e.c]; if (d < (g.get(m) ?? 1e9)) { g.set(m, d); from.set(m, [n, e]); push(m, d + h(m) * .92); } } }
    if (end === null) return null; const out = []; let n = end; const seg = []; while (from.has(n)) { const [p, e] = from.get(n); seg.push([e, e.a === p]); n = p; } seg.reverse(); out.push([A.x, A.z]); { const e = A.e, fw = n === e.b; for (let k = 0; k < e.s.length; k++) { const q = fw ? k : e.s.length - 1 - k; if (fw ? e.s[q] > A.s : e.s[q] < A.s) out.push([e.p[q * 2], e.p[q * 2 + 1]]); } }
    for (const [e, fw] of seg) for (let k = 0; k < e.s.length; k++) { const q = fw ? k : e.s.length - 1 - k; out.push([e.p[q * 2], e.p[q * 2 + 1]]); }
    { const e = B.e, fw = end === e.a; for (let k = 0; k < e.s.length; k++) { const q = fw ? k : e.s.length - 1 - k; if (fw ? e.s[q] < B.s : e.s[q] > B.s) out.push([e.p[q * 2], e.p[q * 2 + 1]]); } out.push([B.x, B.z]); }
    return out.filter((p, i) => !i || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > .3);
  }
  face(k, l) {
    if (k === 'kapali') return l.a; const r = this.nearest(l.x, l.z, 220, e => e.c < 9 && e.c > 0); if (!r) return l.a || 0;
    if (k === 'napier' || k === 'marmalong') return Math.atan2(-r.dz, r.dx) + (k === 'marmalong' ? Math.PI / 2 : 0);
    const to = Math.atan2(r.x - l.x, r.z - l.z); if (!l.a) return to; const c = ['santhome', 'matth', 'rosen', 'littlemount'].includes(k) ? Math.PI / 2 : 0, d = Math.cos(to - l.a - (k === 'littlemount' ? 0 : c)); return d < 0 ? l.a + Math.PI : l.a;
  }
  block(l, k) { // walls of a landmark for collisions
    this.lmWalls ||= []; if (l.type === 'spot') return; const box = (cx, cz, w, d) => { const c = Math.cos(l.face), s = Math.sin(l.face), P = (x, z) => [l.x + (cx + x) * c + (cz + z) * s, l.z - (cx + x) * s + (cz + z) * c], q = [P(-w / 2, -d / 2), P(w / 2, -d / 2), P(w / 2, d / 2), P(-w / 2, d / 2)]; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; this.lmWalls.push(a[0], a[1], b[0], b[1]); } };
    if (['napier', 'marmalong', 'saimarket', 'anna', 'mgr', 'fort'].includes(k)) return; if (k === 'bierpinsel') return box(0, 0, 7, 9); if (k === 'warmem') return box(0, 0, 24, 24); if (k === 'light') return box(0, 0, 24, 15); if (k === 'sairail') { box(0, 8, l.w * 2.4, 5); return box(0, -8, l.w * 2.4, 5); } if (['matth', 'rosen', 'santhome'].includes(k)) return box(0, 0, Math.max(l.w, 40), 18); if (l.type === 'temple') return box(0, 0, Math.max(30, Math.max(l.w, l.d) + 6), Math.max(24, Math.min(l.w, l.d) + 6)); box(0, 0, l.w || 20, l.d || 20);
  }

  // ---------------------------------------------------------------- flyovers, viaducts, railway lines
  decks() {
    const ch = new Map(); this.dg = new Map(); this.rails = []; const cc = this.IN ? '#cfc9bb' : '#b9b8b2';
    for (const [w10, kind, raw, roof] of this.ix.decks) {
      const w = w10 / 10, P = []; for (let i = 0; i < raw.length; i += 3) P.push([raw[i] / 10, raw[i + 1] / 10, raw[i + 2] / 10]); if (P.length < 2) continue; if (kind === 3) { this.underpass(w, P, roof[0] / 10, roof[1] / 10); continue; } if (kind) this.rails.push({ kind, P });
      const N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / q, (b[0] - a[0]) / q]; }); let acc = 0;
      for (let i = 0; i + 1 < P.length; i++) {
        const a = P[i], c = P[i + 1], q = Math.hypot(c[0] - a[0], c[1] - a[1]); if (q < .05) continue; const key = (a[0] >> 9) + ',' + (a[1] >> 9); let b = ch.get(key); b || ch.set(key, b = new LB());
        if (!kind) for (let gx = (Math.min(a[0], c[0]) - w) >> 5; gx <= (Math.max(a[0], c[0]) + w) >> 5; gx++) for (let gz = (Math.min(a[1], c[1]) - w) >> 5; gz <= (Math.max(a[1], c[1]) + w) >> 5; gz++) { const kk = gx * 65536 + gz; let g = this.dg.get(kk); g || this.dg.set(kk, g = []); g.push([a, c, w / 2]); }
        const pt = (p, n, o, y) => [p[0] + n[0] * o, p[2] + y - (pt.lower || 0), p[1] + n[1] * o], n0 = N[i], n1 = N[i + 1], h = w / 2, up = !kind || a[2] > .5 || c[2] > .5; acc += q; if (!up && kind === 2) continue; if (!up) { pt.lower = .3; }
        const strip = (o0, o1, y0, y1, u, v, col, l) => b.quad(pt(a, n0, o0, y0), pt(c, n1, o0, y0), pt(c, n1, o1, y1), pt(a, n0, o1, y1), u, v, col, l);
        if (kind && !up) { strip(h * .8, -h * .8, -.2, -.2, q * .3, 1.2, '#cfc8bb', L.stone); }
        else {
          strip(h, -h, .02, .02, q / 3, w / 3, kind ? '#8d8a84' : '#d8d6d2', kind ? L.inTerrace : L.deck); strip(-h * .7, h * .7, -1.3, -1.3, q / 3, w / 3, cc, L.stucco); strip(h * .7, h, -1.3, -.35, q / 3, .5, cc, L.stucco); strip(-h, -h * .7, -.35, -1.3, q / 3, .5, cc, L.stucco);
          for (const s of [1, -1]) { const t = kind === 2 ? 1.1 : .95, H = h * s, I = H - .22 * s; s > 0 ? (strip(H, H, -.36, t, q / 3, .4, cc, L.stucco), strip(H, I, t, t, q / 3, .1, cc, L.stucco), strip(I, I, t, 0, q / 3, .3, cc, L.stucco)) : (strip(H, H, t, -.36, q / 3, .4, cc, L.stucco), strip(I, H, t, t, q / 3, .1, cc, L.stucco), strip(I, I, 0, t, q / 3, .3, cc, L.stucco)); if (this.IN && !kind) s > 0 ? strip(H + .02, H + .02, .2, .55, q / 3, .1, '#e8c33a', L.stucco) : strip(H - .02, H - .02, .55, .2, q / 3, .1, '#e8c33a', L.stucco); }
          if (!kind) strip(.08, -.08, .04, .04, 1, 1, '#f2f0e8', L.stucco);
          if (!kind && Math.max(a[2], c[2]) < 2.6) for (const s of [1, -1]) { const A = [a[0] + n0[0] * h * s, 0, a[1] + n0[1] * h * s], C = [c[0] + n1[0] * h * s, 0, c[1] + n1[1] * h * s], A1 = [A[0], a[2] - .3, A[2]], C1 = [C[0], c[2] - .3, C[2]]; s > 0 ? b.quad(A, C, C1, A1, q / 3, .6, cc, L.stucco) : b.quad(C, A, A1, C1, q / 3, .6, cc, L.stucco); }
          if (acc > 26 && a[2] > 2.6) { acc = 0; const ry = Math.atan2(-(c[1] - a[1]), c[0] - a[0]); if (this.pillarOK(a[0], a[1], kind)) { b.box(kind ? 1.7 : 1.5, a[2] - 2.1, kind ? 1.7 : Math.min(2.6, w * .3), a[0], 0, a[1], cc, { ry }); b.box(1.7, .9, w * .72, a[0], a[2] - 2.2, a[1], cc, { ry, bot: 1 }); } else acc = 18; }
        }
        if (kind) for (const s of [.72, -.72]) { strip(s + .04, s - .04, .16, .16, 1, 1, '#b9bcc0', L.stone); strip(s + .05, s + .05, 0, .16, 1, .1, '#5b4a40', L.stone); strip(s - .05, s - .05, .16, 0, 1, .1, '#5b4a40', L.stone); }
      }
    }
    for (const b of ch.values()) { const m = new THREE.Mesh(b.geometry(), this.mats.wall); m.castShadow = m.receiveShadow = true; this.root.add(m); }
  }
  // road trench with retaining walls that dives under the railway
  underpass(w, P, r0, r1) {
    const b = new LB(), lamp = new LB(), h = w / 2, T1 = .3, WALL = '#cfc8b6', IN = '#8f897c'; this.lmWalls ||= []; this.dips ||= []; let acc = 0; const S = P.map((p, i) => i ? acc += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0);
    const N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], c = P[Math.min(P.length - 1, i + 1)], q = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [-(c[1] - a[1]) / q, (c[0] - a[0]) / q]; }), pt = (i, o, y) => [P[i][0] + N[i][0] * o, y, P[i][1] + N[i][1] * o];
    for (let i = 0; i + 1 < P.length; i++) {
      const j = i + 1, q = S[j] - S[i], y0 = P[i][2], y1 = P[j][2], m = (S[i] + S[j]) / 2, inn = m > r0 && m < r1, top = inn ? -.45 : .85, f = inn ? .5 : 1, col = inn ? IN : WALL, u = q / 3; if (q < .01) continue;
      for (let gx = (Math.min(P[i][0], P[j][0]) - w) >> 5; gx <= (Math.max(P[i][0], P[j][0]) + w) >> 5; gx++) for (let gz = (Math.min(P[i][1], P[j][1]) - w) >> 5; gz <= (Math.max(P[i][1], P[j][1]) + w) >> 5; gz++) { const k = gx * 65536 + gz; let g = this.dg.get(k); g || this.dg.set(k, g = []); g.push([P[i], P[j], h + .1]); }
      b.quad(pt(i, h, y0 + .02), pt(j, h, y1 + .02), pt(j, -h, y1 + .02), pt(i, -h, y0 + .02), u, w / 3, inn ? '#77757a' : '#d8d6d2', L.deck); b.quad(pt(i, .06, y0 + .035), pt(j, .06, y1 + .035), pt(j, -.06, y1 + .035), pt(i, -.06, y0 + .035), 1, 1, inn ? '#8d8b84' : '#f2f0e8', L.stucco);
      for (const s of [1, -1]) {
        const H = h * s, O = (h + T1) * s, Q = (A, B, C, D, ww, hh, c, l) => s > 0 ? b.quad(B, A, D, C, ww, hh, c, l) : b.quad(A, B, C, D, ww, hh, c, l);
        Q(pt(i, H, y0), pt(j, H, y1), pt(j, H, top), pt(i, H, top), u, (top - (y0 + y1) / 2) / 3, col, L.bitumen); const e = Math.min(.55, .2 - y0), g = Math.min(.55, .2 - y1);   // kerb band in yellow and black
        if (i % 2 === 0) Q(pt(i, H - .02 * s, y0 + .05), pt(j, H - .02 * s, y1 + .05), pt(j, H - .02 * s, y1 + .05 + g), pt(i, H - .02 * s, y0 + .05 + e), 1, .2, inn ? '#8a6d1c' : '#e8b92a', L.stucco); else Q(pt(i, H - .02 * s, y0 + .05), pt(j, H - .02 * s, y1 + .05), pt(j, H - .02 * s, y1 + .05 + g), pt(i, H - .02 * s, y0 + .05 + e), 1, .2, '#26262a', L.stucco);
        if (!inn) { Q(pt(j, O, -.1), pt(i, O, -.1), pt(i, O, top), pt(j, O, top), u, .3, WALL, L.bitumen); Q(pt(i, H - .05 * s, top), pt(j, H - .05 * s, top), pt(j, O, top), pt(i, O, top), u, .15, '#e3dccb', L.stucco); }
        const A = pt(i, H + .1 * s, 0), B = pt(j, H + .1 * s, 0); this.lmWalls.push(A[0], A[2], B[0], B[2]);
        if (inn && i % 2) { const c = s * (h - .12), z0 = pt(i, c, -1.05), z1 = pt(j, c, -1.05), k = [0, .08].map(d => [[z0[0], z0[1] + d, z0[2]], [z1[0], z1[1] + d, z1[2]]]); s > 0 ? lamp.quad(k[0][1], k[0][0], k[1][0], k[1][1], 1, 1, '#ffffff', 0) : lamp.quad(k[0][0], k[0][1], k[1][1], k[1][0], 1, 1, '#ffffff', 0); }
      }
      if (inn) b.quad(pt(i, -h, -.45), pt(j, -h, -.45), pt(j, h, -.45), pt(i, h, -.45), u, w / 3, '#6d675c', L.bitumen);
    }
    for (let [d, s] of [[r0, -1], [r1, 1]]) { let i = S.findIndex(v => v > d - .1); if (i < 1) continue; const A = pt(i, h + T1, -.47), B = pt(i, -h - T1, -.47), up = y => [[A[0], y, A[2]], [B[0], y, B[2]]], F = (y0, y1, c, l) => { const [a, e] = up(y0), [g, k] = up(y1); s > 0 ? b.quad(a, e, k, g, w / 3, (y1 - y0) / 3, c, l) : b.quad(e, a, g, k, w / 3, (y1 - y0) / 3, c, l); }; F(-.47, 1.15, '#d8cfba', L.bitumen); s = -s; F(-.05, 1.15, '#c9c0aa', L.bitumen); this.dips.push({ x: P[i][0], z: P[i][1], nx: (P[Math.min(i + 1, P.length - 1)][0] - P[i - 1][0]), nz: (P[Math.min(i + 1, P.length - 1)][1] - P[i - 1][1]), s: -s }); }
    for (const e of this.E) if (Math.abs(e.p[0] - P[0][0]) < 300 && Math.abs(e.p[1] - P[0][1]) < 300) { const o = this.sample(e, e.len / 2, {}); if (this.deckAt(o.x, o.z, 0, 1)?.y < -.3 && e.w < w + .3) e.dip = e.nw = 1; else for (let d = 0; d <= e.len && !e.nw; d += 4) { this.sample(e, d, o); for (const s of [-1, 1]) { const q = s * (e.w / 2 + 1.3); if (this.deckAt(o.x - o.dz * q, o.z + o.dx * q, 0, 1)?.y < -.2) e.nw = 1; } } }
    for (const [g, mt] of [[b, this.mats.wall], [lamp, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.8, 2.3), side: THREE.DoubleSide })]]) { const m = new THREE.Mesh(g.geometry(), mt); m.castShadow = m.receiveShadow = g === b; this.root.add(m); }
  }
  pillarOK(x, z, kind) { if (kind === 2) return true; const r = this.nearest(x, z, 16, e => e.c < 9); return !r || r.d > r.e.w / 2 + 1 || r.d < 1.4; }
  deckAt(x, z, y, any) { const g = this.dg.get((x >> 5) * 65536 + (z >> 5)); let best = null; if (g) for (const [a, c, h] of g) { const dx = c[0] - a[0], dz = c[1] - a[1], l2 = dx * dx + dz * dz || 1, f = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)), d = Math.hypot(x - a[0] - dx * f, z - a[1] - dz * f); if (d > h) continue; const Y = a[2] + (c[2] - a[2]) * f; if ((Math.abs(Y - y) < 1.1 || any && Y < 0) && (!best || h - d > best.edge)) best = { y: Y, edge: h - d, nx: x - a[0] - dx * f, nz: z - a[1] - dz * f, l: d }; } return best; }

  // ---------------------------------------------------------------- tiles
  ground0() { const g = new THREE.PlaneGeometry(16000, 16000); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: this.IN ? 0x24403f : 0x5c6e3c, roughness: this.IN ? .3 : 1 })); m.position.y = this.IN ? -5.5 : -.6; m.receiveShadow = false; this.root.add(m); }
  update(x, z, force) { this.signs.update(x, z);
    const R = this.q.radius; if (!force && Math.hypot(x - this.px, z - this.pz) < 9 && !this.dirty) { this.feed(x, z); return; }
    this.px = x; this.pz = z; this.dirty = 0; const i0 = Math.floor(x / T), j0 = Math.floor(z / T), { i0: a, i1: b, j0: c, j1: d } = this.ix;
    for (let i = i0 - R; i <= i0 + R; i++) for (let j = j0 - R; j <= j0 + R; j++) { if (i < a || i > b || j < c || j > d) continue; const k = i + '_' + j; if (!this.tiles.has(k)) this.tiles.set(k, { i, j, k, lod: -1, want: 0, x: (i + .5) * T, z: (j + .5) * T }); }
    for (const t of this.tiles.values()) { const dd = Math.hypot(t.x - x, t.z - z); t.d = dd; if (Math.max(Math.abs(t.i - i0), Math.abs(t.j - j0)) > R + 1) { this.drop(t); continue; } const w = dd < T * this.q.near ? 2 : dd < T * (this.q.near + 1.7) ? 1 : 0; t.want = w > t.want || dd > T * (t.want === 2 ? this.q.near + .5 : this.q.near + 2.2) ? w : t.want; }
    this.feed(x, z); this.scatter(x, z);
  }
  feed() {
    const free = this.workers.filter(w => w.busy < 1); if (!free.length && this.loads > 5) return;
    const todo = [...this.tiles.values()].filter(t => t.want !== t.lod && !t.job).sort((p, q) => (p.lod < 0 ? 0 : 300) + p.d - (q.lod < 0 ? 0 : 300) - q.d);
    for (const t of todo) { if (!t.data) { if (!t.load && this.loads < 8) { t.load = 1; this.loads++; fetch(`map/${this.city}/${t.k}.json`).then(r => { if (!r.ok) throw r.status; return r.json(); }).then(d => { t.data = d; this.prep(t); this.dirty = 1; }).catch(() => { t.load = 0; t.fail = (t.fail || 0) + 1; if (t.fail > 3) { t.data = { b: [] }; } }).finally(() => this.loads--); } continue; } const w = free.shift(); if (!w) break; const id = ++this.id; t.job = id; t.jl = t.want; this.jobs.set(id, t); w.busy++; w.postMessage({ id, city: this.city, i: t.i, j: t.j, data: t.data, lod: t.want }); }
  }
  prep(t) {
    const d = t.data, ox = t.i * T, oz = t.j * T, I = t.it = {}, add = (k, ...v) => (I[k] ||= []).push(v), r = rng(t.i * 131 + t.j); t.s = polyList(d.s); t.w = polyList(d.w); t.r = polyList(d.r); t.lawn = polyList([...d.g || [], ...d.g2 || [], ...this.IN ? [] : d.b0 || []]).map(p => { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (let i = 0; i < p[0].length; i += 2) { a = Math.min(a, p[0][i]); c = Math.max(c, p[0][i]); b = Math.min(b, p[0][i + 1]); e = Math.max(e, p[0][i + 1]); } return { p, a, b, c, e }; });
    const blocks = (x, z, r, w) => { const n = this.nearest(x, z, 12, e => e.c > 0 && e.c < 11); return n && n.d - r + Math.min(n.e.w, 9) / 2 * w < (w ? 3.1 : n.e.w / 2 - .5); };   // never leave the lane impassable
    const tk = this.IN ? ['rain', 'neem', 'palm'] : ['linden', 'plane', 'conifer'];
    for (const [x, z, k, h] of d.t || []) if (!blocks(ox + x / 10, oz + z / 10, .3, 0)) add('tree:' + tk[k], ox + x / 10, oz + z / 10, r() * 6.28, h / 10);
    for (const [x, z, k, a, s] of d.l || []) { const X = ox + x / 10, Z = oz + z / 10; if (blocks(X, Z, .2, 0)) continue; if (this.IN) add(k === 1 ? 'lampIN' : 'pole', X, Z, k === 1 ? a / 100 + (s > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI : a / 100, 1); else { const n = this.nearest(X, Z, 25, e => e.c < 10); add('lampDE', X, Z, n ? Math.atan2(n.x - X, n.z - Z) : 0, 1); } }
    for (const [x, z, k, a, c] of d.k || []) { if (blocks(ox + x / 10, oz + z / 10, k < 2 ? .5 : .95, 1)) continue; const h = Math.abs(x * 7 + z * 13), ty = k === 0 ? 'moto' : k === 1 ? 'scooter' : k === 2 ? 'auto' : k === 5 ? (h & 1 ? 'ducato' : 'sprinter') : this.IN ? ['omni', 'sedan', 'duster', 'tucson', 'sedan'][h % 5] : ['a45', 'sedan', 'mini', 'q7', 'duster', 'a45', 'mini'][h % 7]; add('v:' + ty, ox + x / 10, oz + z / 10, a / 100 - Math.PI / 2 + (c & 8 && !this.IN ? Math.PI : 0), 1, c); }
    for (const [x, z, k, a] of d.o || []) add(['boat', 'cart', 'umbrella'][k], ox + x / 10, oz + z / 10, a / 100, 1, a % 16);
    for (const [x, z, k, a] of d.i || []) { const ty = ['bench', 'bin', this.IN ? 'stopIN' : 'stop', 'signal', 'racks', 'hydrant', 'post'][k]; add(ty, ox + x / 10, oz + z / 10, a / 100 + (ty === 'bench' ? Math.PI : ty === 'racks' ? Math.PI / 2 : 0), 1); }
  }
  built(r) {
    const t = this.jobs.get(r.id); this.jobs.delete(r.id); if (!t || this.dead) return; t.job = 0; if (r.error) { console.error(t.k, r.error); t.lod = t.want; return; } if (!this.tiles.has(t.k)) return;
    const g = new THREE.Group(); g.position.set(t.i * T, 0, t.j * T); const mk = (d, m, shadow, basic) => { if (!d) return; const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(d.p, 3)); G.setAttribute('normal', new THREE.BufferAttribute(d.n, 4, true)); G.setAttribute('uv', new THREE.BufferAttribute(d.u, 2)); if (!basic) { G.setAttribute('color', new THREE.BufferAttribute(d.c, 4, true)); G.setAttribute('lay', new THREE.BufferAttribute(d.l, 1)); } G.setIndex(new THREE.BufferAttribute(d.i, 1)); G.computeBoundingSphere(); const o = new THREE.Mesh(G, m); o.castShadow = shadow; o.receiveShadow = true; g.add(o); };
    mk(r.wall, this.mats.wall, true); mk(r.sign, this.mats.sign, false, 1); mk(r.ground, this.mats.ground, false); mk(r.verge, this.mats.verge, false); mk(r.mark, this.mats.mark, false); mk(r.water, this.mats.water, false, 1);
    t.g?.children.forEach(o => o.geometry.dispose()); t.g?.removeFromParent(); t.g = g; this.root.add(g); t.lod = t.jl; t.edges = r.edges; t.cells = new Map(); const e = r.edges; for (let k = 0; k < e.length; k += 4) for (let i = Math.min(e[k], e[k + 2]) >> 4; i <= Math.max(e[k], e[k + 2]) >> 4; i++) for (let j = Math.min(e[k + 1], e[k + 3]) >> 4; j <= Math.max(e[k + 1], e[k + 3]) >> 4; j++) { const kk = i * 65536 + j; let c = t.cells.get(kk); c || t.cells.set(kk, c = []); c.push(k); }
    this.feed();
  }
  drop(t) { t.g?.children.forEach(o => o.geometry.dispose()); t.g?.removeFromParent(); this.tiles.delete(t.k); }
  ready(x, z, r = 1.2) { let n = 0, d = 0; for (const t of this.tiles.values()) if (Math.hypot(t.x - x, t.z - z) < T * r + 100) { n++; if (t.lod >= 0) d++; } return n ? d / n : 0; }

  // ---------------------------------------------------------------- repeated objects near the rider
  pools() {
    const P = this.P = {}, s = this.root, q = this.q, pm = this.pm = propMaterial(), M = this.models, mk = (k, g, m, c, sh, d) => P[k] = new Pool(s, g, m, c, sh, d);
    const TR = M.trees[this.city]; for (const k in TR) { const t = TR[k]; for (const [l, c] of [[0, 40], [1, q.trees]]) { mk(`tree:${k}${l}t`, t.trunk[l], t.wood, c, true); mk(`tree:${k}${l}l`, t.leaves[l], t.leaf[0], c, true, t.leaf[1]); } mk(`tree:${k}2l`, t.far, t.farMat[0], q.trees * 7, true, t.farMat[1]); }
    if (this.IN) { const [lm, ld] = leafMaterial(leafTexture('palm', q.tex)); for (const [l, c] of [[0, 40], [1, q.trees], [2, q.trees * 7]]) { const [tr, lf] = M.tree.palm[Math.min(1, l)]; mk(`tree:palm${l}t`, tr, pm, c, l < 2); mk(`tree:palm${l}l`, lf, lm, c, true, ld); } }
    const F = M.fleet[this.city]; for (const k in F) if (!/truck|bus/.test(k)) { mk(`v:${k}0`, F[k].near, F[k].mat, 60, true); mk(`v:${k}1`, F[k].far, F[k].mat, 300, true); }
    for (const k of this.IN ? ['lampIN', 'pole', 'boat', 'cart', 'umbrella', 'stopIN', 'signal', 'bench', 'bin'] : ['lampDE', 'bench', 'bin', 'stop', 'signal', 'racks', 'hydrant', 'post']) mk(k, M.prop[k], pm, 420, true);
    this.root.traverse(o => { if (o.isInstancedMesh) o.keep = 1; });
    if (this.IN) { const g = new THREE.BufferGeometry(); this.wires = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1b1b1b, transparent: true, opacity: .75 })); this.wires.frustumCulled = false; this.root.add(this.wires); }
  }
  scatter(x, z) {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3(), P = this.P, q = this.q; this.solid = []; const poles = [];
    const tl = [...this.tiles.values()].sort((a, b) => a.d - b.d);
    for (const t of tl) { if (!t.it || t.d > T * (q.radius + .5)) continue; for (const k in t.it) { const tree = k.startsWith('tree:'), car = k.startsWith('v:'), lim = tree ? q.treeFar : car ? 190 : k === 'pole' || k.startsWith('lamp') ? 260 : 170; if (t.d > lim + 190) continue; for (const o of t.it[k]) { const d = Math.hypot(o[0] - x, o[1] - z); if (d > lim) continue; Q.setFromAxisAngle(Y, o[2]); V.set(o[0], 0, o[1]); S.setScalar(o[3]); M.compose(V, Q, S); if (tree) { const l = d < q.treeNear * .32 ? 0 : d < q.treeNear ? 1 : 2; P[k + l + 't']?.add(M); P[k + l + 'l'].add(M); if (d < 40) this.solid.push(o[0], o[1], .3); } else { P[car ? k + (d < 30 ? 0 : 1) : k]?.add(M, car ? (k === 'v:auto' ? WHITE : k === 'v:scooter' || k === 'v:moto' ? BRIGHT : CARS)[o[4] ?? 0] : k === 'boat' || k === 'cart' || k === 'umbrella' ? BRIGHT[o[4]] : undefined); if (d < 40) { if (car) this.solid.push(o[0], o[1], k === 'v:scooter' || k === 'v:moto' ? .6 : .95); else if (k !== 'umbrella') this.solid.push(o[0], o[1], k === 'boat' ? 1.2 : k.startsWith('stop') ? .1 : .25); } if (k === 'pole' && d < 200) poles.push(o); } } } }
    for (const k in P) P[k].flush();
    if (this.wires) { const v = []; for (let i = 0; i < poles.length && v.length < 60000; i++) { const a = poles[i]; let n = 0; for (let j = i + 1; j < poles.length && n < 2; j++) { const b = poles[j], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (!(d <= 36 && d >= 8)) continue; const al = Math.abs(((b[0] - a[0]) * Math.sin(a[2]) + (b[1] - a[1]) * Math.cos(a[2])) / d); if (!(al >= .9)) continue; n++; for (const [y, o] of [[7.62, -.65], [7.62, -.2], [7.62, .2], [7.62, .65], [6.05, 0]]) { const A = [a[0] - Math.cos(a[2]) * o * 0 + Math.sin(a[2] + 1.571) * o, a[1] + Math.cos(a[2] + 1.571) * o], B = [b[0] + Math.sin(a[2] + 1.571) * o, b[1] + Math.cos(a[2] + 1.571) * o]; let p = null; for (let s = 0; s <= 6; s++) { const f = s / 6, c = [A[0] + (B[0] - A[0]) * f, y - Math.sin(Math.PI * f) * d * .018 - (y < 7 ? Math.sin(Math.PI * f) * .5 : 0), A[1] + (B[1] - A[1]) * f]; if (p) v.push(...p, ...c); p = c; } } } } this.wires.geometry.dispose(); this.wires.geometry = new THREE.BufferGeometry(); this.wires.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); this.wires.visible = v.length > 0; }
  }

  // ---------------------------------------------------------------- questions
  lawn(t, x, z) { const X = x - t.i * T, Z = z - t.j * T; return !!t.lawn?.some(o => X > o.a && X < o.c && Z > o.b && Z < o.e && inPoly(o.p, X, Z)); }
  tileAt(x, z) { return this.tiles.get(Math.floor(x / T) + '_' + Math.floor(z / T)); }
  surface(x, z) { const t = this.tileAt(x, z); if (!t?.r) return 'x'; const X = x - t.i * T, Z = z - t.j * T; for (const p of t.r) if (inPoly(p, X, Z)) return 'road'; for (const p of t.s) if (inPoly(p, X, Z)) return 'walk'; for (const p of t.w) if (inPoly(p, X, Z)) return 'water'; return 'land'; }
  // pushes a circle out of walls and solid objects, returns the push normal
  collide(o, r) {
    let hit = null; const seg = (ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, f = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.z - az) * dz) / l2)), nx = o.x - ax - dx * f, nz = o.z - az - dz * f, d = Math.hypot(nx, nz); if (d < r && d > 1e-5) { o.x += nx / d * (r - d); o.z += nz / d * (r - d); hit = { nx: nx / d, nz: nz / d }; } };
    const i = Math.floor(o.x / T), j = Math.floor(o.z / T), ck = (o.x >> 4) * 65536 + (o.z >> 4); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const t = this.tiles.get(a + '_' + b), c = t?.cells?.get(ck); if (c) for (const k of c) seg(t.edges[k], t.edges[k + 1], t.edges[k + 2], t.edges[k + 3]); }
    const w = this.lmWalls; if (w) for (let k = 0; k < w.length; k += 4) if (Math.abs(w[k] - o.x) < 130 && Math.abs(w[k + 1] - o.z) < 130) seg(w[k], w[k + 1], w[k + 2], w[k + 3]);
    return hit;
  }
}
