// Moving traffic, people and trains around the rider.
import * as THREE from 'three';
import { propMaterial } from './models.js';

const C = a => a.map(c => new THREE.Color(c)), pick = a => a[Math.random() * a.length | 0];
const CAR = C(['#f4f4f2', '#d9dadb', '#8d9296', '#2a2d31', '#15171a', '#7c1f1f', '#1f3a63', '#3f6b8f', '#e9e5da', '#5b6066', '#a33b2a']), BIKE = C(['#b3202a', '#1f4f9a', '#1a1a1c', '#e8e6e0', '#d98a1e', '#2a7a6a', '#7f8a92']);
const CLOTH = C(['#f3efe4', '#c9d6df', '#3a4a63', '#8a2f3a', '#e0b040', '#4a7f6a', '#5b5f66', '#d9785a', '#a9c7a0', '#7a5fa0', '#2b2f36', '#e6d3b8']), SARI = C(['#c2255c', '#e8590c', '#2b8a3e', '#7048e8', '#f08c00', '#0b7285', '#a61e4d', '#e64980', '#f2c200', '#d6336c']), LOW = C(['#2b2f38', '#4a4036', '#23324a', '#6b6a66', '#1b1b1d', '#7a6a52', '#f0ece0']);
const TYPES = {
  chennai: [['auto', .24, 9, 1.4], ['scooter', .22, 10, 1], ['moto', .2, 12, 1], ['hatch', .12, 11, 2], ['suv', .08, 11, 2.1], ['amb', .04, 9, 2.1], ['busIN', .1, 9, 5.6]],
  berlin: [['sedan', .24, 11, 2.2], ['hatch', .27, 11, 2], ['suv', .14, 11, 2.2], ['van', .11, 10, 2.6], ['taxiDE', .06, 11, 2.2], ['busDE', .07, 9, 5.9], ['cyclist', .11, 5, .9]],
};
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(0, 0, 0, 'YXZ'), TA = {};

