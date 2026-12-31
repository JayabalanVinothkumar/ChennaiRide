import * as THREE from 'three';
import { makeSky } from './sky.js';
import { makeMaterials, U } from './materials.js';
import { makeModels, propMaterial } from './models.js';
import { World } from './world.js';
import { Traffic } from './traffic.js';
import { Rider } from './rider.js';
import { loadCast } from './people.js';
import { loadFleet } from './vehicles.js';
import { loadTrees } from './trees.js';
import { Post } from './post.js';
import { NightLight } from './nightlight.js';
import { MiniMap } from './minimap.js';
import { Sound } from './sound.js';
import { JOBS, FREE, LEVEL, saveStars } from './missions.js';
import { makeUI, settings, save, buzz } from './ui.js';
import { calm } from './motion.js';

const $ = s => document.querySelector(s), B = document.body, qs = new URLSearchParams(location.search), touch = matchMedia('(pointer:coarse)').matches; if (touch) B.classList.add('touch');
const TIERS = {
  low: { tex: 256, aniso: 4, radius: 3, near: .75, msaa: 2, ao: 0, bloom: 0, rays: 0, relief: 0, grass: 0, sharp: .25, shadow: 1536, trees: 110, treeNear: 45, treeFar: 330, cars: 20, people: 26, px: 1.25, workers: 2 },
  mid: { tex: 512, aniso: 8, radius: 4, near: .95, msaa: 4, ao: 1, bloom: 1, rays: 1, relief: 1, grass: 11, sharp: .35, shadow: 2048, trees: 220, treeNear: 75, treeFar: 560, cars: 32, people: 44, px: 1.4, workers: 3 },
  high: { tex: 512, aniso: 16, radius: 5, near: 1.25, msaa: 4, ao: 1, bloom: 1, rays: 1, relief: 1, grass: 17, sharp: .35, shadow: 4096, trees: 420, treeNear: 115, treeFar: 850, cars: 46, people: 66, px: 1.75, workers: 3 },
};
if (touch) Object.assign(TIERS.mid, { radius: 3, near: .85, msaa: 2, aniso: 4, grass: 8, trees: 160, treeNear: 60, treeFar: 420, cars: 26, people: 32, px: 1.5, workers: 2 });
// A phone that runs out of memory throws the page away without a word. The mark left here tells the next start to take the light graphics.
const mark = { get: () => { try { return localStorage.getItem('ride.heavy'); } catch { return null; } }, set: v => { try { v ? localStorage.setItem('ride.heavy', v) : localStorage.removeItem('ride.heavy'); } catch {} } };
if (touch && !settings.q && mark.get() === 'started') mark.set('failed');
const tier = [qs.get('q'), settings.q].find(k => TIERS[k]) || (touch ? mark.get() === 'failed' ? 'low' : 'mid' : (navigator.hardwareConcurrency || 4) >= 8 ? 'high' : 'mid'), Q = { ...TIERS[tier] };
if (touch && !settings.q && tier === 'mid') { mark.set('started'); setTimeout(() => mark.set(''), 90000); addEventListener('pagehide', () => mark.get() === 'started' && mark.set('')); document.addEventListener('visibilitychange', () => mark.set(document.hidden ? '' : performance.now() < 90000 ? 'started' : '')); }
const r = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: qs.has('test') }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setClearColor(0, 1);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .2, 2600), post = new Post(r, Q), sound = new Sound(); let scale = 1;
const sky = makeSky(); scene.add(sky); const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(Q.shadow); sun.shadow.camera.near = 1; sun.shadow.camera.far = 700; sun.shadow.normalBias = .05; sun.shadow.bias = -.0004; scene.add(sun, sun.target); const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a66, .3); scene.add(hemi); const SR = Q.shadow > 3000 ? 120 : 80; Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR }); sun.shadow.camera.updateProjectionMatrix();
const pm = new THREE.PMREMGenerator(r); let env = null, tod = 0;
const floor = new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2).translate(0, -4, 0), new THREE.MeshBasicMaterial({ color: 0x6b655a })); 

