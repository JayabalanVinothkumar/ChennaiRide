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
function train(kind) {
  const m = new MB(), Ln = 20, w = kind === 'metro' ? 2.9 : 3, h = 3.7, main = kind === 'sbahn' ? '#b5342a' : kind === 'metro' ? '#d9dde0' : '#e9e4d6', low = kind === 'sbahn' ? '#d9a441' : kind === 'metro' ? '#1d5aa6' : '#2d7a50';
  m.at().ext([[-Ln / 2 + .1, .7], [Ln / 2 - .1, .7], [Ln / 2 - .1, h - .4], [Ln / 2 - .5, h], [-Ln / 2 + .5, h], [-Ln / 2 + .1, h - .4]], w, main, { r: .35, bev: .1 });
  for (const z of [1, -1]) { m.at(0, 1.15, z * (w / 2 + .01)).box(Ln - .4, .6, .02, low, { r: .4 }); m.at(0, 2.35, z * (w / 2 + .005)).box(Ln - .8, .95, .02, GL, { r: .07, glow: .12 }); for (let i = -3; i <= 3; i += 2) m.at(i * 2.6, 2.0, z * (w / 2 + .02)).box(1.35, 2.1, .02, main, { r: .4 }).at(i * 2.6, 2.4, z * (w / 2 + .03)).box(1.0, .85, .02, GL, { r: .07 }); }
  for (const s of [1, -1]) { m.at(s * (Ln / 2 - .06), 2.4, 0).box(.08, 1.1, w * .8, GL, { r: .07 }); for (const z of [1, -1]) m.at(s * (Ln / 2 - .02), 1.35, z).box(.08, .18, .3, '#fff4da', { glow: 1 }); m.at(s * 6.5, .5, 0).box(3, .5, 2.2, '#1a1a1b'); }
  m.at(0, h + .1, 0).box(5, .25, 1.8, '#8b8f92'); return m.done();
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
F.cyclistDE = () => { const m = new MB(); bikeParts(m, 0, 0, 0, 0, '#ffffff'); for (let i = 0; i < m.a.length; i += 4) if (m.c[i / 4 * 3] > .99 && m.a[i + 1] < .21) m.a[i] = 1; return m.done(); };

export function makeModels() {
  return {
    MB, car: { cyclist: F.cyclistDE(), metro: train('metro'), emu: train('emu'), sbahn: train('sbahn') },
    tree: Object.fromEntries(['rain', 'neem', 'palm', 'linden', 'plane', 'conifer'].map(k => [k, [tree(k, 0), tree(k, 1)]])),
    prop: Object.fromEntries(Object.keys(F).filter(k => k !== 'cyclistDE').map(k => [k, F[k]()])),
  };
}
