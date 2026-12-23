// Street name plates at junctions, station and cinema lettering, and the green cycle lane on Schloßstraße.
import * as THREE from 'three';
import { wornPaint } from './materials.js';
function plate(lines, o) {
  const k = o.k || 64, c = document.createElement('canvas'), g = c.getContext('2d'), F = s => `${o.wt || 700} ${s}px 'Anek Tamil', 'Noto Sans Devanagari', sans-serif`; g.font = F(k); let W = 0; lines.forEach((t, i) => { g.font = F(k * (i && !o.even ? .62 : 1)); W = Math.max(W, g.measureText(t).width); });
  const hs = lines.map((t, i) => k * (i && !o.even ? .78 : 1.12)), H = hs.reduce((a, b) => a + b, 0) + k * .34; c.width = Math.ceil(o.ratio ? Math.max(W + k * .8, H * o.ratio) : W + k * .8); c.height = Math.ceil(H); g.fillStyle = o.bg; g.fillRect(0, 0, c.width, c.height); if (o.edge) { g.strokeStyle = o.edge; g.lineWidth = k * .07; g.strokeRect(k * .07, k * .07, c.width - k * .14, c.height - k * .14); }
  g.fillStyle = o.fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let y = k * .17; lines.forEach((t, i) => { g.font = F(k * (i && !o.even ? .62 : 1)); g.fillText(t, c.width / 2, y + hs[i] * .54); y += hs[i]; });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshStandardMaterial({ map: t, roughness: .45, side: THREE.FrontSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .06, transparent: !!o.clear, alphaTest: o.clear ? .4 : 0 }); return { m, r: c.width / c.height };
}
export class Signs {
  constructor(world) {
    this.w = world; this.cache = new Map(); this.g = new THREE.Group(); world.root.add(this.g); this.unit = new THREE.PlaneGeometry(1, 1); this.post = new THREE.CylinderGeometry(.035, .035, 3.1, 8).translate(0, 1.55, 0); this.pm = new THREE.MeshStandardMaterial({ color: world.IN ? 0x3c4a44 : 0x8a9094, roughness: .5, metalness: .4 });
    this.nodes = []; const W = world;
    W.N.forEach(es => { const u = (es || []).filter(e => e.c > 0 && e.c < 9 && W.name(e)[0]); if (new Set(u.map(e => e.nm)).size < 2 || es.length < 3) return; const n = es[0].a, node = u.every(e => e.a === n || e.b === n) ? n : es[0].b;
      const R = u.map(e => { const s = e.a === node, p = e.p, q = p.length, o = s ? [p[0], p[1], p[2], p[3]] : [p[q - 2], p[q - 1], p[q - 4], p[q - 3]]; return { e, x: o[0], z: o[1], a: Math.atan2(o[3] - o[1], o[2] - o[0]) }; }).sort((a, b) => a.a - b.a);
      let best = null; R.forEach((r, i) => { const s = R[(i + 1) % R.length], d = ((s.a - r.a) % 6.2832 + 6.2832) % 6.2832; if (r.e.nm !== s.e.nm && d > .6 && d < 2.6 && (!best || Math.abs(d - 1.57) < best.k)) best = { r, s, d, k: Math.abs(d - 1.57) }; }); if (!best) return; const b = best.r.a + best.d / 2, D = (Math.max(best.r.e.w, best.s.e.w) / 2 + 1.1) / Math.sin(best.d / 2);
      this.nodes.push({ x: best.r.x + Math.cos(b) * D, z: best.r.z + Math.sin(b) * D, p: [[best.r.e, best.r.a], [best.s.e, best.s.a]] }); });
    this.boards(); this.lane(); this.px = 1e9;
  }
  tex(e) { let t = this.cache.get(e.nm); if (!t) { const [n, en] = this.w.name(e); t = plate(this.w.IN ? [n, en].filter(Boolean) : [n], this.w.IN ? { bg: '#0f5a38', fg: '#ffffff', edge: '#ffffff' } : { bg: '#fdfdfb', fg: '#111111', edge: '#111111', wt: 600 }); this.cache.set(e.nm, t); } return t; }
  update(x, z) {
    if (Math.hypot(x - this.px, z - this.pz) < 25) return; this.px = x; this.pz = z; const l = this.nodes.map(n => [Math.hypot(n.x - x, n.z - z), n]).filter(n => n[0] < 130).sort((a, b) => a[0] - b[0]).slice(0, 14); this.g.clear();
    for (const [, n] of l) { const p = new THREE.Mesh(this.post, this.pm); p.position.set(n.x, 0, n.z); p.castShadow = true; this.g.add(p); n.p.forEach(([e, a], i) => { const t = this.tex(e), h = this.w.IN ? .46 : .3, w = Math.min(2.6, h * t.r); for (const s of [0, Math.PI]) { const m = new THREE.Mesh(this.unit, t.m); m.scale.set(w, h, 1); m.rotation.y = -a + s; const o = s ? -.02 : .02, c = w / 2 + .05; m.position.set(n.x + Math.cos(a) * c + Math.sin(m.rotation.y - s) * o, 2.9 - i * (h + .05), n.z + Math.sin(a) * c + Math.cos(m.rotation.y - s) * o); this.g.add(m); } }); }
  }
  put(lines, o, l, x, y, z, ry, h, back) { const t = plate(lines, { k: 96, ...o }), f = l.face || 0, c = Math.cos(f), s = Math.sin(f); for (const b of back ? [0, Math.PI] : [0]) { const m = new THREE.Mesh(this.unit, t.m); m.scale.set(h * t.r, h, 1); m.rotation.y = f + ry + b; const e = b ? -.06 : .06, X = x + Math.sin(ry) * e, Z = z + Math.cos(ry) * e; m.position.set(l.x + X * c + Z * s, y, l.z - X * s + Z * c); this.w.root.add(m); } }
  boards() {
    const L = this.w.ix.lm; if (this.w.IN) {
      if (L.sairail) for (const s of [-1, 1]) this.put(['சைதாப்பேட்டை', 'सैदापेट', 'SAIDAPET'], { bg: '#f2b41a', fg: '#17150f', even: 1, ratio: 1.75 }, L.sairail, -L.sairail.w * .7, 3.1, s * 8, Math.PI / 2, 2, 1);
      if (L.saimetro) this.put(['சைதாப்பேட்டை மெட்ரோ', 'Saidapet Metro'], { bg: '#1d3f94', fg: '#ffffff' }, L.saimetro, 0, 5, L.saimetro.d / 2 + .3, 0, 1.1, 1);
      if (L.theek) this.put(['தீக்கதிர்', 'THEEKKATHIR'], { bg: '#ffffff', fg: '#b3202a' }, L.theek, .9, 5.05, L.theek.d / 2 + .95, 0, 1.35);
      if (L.mariamman) this.put(['ஸ்ரீ தேவி மாரியம்மன் கோயில்', 'Sri Devi Mariamman Temple'], { bg: '#b3202a', fg: '#ffe27a' }, L.mariamman, 0, 3.1, Math.max(L.mariamman.d, 6) / 2 + 1.75, 0, .8);
      if (L.mosque) this.put(['Dastageer Sahib Jamia Masjid', 'Mosque Garden'], { bg: '#1f6b4c', fg: '#ffffff' }, L.mosque, 0, 4.9, L.mosque.d / 2 + .75, 0, .9);
      for (const d of this.w.dips || []) { const a = Math.atan2(d.nx * d.s, d.nz * d.s); this.put(['ஜோன்ஸ் சாலை சுரங்கப்பாதை', 'Jones Road Subway'], { bg: '#0f5a38', fg: '#ffffff' }, { x: d.x + Math.sin(a) * .12, z: d.z + Math.cos(a) * .12, face: 0 }, 0, .38, 0, a, 1.0); }
      if (L.saimarket) this.put(['சைதாப்பேட்டை மார்க்கெட்', 'Saidapet Market'], { bg: '#0f5a3c', fg: '#ffe27a' }, L.saimarket, 0, 6.2, L.saimarket.d / 2 + 1.95, 0, 1.6);
      if (L.central) this.put(['புரட்சித் தலைவர் டாக்டர் எம்.ஜி.ராமச்சந்திரன் சென்ட்ரல்', 'Chennai Central'], { bg: '#b3202a', fg: '#ffffff' }, L.central, 0, 6.6, L.central.d / 2 + 8.4, 0, 1.4);
    } else if (L.titania) for (const [x, z, r] of [[0, L.titania.d / 2, 0], [L.titania.w / 2, 0, Math.PI / 2]]) this.put(['TITANIA PALAST'], { bg: 'rgba(0,0,0,0)', fg: '#5a1f2a', clear: 1, wt: 800 }, L.titania, x, 14.6, z, r, 1.9);
  }
  lane() {   // Schloßstraße has a wide green cycle lane between traffic and parked cars
    if (this.w.IN) return; const P = [], C = [], N = [], I = [], add = (a, b, c, d, col) => { const k = P.length / 3; for (const q of [a, b, c, d]) { P.push(q[0], q[2], q[1]); N.push(0, 1, 0); C.push(...col); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); }, G = new THREE.Color('#3f9478').toArray(), H = [.85, .85, .82];
    for (const e of this.w.E) { if (this.w.name(e)[0] !== 'Schloßstraße' || e.w < 7 || e.c > 5) continue; for (const s of e.ow ? [1] : [1, -1]) { const n = e.s.length, off = o => Array.from({ length: n }, (_, i) => { const a = Math.max(0, i - 1) * 2, b = Math.min(n - 1, i + 1) * 2, dx = e.p[b] - e.p[a], dz = e.p[b + 1] - e.p[a + 1], q = Math.hypot(dx, dz) || 1; return [e.p[i * 2] - dz / q * o, e.p[i * 2 + 1] + dx / q * o]; }), w = e.w / 2, A = off(s * (w - 4)), B = off(s * (w - 2.4)), D = off(s * (w - 4.14)); for (let i = 0; i + 1 < n; i++) { const Y = .006, q = (p, y) => [p[0], p[1], y]; const f = (a, b, col, y) => s > 0 ? add(q(a[i], y), q(b[i], y), q(b[i + 1], y), q(a[i + 1], y), col) : add(q(a[i + 1], y), q(b[i + 1], y), q(b[i], y), q(a[i], y), col); f(A, B, G, Y); f(D, A, H, Y); } } }
    if (!I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const m = new THREE.Mesh(g, wornPaint(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))); m.receiveShadow = true; this.w.root.add(m);
  }
}
