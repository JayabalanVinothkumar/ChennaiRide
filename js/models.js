// Vehicles, people, trees and street furniture, all built from code.
// Per-vertex "aux": x = takes the instance paint, y = roughness, z = glow, w = part id for animation.
import * as THREE from 'three';
import { U } from './materials.js';
import { rng } from './layers.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), c3 = new THREE.Color();
export class MB {
  constructor() { this.p = []; this.n = []; this.c = []; this.a = []; this.i = []; this.m = new THREE.Matrix4(); this.part = 0; }
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { this.m.compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s)); return this; }
  geo(g, col, o = {}) {
    const P = g.attributes.position, N = g.attributes.normal, k = this.p.length / 3, nm = new THREE.Matrix3().getNormalMatrix(this.m), v = V(0, 0, 0); c3.set(col); const e = o.paint ? 1 : 0;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(this.m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(c3.r, c3.g, c3.b); this.a.push(e, o.r ?? .7, o.glow || 0, o.part ?? this.part); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(k + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(k + i);
    return this;
  }
  box(w, h, d, col, o) { return this.geo(new THREE.BoxGeometry(w, h, d), col, o); }
  cyl(r0, r1, h, n, col, o) { return this.geo(new THREE.CylinderGeometry(r0, r1, h, n, 1, o?.open), col, o); }
  ball(r, n, col, o) { return this.geo(new THREE.SphereGeometry(r, n, Math.max(4, n * .7 | 0)), col, o); }
  torus(R, r, n, col, o) { return this.geo(new THREE.TorusGeometry(R, r, 6, n), col, o); }
  lathe(pts, n, col, o) { return this.geo(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n), col, o); }
  tube(pts, r, col, o = {}) { return this.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'catmullrom', o.ten ?? .3), o.seg || pts.length * 4, r, o.n || 6), col, o); }
  rod(a, b, r, col, o) { const A = V(...a), B = V(...b), d = B.clone().sub(A), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()), s = this.m.clone(); this.m = s.clone().multiply(new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5), q, V(1, 1, 1))); this.cyl(r, r, d.length(), o?.n || 6, col, o); this.m = s; return this; }
  // rounded, bevelled extrusion of a side profile (x forward, y up), width across z
  ext(pts, w, col, o = {}) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), b = o.bev ?? .04, g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: o.bs || 2, curveSegments: 8 }); g.translate(0, 0, -w / 2 + b); return this.geo(g, col, o); }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(this.a, 4)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}