const nightLight = new NightLight(scene, Q.tex > 256 && !touch);
const TOD = [ // sky photo, its strength, colour strength and tint, sun elevation and azimuth, sun colour and power, sky light, exposure, haze, sun haze, haze density, night
  { n: ['Day', 'பகல்', 'Tag'], sky: 'day', g: 1.25, sat: .82, tint: '#ffffff', el: 47, az: 128, c: '#ffeed6', p: 6.4, e: 1.15, ex: 1.42, fog: '#b4c1cd', sf: '#e0d6c4', d: .0008, night: 0, rays: .12 },
  { n: ['Golden hour', 'மாலை', 'Abendsonne'], sky: 'evening', g: 1.05, sat: .95, tint: '#fff0e2', el: 13, az: 255, c: '#ffa552', p: 8.2, e: 1.2, ex: 1.6, fog: '#b0a498', sf: '#f0b070', d: .0014, night: .3, rays: .55 },
  { n: ['Night', 'இரவு', 'Nacht'], sky: 'dusk', g: .15, sat: .3, tint: '#93a6d8', el: 34, az: 210, c: '#8fa8e0', p: .42, e: 1.5, ex: 1.9, fog: '#141a2c', sf: '#2a2a3c', d: .0014, night: 1, rays: 0 },
  { n: ['After rain', 'மழைக்குப் பின்', 'Nach dem Regen'], sky: 'overcast', g: 1.75, sat: .8, tint: '#eef3ff', el: 32, az: 150, c: '#ffe9cf', p: 2, e: 1.05, ex: 1.4, fog: '#8b96a2', sf: '#c4c2bd', d: .0018, night: .35, rays: 0, wet: 1 },
];
function setTime(i) {
  tod = (i + TOD.length) % TOD.length; const t = TOD[tod], u = sky.material.uniforms, night = t.night === 1, v = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - t.el), THREE.MathUtils.degToRad(180 - t.az)), at = tod; u.sun.value.copy(v); u.gain.value = t.g; u.tint.value.set(t.tint);
  U.sun.value.copy(v); U.night.value = t.night; U.wet.value = t.wet || 0; post.glow = t.rays; sun.color.set(t.c); sun.intensity = t.p; sun.dir = v; hemi.intensity = night ? .5 : .34; hemi.color.set(night ? '#6b7fb8' : '#e8ecee'); hemi.groundColor.set(night ? '#6a5238' : '#b39c7c'); const F = post.fin.uniforms; F.ex.value = t.ex; F.fog.value.set(t.fog); F.sunc.value.set(t.sf); F.sun.value.copy(v); F.dens.value = t.d; F.night.value = t.night; F.wet.value = t.wet || 0;
  const light = () => { if (tod !== at) return; const s2 = new THREE.Scene(), old = env; s2.add(sky, floor); sky.position.set(0, 0, 0); sky.updateMatrixWorld(); u.disc.value = 0; u.sat.value = t.sat * .55; floor.material.color.set(night ? 0x0b0a0a : t.wet ? 0x3c3b3a : 0x6f675b); env = pm.fromScene(s2, 0, 1, 5000); old?.dispose(); u.disc.value = night ? 0 : 1; u.sat.value = t.sat; scene.add(sky); scene.environment = env.texture; };
  if (sky.use(t.sky, light)) light(); scene.environmentIntensity = t.e; if (game.mats) game.mats.sign.emissiveIntensity = t.night * .9; nightLight.on(night);
}
function size() { const w = innerWidth, h = innerHeight, p = Math.min(devicePixelRatio || 1, Q.px) * scale; r.setPixelRatio(p); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); post.size(Math.max(2, w * p | 0), Math.max(2, h * p | 0)); }
addEventListener('resize', size);

const game = window.GAME = { city: null, state: 'title', job: null, THREE, scene, cam, r, post, sun, setTime, U };
const I = { go: 0, steer: 0, brake: 0, sprint: 0, hop: 0 }, keys = new Set();

