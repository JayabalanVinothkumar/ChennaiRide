// Photographed sky panorama, turned so that its sun stands where the game's sun light comes from.
import * as THREE from 'three';
const v = x => ({ value: x }), load = f => { const t = new THREE.TextureLoader().load(`assets/sky/${f}.webp`, () => t.onReady?.()); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };
export function makeSky() {
  const maps = {}, u = { map: v(null), sun: v(new THREE.Vector3(1, 0, 0)), gain: v(1), sat: v(1), tint: v(new THREE.Color(1, 1, 1)), disc: v(1) };
  const m = new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w*.999999; }',
    fragmentShader: `uniform sampler2D map; uniform vec3 sun, tint; uniform float gain, sat, disc; varying vec3 d;
      void main(){ vec3 r = normalize(d); float a = atan(r.z, r.x) - atan(sun.z, sun.x); vec3 c = texture2D(map, vec2(.5 + a/6.2831853, clamp(asin(clamp(r.y, 0., 1.))/1.5707963, .003, .997))).rgb; c *= c*6.;
        c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, sat)*tint*gain; float k = dot(r, sun); c += disc*vec3(1., .9, .75)*(smoothstep(.99993, .99997, k)*30. + pow(max(k, 0.), 1500.)*3.); gl_FragColor = vec4(c, 1.); }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 48, 32), m); sky.frustumCulled = false; sky.renderOrder = 5;
  sky.use = (f, ready) => { const t = maps[f] ||= load(f); t.onReady = ready; u.map.value = t; return !!t.image; };
  return sky;
}