// ------------------------------------------------------------------ materials
export function propMaterial(kind = '') {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: kind === 'human' ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = s => {
    s.uniforms.uNight = U.night; s.uniforms.uTime = U.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aux; varying vec3 vAux; uniform float uTime; ${kind === 'human' ? 'attribute vec4 gait; attribute vec3 tint2;' : ''}`)
      .replace('#include <color_vertex>', `vAux = aux.xyz; vColor = vec4(1.); 
        #ifdef USE_COLOR
        vColor.rgb = color;
        #endif
        #ifdef USE_INSTANCING_COLOR
        vColor.rgb = mix(vColor.rgb, ${kind === 'human' ? 'aux.w > 4.5 ? tint2 * color : ' : ''}instanceColor.rgb * color, aux.x);
        #endif`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        ${kind === 'human' ? `float ph = uTime*gait.x + gait.y, sw = gait.z, id = mod(aux.w,5.), hipy = .9; float an = 0.; vec2 pv = vec2(0.);
          if (id>.5 && id<2.5) { an = sin(ph + (id>1.5?3.1416:0.))*sw; pv = vec2(hipy, 0.); } if (id>2.5) { an = -sin(ph + (id>3.5?3.1416:0.))*sw*.85; pv = vec2(1.36, 0.); }
          float ca = cos(an), sa = sin(an); objectNormal.yz = vec2(objectNormal.y*ca - objectNormal.z*sa, objectNormal.y*sa + objectNormal.z*ca);` : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${kind === 'human' ? `{ vec2 q = transformed.yz - pv; if (id<2.5 && id>.5 && q.x < -.42) { float kn = max(0., -sin(ph + (id>1.5?3.1416:0.) + .9))*sw*1.3; vec2 k = q - vec2(-.42,0.); q = vec2(-.42,0.) + vec2(k.x*cos(kn)+k.y*sin(kn), k.y*cos(kn)+k.x*sin(kn)); } transformed.yz = pv + vec2(q.x*ca - q.y*sa, q.x*sa + q.y*ca); transformed.y += abs(sin(ph))*.03*sw; }` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAux; uniform float uNight;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vAux.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vAux.y < .3 && vAux.y > .22 ? .75 : 0.;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vAux.z * mix(.12, 3.2, uNight);');
  };
  m.customProgramCacheKey = () => 'prop' + kind; return m;
}

// ------------------------------------------------------------------ cars
const GL = '#10171c', BK = '#17181a', CH = '#c9ccce';
function wheel(m, x, y, z, r, w, n = 18) {
  m.at(x, y, z, Math.PI / 2).cyl(r, r, w, n, '#141414', { r: .9 }); const s = Math.sign(z) || 1;
  m.at(x, y, z + s * (w / 2 + .004), s * Math.PI / 2).cyl(r * .66, r * .62, .02, n, '#a9adb1', { r: .28 }); m.at(x, y, z + s * (w / 2 + .012), s * Math.PI / 2).cyl(r * .2, r * .2, .02, 8, '#5b5e62', { r: .28 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; m.at(x + Math.cos(a) * r * .4, y + Math.sin(a) * r * .4, z + s * (w / 2 + .012), 0, 0, a + .63).box(r * .13, r * .32, .012, '#2b2d30', { r: .6 }); }
}
// body from cross sections along the car: [x, half width, sill, shoulder, glass top or 0, roof half width]
function car(st, o) {
  const m = new MB(), { wb, r = .32, w } = o, g = new THREE.BufferGeometry(), rows = st.map(([x, hw, y0, y1, yt, rw]) => {
    const cab = yt > y1 + .06, p = [[y0, hw * .9], [y0 + .1, hw * .985], [(y0 + y1) * .52, hw], [y1 - .07, hw * .985], [y1, hw * .93]];
    p.push(cab ? [yt - .05, rw] : [y1 + .012, hw * .8], cab ? [yt, rw * .86] : [y1 + .03, hw * .5], cab ? [yt + .02, 0] : [y1 + .04, 0]); return { x, p, cab };
  });
  const nrm = (A, B, C, D) => V(...B).sub(V(...A)).cross(V(...D).sub(V(...A)));
  const smooth = {}; const add = (P, n) => { const k = P.map(v => v.toFixed(3)).join(); (smooth[k] ||= V(0, 0, 0)).add(n); return k; };
  const quads = [];
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < 7; j++) for (const s of [1, -1]) {
    const a = rows[i], b = rows[i + 1], P = (q, k) => [q.x, q.p[k][0], q.p[k][1] * s]; let Q = [P(a, j), P(b, j), P(b, j + 1), P(a, j + 1)]; if (s < 0) Q.reverse();
    const n = nrm(...Q); if (n.lengthSq() < 1e-9) { const n2 = nrm(Q[1], Q[2], Q[3], Q[0]); n.copy(n2); }
    const glass = (j === 4 && (a.cab || b.cab)) || (j > 4 && a.cab !== b.cab), pil = glass && j === 4 && a.cab && b.cab && o.pillars?.includes(i);
    quads.push([Q, glass && !pil, Q.map(q => add(q, n)), pil]);
  }
  const p = [], nn = [], ix = [], put = (list, col, op) => { const pp = [], qq = [], ii = []; for (const [Q, , ks] of list) { const k = pp.length / 3; Q.forEach((q, e) => { pp.push(...q); const v = smooth[ks[e]].clone().normalize(); qq.push(v.x, v.y, v.z); }); ii.push(k, k + 1, k + 2, k, k + 2, k + 3); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(qq, 3)); G.setIndex(ii); m.at().geo(G, col, op); };
  put(quads.filter(q => !q[1] && !q[3]), '#ffffff', { paint: 1, r: .22 - .02 }); put(quads.filter(q => q[1]), GL, { r: .06 }); put(quads.filter(q => q[3]), BK, { r: .3 + .05 });
  const F = rows.at(-1), B = rows[0], xf = F.x, xb = B.x, ym = st.at(-1)[3], yb = st[0][3], fy = o.fy || .28;
  for (const [x, s] of [[xf, 1], [xb, -1]]) { const R = s > 0 ? F : B; const G = new THREE.BufferGeometry(), pp = [], ii = []; R.p.forEach(q => pp.push(x, q[0], q[1], x, q[0], -q[1])); for (let j = 0; j < 7; j++) { const a = j * 2; s > 0 ? ii.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : ii.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } G.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); G.setIndex(ii); const f = G.toNonIndexed(); f.computeVertexNormals(); m.at().geo(f, '#fff', { paint: 1, r: .2 }); }
  m.at(xf - .02, (fy + ym) / 2 + .1, 0).box(.08, .12, w * .5, BK, { r: .4 }); m.at(xf + .01, fy + .08, 0).box(.08, .16, w * .86, o.bump || '#26282b', { r: .5 }); m.at(xb - .01, fy + .1, 0).box(.08, .18, w * .86, o.bump || '#26282b', { r: .5 });
  for (const s of [1, -1]) {
    m.at(xf - .05, ym - .1, s * w * .36, 0, -s * .25).box(.16, .13, w * .17, '#fff6e0', { r: .1, glow: 1 }); m.at(xb + .04, yb - .12, s * w * .38, 0, s * .15).box(.12, .15, w * .15, '#b3140f', { r: .2, glow: .7 });
    m.at(o.mx ?? .55, (o.my ?? .98), s * (w / 2 + .09)).box(.1, .12, .18, '#fff', { paint: 1, r: .25 }); for (const x of o.doors || [.55, -.35]) m.at(x - .22, o.dy ?? .78, s * (w / 2 - .005)).box(.16, .025, .03, CH, { r: .25 });
    for (const x of wb) { m.at(x, r + .03, s * (w / 2 - .06), Math.PI / 2).cyl(r + .07, r + .07, .13, 18, '#0c0c0d', { r: .95 }); wheel(m, x, r, s * (w / 2 - .09), r, .2); }
  }
  m.at(xf + .055, fy + .16, 0).box(.01, .11, .48, '#f4f4f0', { r: .5 }); m.at(xb - .055, .62, 0).box(.01, .11, .48, o.plate || '#f4f4f0', { r: .5 });
  m.at(0, .3, 0).box(xf - xb - .5, .18, w * .8, '#0b0b0c'); o.extra?.(m); return m.done();
}
const sedan = o => car([[-2.25, .7, .36, .86, 0, 0], [-2.1, .84, .28, .95, 0, 0], [-1.5, .88, .24, .98, 0, 0], [-1.25, .89, .24, .98, 1.02, .8], [-.62, .9, .22, .97, 1.4, .63], [.0, .9, .22, .95, 1.45, .62], [.35, .9, .22, .93, 1.41, .62], [1.1, .89, .22, .92, .95, .74], [1.7, .87, .24, .86, 0, 0], [2.12, .82, .28, .76, 0, 0], [2.26, .68, .36, .68, 0, 0]], { w: 1.8, wb: [-1.36, 1.38], pillars: [4], ...o });
const hatch = o => car([[-1.95, .74, .36, .92, 0, 0], [-1.86, .83, .28, 1.0, 1.06, .74], [-1.5, .86, .24, 1.0, 1.44, .62], [-.6, .87, .22, .97, 1.5, .63], [.15, .87, .22, .95, 1.47, .62], [.95, .86, .22, .93, .97, .74], [1.45, .85, .24, .88, 0, 0], [1.86, .79, .28, .76, 0, 0], [1.98, .66, .36, .68, 0, 0]], { w: 1.74, wb: [-1.24, 1.26], r: .31, pillars: [3], ...o });
const suv = o => car([[-2.15, .8, .42, 1.05, 0, 0], [-2.08, .88, .34, 1.12, 1.2, .8], [-1.75, .92, .3, 1.12, 1.64, .7], [-.6, .93, .3, 1.09, 1.7, .7], [.2, .93, .3, 1.07, 1.66, .69], [.95, .92, .3, 1.05, 1.1, .8], [1.5, .91, .32, 1.0, 0, 0], [2.05, .86, .36, .9, 0, 0], [2.18, .74, .44, .8, 0, 0]], { w: 1.86, wb: [-1.3, 1.35], r: .37, my: 1.12, dy: .9, pillars: [3], ...o });
const van = o => car([[-2.6, .9, .4, 1.15, 2.12, .84], [-2.5, .97, .34, 1.2, 2.28, .88], [-.5, .98, .32, 1.2, 2.32, .88], [.9, .98, .32, 1.18, 2.25, .86], [1.75, .97, .32, 1.14, 1.2, .84], [2.3, .92, .34, 1.02, 0, 0], [2.55, .8, .42, .9, 0, 0]], { w: 1.98, wb: [-1.6, 1.7], r: .35, my: 1.3, mx: 1.2, dy: 1, doors: [1], extra: m => { for (const s of [1, -1]) m.at(-1.05, 1.68, s * .955, s * .1).box(2.9, .86, .06, '#fff', { paint: 1, r: .2 }); m.at(-2.58, 1.5, 0).box(.04, .9, 1.6, '#fff', { paint: 1, r: .2 }); }, ...o });
const ambassador = () => car([[-2.15, .66, .42, .78, 0, 0], [-2.0, .78, .34, .95, 0, 0], [-1.4, .82, .3, 1.02, 0, 0], [-1.1, .83, .28, 1.03, 1.1, .74], [-.7, .83, .28, 1.03, 1.5, .62], [.1, .83, .28, 1.02, 1.58, .62], [.45, .83, .28, 1.01, 1.5, .62], [.8, .82, .28, 1.0, 1.04, .72], [1.5, .78, .3, .99, 0, 0], [1.95, .7, .34, .9, 0, 0], [2.15, .56, .42, .72, 0, 0]], { w: 1.66, wb: [-1.2, 1.28], r: .33, bump: CH, pillars: [4] });

const taxiSign = (y, col, t) => m => { m.at(-.1, y, 0).box(.18, .13, .5, col, { r: .4, glow: .7 }); };
function bus(o) {                                              // o: len, h, decks, col
  const m = new MB(), { len: Ln, h, w = 2.5, decks = 1, stripe, open } = o, x0 = -Ln / 2, x1 = Ln / 2;
  m.at().ext([[x0, .38], [x1 - .1, .38], [x1, .7], [x1 - .05, h - .5], [x1 - .3, h], [x0 + .15, h], [x0, h - .2]], w, '#fff', { paint: 1, r: .3 + .05, bev: .09 });
  for (let d = 0; d < decks; d++) {
    const y = 1.62 + d * 2.02, hh = decks > 1 ? .98 : 1.05, n = Math.round(Ln / 1.45), s = (Ln - .9) / n;
    for (const z of [1, -1]) { m.at(-.1, y, z * (w / 2 - .002)).box(Ln - .7, hh, .02, open ? '#1a1613' : GL, { r: open ? .9 : .07 }); for (let i = 0; i <= n; i++) m.at(x0 + .35 + i * s, y, z * (w / 2 + .006)).box(.07, hh, .02, open ? '#fff' : BK, { paint: open ? 1 : 0, r: .4 }); if (open) m.at(-.1, y, z * (w / 2 + .01)).box(Ln - .7, .04, .02, '#c9c9c9', { r: .4 }); }
    m.at(x1 - .02 - d * .06, y + .06, 0, 0, 0, .05).box(.05, hh + .28, w - .3, GL, { r: .06 }); m.at(x0 + .0, y + .1, 0).box(.03, hh * .8, w - .6, GL, { r: .08 });
  }
  m.at(x1 - .03, decks > 1 ? 2.62 : h - .32, 0).box(.12, .3, w * .72, '#171310', { r: .4 }); for (let i = 0; i < 9; i++) m.at(x1 + .035, decks > 1 ? 2.62 : h - .32, -.7 + i * .17).box(.01, .15, .1, '#ffb53a', { glow: 1 });
  if (stripe) for (const z of [1, -1]) m.at(0, .82, z * (w / 2 + .004)).box(Ln - .3, .22, .015, stripe, { r: .4 });
  for (const z of [1, -1]) {
    for (const x of [x0 + Ln * .26, x1 - Ln * .2]) { m.at(x, .55, z * (w / 2 - .02), Math.PI / 2).cyl(.6, .6, .09, 20, '#0d0d0e'); wheel(m, x, .5, z * (w / 2 - .12), .5, .28, 20); }
    m.at(x1 + .02, .82, z * .92).box(.06, .2, .34, '#fff4da', { r: .1, glow: 1 }); m.at(x0 - .01, 1, z * 1.02).box(.05, .34, .18, '#b3140f', { r: .2, glow: .8 }); m.at(x1 + .16, 2.1, z * (w / 2 + .12)).box(.08, .42, .22, BK, { r: .4 });
  }
  const ds = o.left ? -1 : 1; for (const x of [x1 - 1.15, x0 + Ln * .52]) { m.at(x, 1.38, ds * (w / 2 + .008)).box(1.1, 2.0, .025, GL, { r: .08 }); m.at(x, 1.38, ds * (w / 2 + .02)).box(.05, 2, .02, BK); }
  m.at(0, .4, 0).box(Ln - 1, .3, w - .3, '#101011'); return m.done();
}
function auto() {
  const m = new MB(), y = '#f6c21c', k = '#151515';
  m.at().ext([[-1.28, .4], [-1.25, 1.0], [-.55, 1.02], [-.48, .5], [.42, .42], [.62, .86], [1.0, .92], [1.28, .74], [1.36, .46], [1.1, .3], [-1.1, .3]], 1.28, y, { r: .32, bev: .06 });
  m.at(-.62, 1.0, 0).box(1.3, .9, 1.2, k, { r: .85 }); m.at(.1, .98, 0).box(1.0, .95, 1.05, '#201c18', { r: .9 });
  m.at().ext([[-1.32, 1.36], [-1.24, 1.68], [-.6, 1.8], [.5, 1.78], [.86, 1.66], [.88, 1.58], [-.3, 1.62], [-1.2, 1.4]], 1.36, k, { r: .8, bev: .05 });
  m.at(.88, 1.25, 0, 0, 0, .28).box(.03, .68, 1.08, '#26343a', { r: .06 }); for (const s of [1, -1]) { m.at(.88, 1.25, s * .56, 0, 0, .28).box(.05, .72, .05, k); m.at(-.2, 1.3, s * .63).box(.05, .72, .04, k); wheel(m, -.82, .24, s * .56, .24, .13, 14); m.at(1.24, .66, s * .4, 0, 0, Math.PI / 2).cyl(.08, .07, .06, 10, '#fff4da', { r: .1, glow: 1 }); m.at(-1.31, .7, s * .5).box(.04, .14, .12, '#c01810', { glow: .7, r: .2 }); }
  m.at(1.34, .72, 0, 0, 0, Math.PI / 2).cyl(.11, .1, .08, 12, '#fff4da', { r: .1, glow: 1 }); m.at(1.02, .24, 0, Math.PI / 2).cyl(.24, .24, .11, 14, '#141414', { r: .9 }); m.at(-.45, .72, 0).box(.5, .14, 1.1, '#5a1f1a'); m.at(-.72, 1.06, 0).box(.12, .55, 1.1, '#5a1f1a');
  m.at(-1.33, .84, 0).box(.02, .16, .5, '#f4c93a'); m.at(-1.3, 1.14, 0).box(.03, .22, .8, '#1a1a1a'); seated(m, .32, .72, 0, '#b98a5a', '#c9a24a'); return m.done();
}
function seated(m, x, y, z, skin, shirt, o = {}) {              // a sitting torso with arms forward
  const S = { r: .85, paint: o.paint ? 1 : 0 }; m.at(x, y + .3, z, 0, 0, -.08).geo(new THREE.CapsuleGeometry(.17, .3, 4, 10), shirt, S); m.at(x + .02, y + .72, z).ball(.115, 12, skin); m.at(x - .015, y + .77, z).ball(.12, 10, o.helmet || '#15100c', { r: o.helmet ? .2 : .9 });
  for (const s of [1, -1]) { m.at().rod([x, y + .48, z + s * .19], [x + .22, y + .24, z + s * .25], .05, shirt, S); m.at().rod([x + .22, y + .24, z + s * .25], [x + (o.reach || .48), y + (o.hand ?? .32), z + s * .22], .04, skin); if (!o.nolegs) { m.at().rod([x + .02, y + .06, z + s * .1], [x + .4, y + .02, z + s * .16], .08, o.trouser || '#2d3340'); m.at().rod([x + .4, y + .02, z + s * .16], [x + .42, y - .4, z + s * .16], .065, o.trouser || '#2d3340'); m.at(x + .48, y - .43, z + s * .16).box(.24, .07, .09, '#1b1612'); } }
}
function scooter(rider = true, bikeStyle = false) {
  const m = new MB(); for (const x of [-.62, .62]) { m.at(x, bikeStyle ? .3 : .24, 0).torus(bikeStyle ? .26 : .19, .055, 18, '#131313', { r: .9 }); m.at(x, bikeStyle ? .3 : .24, 0, Math.PI / 2).cyl(.14, .14, .09, 12, '#9a9da0', { r: .28 }); }
  if (bikeStyle) { m.at(.0, .52, 0).box(.42, .34, .24, '#33363a', { r: .4 }); m.at(.2, .82, 0, 0, 0, -.12).geo(new THREE.CapsuleGeometry(.13, .3, 4, 10).rotateZ(Math.PI / 2), '#fff', { paint: 1, r: .2 }); m.at(-.32, .8, 0).box(.62, .1, .25, '#151515'); m.at().rod([.62, .3, .08], [.42, 1.02, .08], .025, CH, { r: .25 }).rod([.62, .3, -.08], [.42, 1.02, -.08], .025, CH, { r: .25 }).rod([-.62, .3, .1], [-.1, .45, .1], .03, '#222').rod([-.7, .34, -.14], [.0, .34, -.14], .04, CH, { r: .25 }); m.at(.58, .88, 0).ball(.1, 10, '#fff4da', { glow: 1, r: .1 }); }
  else { m.at().ext([[-.85, .5], [-.8, .78], [-.2, .8], [-.12, .38], [.3, .32], [.36, .3], [.2, .24], [-.5, .28]], .34, '#fff', { paint: 1, r: .22, bev: .06, bs: 3 }); m.at().ext([[.36, .3], [.5, .92], [.44, .95], [.28, .34]], .42, '#fff', { paint: 1, r: .22, bev: .04 }); m.at(.62, .42, 0).box(.42, .07, .15, '#fff', { paint: 1, r: .22 }); m.at(-.42, .84, 0).box(.72, .09, .28, '#1b1512'); m.at().rod([.62, .24, 0], [.43, 1.0, 0], .035, '#777', { r: .28 }); m.at(.5, 1.0, 0).ball(.1, 10, '#fff', { paint: 1, r: .22 }); m.at(.585, 1.0, 0).ball(.06, 8, '#fff4da', { glow: 1, r: .1 }); }
  m.at().rod([.4, 1.06, -.34], [.4, 1.06, .34], .018, '#222'); for (const s of [1, -1]) m.at().rod([.4, 1.06, s * .24], [.38, 1.3, s * .34], .008, '#222').at(.38, 1.32, s * .36).box(.02, .08, .12, '#222'); m.at(-.9, .66, 0).box(.05, .08, .16, '#c01810', { glow: .8 });
  if (rider) seated(m, -.28, .86, 0, '#a87b50', '#e8e8e8', { paint: 0, helmet: bikeStyle ? '#1e2a44' : '#a02020', reach: .66, hand: .24 }); return m.done();
}
function train(kind) {
  const m = new MB(), Ln = 20, w = kind === 'metro' ? 2.9 : 3, h = 3.7, main = kind === 'sbahn' ? '#b5342a' : kind === 'metro' ? '#d9dde0' : '#e9e4d6', low = kind === 'sbahn' ? '#d9a441' : kind === 'metro' ? '#1d5aa6' : '#2d7a50';
  m.at().ext([[-Ln / 2 + .1, .7], [Ln / 2 - .1, .7], [Ln / 2 - .1, h - .4], [Ln / 2 - .5, h], [-Ln / 2 + .5, h], [-Ln / 2 + .1, h - .4]], w, main, { r: .35, bev: .1 });
  for (const z of [1, -1]) { m.at(0, 1.15, z * (w / 2 + .01)).box(Ln - .4, .6, .02, low, { r: .4 }); m.at(0, 2.35, z * (w / 2 + .005)).box(Ln - .8, .95, .02, GL, { r: .07, glow: .12 }); for (let i = -3; i <= 3; i += 2) m.at(i * 2.6, 2.0, z * (w / 2 + .02)).box(1.35, 2.1, .02, main, { r: .4 }).at(i * 2.6, 2.4, z * (w / 2 + .03)).box(1.0, .85, .02, GL, { r: .07 }); }
  for (const s of [1, -1]) { m.at(s * (Ln / 2 - .06), 2.4, 0).box(.08, 1.1, w * .8, GL, { r: .07 }); for (const z of [1, -1]) m.at(s * (Ln / 2 - .02), 1.35, z).box(.08, .18, .3, '#fff4da', { glow: 1 }); m.at(s * 6.5, .5, 0).box(3, .5, 2.2, '#1a1a1b'); }
  m.at(0, h + .1, 0).box(5, .25, 1.8, '#8b8f92'); return m.done();
}

// ------------------------------------------------------------------ people. part ids: 1/2 legs, 3/4 arms, +5 = second colour
function human(o) {
  const m = new MB(), sk = '#ffffff', skin = o.skin, S = { paint: 1, r: .9 }, T = p => ({ paint: 1, r: .9, part: p + 5 });
  if (o.skirt) { m.at(0, .55, 0).lathe([[.21, -.5], [.24, -.45], [.19, .1], [.155, .42]].map(p => p), 14, sk, T(0)); for (const [s, p] of [[1, 1], [-1, 2]]) m.at(s * .08, .06, .03).box(.08, .07, .22, '#3a2a20', { part: p }); }
  else for (const [s, p] of [[1, 1], [-1, 2]]) { m.at(s * .09, .69, 0).cyl(.082, .066, .44, 9, sk, T(p)); m.at(s * .09, .27, 0).cyl(.064, .05, .42, 9, o.short ? skin : sk, o.short ? { part: p } : T(p)); m.at(s * .09, .045, .045).box(.09, .08, .25, '#241c17', { part: p }); }
  m.at(0, 1.02, 0, 0, 0, 0, [1, 1, .68]).cyl(.165, .15, .2, 12, sk, o.skirt ? T(0) : S); m.at(0, 1.25, 0, 0, 0, 0, [1, 1, .64]).geo(new THREE.CapsuleGeometry(.175, .2, 4, 12), sk, S); if (o.coat) m.at(0, .86, 0, 0, 0, 0, [1, 1, .72]).cyl(.18, .21, .4, 12, sk, S);
  m.at(0, 1.5, 0).cyl(.05, .055, .1, 8, skin); m.at(0, 1.64, 0, 0, 0, 0, [.92, 1.12, 1]).ball(.105, 14, skin); m.at(0, 1.675, -.018, 0, 0, 0, [1, 1.05, 1.05]).ball(.108, 12, o.hair, { r: .75 }); m.at(0, 1.625, .1).box(.025, .035, .03, skin);
  if (o.long) m.at(0, 1.5, -.085).geo(new THREE.CapsuleGeometry(.05, .3, 4, 8), o.hair); if (o.flower) m.at(0, 1.64, -.12).torus(.05, .02, 10, '#fff8ea');
  for (const [s, p] of [[1, 3], [-1, 4]]) { m.at(s * .215, 1.24, 0, 0, 0, s * .06).cyl(.05, .042, .28, 8, o.sleeve === 0 ? skin : sk, o.sleeve === 0 ? { part: p } : { ...S, part: p }); m.at(s * .232, .98, .02).cyl(.037, .03, .27, 8, o.coat ? sk : skin, o.coat ? { ...S, part: p } : { part: p }); m.at(s * .236, .82, .03).ball(.042, 7, skin, { part: p }); }
  if (o.sari) { m.at(.02, 1.24, .012, 0, 0, .62, [1, 1, .72]).cyl(.2, .2, .13, 14, sk, T(0)); m.at(.13, .98, -.14, .1).box(.18, .62, .02, sk, T(0)); }
  if (o.bag) m.at(0, 1.25, -.18).geo(new THREE.CapsuleGeometry(.12, .16, 4, 8), o.bag); return m.done();
}

// ------------------------------------------------------------------ trees
export function leafTexture(kind, S = 512) {
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), r = rng(kind.length * 31 + 7); x.clearRect(0, 0, S, S);
  if (kind === 'palm') { x.lineWidth = S * .012; x.strokeStyle = '#8f8a48'; x.beginPath(); x.moveTo(S * .5, S); x.lineTo(S * .5, S * .04); x.stroke(); for (let i = 0; i < 46; i++) { const t = i / 46, y = S * (.97 - t * .92), l = S * .46 * Math.sin(Math.PI * Math.min(1, .2 + t * .85)) ** .7; for (const s of [1, -1]) { x.fillStyle = `hsl(${74 + r() * 26},${42 + r() * 16}%,${24 + r() * 20}%)`; x.beginPath(); x.moveTo(S * .5, y - S * .012); x.quadraticCurveTo(S * .5 + s * l * .5, y - S * .02, S * .5 + s * l, y - S * .1 + r() * S * .03); x.quadraticCurveTo(S * .5 + s * l * .5, y + S * .012, S * .5, y + S * .012); x.fill(); } } }
  else { const con = kind === 'conifer', n = con ? 700 : 260; if (!con) for (let i = 0; i < 9; i++) { x.strokeStyle = '#4a3a28'; x.lineWidth = S * .008; x.beginPath(); x.moveTo(S * .5, S * .5); x.lineTo(S * (.5 + Math.cos(i * .7) * .34), S * (.5 + Math.sin(i * .7) * .34)); x.stroke(); }
    for (let i = 0; i < n; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * S * .43, X = S / 2 + Math.cos(a) * q, Y = S / 2 + Math.sin(a) * q, l = S * (con ? .05 : .034 + r() * .02), h = kind === 'linden' ? 78 + r() * 24 : kind === 'neem' ? 92 + r() * 26 : con ? 120 + r() * 25 : 84 + r() * 26; x.fillStyle = `hsl(${h},${36 + r() * 24}%,${(con ? 14 : 20) + r() * 24}%)`; x.save(); x.translate(X, Y); x.rotate(r() * 6.283); x.beginPath(); x.ellipse(0, 0, l, con ? l * .12 : l * .52, 0, 0, 7); x.fill(); if (!con) { x.strokeStyle = 'rgba(230,240,170,.16)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-l, 0); x.lineTo(l, 0); x.stroke(); } x.restore(); } }
  const d = x.getImageData(0, 0, S, S), p = d.data; for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { p[i] = 70; p[i + 1] = 88; p[i + 2] = 40; } x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function tree(kind, lod) {                                       // unit height, scaled per instance
  const r = rng(kind.length * 77), t = new MB(), P = [], N = [], T = [], I = [], bark = kind === 'palm' ? '#8d7c66' : kind === 'linden' ? '#5a4d3f' : '#5e4c3a';
  const card = (x, y, z, s, n, tilt) => { const k = P.length / 3, q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * 2.2, r() * 6.3, (r() - .5) * 2)); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = V(a * s, b * s, 0).applyQuaternion(q); P.push(x + v.x, y + v.y, z + v.z); const w = V(x + v.x * .6 - n[0], (y + v.y * .6 - n[1]) * 1.1 + .06, z + v.z * .6 - n[2]).normalize(); N.push(w.x, w.y, w.z); T.push((a + 1) / 2, (b + 1) / 2); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const seg = lod ? 5 : 9;
  if (kind === 'palm') {
    t.tube([[0, 0, 0], [.03, .3, .01], [.07, .62, .02], [.09, .86, .02]], .014, bark, { seg: lod ? 4 : 10, n: seg }); for (let i = 0; i < 6 && !lod; i++) t.at(.09 + Math.cos(i) * .025, .845, .02 + Math.sin(i) * .025).ball(.014, 6, '#7f8f3a');
    const nf = lod ? 9 : 17; for (let i = 0; i < nf; i++) { const a = i / nf * 6.283 + r() * .3, up = .35 + (i % 3) * .32 - .35, L = .3 + r() * .06, ns = lod ? 2 : 4, k0 = P.length / 3; for (let s = 0; s <= ns; s++) { const e = s / ns, R = L * e, y = .865 + Math.sin(up) * R - e * e * .15, ca = Math.cos(a), sa = Math.sin(a), cx = .09 + ca * R * .95, cz = .02 + sa * R * .95, w = .075; for (const b of [-1, 1]) { P.push(cx - sa * w * b, y - .012, cz + ca * w * b); const v = V(ca * .3, .95, sa * .3).normalize(); N.push(v.x, v.y, v.z); T.push((b + 1) / 2, e); } } for (let s = 0; s < ns; s++) { const k = k0 + s * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  } else if (kind === 'conifer') { t.at(0, .45, 0).cyl(.006, .018, .9, seg, bark); const n = lod ? 26 : 130; for (let i = 0; i < n; i++) { const y = .12 + .86 * Math.sqrt(r()) * (1 - .0) , R = (1 - y) * .24 + .01, a = r() * 6.3, q = R * (.5 + r() * .5); card(Math.cos(a) * q, y, Math.sin(a) * q, lod ? .1 : .055, [0, y - .05, 0]); } }
  else {
    const [spread, base, top, th] = { rain: [.46, .3, .92, .03], neem: [.32, .28, .96, .022], linden: [.27, .27, .98, .019], plane: [.36, .3, .97, .025] }[kind]; const hub = base + .1; t.at(0, base / 2, 0).cyl(th * .8, th * 1.25, base, seg, bark); const nb = lod ? 4 : 7;
    for (let i = 0; i < nb; i++) { const a = i / nb * 6.283 + r(), q = spread * (.4 + r() * .3), y = hub + (top - hub) * (.25 + r() * .5); t.at().tube([[0, base - .02, 0], [Math.cos(a) * q * .35, (base + y) / 2, Math.sin(a) * q * .35], [Math.cos(a) * q, y, Math.sin(a) * q]], th * .38, bark, { seg: lod ? 2 : 5, n: lod ? 3 : 5 }); }
    const cl = lod ? 9 : 17, n = lod ? 4 : 12; for (let i = 0; i < cl; i++) { const a = i * 2.4, e = (i + .5) / cl, y = base + .1 + (top - base - .14) * (kind === 'rain' ? .35 + e * .6 : e), prof = Math.sin(Math.PI * Math.min(1, .18 + e * .78)) ** .6, q = spread * prof * (i % 3 ? .74 : .3), cx = Math.cos(a) * q, cz = Math.sin(a) * q, cr = spread * .42; for (let k = 0; k < n; k++) { const u = r() * 2 - 1, f = r() * 6.3, h = Math.sqrt(1 - u * u), R = cr * (.55 + r() * .45); card(cx + Math.cos(f) * h * R, y + u * R * .72, cz + Math.sin(f) * h * R, lod ? .13 : .072, [cx * .5, (base + top) / 2, cz * .5]); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return [t.done(), g];
}
export function leafMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .42, side: THREE.DoubleSide, roughness: .75, envMapIntensity: .7 });
  const wind = s => { s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
    { vec3 w = instanceMatrix[3].xyz; float a = uTime*1.3 + w.x*.13 + w.z*.17; transformed.x += sin(a + position.y*5.)*.011*position.y; transformed.z += cos(a*.8 + position.x*9.)*.009*position.y; transformed.y += sin(a*2.7 + position.x*23.+position.z*19.)*.0035; }
    #endif`); };
  m.onBeforeCompile = s => { wind(s); s.uniforms.uSun = U.sun; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun;').replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <emissivemap_fragment>', '{ float bk = pow(max(0., dot(normalize(vViewPosition), -normalize((viewMatrix*vec4(uSun,0.)).xyz))), 3.); totalEmissiveRadiance += diffuseColor.rgb*vec3(1.1,1.2,.4)*bk*.55*max(0.,uSun.y+.1); }'); };
  m.customProgramCacheKey = () => 'leaf'; const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .42 }); d.onBeforeCompile = wind; return [m, d];
}