// ---------------------------------------------------------------- loading
let loading = 0;
async function loadCity(city) {
  if (game.city === city && game.world) { ui.setReady(true); if (B.classList.contains('loading')) { loading++; ui.loaded(); } look(ui.sel); return; } const my = ++loading; flight++; await ui.loading(city === 'chennai' ? 'Building Chennai' : 'Building Steglitz'); if (my !== loading) return; const bar = f => { if (my === loading) ui.bar(f); }; bar(.03); await new Promise(s => setTimeout(s, 30));
  if (!game.mats) { await Promise.all([document.fonts.load("800 20px 'Anek Tamil'", 'அAß'), document.fonts.load("600 20px 'Anek Tamil'", 'அAß')]).catch(() => 0); game.mats = await makeMaterials({ ...Q, aniso: Math.min(Q.aniso, r.capabilities.getMaxAnisotropy()) }, f => bar(.03 + f * .37)); game.models = makeModels(); bar(.45); await new Promise(s => setTimeout(s)); }
  let ix; for (let a = 0; ; a++) try { const f = await fetch(`map/${city}.json`); if (!f.ok) throw 0; ix = await f.json(); break; } catch { if (a > 2) { ui.fail('The map did not load. Check your connection and reload the page.'); return; } await new Promise(s => setTimeout(s, 800)); }
  if (my !== loading) return; bar(.5); const M = game.models; M.cast ||= {}; M.fleet ||= {}; M.trees ||= {}; const [cast, fleet, trees] = await Promise.all([M.cast[city] || loadCast(city), M.fleet[city] || loadFleet(city), M.trees[city] || loadTrees(city)]).catch(() => []); if (cast) { M.cast[city] = cast; M.fleet[city] = fleet; M.trees[city] = trees; } if (!cast) { ui.fail('The people and vehicles did not load. Check your connection and reload the page.'); return; } if (my !== loading) return; bar(.55); await new Promise(s => setTimeout(s)); game.traffic = null; game.world?.dispose(); game.rider?.g.removeFromParent(); clearRoute(); game.city = city; game.trips = {};
  const W = game.world = new World(city, ix, game.mats, game.models, Q, scene); game.map = new MiniMap(W); game.rider = new Rider(scene, W.pm, W.IN, cast.rider); game.rider.g.visible = false; U.grime.value = W.IN ? 1 : .3; game.traffic = new Traffic(W, game.models, Q); game.traffic.onhonk = (v, d) => sound.honk(v.k, d); setTime(tod); setView(vantage(ui.sel)); orbit = 0; W.update(view.x, view.z, true); bar(.65);
  await until(view.x, view.z, .9, f => bar(.65 + f * .35)); if (my === loading) { ui.setReady(true); ui.loaded(); if (want !== ui.sel) look(ui.sel); }
}
async function until(x, z, r0, tick, stop) { const t0 = performance.now(); while (performance.now() - t0 < 45000 && !stop?.()) { game.world.update(x, z, false); const f = game.world.ready(x, z, r0); tick?.(f); if (f >= .99) return; await new Promise(s => setTimeout(s, 60)); } }
// ---------------------------------------------------------------- home screen: the camera flies to the place of the chosen delivery
const LOOK = { idli: 'ripon', kaapi: 'light', malli: 'santhome', meen: 'saimarket', paper: 'mosque', parcel: 'panagal', brot: 'rathaus', kino: 'bierpinsel', orchidee: 'tropen', noten: 'matth' };
const view = { x: 0, z: 0, d: 80, h: 30 }, goal = { ...view }; let orbit = 0, flight = 0, want = null;
function vantage(j) { want = j; const k = LOOK[j[0]] || j[5], l = game.world.ix.lm[k], d = 52 + (l.w || 30) * .6; return { x: l.x + (k === 'kapali' ? l.w * .3 : 0), z: l.z, d, h: d * .35 }; }
function setView(v) { Object.assign(view, v); Object.assign(goal, v); }
async function look(j) {
  const me = ++flight; if (!game.world || game.world.ix.lm[j[5]] === undefined || game.state !== 'title' || B.classList.contains('loading')) return; await new Promise(s => setTimeout(s, 260)); if (me !== flight) return; const v = vantage(j);
  if (Math.hypot(v.x - view.x, v.z - view.z) < 420 && !calm.matches) return void Object.assign(goal, v);
  if (!await ui.iris.to(0) || me !== flight) return; setView(v); await until(v.x, v.z, .5, null, () => me !== flight); if (me === flight) ui.iris.to(1);
}
function trip(j) {   // the whole way of a delivery and the time it gets at the chosen level
  const W = game.world; if (!W || !j[6].length) return null; const t = game.trips[j[0]] ||= (() => { const ks = [j[5], ...j[6]], lm = W.ix.lm, legsPts = [], legs = []; for (let i = 1; i < ks.length; i++) { const a = lm[ks[i - 1]], b = lm[ks[i]], p = W.route(a.x, a.z, b.x, b.z) || [[a.x, a.z], [b.x, b.z]]; let L = 0; for (let q = 1; q < p.length; q++) L += Math.hypot(p[q][0] - p[q - 1][0], p[q][1] - p[q - 1][1]); legsPts.push(p); legs.push(L); } return { legsPts, legs, L: legs.reduce((a, b) => a + b, 0), names: ks.map(k => lm[k].title) }; })();
  return { ...t, t: limit(t.L) };
}
const limit = L => Math.ceil((L / 6.2 + 9) * LEVEL[settings.level].time);
const ui = makeUI({
  city(c) { ui.menu(c); history.replaceState(null, '', '#' + c); loadCity(c); }, look, trip, map: (cv, t) => game.map.trip(cv, t),
  start: j => startJob(j), home: toMenu, pause() { if (game.state !== 'ride' && game.state !== 'count') return; game.was = game.state; game.state = 'pause'; keys.clear(); held = 0; read(); sound.c?.suspend(); }, resume() { if (game.state !== 'pause') return; game.state = game.was; sound.c?.resume(); cv.focus?.(); },
  async free() { sound.start(game.world?.IN); endJob(); await jump(FREE[game.city][5]); ui.coach(); }, async place(k) { sound.start(game.world?.IN); endJob(); await jump(k); ui.coach(); },
  places() { const W = game.world, P = game.rider; if (!W || !P) return null; const a = Object.entries(W.ix.lm).map(([k, l]) => ({ k, title: l.title, sub: l.sub, d: Math.hypot(l.x - P.x, l.z - P.z) })); return game.state === 'title' ? a : a.sort((a, b) => a.d - b.d); },
  state: () => ({ tod, view: game.rider?.view || 0, q: tier, job: game.job?.j, left: game.job?.t }), time: i => setTime(i), view(i) { game.rider.view = i; game.rider.snap = 1; }, sound() { sound.on = settings.sound; }, ding: i => sound.tone([784, 988, 1319][i], .4, .16, 'triangle'),
}); sound.on = settings.sound;
function toMenu() { sound.c?.resume(); sound.quiet(); game.state = 'title'; endJob(); B.classList.remove('ride', 'mission'); B.classList.add('title'); game.rider.g.visible = false; ui.menu(game.city); }

