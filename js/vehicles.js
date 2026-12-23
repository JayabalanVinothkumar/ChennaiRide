// Road vehicles: detailed models with their own materials. Two levels of detail, wheels that roll, paint that takes the instance colour.
import * as THREE from 'three';
import { U } from './materials.js';
export const FLEET = { chennai: ['auto', 'scooter', 'moto', 'duster', 'tucson', 'omni', 'sedan', 'truck', 'busIN'], berlin: ['a45', 'sedan', 'mini', 'q7', 'duster', 'ducato', 'sprinter', 'busDE'] };
const cache = {};
export function loadCar(id) {
  return cache[id] ||= (async () => {
    const b = await fetch(`assets/cars/${id}.bin`).then(r => { if (!r.ok) throw Error(id); return r.arrayBuffer(); }), h = new Float32Array(b, 0, 16), [n, a, c, tex] = h; let o = 64; const take = (T, k) => { const v = new T(b, o, k); o += v.byteLength; if (o & 3) o += 4 - (o & 3); return v; }, A = (v, k, norm) => new THREE.BufferAttribute(v, k, norm);
    const P = take(Int16Array, n * 4), N = take(Int8Array, n * 4), T = take(Uint16Array, n * 2), C = take(Uint8Array, n * 4), X = take(Uint8Array, n * 4), big = n > 65535 ? Uint32Array : Uint16Array, geo = ix => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(A(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 8); return g; };
    const at = { position: A(Float32Array.from({ length: n * 3 }, (_, i) => P[(i / 3 | 0) * 4 + i % 3] / 32767 * 8), 3), mapped: A(Float32Array.from({ length: n }, (_, i) => P[i * 4 + 3]), 1), normal: A(N, 4, true), uv: A(T, 2, true), tone: A(C, 4, true), aux: A(X, 4) };
    let map = null; if (tex) { map = await new THREE.TextureLoader().loadAsync(`assets/cars/${id}.webp`); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
    return { id, near: geo(take(big, a)), far: geo(take(big, c)), mat: material(map, [0, 1, 2, 3].map(i => new THREE.Vector3(h[4 + i * 3], h[5 + i * 3], h[6 + i * 3]))) };
  })().catch(e => { delete cache[id]; throw e; });
}
function material(map, hubs) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide }), pic = map || new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); if (!map) pic.needsUpdate = true;
  m.onBeforeCompile = s => {
    s.uniforms.hub = { value: hubs }; s.uniforms.pic = { value: pic }; s.uniforms.uNight = U.night;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 tone, aux; attribute float mapped, roll; uniform vec3 hub[4]; varying vec4 vTone; varying vec3 vAux; varying vec3 vPic; varying float vRim;
      void spin(inout vec2 p, float w){ if (w < .5) return; vec3 h = hub[int(w - .5)]; float a = -roll/max(.1, h.z), c = cos(a), s = sin(a); p = vec2(p.x*c - p.y*s, p.x*s + p.y*c); }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal.xyz; spin(objectNormal.xy, aux.w);')
      .replace('#include <begin_vertex>', `vec3 transformed = position; if (aux.w > .5) { vec2 h = hub[int(aux.w - .5)].xy; transformed.xy -= h; spin(transformed.xy, aux.w); transformed.xy += h; }
        vTone = vec4(pow(tone.rgb, vec3(2.2)), tone.a); vAux = aux.xyz/255.; vRim = step(.5, aux.w)*step(vTone.a, .5); vPic = vec3(uv, mapped);
        #ifdef USE_INSTANCING_COLOR
        vTone.rgb *= mix(vec3(1.), instanceColor.rgb, vTone.a);
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTone; varying vec3 vAux, vPic; varying float vRim; uniform sampler2D pic; uniform float uNight;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vTone.rgb; vec3 px = texture2D(pic, vPic.xy).rgb; if (vPic.z > .5) diffuseColor.rgb *= px; float rim = step(.5, vRim)*smoothstep(.25, .5, dot(diffuseColor.rgb, vec3(.333))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5,.51,.53), rim);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vAux.x, .34, rim);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vAux.y, .8, rim);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vAux.z * mix(.1, 3., uNight);');
  };
  m.customProgramCacheKey = () => 'vehicle'; return m;
}
export async function loadFleet(city) { return Object.fromEntries(await Promise.all(FLEET[city].map(async k => [k, await loadCar(k)]))); }
// moving vehicles of one kind
export class Fleet {
  constructor(root, car, cap) {
    this.lod = [car.near, car.far].map((g0, l) => { const g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index); const roll = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); g.setAttribute('roll', roll); const o = new THREE.InstancedMesh(g, car.mat, cap); o.roll = roll; o.setColorAt(0, new THREE.Color(1, 1, 1)); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.count = 0; o.keep = 1; root.add(o); return o; });
  }
  begin() { for (const o of this.lod) o.count = 0; }
  add(m, col, roll, far) { const o = this.lod[far > 34 ? 1 : 0], i = o.count; if (i >= o.instanceMatrix.count) return; o.setMatrixAt(i, m); o.setColorAt(i, col); o.roll.setX(i, roll); o.count++; }
  end() { for (const o of this.lod) { o.visible = o.count > 0; if (o.count) o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = o.roll.needsUpdate = true; } }
}
