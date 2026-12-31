// Light at night: pools under street lamps, headlight beams on the road and the rider's own lamp.
// Pools multiply what is already in the picture, so the street surface stays visible in them.
import * as THREE from 'three';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
export class NightLight {
  constructor(scene, high) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.max = 160; g.setAttribute('kind', this.kind = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, toneMapped: false,
      vertexShader: 'attribute float kind; varying float k; varying vec2 p; void main(){ k = kind; p = uv*2. - 1.; gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position, 1.); }',
      fragmentShader: `varying float k; varying vec2 p; void main(){ vec3 c; if (k < .5) { float r = dot(p, p); c = vec3(1., .70, .40)*pow(max(0., 1. - r), 2.)*5.5; } else if (k < 1.5) { float x = p.x*.5 + .5, w = .16 + x*.75; float a = smoothstep(0., .1, x)*pow(1. - x, 1.4)*(exp(-pow((p.y - .16)/w*1.7, 2.)) + exp(-pow((p.y + .16)/w*1.7, 2.))); c = vec3(1., .93, .8)*a*7.; } else { float r = dot(p, p); c = vec3(1., .08, .04)*pow(max(0., 1. - r), 2.)*5.; } gl_FragColor = vec4(c, 1.); }` });
    this.m = new THREE.InstancedMesh(g, m, this.max); this.m.frustumCulled = false; this.m.renderOrder = 3; this.m.visible = false; scene.add(this.m);
    this.lamps = Array.from({ length: high ? 6 : 3 }, () => { const l = new THREE.PointLight(0xffd0a0, 0, 36, 1.5); l.visible = false; scene.add(l); return l; });
    this.spot = new THREE.SpotLight(0xfff0d8, 0, 34, .42, .75, 1.3); this.spot.visible = false; scene.add(this.spot, this.spot.target); this.t = 0; this.near = [];
  }
  on(yes) { this.yes = yes; this.m.visible = this.spot.visible = yes; for (const l of this.lamps) l.visible = yes; this.t = 0; }
  put(i, x, y, z, a, w, d, k) { Q.setFromAxisAngle(Y, a); M.compose(V.set(x, y, z), Q, S.set(w, 1, d)); this.m.setMatrixAt(i, M); this.kind.setX(i, k); }
  update(world, traffic, x, z, P, riding) {
    if (!this.yes) return;
    if (this.t-- <= 0) { this.t = 15; const n = this.near = []; for (const t of world.tiles.values()) for (const k in t.it || {}) if (k.startsWith('lamp') || k === 'pole') for (const o of t.it[k]) { const d = Math.hypot(o[0] - x, o[1] - z); if (d < 170) n.push([d, o, k]); } n.sort((a, b) => a[0] - b[0]); n.length = Math.min(n.length, 90);
      const fx = riding ? x + Math.cos(P.a) * 12 : x, fz = riding ? z - Math.sin(P.a) * 12 : z, best = n.slice(0, 40).map(e => [Math.hypot(e[1][0] - fx, e[1][1] - fz), e]).sort((a, b) => a[0] - b[0]); this.lamps.forEach((l, i) => { const e = best[i]?.[1]; l.intensity = e ? e[2] === 'pole' ? 50 : 95 : 0; if (e) { const [hx, hz, h] = this.head(e); l.position.set(hx, h - .4, hz); } }); }
    let i = 0; for (const e of this.near) { if (i >= 90) break; const [hx, hz] = this.head(e), r = e[2] === 'pole' ? 11 : 17; this.put(i++, hx, .16, hz, 0, r, r, 0); }
    for (const v of traffic.v) { if (i >= this.max - 1) break; if (Math.hypot(v.x - x, v.z - z) > 130 || v.k === 'cyclist') continue; const c = Math.cos(v.a), s = -Math.sin(v.a), L = v.r < 1.3 ? 9 : 15; this.put(i++, v.x + c * (v.r + L / 2 - .2), (v.y || 0) + .17, v.z + s * (v.r + L / 2 - .2), v.a, L, v.r < 1.3 ? 4 : 7.5, 1); if (i < this.max - 1) this.put(i++, v.x - c * (v.r + .9), (v.y || 0) + .165, v.z - s * (v.r + .9), v.a, 3.2, 3.4, 2); }
    this.m.count = i; this.m.instanceMatrix.needsUpdate = this.kind.needsUpdate = true;
    this.spot.intensity = riding ? 60 : 0; if (riding) { const c = Math.cos(P.a), s = -Math.sin(P.a); this.spot.position.set(P.x + c * .6, P.y + .95, P.z + s * .6); this.spot.target.position.set(P.x + c * 9, P.y - .1, P.z + s * 9); this.spot.target.updateMatrixWorld(); }
  }
  // where the lamp head hangs, from the way the lamp stands
  head([, o, k]) { const r = k === 'lampIN' ? 2.2 : k === 'lampDE' ? 1.75 : 1.05; return [o[0] + Math.sin(o[2]) * r, o[1] + Math.cos(o[2]) * r, k === 'lampIN' ? 8.5 : 6.5]; }
}
