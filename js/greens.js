// Small things on the ground close to the rider: blades of grass, fallen leaves, pebbles, scraps of paper.
import * as THREE from 'three';
import { U } from './materials.js';
import { T, hash } from './layers.js';
const h2 = (i, j, k = 0) => hash(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k + 1, 83492791));

function tuft() {   // nine curved blades
  const P = [], N = [], C = [], I = []; for (let b = 0; b < 9; b++) { const a = b * 2.4, q = .03 + .15 * h2(b, 1), x = Math.cos(a) * q, z = Math.sin(a) * q, d = h2(b, 2) * 6.3, H = .1 + .13 * h2(b, 3), w = .007 + .004 * h2(b, 4), l = .03 + .07 * h2(b, 5), k = P.length / 3, v = .75 + .5 * h2(b, 6);
    for (const [t, s] of [[0, 1], [.55, .8], [1, 0]]) for (const e of s ? [-1, 1] : [0]) { P.push(x + Math.cos(d) * l * t * t - Math.sin(d) * w * s * e, H * t * (1 - .15 * t), z + Math.sin(d) * l * t * t + Math.cos(d) * w * s * e); N.push(Math.cos(d) * .3, .9, Math.sin(d) * .3); const g = v * (.42 + .75 * t); C.push(.165 * g + .05 * t, .235 * g, .06 * g); } I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); }
  return geo(P, N, C, I);
}
const geo = (P, N, C, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; };
function leaf() {   // a dry leaf, folded along its middle and curled at the tip
  const P = [], N = [], C = [], I = [], n = 5; for (let i = 0; i <= n; i++) { const t = i / n, w = .024 * Math.sin(Math.PI * Math.min(.97, .08 + t * .92)) ** .8, x = (t - .5) * .085, y = .006 + .02 * (t - .35) ** 2 * 4; for (const e of [-1, 0, 1]) { P.push(x, y + Math.abs(e) * w * .35, e * w); N.push(0, .95, e * -.3); C.push(1 - .25 * !e, 1 - .25 * !e, 1 - .25 * !e); } if (i) for (const e of [0, 1]) { const k = i * 3 + e; I.push(k - 3, k - 2, k, k - 2, k + 1, k); } }
  return geo(P, N, C, I);
}
function pebble() { const g = new THREE.IcosahedronGeometry(.022, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * .55 + .006); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.count * 3).fill(1), 3)); g.deleteAttribute('uv'); return g; }
function material(R, wind) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8, envMapIntensity: .8 });
  m.onBeforeCompile = s => { s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `vec3 at = instanceMatrix[3].xyz; float gone = 1. - smoothstep(.6, 1., length(at.xz - cameraPosition.xz)/${R.toFixed(1)}); vec3 transformed = position*gone;
      ${wind ? 'float gust = sin(uTime*1.9 + at.x*.55 + at.z*.4)*.6 + sin(uTime*4.3 + at.x*2.1)*.25; transformed.xz += vec2(.045, .03)*gust*position.y*position.y*22.*gone;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'); };
  m.customProgramCacheKey = () => 'green' + wind + R; return m;
}
const DRY = { berlin: ['#8a6a2c', '#a8842f', '#6e4a22', '#7c7a34', '#59391e'], chennai: ['#6d5a34', '#8a7440', '#4e3f28', '#6b6e3a', '#94825a'] }, SCRAP = ['#d9d5ca', '#c8c2b2', '#b8452e', '#3f6ea5', '#d8b23c'], STONE = ['#8f8778', '#a79c88', '#6f6a60', '#b9ab92'];
export class Greens {
  constructor(world, q) {
    this.w = world; this.q = q; this.R = q.grass; this.x = this.z = 1e9; this.memo = new Map(); if (!this.R) return; const mk = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.receiveShadow = true; o.count = 0; o.keep = 1; o.setColorAt(0, new THREE.Color(1, 1, 1)); world.root.add(o); return o; }, R2 = this.R * 1.5;
    this.grass = mk(tuft(), material(this.R, true), Math.ceil(3.2 * this.R * this.R / .1)); this.leaf = mk(leaf(), material(R2, false), 1500); this.peb = mk(pebble(), material(R2, false), 1500); const c = s => new THREE.Color(s); this.dry = DRY[world.city].map(c); this.scrap = SCRAP.map(c); this.stone = STONE.map(c); this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.V = new THREE.Vector3(); this.S = new THREE.Vector3(); this.C = new THREE.Color();
  }
  kind(i, j, s) {   // what lies under a cell; remembered, because looking it up is slow
    const k = s + ':' + i + ',' + j; let v = this.memo.get(k); if (v !== undefined) return v; const x = i * s, z = j * s, t = this.w.tileAt(x, z); if (!t?.r) return 'x';
    v = this.w.surface(x, z); if (v === 'land' && this.w.lawn(t, x, z)) v = 'lawn'; this.memo.set(k, v); return v;
  }
  put(o, x, y, z, a, s, tilt, col) { if (o.count >= o.instanceMatrix.count) return; this.E.set(tilt, a, tilt * .7); this.Q.setFromEuler(this.E); this.M.compose(this.V.set(x, y, z), this.Q, this.S.setScalar(s)); o.setMatrixAt(o.count, this.M); o.setColorAt(o.count++, col); }
  update(x, z, force) {
    if (!this.R || !force && Math.hypot(x - this.x, z - this.z) < 2.5) return; this.x = x; this.z = z; if (this.memo.size > 60000) this.memo.clear(); const IN = this.w.IN, g = this.grass, l = this.leaf, p = this.peb; g.count = l.count = p.count = 0;
    let s = .32, R = this.R, n = Math.ceil(R / s), ci = Math.round(x / s), cj = Math.round(z / s); for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { if (Math.hypot(i * s - x, j * s - z) > R) continue; if (this.kind(i, j, s) !== 'lawn') continue; const a = h2(i, j), b = h2(i, j, 1); if (IN && a < .35) continue; this.C.setRGB(.8 + b * .5, .9 + b * .3, .7 + a * .5); if (IN) this.C.multiply(this.tan ||= new THREE.Color(1.5, 1.12, 1.1)); this.put(g, (i + a - .5) * s, .0, (j + b - .5) * s, a * 6.3, .65 + h2(i, j, 2) * .75, 0, this.C); }
    s = .55; R *= 1.5; n = Math.ceil(R / s); ci = Math.round(x / s); cj = Math.round(z / s); for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const a = h2(i, j, 3); if (a > .34 || Math.hypot(i * s - x, j * s - z) > R) continue; const k = this.kind(i, j, s); if (k === 'water' || k === 'x') continue; const b = h2(i, j, 4), c = h2(i, j, 5), y = k === 'walk' ? .145 : k === 'road' ? .008 : k === 'lawn' && !IN ? .0 : .003, X = (i + b - .5) * s, Z = (j + c - .5) * s;
      if (k === 'road' && a > .07 && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([e, f]) => this.kind(i + e * 2, j + f * 2, s) !== 'road')) continue;   // traffic sweeps the middle clean, things gather at the edges
      if (IN && k !== 'walk' && a > .1) this.put(p, X, y, Z, b * 6.3, .4 + c * c * 1.5, 0, this.stone[b * 97 % 4 | 0]); else if (IN && a < .018) this.put(l, X, y + .005, Z, b * 6.3, 1.1 + c * 1.1, (c - .5) * .5, this.scrap[b * 97 % 5 | 0]); else for (let e = 0; e < (a < .1 ? 3 : 1); e++) this.put(l, X + e * .09 * (b - .5) * 3, y, Z + e * .1 * (c - .5) * 3, b * 6.3 + e * 2, .6 + c * .7, (h2(i, j, 6 + e) - .5) * .5, this.dry[(b * 97 + e) % 5 | 0]);
    }
    for (const o of [g, l, p]) { o.visible = o.count > 0; o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; }
  }
}