export class Traffic {
  constructor(world, models, q) {
    this.w = world; this.q = q; this.v = []; this.p = []; this.IN = world.IN; this.side = this.IN ? 1 : -1; this.types = TYPES[world.city]; this.pm = world.pm; this.hm = propMaterial('human');
    this.vm = {}; for (const [k] of this.types) { const m = new THREE.InstancedMesh(models.car[k], this.pm, 60); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, CAR[0]); this.vm[k] = m; world.root.add(m); m.keep = 1; }
    this.hums = models.human[this.IN ? 'in' : 'de'].map(g0 => { const g = g0.clone(), n = 70, m = new THREE.InstancedMesh(g, this.hm, n); m.gait = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); m.tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('gait', m.gait); g.setAttribute('tint2', m.tint); m.setColorAt(0, CAR[0]); m.castShadow = true; m.frustumCulled = false; world.root.add(m); return m; });
    this.trains = world.rails.filter(r => { let l = 0; for (let i = 1; i < r.P.length; i++) l += Math.hypot(r.P[i][0] - r.P[i - 1][0], r.P[i][1] - r.P[i - 1][1]); r.len = l; return l > 700; }).slice(0, 14).map((r, i) => ({ r, d: (i * 977) % r.len, sp: r.kind === 2 ? 17 : 14, n: r.kind === 2 ? 4 : this.IN ? 8 : 6 })); this.tm = {}; for (const k of this.IN ? ['metro', 'emu'] : ['sbahn']) { const m = new THREE.InstancedMesh(models.car[k], this.pm, 90); m.castShadow = true; m.frustumCulled = false; world.root.add(m); this.tm[k] = m; }
    this.t = 0;
  }
  spawnV(px, pz, far) {
    const a = Math.random() * 6.28, r = far ? 130 + Math.random() * 130 : 26 + Math.random() * 230, n = this.w.nearest(px + Math.cos(a) * r, pz + Math.sin(a) * r, 50, e => e.c > 0 && e.c < 8 && e.len > 16 && e.w > 4); if (!n || Math.hypot(n.x - px, n.z - pz) < 22) return;
    let q = Math.random(), T = this.types[0]; for (const t of this.types) { if ((q -= t[1]) < 0) { T = t; break; } } if (T[0].startsWith('bus') && (n.e.c > 4 || n.e.w < 7)) T = this.types[1]; const dir = n.e.ow ? 1 : Math.random() < .5 ? 1 : -1, v = { k: T[0], vm: T[2] * (.8 + Math.random() * .35), r: T[3], e: n.e, dir, s: n.s, v: 5, lane: Math.random(), col: /auto|amb|taxi/.test(T[0]) ? null : T[0] === 'busIN' ? pick(C(['#1f5fa8', '#c8372d', '#2a8a5a'])) : T[0] === 'busDE' ? C(['#f5c400'])[0] : /scooter|moto|cyc/.test(T[0]) ? pick(BIKE) : pick(CAR), honk: 0, lean: 0 };
    v.wb = v.r * (v.k.startsWith('bus') ? 1.05 : 1.2); v.nx = null; const o0 = this.at(v, 0, {}); v.a = Math.atan2(-o0.dz, o0.dx); v.x = o0.x; v.z = o0.z; v.st = 0; for (const o of this.v) if (Math.hypot(o.x - v.x, o.z - v.z) < 9) return; this.v.push(v);
  }
  // sideways distance of the driving line from the centre of a street
  offset(v, e) { const hw = e.w / 2; if (e.ow) return (v.lane - .5) * Math.max(0, e.w - (v.r > 1.3 ? 4.6 : 3)); return Math.min(hw - (v.r > 5 ? 1.7 : v.r > 1.3 ? 1.3 : .8), hw * (v.k === 'cyclist' ? .62 : v.r < 1.2 ? .35 + v.lane * .35 : e.w > 10 ? .26 + (v.lane > .5 ? .3 : 0) : .42)); }
  // point on the driving line d metres ahead, continuing into the street the vehicle will take next
  at(v, d, o) {
    let e = v.e, dir = v.dir, left = dir > 0 ? e.len - v.s : v.s, s = v.s + d * dir; if (d > left) { if (v.nx === null) v.nx = this.choose(v) || 0; if (v.nx) { e = v.nx.e; dir = v.nx.dir; s = dir > 0 ? d - left : e.len - (d - left); } }
    this.w.sample(e, s, o); o.dx *= dir; o.dz *= dir; const f = this.offset(v, e) * this.side; o.x += o.dz * f; o.z -= o.dx * f; return o;
  }
  choose(v) {
    const n = v.dir > 0 ? v.e.b : v.e.a, end = this.w.sample(v.e, v.dir > 0 ? v.e.len : 0, {}), hx = end.dx * v.dir, hz = end.dz * v.dir, bus = v.k.startsWith('bus'); let best = null, bs = -9;
    for (const e of this.w.N[n]) { if (e === v.e || e.c < 1 || e.c > 7 || e.ow && e.a !== n || e.w <= 3.9 || bus && (e.c > 5 || e.w < 6)) continue; const k = e.p.length, d = e.a === n ? [e.p[2] - e.p[0], e.p[3] - e.p[1]] : [e.p[k - 4] - e.p[k - 2], e.p[k - 3] - e.p[k - 1]], q = Math.hypot(...d) || 1, c = (d[0] * hx + d[1] * hz) / q; if (c < (bus ? -.05 : -.55)) continue; const s = c + Math.random() * 1.1 - (e.c > 6 ? .5 : 0); if (s > bs) { bs = s; best = { e, dir: e.a === n ? 1 : -1 }; } } return best;
  }
  spawnP(px, pz, far) {
    const a = Math.random() * 6.28, r = far ? 60 + Math.random() * 40 : 6 + Math.random() * 90, n = this.w.nearest(px + Math.cos(a) * r, pz + Math.sin(a) * r, 40, e => e.c > 0 && e.c < 10 && e.len > 12); if (!n) return; const m = Math.random() * this.hums.length | 0, sari = this.IN && (m === 1 || m === 4);
    this.p.push({ m, e: n.e, s: n.s, dir: Math.random() < .5 ? 1 : -1, sd: Math.random() < .5 ? 1 : -1, off: n.e.w / 2 + .7 + Math.random() * (this.IN ? .8 : 1.8), sp: .9 + Math.random() * .7, ph: Math.random() * 6, c1: sari ? pick(SARI) : pick(CLOTH), c2: sari ? pick(SARI) : pick(LOW), x: 0, z: 0, a: 0, cross: 0, wait: 0, h: .92 + Math.random() * .14, init: 1 });
  }
  update(dt, P) {
    this.t += dt; const q = this.q, w = this.w;
    for (let i = 0; i < 6 && this.v.length < q.cars; i++) this.spawnV(P.x, P.z, this.warm); for (let i = 0; i < 6 && this.p.length < q.people; i++) this.spawnP(P.x, P.z, this.warm); if (this.v.length > q.cars * .8) this.warm = 1;
    const H = this.h = new Map(); for (const v of this.v) { const k = (v.x >> 4) * 65536 + (v.z >> 4); (H.get(k) || H.set(k, []).get(k)).push(v); } const cnt = {}; for (const k in this.vm) cnt[k] = 0;
    this.v = this.v.filter(v => {
      const far = Math.hypot(v.x - P.x, v.z - P.z); if (far > 290) return false; let lim = Math.min(v.vm * (v.e.c > 5 ? .62 : 1), v.cap ?? 99), fx = Math.cos(v.a), fz = -Math.sin(v.a); const see = (x, z, r, sp) => { const dx = x - v.x, dz = z - v.z, f = dx * fx + dz * fz, l = Math.abs(dx * fz - dz * fx); if (f > 0 && f < 5 + v.v * 1.3 + v.r + r && l < 1 + r * .4 + (v.r > 1.3 ? .5 : .1)) { lim = Math.min(lim, Math.max(0, (f - v.r - r - 1.6) * .9 + sp * .3)); return true; } };
      const ci = v.x >> 4, cj = v.z >> 4; for (let a = ci - 1; a <= ci + 1; a++) for (let b = cj - 1; b <= cj + 1; b++) { const g = H.get(a * 65536 + b); if (g) for (const o of g) if (o !== v && Math.cos(o.a - v.a) > -.35) see(o.x, o.z, o.r, o.v); }
      if (far < 40) { if (Math.abs(P.y - (v.y || 0)) < 2 && see(P.x, P.z, .9, P.v) && lim < 2 && this.t > v.honk) { v.honk = this.t + 3 + Math.random() * 5; this.onhonk?.(v, far); } for (const p of this.p) if (p.cross) see(p.x, p.z, .4, 0); }
      v.stuck = v.v < .3 ? (v.stuck || 0) + dt : 0; if (v.stuck > 9) lim = Math.max(lim, 2.5); if (v.stuck > 25 && far > 60) return false;
      v.v = Math.max(0, v.v + Math.max(-9 * dt, Math.min(2.4 * dt, lim - v.v)));
      // Steering: the front wheels aim at a point ahead on the lane and the rear axle follows, so nothing can move sideways.
      const go = v.v * dt, hb = v.wb / 2, c0 = Math.cos(v.a), s0 = -Math.sin(v.a); let rx = v.x - c0 * hb, rz = v.z - s0 * hb; const A = this.at(v, Math.max(v.wb * .9 + 2.2, hb + v.v * .75), TA), ax = A.x - rx, az = A.z - rz, L2 = ax * ax + az * az || 1, al = ax * s0 * -1 + az * c0, kMax = v.r < 1.2 ? .5 : v.r > 5 ? .105 : .24, kap = Math.max(-kMax, Math.min(kMax, 2 * al / L2)); v.st += (kap - v.st) * Math.min(1, dt * 6);
      v.a -= v.st * go; rx += Math.cos(v.a) * go; rz -= Math.sin(v.a) * go; v.x = rx + Math.cos(v.a) * hb; v.z = rz - Math.sin(v.a) * hb; v.lean += ((v.r < 1.2 ? Math.max(-.5, Math.min(.5, v.st * v.v * v.v / 9.8)) : 0) - v.lean) * Math.min(1, dt * 5); v.roll = (v.roll || 0) + go;
      const F = this.at(v, Math.max(8, v.v * 1.7), TA), turn = Math.abs(Math.atan2(F.dz * Math.cos(v.a) + F.dx * Math.sin(v.a), F.dx * Math.cos(v.a) - F.dz * Math.sin(v.a))); v.cap = turn > .35 ? Math.max(2.4, (v.r > 5 ? 3.4 : 5.2) / Math.max(.6, turn)) : 99;
      const N = this.at(v, 0, TA), er = (v.x - N.x) * N.dx + (v.z - N.z) * N.dz, off = Math.hypot(v.x - N.x, v.z - N.z); v.s += (Math.max(0, Math.min(go * 2.2, go + er * Math.min(1, dt * 5)))) * v.dir; if (off > 9 && far > 45) return false;
      if (v.dir > 0 ? v.s >= v.e.len : v.s <= 0) { const over = v.dir > 0 ? v.s - v.e.len : -v.s; if (v.nx === null) v.nx = this.choose(v) || 0; if (v.nx) { v.e = v.nx.e; v.dir = v.nx.dir; v.s = v.dir > 0 ? Math.min(over, v.e.len) : Math.max(0, v.e.len - over); v.nx = null; } else { if (far > 60 || v.e.ow) return false; v.dir *= -1; v.s = Math.max(0, Math.min(v.e.len, v.s)); v.nx = null; } }
      const dk = w.deckAt(v.x, v.z, v.y || 0); v.y = dk ? dk.y : Math.max(0, (v.y || 0) - dt * 6); const m = this.vm[v.k], n = cnt[v.k]; if (n < 60) { E.set(v.lean || 0, v.a, 0); Q.setFromEuler(E); S.setScalar(1); M.compose(V.set(v.x, v.y, v.z), Q, S); m.setMatrixAt(n, M); if (v.col) m.setColorAt(n, v.col); else m.setColorAt(n, CAR[0]); cnt[v.k]++; } return true;
    });
    for (const k in this.vm) { const m = this.vm[k]; m.count = cnt[k]; m.visible = cnt[k] > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    const pc = this.hums.map(() => 0); this.p = this.p.filter(p => {
      const o = w.sample(p.e, p.s, p.o ||= {}), far = Math.hypot(p.x - P.x, p.z - P.z); if (!p.init && far > 115) return false; let sp = p.sp; if (p.wait > 0) { p.wait -= dt; sp = 0; }
      if (p.cross) { if (sp) p.cross -= dt * 1.35 / (p.off * 2); if (p.cross <= 0) { p.cross = 0; p.sd *= -1; } } else { p.s += p.dir * sp * dt; if (p.s < 0 || p.s > p.e.len) { const n = p.s < 0 ? p.e.a : p.e.b, L = w.N[n].filter(e => e !== p.e && e.c > 0 && e.c < 10); p.s = Math.max(0, Math.min(p.e.len, p.s)); if (L.length && Math.random() < .7) { const e = pick(L); p.dir = e.a === n ? 1 : -1; p.s = p.dir > 0 ? 0 : e.len; p.e = e; p.off = e.w / 2 + .8 + Math.random(); } else p.dir *= -1; } if (sp && p.e.w < 13 && far < 90 && Math.random() < dt * (this.IN ? .035 : .018)) p.cross = 1; }
      const lat = p.off * p.sd * (p.cross ? p.cross * 2 - 1 : 1), tx = o.x - o.dz * lat, tz = o.z + o.dx * lat; if (p.init) { p.x = tx; p.z = tz; p.init = 0; } const k = Math.min(1, dt * 2.2), ox = p.x, oz = p.z; p.x += (tx - p.x) * k; p.z += (tz - p.z) * k; const mx = p.x - ox, mz = p.z - oz, mv = Math.hypot(mx, mz) / Math.max(dt, .001); if (mv > .12) { let d = Math.atan2(mx, mz) - p.a; d = Math.atan2(Math.sin(d), Math.cos(d)); p.a += d * Math.min(1, dt * 6); }
      const m = this.hums[p.m], n = pc[p.m]; if (n < 70) { E.set(0, p.a, 0); Q.setFromEuler(E); S.setScalar(p.h); M.compose(V.set(p.x, p.cross ? 0 : .1, p.z), Q, S); m.setMatrixAt(n, M); m.setColorAt(n, p.c1); m.gait.setXYZW(n, 6.4, p.ph, mv > .12 ? .52 : .03, 0); m.tint.setXYZ(n, p.c2.r, p.c2.g, p.c2.b); pc[p.m]++; } return true;
    });
    this.hums.forEach((m, i) => { m.count = pc[i]; m.visible = pc[i] > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.gait.needsUpdate = m.tint.needsUpdate = true; });
    const tc = {}; for (const k in this.tm) tc[k] = 0; for (const t of this.trains) { const L = t.r.len, span = t.n * 20.6; t.d += t.sp * dt; const cyc = 2 * (L - span), u = t.d % cyc, d0 = u < cyc / 2 ? u : cyc - u, k = this.IN ? (t.r.kind === 2 ? 'metro' : 'emu') : 'sbahn'; for (let c = 0; c < t.n; c++) { const a = this.along(t.r, d0 + c * 20.6 + 2.5), b = this.along(t.r, d0 + c * 20.6 + 17.5); if (Math.hypot(a[0] - P.x, a[1] - P.z) > 900) continue; if (tc[k] >= 90) break; E.set(0, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), Math.atan2(b[2] - a[2], 15)); Q.setFromEuler(E); S.setScalar(1); M.compose(V.set((a[0] + b[0]) / 2, (a[2] + b[2]) / 2 + .1, (a[1] + b[1]) / 2), Q, S); this.tm[k].setMatrixAt(tc[k]++, M); } }
    for (const k in this.tm) { this.tm[k].count = tc[k]; this.tm[k].visible = tc[k] > 0; this.tm[k].instanceMatrix.needsUpdate = true; }
  }
  along(r, d) { if (!r.S) { r.S = [0]; for (let i = 1; i < r.P.length; i++) r.S.push(r.S[i - 1] + Math.hypot(r.P[i][0] - r.P[i - 1][0], r.P[i][1] - r.P[i - 1][1])); } let a = 0, b = r.S.length - 2; while (a < b) { const m = (a + b + 1) >> 1; r.S[m] <= d ? a = m : b = m - 1; } const f = Math.min(1, (d - r.S[a]) / (r.S[a + 1] - r.S[a] || 1)), p = r.P[a], q = r.P[a + 1]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]; }
  bell(P) { let n = 0; for (const p of this.p) if (Math.hypot(p.x - P.x, p.z - P.z) < 24) { p.wait = 3.2; n++; } return n; }
  // nearest thing touching the rider, and near misses
  touch(P) { let hit = null, near = null; for (const v of this.v) { const dx = P.x - v.x, dz = P.z - v.z; if (Math.abs(dx) + Math.abs(dz) > 14 || Math.abs((v.y || 0) - P.y) > 1.5) continue; const c = Math.cos(v.a), s = Math.sin(v.a), f = dx * c - dz * s, l = dx * s + dz * c, hw = v.r > 5 ? 1.3 : v.r > 1.9 ? .95 : v.r > 1.2 ? .7 : .35, a = Math.abs(f) - v.r, b = Math.abs(l) - hw; if (a < .35 && b < .3) { const L = Math.hypot(dx, dz) || 1; hit = { v, nx: dx / L, nz: dz / L }; } else if (a < .3 && b < 1.25) near = v; } for (const p of this.p) if (Math.hypot(P.x - p.x, P.z - p.z) < .55 && P.y < 1) { const L = Math.hypot(P.x - p.x, P.z - p.z) || 1; hit = { p, nx: (P.x - p.x) / L, nz: (P.z - p.z) / L }; } return { hit, near }; }
}
