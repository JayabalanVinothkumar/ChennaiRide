// Street trees: grown branch by branch, with photographed bark and leaves. Near and middle distance are full geometry, far away a picture that faces the camera.
import * as THREE from 'three';
import { leafMaterial } from './models.js';
export const TREES = { chennai: ['rain', 'neem'], berlin: ['linden', 'plane', 'conifer'] };
const BARK = { linden: 'oak', plane: 'willow', rain: 'oak', neem: 'willow', conifer: 'pine' }, WIDTH = { linden: .521, plane: .608, rain: .925, neem: .725, conifer: .5 }, TOP = 1.02, cache = {};
const pic = async (f, srgb, wrap) => { const t = await new THREE.TextureLoader().loadAsync(`assets/trees/${f}.webp`); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
const bark = b => cache['b' + b] ||= Promise.all([pic('bark_' + b, true, true), pic(`bark_${b}_n`, false, true)]).then(([map, normalMap]) => new THREE.MeshStandardMaterial({ map, normalMap, color: '#b9b1a6', roughness: .95 }));

function farMaterial(map, W) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: .36, side: THREE.DoubleSide, roughness: .85, envMapIntensity: .7 });
  const face = s => { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec2 fx = normalize(cameraPosition.xz - instanceMatrix[3].xz + vec2(1e-4)); vec3 across = vec3(fx.y, 0., -fx.x); vec3 objectNormal = normalize(across*position.x*1.6 + vec3(0., (position.y - .5)*1.5, 0.) + vec3(fx.x, .15, fx.y)*.45);')
    .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;')
    .replace('#include <begin_vertex>', `vec2 fy = normalize(cameraPosition.xz - instanceMatrix[3].xz + vec2(1e-4)); vec3 transformed = vec3(fy.y*position.x, position.y, -fy.x*position.x);`)
    .replace('#include <project_vertex>', 'float hs = length(instanceMatrix[1].xyz); vec3 wp = instanceMatrix[3].xyz + transformed*hs; vec4 mvPosition = viewMatrix*vec4(wp, 1.); gl_Position = projectionMatrix*mvPosition;')
    .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(wp, 1.);'); };
  m.onBeforeCompile = s => { face(s); s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
  m.customProgramCacheKey = () => 'fartree'; const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .36, side: THREE.DoubleSide }); d.onBeforeCompile = face; return [m, d];
}
export function loadTree(k) {
  return cache[k] ||= (async () => {
    const [b, leaf, far, wood] = await Promise.all([fetch(`assets/trees/${k}.bin`).then(r => { if (!r.ok) throw Error(k); return r.arrayBuffer(); }), pic(k, true), pic(k + '_far', true), bark(BARK[k])]);
    const [n, a, c, l0, l1] = new Uint32Array(b, 0, 5); let o = 20; const take = (T, q) => { const v = new T(b, o, q); o += v.byteLength; if (o & 3) o += 4 - (o & 3); return v; }, A = (v, q, norm) => new THREE.BufferAttribute(v, q, norm);
    const p = A(take(Float32Array, n * 3), 3), nn = A(take(Int8Array, n * 4), 4, true), u = A(take(Float32Array, n * 2), 2), trunk = ix => { const g = new THREE.BufferGeometry(); g.setAttribute('position', p); g.setAttribute('normal', nn); g.setAttribute('uv', u); g.setIndex(A(ix, 1)); return g; }, t0 = trunk(take(Uint16Array, a)), t1 = trunk(take(Uint16Array, c));
    const leaves = q => { const P = take(Int16Array, q * 4), g = new THREE.BufferGeometry(); g.setAttribute('position', A(Float32Array.from({ length: q * 3 }, (_, i) => P[(i / 3 | 0) * 4 + i % 3] / 32767 * 2), 3)); g.setAttribute('normal', A(take(Int8Array, q * 4), 4, true)); const T = take(Uint8Array, q * 4); g.setAttribute('uv', A(Float32Array.from({ length: q * 2 }, (_, i) => T[(i / 2 | 0) * 4 + i % 2] / 255), 2)); const I = new Uint16Array(q / 4 * 6); for (let i = 0; i < q / 4; i++) I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); g.setIndex(A(I, 1)); return g; }, L0 = leaves(l0), L1 = leaves(l1);
    const W = WIDTH[k], q = new THREE.PlaneGeometry(W * 2, TOP, 4, 4).translate(0, TOP / 2, 0); return { trunk: [t0, t1], leaves: [L0, L1], far: q, wood, leaf: leafMaterial(leaf), farMat: farMaterial(far, W) };
  })().catch(e => { delete cache[k]; throw e; });
}
export async function loadTrees(city) { return Object.fromEntries(await Promise.all(TREES[city].map(async k => [k, await loadTree(k)]))); }
