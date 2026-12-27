// Drawings for the interface: morphing shapes, one picture per delivery, and the icon set.
const TAU = Math.PI * 2;

// Every shape is a radius for each angle, so any shape can morph into any other.
const wave = (n, a, turn = 0) => t => (1 + a * Math.cos(n * t + turn)) / (1 + a);
export const SHAPES = {
  circle: () => 1,
  cookie6: wave(6, .07), cookie9: wave(9, .055), cookie12: wave(12, .045),
  clover: wave(4, .15), flower: wave(8, .11), petal: wave(5, .1, Math.PI),
  square: t => .94 / Math.pow(Math.pow(Math.abs(Math.cos(t)), 5) + Math.pow(Math.abs(Math.sin(t)), 5), 1 / 5) / 1.16,
};
export function shapePath(from, to, k, R, turn = 0, cx = 0, cy = 0, n = 90) {
  const a = SHAPES[from], b = SHAPES[to]; let d = '';
  for (let i = 0; i < n; i++) { const t = i / n * TAU, r = R * (a(t) + (b(t) - a(t)) * k); d += (i ? 'L' : 'M') + (cx + Math.cos(t + turn) * r).toFixed(1) + ' ' + (cy + Math.sin(t + turn) * r).toFixed(1); }
  return d + 'Z';
}

const jasmine = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map(a => `<ellipse cy="-6.5" rx="4" ry="6.5" transform="rotate(${a})" fill="#fff"/>`).join('')}<circle r="2.6" fill="#ffe08a"/></g>`;
const corn = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff3cf"/><circle cx="${x + 2}" cy="${y - 1}" r="${r * .45}" fill="#ffd766"/>`;