async function jump(k, id) {
  flight++; await ui.close();
  const W = game.world, l = W.ix.lm[k], P = game.rider, n = W.nearest(l.x, l.z + (k === 'lep' ? 0 : 0), 260, e => e.c > 1 && e.c < 9 && e.len > 12); game.state = 'load'; B.classList.remove('title'); await ui.loading(l.title, id); ui.bar(.2); let { x, z, dx, dz } = n; const s = W.IN ? 1 : -1;
  if (k !== 'lep') { const bk = Math.max(26, Math.max(l.w || 0, 20) * .75), t = {}; const q = W.sample(n.e, Math.max(1, n.s - bk), t); if (n.s > bk || !n.e.ow) { x = q.x; z = q.z; dx = q.dx; dz = q.dz; } } const off = Math.min(n.e.w / 2 - 1.2, n.e.w * .19); P.x = x + dz * off * s; P.z = z - dx * off * s; P.a = Math.atan2(-dz, dx); if (l.go) [P.x, P.z, P.a] = l.go; P.y = W.deckAt(P.x, P.z, 0, 1)?.y || 0; P.v = 0; P.st = 0; P.snap = 1; game.traffic.v = []; game.traffic.p = []; game.traffic.warm = 0;
  await until(P.x, P.z, 1, f => ui.bar(.2 + f * .8)); B.classList.add('ride'); P.g.visible = true; game.state = 'ride'; setPick(); hud(true); ui.loaded(); document.activeElement?.blur?.();
}

// ---------------------------------------------------------------- route, markers and pick-ups
let route = null, chev = null, beam = null, picks = [], pmesh = null;
function clearRoute() { chev?.removeFromParent(); beam?.removeFromParent(); chev = beam = route = null; }
function setRoute(k) {
  clearRoute(); const W = game.world, P = game.rider, l = W.ix.lm[k]; route = W.route(P.x, P.z, l.x, l.z); if (!route) return 0; let L = 0; route.S = [0]; for (let i = 1; i < route.length; i++) route.S.push(L += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1])); route.L = L; route.k = 0; route.turns = turns(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.7, 0, -1.1, .55, 0, 0, -.1, 0, 0, -.7, 0, 1.1, -1.35, 0, -1.1, -1.35, 0, 1.1], 3)); g.scale(1.25, 1, 1.05); g.setIndex([0, 2, 1, 2, 3, 1, 4, 2, 0, 5, 3, 2]); chev = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, .95, .08), side: THREE.DoubleSide, transparent: true, opacity: .85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }), 26); chev.frustumCulled = false; scene.add(chev);
  const e = route.at(-1); beam = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 46, 28, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying float h; void main(){ h=position.y/46.+.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float h; void main(){ gl_FragColor=vec4(1.6,1.05,.1,pow(1.-h,2.4)*.55); }' })); beam.position.set(e[0], 23, e[1]); scene.add(beam); return L;
}
function onRoute(d) { let i = route.k; while (i < route.S.length - 2 && route.S[i + 1] < d) i++; const a = route[i], b = route[i + 1], q = route.S[i + 1] - route.S[i] || 1, f = (d - route.S[i]) / q; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(-(b[1] - a[1]), b[0] - a[0])]; }
function turns() {   // corners on the way: [distance along the route, left or right, street after it]
  const T = [], W = game.world; let last = null; for (let d = 14; d < route.L - 14; d += 4) { const a = onRoute(d - 13), b = onRoute(d), c = onRoute(d + 13), t = Math.atan2(Math.sin(Math.atan2(-(c[1] - b[1]), c[0] - b[0]) - Math.atan2(-(b[1] - a[1]), b[0] - a[0])), Math.cos(Math.atan2(-(c[1] - b[1]), c[0] - b[0]) - Math.atan2(-(b[1] - a[1]), b[0] - a[0]))); if (Math.abs(t) < .7) { last = null; continue; } if (last && Math.sign(last.t) === Math.sign(t)) { if (Math.abs(t) > Math.abs(last.t)) Object.assign(last, { t, d }); } else T.push(last = { t, d }); }
  return T.map(({ t, d }) => { const p = onRoute(Math.min(route.L, d + 24)), n = W.nearest(p[0], p[1], 14, e => e.c < 9 && W.name(e)[0]); return { d, k: t > 0 ? 'left' : 'right', name: n ? W.name(n.e)[0] : '' }; });
}
function nextTurn() { const P = game.rider; if (!route || route.pos === undefined) return null; const h = onRoute(Math.min(route.L, route.pos + 6))[2]; if (Math.cos(h - P.a) < -.35 && P.v > 1) return { k: 'back', name: 'You are riding away from the stop', d: 0 }; const t = route.turns.find(t => t.d > route.pos - 2); if (t && t.d - route.pos < 260) return { ...t, d: Math.max(0, t.d - route.pos) }; const left = route.L - route.pos; return left < 90 ? { k: 'flag', name: 'Ride into the light', d: left } : { k: 'straight', name: 'Straight on', d: t ? t.d - route.pos : left }; }
function trackRoute() { const P = game.rider; let bd = 1e9, bs = 0, bi = 0; for (let i = Math.max(0, route.k - 2); i < Math.min(route.length - 1, route.k + 14); i++) { const a = route[i], b = route[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, f = Math.max(0, Math.min(1, ((P.x - a[0]) * dx + (P.z - a[1]) * dz) / l2)), d = Math.hypot(P.x - a[0] - dx * f, P.z - a[1] - dz * f); if (d < bd) { bd = d; bs = route.S[i] + Math.sqrt(l2) * f; bi = i; } } route.k = bi; route.pos = bs; route.off = bd; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), s1 = new THREE.Vector3(1, 1, 1); let n = 0; const st = Math.ceil((bs + 11) / 9) * 9; for (let d = st; d < Math.min(route.L, st + 26 * 9) && n < 26; d += 9) { const p = onRoute(d), dk = game.world.deckAt(p[0], p[1], P.y, 1); q.setFromAxisAngle(Y, p[2]); M.compose(new THREE.Vector3(p[0], (dk ? dk.y : 0) + .07, p[1]), q, s1); chev.setMatrixAt(n++, M); } route.k = bi; chev.count = n; chev.instanceMatrix.needsUpdate = true; }
function setPick() { picks = []; if (!pmesh) { const g = game.world.IN; } const W = game.world, P = game.rider; for (let i = 0; i < 260 && picks.length < 60; i++) { const a = Math.random() * 6.28, d = 40 + Math.random() * 700, n = W.nearest(P.x + Math.cos(a) * d, P.z + Math.sin(a) * d, 60, e => e.c > 1 && e.c < 9 && e.len > 20); if (n) picks.push([n.x + n.dz * n.e.w * .22, n.z - n.dx * n.e.w * .22]); } if (route) for (let d = 60; d < route.L; d += 130) { const p = onRoute(d), o = (Math.random() - .5) * 3; route.k = 0; picks.push([p[0] + Math.sin(p[2]) * o, p[1] + Math.cos(p[2]) * o]); } if (route) route.k = 0; drawPicks(); }
function drawPicks() { pmesh?.removeFromParent(); const IN = game.world.IN, g = pickGeo(IN); pmesh = new THREE.InstancedMesh(g, game.world.pm, Math.max(1, picks.length)); pmesh.frustumCulled = false; pmesh.castShadow = true; scene.add(pmesh); pmesh.count = picks.length; }
const pg = {}; function pickGeo(IN) { if (pg[IN]) return pg[IN]; const m = new game.models.MB(); if (IN) { m.at(0, 0, 0, 0, 0, .2, [1, 1.12, 1]).ball(.3, 14, '#6f9a3a', { r: .5 }).at(-.06, .33, 0, 0, 0, .2).cyl(.1, .16, .1, 8, '#e8e0c4').at(.02, .5, .02, 0, 0, -.3).cyl(.018, .018, .4, 6, '#e0332a'); } else { m.at().tube([[-.12, -.3, 0], [.2, .12, .05], [.32, .32, 0], [.12, .42, -.03], [0, .1, 0], [-.12, .42, .03], [-.32, .32, 0], [-.2, .12, -.05], [.12, -.3, 0]], .062, '#a8622a', { r: .4, seg: 60, n: 8 }); for (let i = 0; i < 12; i++) m.at(-.14 + (i % 4) * .09, -.2 + (i / 4 | 0) * .06, .07).box(.015, .015, .015, '#fff'); } return pg[IN] = m.done(); }