// ------------------------------------------------------------------ furniture
const F = {
  lampDE() { const m = new MB(); m.at(0, 3, 0).cyl(.045, .08, 6, 8, '#5d6662', { r: .5 }); m.at().tube([[0, 5.9, 0], [0, 6.5, .1], [0, 6.75, .7], [0, 6.75, 1.4]], .035, '#5d6662', { r: .5 }); m.at(0, 6.72, 1.75).box(.24, .1, .8, '#6d7672', { r: .5 }).at(0, 6.66, 1.78).box(.18, .03, .6, '#ffe9c0', { glow: 2 }); return m.done(); },
  lampIN() { const m = new MB(); m.at(0, 4, 0).cyl(.06, .1, 8, 8, '#b9bcbc', { r: .45 }); m.at().tube([[0, 7.9, 0], [0, 8.4, .4], [0, 8.6, 1.9]], .04, '#b9bcbc', { r: .45 }); m.at(0, 8.58, 2.2, .06).box(.28, .1, .8, '#9da0a0').at(0, 8.52, 2.2, .06).box(.2, .03, .6, '#fff0d0', { glow: 2 }); return m.done(); },
  pole() { const m = new MB(); m.at(0, 3.9, 0).box(.2, 7.8, .16, '#a8a196', { r: .95 }); for (const y of [6.9, 7.5]) { m.at(0, y, 0).box(.1, .1, 1.5, '#5e564c'); for (const z of [-.65, -.2, .2, .65]) m.at(0, y + .11, z).cyl(.03, .04, .12, 6, '#d9d4c8'); } m.at(.12, 5.2, 0).box(.25, .5, .3, '#6d7274'); m.at().rod([0, 6.1, .1], [0, 6.5, .9], .025, '#8d8d8d').at(0, 6.46, 1.05).box(.14, .07, .4, '#fff0d0', { glow: 2 }); return m.done(); },
  bench() { const m = new MB(); for (let i = 0; i < 4; i++) m.at(0, .45, -.18 + i * .12).box(1.8, .04, .09, '#7b5535').at(0, .62 + i * .1, .26 + i * .02).box(1.8, .08, .03, '#7b5535'); for (const s of [-.75, .75]) m.at(s, .22, 0).box(.06, .45, .45, '#2c3030').at(s, .7, .27).box(.05, .6, .05, '#2c3030'); return m.done(); },
  bin() { const m = new MB(); m.at(0, .55, 0).cyl(.05, .05, 1.1, 6, '#444').at(0, .8, .16).cyl(.19, .16, .55, 12, '#e8690b', { r: .5 }).at(0, 1.1, .16).cyl(.2, .2, .05, 12, '#c9560a'); return m.done(); },
  stop() { const m = new MB(); m.at(0, 1.25, 0).cyl(.03, .03, 2.5, 8, '#9aa0a2').at(0, 2.6, 0, Math.PI / 2).cyl(.26, .26, .04, 24, '#f2d21b', { r: .5 }).at(0, 2.6, .025, Math.PI / 2).cyl(.21, .21, .01, 24, '#1f7a3d', { r: .5 }).at(0, 1.7, 0).box(.34, .55, .04, '#f4d11f'); for (const x of [.9, 4.3]) for (const z of [0, 1.3]) m.at(x, 1.2, z).box(.07, 2.4, .07, '#3a4042', { r: .4 }); m.at(2.6, 2.45, .65).box(3.8, .1, 1.7, '#3a4042', { r: .4 }).at(2.6, 1.3, .02).box(3.4, 1.9, .02, '#6d8a90', { r: .06 }).at(4.32, 1.3, .65).box(.05, 1.8, 1.2, '#e9d9a0', { glow: .5, r: .2 }).at(2.6, .48, .35).box(2.4, .06, .35, '#8a6a48'); return m.done(); },
  stopIN() { const m = new MB(); for (const x of [-1.9, 1.9]) m.at(x, 1.3, .5).box(.09, 2.6, .09, '#c9ccce', { r: .3 }); m.at(0, 2.65, 0).box(4.4, .1, 1.7, '#1d5aa6', { r: .4 }).at(0, 2.9, -.8).box(4.2, .4, .06, '#1a7a44').at(0, .5, .35).box(3.4, .06, .4, '#c9ccce', { r: .3 }).at(0, 1.5, .56).box(3.6, 1.2, .04, '#e8e0c8'); return m.done(); },
  signal() { const m = new MB(); m.at(0, 1.7, 0).cyl(.05, .06, 3.4, 8, '#6b7072'); m.at(0, 3, .12).box(.28, .86, .2, '#1b1d1e'); m.at(0, 3.27, .23).cyl(.085, .085, .02, 12, '#e0220f', { glow: 1.6 }); m.m.multiply(new THREE.Matrix4()); m.at(0, 3.27, .23, Math.PI / 2).cyl(.09, .09, .03, 14, '#ff2a14', { glow: 1.6 }).at(0, 3, .23, Math.PI / 2).cyl(.09, .09, .03, 14, '#4a3608').at(0, 2.73, .23, Math.PI / 2).cyl(.09, .09, .03, 14, '#0c3a1b'); return m.done(); },
  racks() { const m = new MB(); for (let i = 0; i < 3; i++) m.at().tube([[i * .9 - .9, 0, -.35], [i * .9 - .9, .8, -.35], [i * .9 - .9, .8, .35], [i * .9 - .9, 0, .35]], .025, '#a5abae', { r: .28, ten: .05 }); parked(m, -.45, 0); parked(m, .5, 1); return m.done(); },
  hydrant() { const m = new MB(); m.at(0, .35, 0).cyl(.09, .11, .7, 10, '#2f5a94').at(0, .74, 0).ball(.1, 8, '#2f5a94'); return m.done(); },
  post() { const m = new MB(); m.at(0, 1.05, 0).box(.62, .7, .42, '#f7c600', { r: .4 }).at(0, 1.42, 0).box(.64, .06, .44, '#d9ab00').at(0, .35, 0).cyl(.05, .05, .7, 8, '#3b3b3b').at(0, 1.2, .215).box(.45, .06, .01, '#1a1a1a'); return m.done(); },
  boat() { const m = new MB(); m.at().ext([[-3.8, .55], [-3.2, .1], [2.6, .1], [4.2, 1.15], [3.6, 1.0], [2.4, .72], [-3.4, .7]], 1.5, '#fff', { paint: 1, r: .5, bev: .25, bs: 3 }); m.at(-.2, .76, 0).box(5.6, .04, 1.1, '#5a4632').at(0, .5, 0).box(7, .08, 1.54, '#f2f0e4').at(1, .85, 0).box(.2, .1, 1.3, '#7a5a3a').at(-1.4, .85, 0).box(.2, .1, 1.3, '#7a5a3a'); m.at(-.4, .9, .1).ball(.4, 8, '#2b6b8a', { r: 1 }); return m.done(); },
  cart() { const m = new MB(); m.at(0, .85, 0).box(2, .5, 1, '#fff', { paint: 1, r: .5 }).at(0, 1.12, 0).box(2.1, .05, 1.1, '#c9b48a'); for (const x of [-.9, .9]) for (const z of [-.45, .45]) m.at(x, 1.7, z).cyl(.025, .025, 1.2, 6, '#777'); m.at(0, 2.35, 0).box(2.5, .06, 1.6, '#fff', { paint: 1, r: .8 }); for (const x of [-.6, .6]) m.at(x, .35, .5).torus(.3, .035, 16, '#222'); const c = ['#e0a030', '#c04030', '#60a040', '#f0e0b0']; for (let i = 0; i < 14; i++) m.at(-.85 + (i % 7) * .28, 1.22, -.25 + (i / 7 | 0) * .4).ball(.1, 7, c[i % 4]); m.at(1.02, .75, 0).box(.02, .25, .6, '#f8e08a'); return m.done(); },
  umbrella() { const m = new MB(); m.at(0, 1.1, 0).cyl(.025, .025, 2.2, 6, '#888').at(0, 2.15, 0).cyl(.02, 1.4, .5, 10, '#fff', { paint: 1, r: .8, open: true }).at(0, .35, .1).box(.7, .7, .5, '#4a7ab0').at(.7, .25, .3).box(.4, .06, .4, '#d04040'); for (let i = 0; i < 6; i++) m.at(-.2 + i * .09, .78, .1).ball(.09, 7, '#7a9a3a'); return m.done(); },
};
function parked(m, x, k) { bikeParts(m, x, 0, 0, Math.PI / 2, ['#2a5a8a', '#b03a2a'][k]); }
export function bikeParts(m, X, Y, Z, ry, col, detail) {
  const q = new THREE.Matrix4().makeRotationY(ry).setPosition(X, Y, Z), at = (...a) => { m.at(...a); m.m.premultiply(q); return m; }, R = .34, t = (a, b, r = .017, c = col, o = { r: .3 - .1 }) => at().rod(a, b, r, c, { ...o, n: detail ? 10 : 6 });
  const bb = [-.06, .3, 0], hd = [.36, .8, 0], hb = [.4, .66, 0], st = [-.2, .82, 0], rr = [-.52, R, 0], fr = [.56, R, 0];
  for (const w of [rr, fr]) { if (detail) continue; at(...w).torus(R - .02, .02, 22, '#181818'); at(...w).torus(R - .045, .009, 22, '#b9bdc0', { r: .25 }); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI; t([w[0] - Math.cos(a) * .3, w[1] - Math.sin(a) * .3, 0], [w[0] + Math.cos(a) * .3, w[1] + Math.sin(a) * .3, 0], .002, '#aaa'); } }
  t(bb, hb, .02); t(st, hd); t(bb, st); for (const z of [.05, -.05]) { t([bb[0], bb[1], z * .6], [rr[0], rr[1], z], .01); t([st[0], st[1] - .05, z * .4], [rr[0], rr[1], z], .009); t([.41, .64, z * .8], [fr[0], fr[1], z], .012); } t(hb, [.33, .98, 0], .019, '#888', { r: .25 }); t(st, [-.23, .93, 0], .013, '#888', { r: .25 });
  at(-.25, .96, 0).box(.26, .05, .15, '#231a14'); at(-.14, .955, 0).box(.14, .04, .05, '#231a14'); if (!detail) at().tube([[.2, 1.02, -.3], [.3, 1.03, -.18], [.34, 1.0, 0], [.3, 1.03, .18], [.2, 1.02, .3]], .013, '#999', { r: .25 });
  at(-.06, .3, .05, Math.PI / 2).cyl(.09, .09, .008, 20, '#444', { r: .28 }); return at;
}
F.cyclistDE = () => { const m = new MB(); bikeParts(m, 0, 0, 0, 0, '#ffffff'); for (let i = 0; i < m.a.length; i += 4) if (m.c[i / 4 * 3] > .99 && m.a[i + 1] < .21) m.a[i] = 1; seated(m, -.2, .94, 0, '#d9a98a', '#41607a', { helmet: '#e9e9e9', reach: .46, hand: .12, nolegs: 1 }); for (const [s, y, x] of [[1, .55, .16], [-1, .3, .02]]) { m.at().rod([-.18, .98, s * .08], [.16, y + .28, s * .1], .07, '#2a3038').rod([.16, y + .28, s * .1], [x - .05, y - .1, s * .1], .05, '#2a3038'); m.at(x, y - .14, s * .1).box(.24, .07, .08, '#eee'); } return m.done(); };