// id: colour behind the picture, resting shape, picture drawn on a -50..50 grid
export const ART = {
  idli: ['#3aa655', 'cookie9', `<path d="M-37 12C-22-8 22-8 37 12 22 32-22 32-37 12Z" fill="#1d6e38"/><path d="M-35 12H35" stroke="#66c27b" stroke-width="2"/><ellipse cx="-13" cy="8" rx="17" ry="9.5" fill="#e4dcc7"/><ellipse cx="-13" cy="5" rx="17" ry="9.5" fill="#fff"/><ellipse cx="14" cy="11" rx="17" ry="9.5" fill="#e4dcc7"/><ellipse cx="14" cy="8" rx="17" ry="9.5" fill="#fff"/><ellipse cx="1" cy="-3" rx="17" ry="9.5" fill="#e4dcc7"/><ellipse cx="1" cy="-6" rx="17" ry="9.5" fill="#fffdf6"/><path d="M-7-22c-5-6 5-8 0-14M8-22c-5-6 5-8 0-14" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`],
  kaapi: ['#1797a8', 'clover', `<path d="M-30 14H30L25 27Q0 33-25 27Z" fill="#c98a1b"/><ellipse cy="14" rx="30" ry="7" fill="#f3c04b"/><path d="M-17-20H17L12 14Q0 19-12 14Z" fill="#e2a52b"/><path d="M-17-20H-7L-6 16Q-10 16-12 14Z" fill="#ffdc85"/><ellipse cy="-20" rx="17" ry="5.5" fill="#ffdc85"/><ellipse cy="-20" rx="13.5" ry="3.8" fill="#6b3817"/><ellipse cx="-3" cy="-20.5" rx="6" ry="1.8" fill="#d9a873"/><path d="M-6-28c-4-5 4-7 0-12M6-28c-4-5 4-7 0-12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`],
  malli: ['#d81b6a', 'flower', `<path d="M-28-16C-26 30 26 30 28-16" fill="none" stroke="#2c8a4b" stroke-width="5"/>${[[-28, -16], [-26, 0], [-18, 13], [-6, 20], [7, 20], [19, 12], [26, -1], [28, -16]].map(p => jasmine(...p, 1.05)).join('')}`],
  meen: ['#0c8a80', 'cookie6', `<path d="M18 0 36-15Q32 0 36 15Z" fill="#ff8f3a"/><path d="M-34 0C-20-22 8-20 22 0 8 20-20 22-34 0Z" fill="#ffb14a"/><path d="M-34 0C-20 22 8 20 22 0Z" fill="#ffd9a0"/><path d="M-14-14Q-6 0-14 14" fill="none" stroke="#d96f1c" stroke-width="3"/><path d="M-3-8q5 8 0 16M7-7q4 7 0 14" fill="none" stroke="#d96f1c" stroke-width="2.4" stroke-linecap="round"/><circle cx="-22" cy="-3" r="4" fill="#fff"/><circle cx="-22.6" cy="-3" r="2" fill="#17322e"/>`],
  paper: ['#d8402c', 'square', `<g transform="rotate(-8)"><path d="M-26-24H22V26H-20Q-26 26-26 20Z" fill="#fff"/><path d="M22-14H29V20Q29 26 22 26Z" fill="#d9d4c6"/><rect x="-20" y="-18" width="36" height="8" rx="1.5" fill="#1c2b26"/><rect x="-20" y="-5" width="17" height="15" rx="1.5" fill="#f3b32c"/><path d="M2-3H16M2 3H16M2 9H16M-20 16H16M-20 21H8" stroke="#8c948f" stroke-width="2.6"/></g>`],
  parcel: ['#3f62d4', 'cookie12', `<path d="M0-30 30-16V16L0 31-30 16V-16Z" fill="#c98544"/><path d="M0-30 30-16 0-2-30-16Z" fill="#eeb878"/><path d="M0-2 30-16V16L0 31Z" fill="#a9682d"/><path d="M-15-23 15-9V4L8 1V-6L-22-20Z" fill="#fff" opacity=".85"/>`],
  brot: ['#e8701a', 'cookie6', `<g transform="rotate(-18)"><ellipse cy="4" rx="35" ry="20" fill="#a95a14"/><ellipse rx="35" ry="20" fill="#e9a13b"/><path d="M-27 1Q0-15 27 1 0 7-27 1Z" fill="#ffe3ac"/><path d="M-27 1Q0-15 27 1" fill="none" stroke="#b9691c" stroke-width="2.6" stroke-linecap="round"/><path d="M-18-11q6-4 12-4.500" stroke="#ffd48a" stroke-width="3" stroke-linecap="round" fill="none"/></g>`],
  kino: ['#c9262f', 'flower', `<g>${[[-17, -12, 9], [17, -12, 9], [-7, -20, 10], [8, -21, 10], [0, -11, 10]].map(c => corn(...c)).join('')}</g><path d="M-24-8H24L17 32H-17Z" fill="#fff"/><path d="M-14.400-8H-4.800L-3.400 32H-10.200ZM4.800-8H14.400L10.200 32H3.400ZM-24-8H-24L-17 32Z" fill="#ff5a4e"/>`],
  orchidee: ['#7b3fa8', 'petal', `<path d="M2 8C10 20 4 30-4 36" fill="none" stroke="#6cc070" stroke-width="4.500" stroke-linecap="round"/>${[0, 125, 235].map(a => `<ellipse cy="-20" rx="9" ry="16" transform="rotate(${a})" fill="#ffd3ec"/>`).join('')}<ellipse cx="-18" cy="-5" rx="17" ry="13" transform="rotate(-14 -18 -5)" fill="#fff"/><ellipse cx="18" cy="-5" rx="17" ry="13" transform="rotate(14 18 -5)" fill="#fff"/><path d="M-7 0Q0 20 7 0 0-9-7 0Z" fill="#e0287f"/><circle cy="-2" r="3.600" fill="#ffd34d"/>`],
  noten: ['#1f6fc4', 'clover', `<g transform="rotate(6)"><rect x="-26" y="-31" width="52" height="62" rx="4" fill="#fff"/><path d="M-20-17H20M-20-11H20M-20-5H20M-20 9H20M-20 15H20M-20 21H20" stroke="#b5c3d2" stroke-width="1.800"/><g fill="#16283a"><ellipse cx="-11" cy="-5" rx="5" ry="3.800"/><ellipse cx="8" cy="-9" rx="5" ry="3.800"/><path d="M-8.500-6V-23L13-27V-10H10.500V-21L-6-18V-6Z"/><ellipse cx="2" cy="19" rx="5" ry="3.800"/><path d="M4.500 18V3H7V18Z"/></g></g>`],
  free: ['#ef9b0f', 'cookie12', `<g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><circle cx="-19" cy="11" r="14"/><circle cx="19" cy="11" r="14"/><path d="M-19 11H-1L13-10H-8ZM-1 11-11-17M-17-17H-6M19 11 11-19H19"/></g>`],
};
export const art = id => ART[id] || ART.free;
export function sticker(id) { const [c, s, g] = art(id); return `<svg class="sticker" viewBox="-50 -50 100 100" aria-hidden="true"><path class="blob" data-shape="${s}" fill="${c}" d="${shapePath(s, s, 0, 48)}"/>${g}</svg>`; }

