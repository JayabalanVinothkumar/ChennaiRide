// People: textured, skinned characters drawn as instances. Bone poses for every clip sit in one small texture per character.
import * as THREE from 'three';
const CAST = { chennai: ['in1', 'in2', 'in3', 'in4', 'in5', 'in6', 'in7', 'in8'], berlin: ['de1', 'de2', 'de3', 'de4', 'de5', 'de6', 'de7', 'de8'] }, ROWS = 59, BONES = 22;
export const CLIP = { walk: 0, idle: 24, bike: 32, scooter: 56, moto: 57, auto: 58 };
const cache = {};

export function loadPerson(id) {
  return cache[id] ||= (async () => {
    const [b, map] = await Promise.all([fetch(`assets/people/${id}.bin`).then(r => { if (!r.ok) throw Error(id); return r.arrayBuffer(); }), new THREE.TextureLoader().loadAsync(`assets/people/${id}.webp`)]);
    const [n, a, c, stride] = new Uint32Array(b, 0, 4); let o = 16; const take = (T, k) => { const v = new T(b, o, k); o += v.byteLength; if (o & 3) o += 4 - (o & 3); return v; }, A = (v, k, norm) => new THREE.BufferAttribute(v, k, norm);
    const g = new THREE.BufferGeometry(), P = take(Int16Array, n * 4); g.setAttribute('position', A(Float32Array.from({ length: n * 3 }, (_, i) => P[(i / 3 | 0) * 4 + i % 3] / 32767 * 2.5), 3)); g.setAttribute('part', A(Float32Array.from({ length: n }, (_, i) => P[i * 4 + 3]), 1));
    g.setAttribute('normal', A(take(Int8Array, n * 4), 4, true)); g.setAttribute('uv', A(take(Uint16Array, n * 2), 2, true)); g.setAttribute('bone', A(take(Uint8Array, n * 4), 4)); g.setAttribute('wgt', A(take(Uint8Array, n * 4), 4, true));
    const near = A(take(Uint16Array, a), 1), far = A(take(Uint16Array, c), 1), poses = new THREE.DataTexture(take(Uint16Array, ROWS * BONES * 12), BONES * 3, ROWS, THREE.RGBAFormat, THREE.HalfFloatType); poses.needsUpdate = true;
    map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true; return { id, g, near, far, poses, map, stride: stride / 1000, mats: {} };
  })().catch(e => { delete cache[id]; throw e; });
}
const VERT = inst => `#include <common>
  ${inst ? 'attribute vec4 gait; attribute vec3 tint;' : 'uniform vec4 gait; uniform vec3 tint;'} attribute float part; attribute vec4 bone, wgt; uniform highp sampler2D poses; uniform float noHead; varying vec3 vTint; varying float vPlain;
  mat4 poseRow(int y){ mat4 M = mat4(0.); for (int k = 0; k < 4; k++) { float w = wgt[k]; if (w < .004) continue; int x = int(bone[k]+.5)*3; M += w*mat4(texelFetch(poses, ivec2(x,y),0), texelFetch(poses, ivec2(x+1,y),0), texelFetch(poses, ivec2(x+2,y),0), vec4(0.)); } return M; }`;