export function makeModels() {
  const W = ['#f3c5a0', '#e0a882', '#c98f68'];
  return {
    MB, car: { sedan: sedan(), hatch: hatch(), suv: suv(), van: van(), amb: ambassador(), taxiDE: sedan({ extra: taxiSign(1.53, '#f7d21a') }), auto: auto(), scooter: scooter(), moto: scooter(true, true), pscooter: scooter(false), pmoto: scooter(false, true), busIN: bus({ len: 10.8, h: 3.1, stripe: '#f2f0e6', open: 1, left: 1 }), busDE: bus({ len: 11.6, h: 4.05, decks: 2 }), cyclist: F.cyclistDE(), metro: train('metro'), emu: train('emu'), sbahn: train('sbahn') },
    human: {
      in: [human({ skin: '#9a6a44', hair: '#14100d', sleeve: 1 }), human({ skin: '#a87850', hair: '#14100d', skirt: 1, sari: 1, long: 1, flower: 1 }), human({ skin: '#8a5c3a', hair: '#1b1613', skirt: 1, sleeve: 1 }), human({ skin: '#a87850', hair: '#14100d', bag: '#2f4a7a' }), human({ skin: '#966640', hair: '#8d8a86', skirt: 1, sari: 1, long: 1 })],
      de: [human({ skin: W[0], hair: '#5b4028', coat: 1 }), human({ skin: W[1], hair: '#8a6a3c', long: 1, coat: 1 }), human({ skin: W[0], hair: '#2a2019', bag: '#39424a' }), human({ skin: W[2], hair: '#17120f', sleeve: 1 }), human({ skin: W[1], hair: '#c9b48a', skirt: 1, long: 1 })],
    },
    tree: Object.fromEntries(['rain', 'neem', 'palm', 'linden', 'plane', 'conifer'].map(k => [k, [tree(k, 0), tree(k, 1)]])),
    prop: Object.fromEntries(Object.keys(F).filter(k => k !== 'cyclistDE').map(k => [k, F[k]()])),
  };
}
