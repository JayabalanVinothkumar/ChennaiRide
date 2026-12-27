// Spring motion with the damping and stiffness pairs of Material 3's expressive scheme, for CSS, WAAPI and script.
import { shapePath } from './art.js';
export const calm = matchMedia('(prefers-reduced-motion:reduce)');
function curve(z, k) {   // step response of a damped spring, sampled into a CSS linear() easing
  const w = Math.sqrt(k), q = w * Math.sqrt(1 - z * z), at = t => 1 - Math.exp(-z * w * t) * (Math.cos(q * t) + z * w / q * Math.sin(q * t)), T = 6.2 / (z * w), p = [];
  for (let i = 0; i <= 36; i++) p.push(i === 36 ? 1 : +at(i / 36 * T).toFixed(4));
  return { ease: `linear(${p.join(',')})`, ms: Math.round(T * 1000) };
}
export const SPRING = { fast: curve(.6, 800), std: curve(.8, 380), slow: curve(.8, 200) };
for (const k in SPRING) document.documentElement.style.setProperty(`--${k}`, `${SPRING[k].ms}ms ${SPRING[k].ease}`);

export function animate(el, frames, s = 'std', more = {}) {
  const c = SPRING[s]; return el.animate(frames, { duration: calm.matches ? 1 : c.ms, easing: c.ease, fill: 'backwards', ...more, ...(calm.matches ? { delay: 0 } : {}) });
}
export function run(ms, fn) {   // calls fn(0..1) every frame, resolves at the end; also ends when frames stop, as in a hidden tab
  return new Promise(done => {
    if (calm.matches || document.hidden) { fn(1); return done(); }
    const t0 = performance.now(); let over = false; const end = () => { if (over) return; over = true; clearTimeout(guard); fn(1); done(); }, guard = setTimeout(end, ms + 700);
    const f = t => { if (over) return; const k = (t - t0) / ms; if (k >= 1) return end(); fn(Math.max(0, k)); requestAnimationFrame(f); }; requestAnimationFrame(f);
  });
}
export function morph(blob, to, turn = 0) {   // spring one sticker's outline into another shape
  const from = blob.dataset.shape; if (from === to && !turn) return; blob.dataset.shape = to; const id = blob.mid = (blob.mid || 0) + 1, z = .6, w = 17, q = w * .8;
  run(620, k => { if (blob.mid !== id) return; const t = k * .62, x = k >= 1 ? 1 : 1 - Math.exp(-z * w * t) * (Math.cos(q * t) + z * w / q * Math.sin(q * t)); blob.setAttribute('d', shapePath(from, to, x, 48, turn * x)); });
}
// The curtain between places: a scalloped opening that closes over the city and opens on the next view.
export class Iris {
  constructor(svg) { this.svg = svg; this.path = svg.querySelector('path'); this.k = 1; this.id = 0; }
  async to(open) {   // resolves false when a newer call took over
    const id = ++this.id, from = this.k; this.svg.style.display = 'block'; if (from === open) this.draw(open);
    else await run(open ? 700 : 380, k => { if (id === this.id) this.draw(from + (open - from) * (open ? k * k * (3 - 2 * k) : 1 - (1 - k) ** 3)); });
    if (id === this.id && open) this.svg.style.display = 'none'; return id === this.id;
  }
  draw(k) { this.k = k; const w = innerWidth, h = innerHeight, x = w * .5, y = h * .46, R = Math.hypot(w, h) * .62 * k; this.path.setAttribute('d', `M-9-9H${w + 9}V${h + 9}H-9Z` + (k > .002 ? shapePath('cookie9', 'cookie9', 0, R, k * 1.1, x, y, 200) : '')); }
}
