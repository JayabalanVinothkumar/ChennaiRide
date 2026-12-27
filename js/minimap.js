// The round map in the corner and the full city map.
export class MiniMap {
  constructor(world) {
    const ix = world.ix, T = ix.T; this.w = world; this.x0 = ix.i0 * T; this.z0 = ix.j0 * T; const W = (ix.i1 - ix.i0 + 1) * T, H = (ix.j1 - ix.j0 + 1) * T; this.W = W; this.H = H; this.k = Math.min(.9, 3000 / Math.max(W, H)); const c = this.c = document.createElement('canvas'); c.width = W * this.k; c.height = H * this.k; const g = c.getContext('2d'); g.fillStyle = '#ece4d2'; g.fillRect(0, 0, c.width, c.height); g.scale(this.k, this.k); g.translate(-this.x0, -this.z0); this.paint(g, this.k);
  }
  // draws the city in metres, k pixels to the metre; box = [x0, z0, x1, z1] leaves out streets outside it
  paint(g, k, box) {
    const ix = this.w.ix, E = box ? this.w.E.filter(e => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < e.p.length; i += 2) { a = Math.min(a, e.p[i]); c = Math.max(c, e.p[i]); b = Math.min(b, e.p[i + 1]); d = Math.max(d, e.p[i + 1]); } return a < box[2] && c > box[0] && b < box[3] && d > box[1]; }) : this.w.E;
    const fill = (l, f) => { g.fillStyle = f; for (const p of l || []) { g.beginPath(); for (const r of p) { let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; g[i ? 'lineTo' : 'moveTo'](x / 10, z / 10); } g.closePath(); } g.fill('evenodd'); } }; fill(ix.green, '#bfd19a'); fill(ix.beach, '#f3dea6'); fill(ix.water, '#8fc4d4'); g.lineJoin = g.lineCap = 'round';
    for (const pass of [0, 1]) for (const e of E) { if (e.c === 10 && pass) continue; const big = e.c > 0 && e.c < 5; g.strokeStyle = pass ? big ? '#ffd75a' : '#ffffff' : '#c3b79c'; g.lineWidth = Math.max(e.w * (big ? 1.25 : 1), 2.4 / k * (big ? 1.3 : .5)) + (pass ? 0 : 1.6 / k * (big ? 1 : .6)); g.beginPath(); for (let i = 0; i < e.p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](e.p[i], e.p[i + 1]); g.stroke(); }
    g.strokeStyle = '#5a5348'; g.lineWidth = 1.6 / k; g.setLineDash([9 / k, 5 / k]); for (const r of this.w.rails) { g.beginPath(); r.P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); } g.setLineDash([]);
  }
  // a still map framed on a trip, painted sharp; returns a function that draws the first f of the route
  trip(cv, t) {
    const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, pts = t.legsPts.flat(), xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), e = Math.max(...zs), k = Math.min((w - 56) / Math.max(120, b - a), (h - 64) / Math.max(90, e - c)), mx = (a + b) / 2, mz = (c + e) / 2, base = document.createElement('canvas'); cv.width = base.width = w * d; cv.height = base.height = h * d;
    const set = g => { g.setTransform(d * k, 0, 0, d * k, w * d / 2 - mx * d * k, h * d / 2 - mz * d * k); g.lineCap = g.lineJoin = 'round'; }, g = base.getContext('2d'), m = Math.max(w, h) / k / 2 + 60; g.fillStyle = '#ece4d2'; g.fillRect(0, 0, base.width, base.height); set(g); this.paint(g, k, [mx - m, mz - m, mx + m, mz + m]);
    const S = [0]; for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const o = cv.getContext('2d'), marks = [[pts[0], 0]]; let n = 0; for (const l of t.legsPts) { n += l.length; marks.push([pts[n - 1], S[n - 1]]); }
    return f => {
      o.setTransform(1, 0, 0, 1, 0, 0); o.drawImage(base, 0, 0); set(o); const L = S.at(-1) * f, q = [pts[0]]; for (let i = 1; i < pts.length; i++) { if (S[i] <= L) q.push(pts[i]); else { const u = (L - S[i - 1]) / (S[i] - S[i - 1] || 1); q.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u]); break; } }
      for (const [c, lw] of [['#fff', 9], ['#d4281c', 5.5]]) { o.strokeStyle = c; o.lineWidth = lw / k; o.beginPath(); q.forEach((p, i) => o[i ? 'lineTo' : 'moveTo'](p[0], p[1])); o.stroke(); }
      marks.forEach(([p, s], i) => { if (s > L + .5) return; o.beginPath(); o.arc(p[0], p[1], 11 / k, 0, 7); o.fillStyle = i ? '#d4281c' : '#17150f'; o.fill(); o.strokeStyle = '#fff'; o.lineWidth = 2.5 / k; o.stroke(); o.fillStyle = '#fff'; if (!i) { o.beginPath(); o.arc(p[0], p[1], 3.5 / k, 0, 7); o.fill(); return; } o.font = `800 ${13 / k}px 'Anek Tamil', sans-serif`; o.textAlign = 'center'; o.textBaseline = 'middle'; o.fillText(i, p[0], p[1] + 1 / k); });
    };
  }
  draw(cv, P, route, goal, dots) {
    const d = Math.min(2, devicePixelRatio || 1), S = cv.clientWidth * d; if (cv.width !== S) cv.width = cv.height = S; const g = cv.getContext('2d'), z = .42 * d * S / d / 150; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, 7); g.clip(); g.fillStyle = '#ece4d2'; g.fillRect(0, 0, S, S); g.translate(S / 2, S * .6); g.rotate(P.a - Math.PI / 2); g.scale(z, z); g.translate(-P.x, -P.z); g.imageSmoothingQuality = 'high'; g.drawImage(this.c, this.x0, this.z0, this.W, this.H);
    if (route) { g.strokeStyle = '#d4281c'; g.lineWidth = 5.5 * d / z; g.lineJoin = 'round'; g.beginPath(); route.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); } for (const q of dots || []) { g.fillStyle = '#2a8a3e'; g.beginPath(); g.arc(q[0], q[1], 4 * d / z, 0, 7); g.fill(); } if (goal) { g.fillStyle = '#d4281c'; g.strokeStyle = '#fff'; g.lineWidth = 2 * d / z; g.beginPath(); g.arc(goal[0], goal[1], 7 * d / z, 0, 7); g.fill(); g.stroke(); } g.restore();
    g.save(); g.translate(S / 2, S * .6); g.fillStyle = '#17150f'; g.strokeStyle = '#fff'; g.lineWidth = 2 * d; g.beginPath(); g.moveTo(0, -11 * d); g.lineTo(8 * d, 9 * d); g.lineTo(0, 4.5 * d); g.lineTo(-8 * d, 9 * d); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
}