const line = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`, solid = d => `<path d="${d}" fill="currentColor" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/>`;
const ICONS = {
  pause: solid('M7 5h3v14H7zM14 5h3v14h-3z'), play: solid('M8 5l11 7-11 7z'), close: line('M6 6l12 12M18 6L6 18'), check: line('M5 12.500l4.500 4.500L19 7.500'),
  pin: line('M12 21c5-5.500 7-8.500 7-11.500a7 7 0 1 0-14 0C5 12.500 7 15.500 12 21zM12 7.500v4M10 9.500h4'), tune: line('M4 8h9M19 8h1M4 16h1M11 16h9M16 5.500v5M8 13.500v5'),
  bell: line('M6 17V11a6 6 0 0 1 12 0v6M4 17h16M10.500 20.500h3'), eye: line('M2.500 12C6 6.500 18 6.500 21.500 12 18 17.500 6 17.500 2.500 12zM12 9.500a2.500 2.500 0 1 0 .01 0'), hop: line('M12 19V6M6 11.500L12 5.500l6 6M5 21h14'), bolt: solid('M13 3L5 13.500h5.500L10 21l8-11h-5.500z'),
  heart: solid('M12 20C5 15 3 11.500 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500c0 3-2 6.500-9 11.500z'), star: solid('M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6L12 17.100 6.700 20l1.100-6L3.400 9.800l6-.8z'),
  clock: line('M12 7v5l3.500 2M12 3.500a8.500 8.500 0 1 0 .01 0'), route: line('M6 19.500a2 2 0 1 0-.01 0M18 8.500a2 2 0 1 0-.01 0M8 17.500h7a3.500 3.500 0 0 0 0-7H9a3 3 0 0 1 0-6h7'), search: line('M10.500 4a6.500 6.500 0 1 0 .01 0M15.500 15.500L20 20'),
  redo: line('M19 12a7 7 0 1 1-2-5L19.500 9.500M19.500 4v5.500H14'), home: line('M4 11l8-7 8 7M6 9.500V20h12V9.500'), next: line('M5 12h14M13 6l6 6-6 6'),
  straight: line('M12 20V5M6.500 10.500L12 5l5.500 5.500'), left: line('M18 20v-6a4 4 0 0 0-4-4H5M10 5l-5 5 5 5'), right: line('M6 20v-6a4 4 0 0 1 4-4h9M14 5l5 5-5 5'), back: line('M17 20V9.500a5 5 0 0 0-10 0V17M3 13l4 4 4-4'), flag: line('M6 21V4M6 5h12l-3 4 3 4H6'), hit: line('M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3'),
};
export const icon = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