function patch(m, a, inst) {
  m.uniformsOwn = { poses: { value: a.poses }, gait: { value: new THREE.Vector4() }, tint: { value: new THREE.Vector3(1, 1, 1) }, noHead: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.uniformsOwn);
    s.vertexShader = s.vertexShader.replace('#include <common>', VERT(inst))
      .replace('#include <beginnormal_vertex>', 'mat4 PM = poseRow(int(gait.x+.5))*(1.-gait.z) + poseRow(int(gait.y+.5))*gait.z; vec3 objectNormal = normalize(vec4(normal.xyz, 0.)*PM).xyz;')
      .replace('#include <begin_vertex>', `${m.isMeshDepthMaterial ? 'mat4 PM = poseRow(int(gait.x+.5))*(1.-gait.z) + poseRow(int(gait.y+.5))*gait.z;' : ''} vec3 transformed = (vec4(position, 1.)*PM).xyz;
        if (part > 2.5 && gait.w < .5 || noHead > .5 && bone.x > 3.5 && bone.x < 5.5 && wgt.x > .4) transformed = vec3(0., 1.2, 0.);
        vTint = part > 2.5 ? vec3(gait.w > 2.5 ? .75 : .03, gait.w > 1.5 && gait.w < 2.5 ? .06 : gait.w > 2.5 ? .74 : .03, gait.w > 2.5 ? .72 : gait.w > 1.5 ? .16 : .035) : part > 1.5 ? vec3(.62,.36,.06) : part > .5 ? tint : vec3(1.); vPlain = part;`);
    if (!m.isMeshDepthMaterial) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying float vPlain;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTint; if (vPlain > .5) diffuseColor.a = 1.;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPlain > 2.5 ? .28 : vMapUv.x > .667 ? .62 : .86;');
    else s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying float vPlain;');
  };
  m.customProgramCacheKey = () => 'person' + inst + m.type; return m;
}
function materials(a, inst) { return a.mats[inst] ||= [patch(new THREE.MeshStandardMaterial({ map: a.map, alphaTest: .45, side: THREE.DoubleSide, roughness: .85 }), a, inst), patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), a, inst)]; }

const MR = new THREE.Matrix4().makeRotationY(Math.PI / 2), M = new THREE.Matrix4(), WHITE = new THREE.Color(1, 1, 1);
export class Crowd {
  constructor(root, cast, cap = 48) {
    this.cast = cast; this.set = cast.map(a => [a.near, a.far].map((ix, lod) => {
      const g = new THREE.BufferGeometry(); for (const k in a.g.attributes) g.setAttribute(k, a.g.attributes[k]); g.setIndex(ix); const gait = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); gait.setUsage(THREE.DynamicDrawUsage); tint.setUsage(THREE.DynamicDrawUsage); g.setAttribute('gait', gait); g.setAttribute('tint', tint);
      const [m, d] = materials(a, true), o = new THREE.InstancedMesh(g, m, cap); o.customDepthMaterial = d; o.castShadow = true; o.receiveShadow = !lod; o.frustumCulled = false; o.gait = gait; o.tint = tint; o.count = 0; root.add(o); return o; }));
  }
  begin() { for (const s of this.set) for (const o of s) o.count = 0; }
  // clip: first row; n: frames in the loop; t: position in the loop, 0 to 1; hat: 0 none, 1 black, 2 blue, 3 white
  add(k, m, clip, n, t, far, tint = WHITE, hat = 0) {
    const o = this.set[k][far > 26 ? 1 : 0], i = o.count; if (i >= o.instanceMatrix.count) return; const f = (t - Math.floor(t)) * n, a = Math.floor(f) % n; o.setMatrixAt(i, m); o.gait.setXYZW(i, clip + a, clip + (a + 1) % n, n > 1 ? f - Math.floor(f) : 0, hat); o.tint.setXYZ(i, tint.r, tint.g, tint.b); o.count++;
  }
  ride(k, m, clip, n, t, far, tint, hat) { this.add(k, M.multiplyMatrices(m, MR), clip, n, t, far, tint, hat); }
  end() { for (const s of this.set) for (const o of s) { o.visible = o.count > 0; if (o.count) o.instanceMatrix.needsUpdate = o.gait.needsUpdate = o.tint.needsUpdate = true; } }
}
// one character on its own, used for the player
export function single(a, hat) { const g = new THREE.BufferGeometry(); for (const k in a.g.attributes) g.setAttribute(k, a.g.attributes[k]); g.setIndex(a.near); const [m, d] = materials(a, false), o = new THREE.Mesh(g, m); o.customDepthMaterial = d; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.rotation.y = Math.PI / 2; o.pose = (clip, n, t, bare) => { const f = (t - Math.floor(t)) * n, i = Math.floor(f) % n; for (const x of [m, d]) { x.uniformsOwn.gait.value.set(clip + i, clip + (i + 1) % n, f - Math.floor(f), hat); x.uniformsOwn.noHead.value = bare ? 1 : 0; } }; return o; }
export async function loadCast(city) { const [r, ...c] = await Promise.all([city === 'chennai' ? 'rin' : 'rde', ...CAST[city]].map(loadPerson)); return { rider: r, cast: c }; }