// ---------------------------------------------------------------- jobs
async function startJob(j) {
  sound.start(game.world?.IN); endJob(); await jump(j[5], j[0]); const lv = LEVEL[settings.level], W = game.world, L = trip(j).L;
  game.job = { j, stop: 0, hearts: lv.hearts, max: lv.hearts, t: limit(L), L, t0: 0, near: 0, level: settings.level }; setRoute(j[6][0]); const P = game.rider; if (route?.length > 1) { const p = onRoute(Math.min(route.L, 14)); route.k = 0; P.a = Math.atan2(-(p[1] - P.z), p[0] - P.x); P.snap = 1; } setPick(); ui.mission(j); B.classList.add('mission'); game.job.leg = route?.L || 1; if (route) trackRoute(); hud(true); game.state = 'count'; game.count = COUNT;
}
const COUNT = 2.4;
function endJob() { game.job = null; clearRoute(); B.classList.remove('mission'); }
function finish(ok, title, text) {
  const J = game.job; game.state = 'end'; sound.quiet(); const n = ok ? 1 + (J.hearts === J.max || J.hearts >= 3 ? 1 : 0) + (J.t / (J.t + J.t0) > .22 ? 1 : 0) : 0; let best = false; if (ok) { saveStars(J.j[0], n); best = !(settings.best[J.j[0]] <= J.t0); if (best) { settings.best[J.j[0]] = J.t0; save(); } sound.good(); buzz([30, 60, 30]); } else { sound.bad(); buzz(120); }
  ui.result({ ok, title: ok ? (game.world.IN ? 'அருமை! Delivered' : 'Geschafft! Delivered') : title, text: ok ? `${J.j[4]} handed over at ${game.world.ix.lm[J.j[6].at(-1)].title}.` : text, stars: n, best, time: J.t0, L: J.L, near: J.near, job: J.j, level: J.level }); endJob();
}
const toast = ui.toast;

