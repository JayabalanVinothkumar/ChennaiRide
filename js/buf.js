// Geometry writer for everything that uses the painted facade layers.
import * as THREE from 'three';
import { L } from './layers.js';
const v = new THREE.Vector3(), n3 = new THREE.Matrix3(), col = new Map();
const rgb = c => { if (Array.isArray(c)) return c; if (!col.has(c)) { const n = parseInt(c.slice(1), 16); col.set(c, [n >> 16, (n >> 8) & 255, n & 255]); } return col.get(c); };
export class LB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.i = []; this.k = 0; this.M = new THREE.Matrix4(); this.st = []; }
  push(x = 0, y = 0, z = 0, ry = 0) { this.st.push(this.M.clone()); this.M.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); return this; }
  pop() { this.M = this.st.pop(); return this; }
  tri(P, UV, c, l, N) {
    c = rgb(c); const a = P[0], b = P[1], d = P[2]; let nx, ny, nz;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; const q = Math.hypot(nx, ny, nz) || 1;
    n3.setFromMatrix4(this.M); const k = this.k; P.forEach((p, i) => { v.set(...p).applyMatrix4(this.M); this.p.push(v.x, v.y, v.z); const m = N ? N[i] : [nx / q, ny / q, nz / q]; v.set(...m).applyMatrix3(n3).normalize(); this.n.push(v.x, v.y, v.z); this.u.push(...UV[i]); this.c.push(c[0], c[1], c[2], 255); this.l.push(l); this.k++; });
    for (let i = 2; i < P.length; i++) this.i.push(k, k + i - 1, k + i); return this;
  }
  quad(a, b, c, d, w, h, cl, l, N) { return this.tri([a, b, c, d], [[0, 0], [w, 0], [w, h], [0, h]], cl, l, N); }
  // storeyed block: walls with `bay` metre bays and `fl` floors, front looks towards +z
  box(w, h, d, x, y, z, c, o = {}) {
    const l = o.l ?? L.stucco, b = o.bay || 3, f = o.fl || h / 3, X = w / 2, Z = d / 2, tc = o.tc || c, tl = o.tl ?? L.stucco, r = t => o.fl ? Math.max(1, Math.round(t / b)) : t / b; this.push(x, y, z, o.ry);
    const s = o.side ?? l;
    this.quad([-X, 0, Z], [X, 0, Z], [X, h, Z], [-X, h, Z], r(w), f, c, l).quad([X, 0, -Z], [-X, 0, -Z], [-X, h, -Z], [X, h, -Z], r(w), f, c, o.back ?? l).quad([X, 0, Z], [X, 0, -Z], [X, h, -Z], [X, h, Z], r(d), f, c, s).quad([-X, 0, -Z], [-X, 0, Z], [-X, h, Z], [-X, h, -Z], r(d), f, c, s);
    if (!o.notop) this.quad([-X, h, Z], [X, h, Z], [X, h, -Z], [-X, h, -Z], w / 3, d / 3, tc, tl); if (o.bot) this.quad([-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z], w / 3, d / 3, c, L.stucco); return this.pop();
  }
  // hipped (i = ridge inset) or gabled (i = 0) roof
  roof(w, d, h, x, y, z, c, o = {}) {
    const X = w / 2, Z = d / 2, q = Math.min(X, o.hip ?? Z), l = o.l ?? L.tiles, s = Math.hypot(h, Z) * .5, g = o.gc || c; this.push(x, y, z, o.ry); const A = [-X, 0, Z], B = [X, 0, Z], C = [X, 0, -Z], D = [-X, 0, -Z], R = [-X + q, h, 0], S = [X - q, h, 0];
    this.tri([A, B, S, R], [[0, 0], [w * .5, 0], [(w - q) * .5, s], [q * .5, s]], c, l).tri([C, D, R, S], [[0, 0], [w * .5, 0], [(w - q) * .5, s], [q * .5, s]], c, l);
    const gl = q ? l : o.gl ?? L.stucco; this.tri([B, C, S], [[0, 0], [d * .5, 0], [d * .25, s]], g, gl).tri([D, A, R], [[0, 0], [d * .5, 0], [d * .25, s]], g, gl); return this.pop();
  }
  // round or many-sided solid from a profile [[radius, height], ...]
  turn(pts, n, x, y, z, c, o = {}) {
    this.push(x, y, z, o.ry); const l = o.l ?? L.stucco, u = o.u || 1, cs = Array.isArray(c?.[0]) || (Array.isArray(c) && typeof c[0] === 'string') ? c : null, off = o.flat ? .5 : 0;
    for (let i = 0; i + 1 < pts.length; i++) { const [r0, y0] = pts[i], [r1, y1] = pts[i + 1], s = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / s, nr = (y1 - y0) / s, cc = cs ? cs[i % cs.length] : c;
      for (let k = 0; k < n; k++) { const a = (k + off) / n * 6.28319, b = (k + 1 + off) / n * 6.28319, P = (r, h, t) => [Math.sin(t) * r, h, Math.cos(t) * r], N = t => o.flat ? undefined : [Math.sin(t) * nr, ny, Math.cos(t) * nr], Ns = o.flat ? undefined : [N(a), N(b), N(b), N(a)], m = o.fl ? 1 : 6.283 * Math.max(r0, r1) / n / 3;
        this.tri([P(r0, y0, a), P(r0, y0, b), P(r1, y1, b), P(r1, y1, a)], [[k * m * u, y0 / 3], [(k + 1) * m * u, y0 / 3], [(k + 1) * m * u, o.fl ? y0 / 3 + o.fl : y1 / 3], [k * m * u, o.fl ? y0 / 3 + o.fl : y1 / 3]], cc, l, Ns); } }
    return this.pop();
  }
  dome(r, x, y, z, c, o = {}) { const p = []; const n = o.n || 8; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI / 2; p.push([Math.cos(t) * r * (o.onion ? 1 + .16 * Math.sin(t * 2) : 1), Math.sin(t) * r * (o.k || 1)]); } return this.turn(p, o.s || 16, x, y, z, c, o); }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('lay', new THREE.BufferAttribute(new Uint8Array(this.l), 1)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