// ---------------------------------------------------------------- input
let held = 0; function read() { if (stick) return; I.go = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0; I.brake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0; I.sprint = held || keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0; I.steer = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0); }
const act = { bell() { ui.did('bell'); sound.bell(); game.traffic.bell(game.rider); }, view() { game.rider.view = (game.rider.view + 1) % 3; game.rider.snap = 1; }, hop() { ui.did('hop'); I.hop = 1; }, reset() { const P = game.rider, n = game.world.nearest(P.x, P.z, 300, e => e.c > 1 && e.c < 9); if (n) { P.x = n.x; P.z = n.z; P.y = 0; P.vy = P.air = 0; P.v = 0; P.a = Math.atan2(-n.dz, n.dx); P.snap = 1; } } };
addEventListener('keydown', e => {
  if (ui.open || !['ride', 'count'].includes(game.state) || e.metaKey || e.ctrlKey) return; if (e.target.closest?.('button') && ['Space', 'Enter'].includes(e.code)) return; if (/^(Arrow|Space|Esc)/.test(e.code)) e.preventDefault(); keys.add(e.code); read(); if (e.repeat) return;
  ({ Space: act.hop, KeyB: act.bell, KeyV: act.view, KeyR: act.reset, KeyN() { setTime(tod + 1); toast(TOD[tod].n[0]); }, KeyM() { ui.places($('#bplaces')); }, KeyH() { ui.panel($('#bpause')); }, KeyU() { sound.on = settings.sound = !sound.on; save(); toast(sound.on ? 'Sound on' : 'Sound off'); }, Escape() { ui.panel($('#bpause')); } })[e.code]?.();
});
addEventListener('keyup', e => { keys.delete(e.code); read(); }); addEventListener('blur', () => { keys.clear(); read(); });
// touch: the thumb pedals and steers, with a ring that shows where it is
let stick = null; const pts = new Set(), cv = $('#view'), ring = $('#stick'), reach = () => Math.min(innerWidth, 500) * .17, sprint = () => { I.sprint = held || pts.size > 1 ? 1 : 0; };
cv.addEventListener('pointerdown', e => { if (!['ride', 'count'].includes(game.state) || e.pointerType === 'mouse') return; pts.add(e.pointerId); if (!stick) { stick = { id: e.pointerId, x: e.clientX, y: e.clientY }; ring.style.translate = `${e.clientX}px ${e.clientY}px`; ring.style.setProperty('--r', reach() + 'px'); ring.firstElementChild.style.translate = '0 0'; ring.classList.add('on'); } I.go = 1; sprint(); cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (!stick || e.pointerId !== stick.id) return; const k = reach(), dx = e.clientX - stick.x, dy = e.clientY - stick.y; I.steer = Math.max(-1, Math.min(1, dx / k)); I.brake = dy > 60 ? 1 : 0; I.go = dy > 34 ? 0 : 1; ring.firstElementChild.style.translate = `${Math.max(-k, Math.min(k, dx))}px ${Math.max(0, Math.min(k, dy))}px`; ring.classList.toggle('brake', dy > 60); });
const up = e => { pts.delete(e.pointerId); sprint(); if (stick && e.pointerId === stick.id) { stick = null; I.go = I.steer = I.brake = 0; ring.classList.remove('on', 'brake'); } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
for (const b of document.querySelectorAll('#touch button')) { const k = b.dataset.t; b.onpointerdown = e => { buzz(10); if (k !== 'sprint') return; held = 1; sprint(); b.setPointerCapture(e.pointerId); }; if (k === 'sprint') b.onpointerup = b.onpointercancel = () => { held = 0; sprint(); }; else b.onclick = () => act[k](); b.oncontextmenu = e => e.preventDefault(); }

// ---------------------------------------------------------------- frame
let hudT = 0, off = 0; function hud(now) {
  const P = game.rider, W = game.world, J = game.job; if (!now && (hudT = (hudT + 1) % 6)) return; const n = W.nearest(P.x, P.z, 30, e => e.c < 9 && W.name(e)[0]), h = { kmh: Math.abs(P.v) * 3.6, boost: P.boost > 0, street: W.name(n?.e) };
  if (J) { const left = Math.max(0, (route?.L || 0) - (route?.pos || 0)); Object.assign(h, { goal: W.ix.lm[J.j[6][J.stop]].title, left, stop: J.stop, stops: J.j[6].length, t: J.t, hearts: J.hearts, max: J.max, f: Math.max(0, 1 - left / J.leg), turn: nextTurn() }); }
  ui.hud(h); game.map.draw($('#mini'), P, route, route?.at(-1), null); if (now || game.state !== 'ride') return;
  if (I.go && P.v > 2.5) ui.did('go'); if (Math.abs(P.st) > .5 && P.v > 1) ui.did('steer'); if (I.sprint && P.v > 6) ui.did('sprint');
  const seen = settings.seen[game.city] ||= {}, lm = W.ix.lm; for (const k in lm) if (!seen[k] && Math.hypot(lm[k].x - P.x, lm[k].z - P.z) < Math.max(32, (lm[k].w || 0) * .55 + 22)) { seen[k] = 1; save(); if (!J) { toast(`${lm[k].title}, place ${Object.keys(seen).length} of ${Object.keys(lm).length}`, 'pin', 3000); sound.pick(); } break; }
}
const pM = new THREE.Matrix4(), pQ = new THREE.Quaternion(), pY = new THREE.Vector3(0, 1, 0), pV = new THREE.Vector3(), pS = new THREE.Vector3(1, 1, 1);
function tick(dt) { const go = frame(dt); if (go) { const W = game.world, P = game.rider, ride = game.state !== 'title' && game.state !== 'load', x = ride ? P.x : view.x, z = ride ? P.z : view.z; if (ride) W.greens.update(P.x + Math.cos(P.a) * Q.grass * .45, P.z - Math.sin(P.a) * Q.grass * .45); nightLight.update(W, game.traffic, x, z, P, ride); } return go; }
function frame(dt) {
  const W = game.world, P = game.rider, T = game.traffic; U.time.value += dt; if (!W || !T) return false;
  if (game.state === 'title' || game.state === 'load') { orbit += dt * .035; const f = 1 - Math.exp(-dt * 2.6); for (const k in view) view[k] += (goal[k] - view[k]) * f; const s = [view.x, view.z, view.d, view.h], a = orbit + .9, ph = { x: s[0], z: s[1], y: 0, v: 0 }; if (game.state === 'title') { T.update(dt, ph); W.update(s[0], s[1]); cam.position.set(s[0] + Math.sin(a) * s[2], s[3], s[1] + Math.cos(a) * s[2]); cam.up.set(0, 1, 0); const wide = innerWidth > 700; cam.fov = wide ? 46 : 74; cam.setViewOffset(innerWidth, innerHeight, wide ? -innerWidth * .17 : 0, wide ? innerHeight * .06 : innerHeight * .2, innerWidth, innerHeight); cam.lookAt(s[0], 9, s[1]); shadow(s[0], s[1]); } return true; }
  if (cam.view) cam.clearViewOffset();
  if (game.state === 'pause') { P.camera(cam, dt, W); shadow(P.x + Math.cos(P.a) * SR * .45, P.z - Math.sin(P.a) * SR * .45); return true; }
  if (game.state === 'count') {   // the camera swings in behind the rider while 3, 2, 1 runs
    game.count -= dt; T.update(dt, P); W.update(P.x, P.z); P.pose(); P.g.position.set(P.x, P.y, P.z); P.g.rotation.y = P.a; const e = calm.matches ? 0 : Math.max(0, game.count / COUNT) ** 2.4; P.camera(cam, dt, W); if (e > .001 && P.view !== 1) { pV.copy(cam.position).sub(P.g.position).applyAxisAngle(pY, e * .4).multiplyScalar(1 + e * .4); cam.position.copy(pV.add(P.g.position)); cam.position.y += e * .4; cam.lookAt(pV.set(P.x, P.y + 1.15, P.z).lerp(P.ct, 1 - e)); } shadow(P.x + Math.cos(P.a) * SR * .45, P.z - Math.sin(P.a) * SR * .45);
    if (route) trackRoute(); hud(); ui.count(Math.max(0, Math.ceil(game.count / COUNT * 3))); if (game.count <= 0) { game.state = 'ride'; I.hop = 0; sound.good(); if (settings.coached) ui.toast(`Go! First stop: ${W.ix.lm[game.job.j[6][0]].title}`, 'flag'); ui.coach(); } return true;
  }
  if (game.state === 'ride') {
    const ev = P.step(dt, I, W, W.solid); I.hop = 0; T.update(dt, P); W.update(P.x, P.z); const J = game.job, { hit, near } = T.touch(P); if (ev === 'bump') { sound.hit(); }
    if (hit && !(P.inv > 0)) { P.hv = Math.abs(P.v); P.inv = 1.8; P.v = hit.p ? P.v * .3 : -Math.sign(P.v || 1) * Math.min(3, Math.abs(P.v) * .4 + 1); P.x += hit.nx * .5; P.z += hit.nz * .5; P.shake = .6; sound.hit(); buzz(60); post.fin.uniforms.hurt.value = 1; if (hit.p) hit.p.wait = 2; if (J && J.t0 > 2 && (hit.p || P.hv > 1)) { J.hearts--; if (J.hearts <= 0) return finish(false, W.IN ? 'அய்யோ! Too many knocks' : 'Autsch! Too many knocks', 'Leave room around cars, and ring the bell so people wait.'), true; toast(`Careful, ${J.hearts} ${J.hearts > 1 ? 'hearts' : 'heart'} left`, 'hit'); } else toast(hit.p ? 'Ring the bell and people wait' : 'Careful', hit.p ? 'bell' : 'hit'); } P.inv = (P.inv || 0) - dt; post.fin.uniforms.hurt.value *= Math.exp(-dt * 2.5);
    if (near && near !== game.lastNear && Math.abs(P.v) > 4.5 && !hit) { game.lastNear = near; if (J) { J.t += 1; J.near++; ui.gain('Close pass +1 s'); sound.pick(); } } if (!near) game.lastNear = null;
    for (let i = 0; i < picks.length; i++) { const p = picks[i]; if (Math.hypot(p[0] - P.x, p[1] - P.z) < 1.4 && P.y < 1.5) { picks.splice(i--, 1); drawPicks(); P.boost = 4; if (J) { J.t += 3; ui.gain('+3 s'); } sound.pick(); buzz(15); toast(W.IN ? 'இளநீர்! Tender coconut, speed up' : 'Brezel! Speed up', 'bolt', 1200); } }
    if (pmesh) { let n = 0; for (const p of picks) { const d = Math.hypot(p[0] - P.x, p[1] - P.z); if (d > 170) continue; pQ.setFromAxisAngle(pY, U.time.value * 1.6); pM.compose(pV.set(p[0], .95 + Math.sin(U.time.value * 2.4 + p[0]) * .12, p[1]), pQ, pS); pmesh.setMatrixAt(n++, pM); } pmesh.count = n; pmesh.instanceMatrix.needsUpdate = true; }
    if (J && route) { J.t -= dt; J.t0 += dt; trackRoute(); if (route.off > 38) { off += dt; if (off > 1.5) { off = 0; setRoute(J.j[6][J.stop]); } } else off = 0; if (beam) beam.material.opacity = 1; const e = route?.at(-1); if (e && Math.hypot(e[0] - P.x, e[1] - P.z) < 7) { J.stop++; if (J.stop >= J.j[6].length) return finish(true), true; sound.good(); toast(`${W.IN ? 'நன்றி!' : 'Danke!'} Next stop: ${W.ix.lm[J.j[6][J.stop]].title}`, 'check'); buzz([20, 40, 20]); setRoute(J.j[6][J.stop]); J.leg = route?.L || 1; } else if (J.t <= 0) return finish(false, 'Out of time', `Sprint on the long stretches, and pick up the ${W.IN ? 'coconuts' : 'pretzels'} for 3 extra seconds each.`), true; }
    sound.ride(Math.abs(P.v), I.go, dt); hud();
  } else { T.update(dt * .4, P); }
  P.camera(cam, dt, W); shadow(P.x + Math.cos(P.a) * SR * .45, P.z - Math.sin(P.a) * SR * .45); return true;
}
function shadow(x, z) { const s = SR * 2 / Q.shadow * 8; x = Math.round(x / s) * s; z = Math.round(z / s) * s; sun.target.position.set(x, 0, z); sun.position.set(x, 0, z).addScaledVector(sun.dir, 330); sky.position.copy(cam.position); sky.updateMatrixWorld(); }
// Keeps the ride smooth: first draws fewer pixels, then leaves out effects. Screens that are held at 30 pictures a second stay as they are, because less work changes nothing there.
let last = 0, slow = 0, cnt = 0, before = 0, held30 = 0, shed = 0; const SHED = [() => { post.lite = 1; }, () => { U.relief.value = 0; }, () => { Q.grass = 0; const g = game.world.greens; g.R = 0; for (const o of [g.grass, g.leaf, g.peb]) if (o) o.visible = false; }];
function pace(a) {
  if (before && a > before * .94 && a > .031 && a < .035) { held30 = 1; scale = 1; size(); before = 0; return; } before = 0; if (held30 && a < .036) return;
  if (a > .029) { before = a; if (scale > .72) { scale = Math.max(.72, scale * .87); size(); } else if (shed < SHED.length) SHED[shed++](); else if (scale > .5) { scale = Math.max(.5, scale * .87); size(); } else before = 0; } else if (a < .0135 && scale < 1) { scale = Math.min(1, scale * 1.08); size(); }
}
function loop(t) { requestAnimationFrame(loop); if (document.hidden) { last = t; return; } const raw = (t - last) / 1000; last = t; const dt = Math.min(.05, raw); if (B.classList.contains('loading') && game.state !== 'title') return; if (tick(dt)) post.render(scene, cam); if (game.state === 'ride' && raw < .5) { slow += raw; if (++cnt === 75) { pace(slow / 75); slow = cnt = 0; } } }
// used by the test script: advance without the clock, then draw one frame
game.sim = (n, dt = 1 / 30, input) => { if (input) Object.assign(I, input); for (let i = 0; i < n; i++) tick(dt); }; game.draw = () => { post.render(scene, cam); }; Object.assign(game, { pace, nightLight, Q, I, ui, jump, startJob, loadCity, act, tick, shadow, JOBS, toMenu, until }); Object.defineProperty(game, 'route', { get: () => route });
size(); const city = location.hash === '#berlin' ? 'berlin' : 'chennai'; ui.iris.draw(0); ui.menu(city, true); setTime(0); loadCity(city); if (!qs.has('test')) requestAnimationFrame(loop);
