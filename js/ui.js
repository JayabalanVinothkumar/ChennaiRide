// Everything on top of the 3D view: home screen, sheets, ride display, hints and results.
// main.js owns the game and passes its actions in as `on`; this file only shows things and reports taps.
import { JOBS, LEVEL, FREE, stars } from './missions.js';
import { art, sticker, icon, shapePath, SHAPES } from './art.js';
import { animate, morph, run, calm, Iris, SPRING } from './motion.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)], B = document.body;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const clock = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export const dist = m => m > 950 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 10) * 10 + ' m';
const text = (el, s) => { if (el.textContent !== s) el.textContent = s; };

// ---------------------------------------------------------------- saved choices
const K = 'cityride.settings', saved = (() => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } })();
export const settings = { level: 'medium', sound: true, buzz: true, q: '', coached: false, seen: {}, best: {}, ...saved };
if (!LEVEL[settings.level]) settings.level = 'medium';
export const save = () => { try { localStorage.setItem(K, JSON.stringify(settings)); } catch { /* private mode */ } };
export const buzz = p => { if (settings.buzz) navigator.vibrate?.(p); };

// ---------------------------------------------------------------- small parts
const starRow = n => `<span class="stars" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => `<span class="${i < n ? 'got' : ''}">${icon('star')}</span>`).join('')}</span>`;
// a segmented control whose thumb slides to the chosen button
function seg(el, value, pick) {
  let thumb = $('.thumb', el); if (!thumb) { thumb = document.createElement('i'); thumb.className = 'thumb'; el.prepend(thumb); }
  const set = (v, quiet) => { for (const b of $$('button', el)) { const on = b.dataset.v === v; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; if (on && b.offsetWidth) { thumb.style.transition = quiet ? 'none' : ''; thumb.style.width = b.offsetWidth + 'px'; thumb.style.translate = b.offsetLeft + 'px'; } } el.dataset.value = v; };
  el.set = set; el.fit = () => set(el.dataset.value, true); set(value, true);
  el.onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.v !== el.dataset.value) { set(b.dataset.v); pick(b.dataset.v); } };
  el.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const bs = $$('button', el), b = bs[(bs.findIndex(b => b.dataset.v === el.dataset.value) + d + bs.length) % bs.length]; b.focus(); b.click(); };
}
const segHTML = (id, label, opts) => `<div id="${id}" class="seg" role="radiogroup" aria-label="${label}">${opts.map(([v, n]) => `<button role="radio" data-v="${v}">${n}</button>`).join('')}</div>`;
const switchHTML = (id, label, on) => `<button id="${id}" class="switch" role="switch" aria-checked="${on}"><span>${label}</span><i></i></button>`;
function wavy(svg, W, H, f, phase = 0, amp = 3) {   // progress as a wave that flattens into the road still ahead
  const m = H / 2, x1 = 3 + (W - 6) * Math.max(0, Math.min(1, f)); let d = `M3 ${m}`; for (let x = 5; x <= x1; x += 2) d += `L${x} ${(m + Math.sin(x * .36 + phase) * amp * Math.min(1, (x1 - x) / 10 + .15)).toFixed(1)}`;
  $('.done', svg).setAttribute('d', d); $('.track', svg).setAttribute('d', x1 + 7 < W - 3 ? `M${(x1 + 7).toFixed(1)} ${m}H${W - 3}` : '');
}

// ---------------------------------------------------------------- sheets: they grow out of the button that opened them
const small = () => innerWidth <= 700;
function clipFrom(d, src) {
  const r = d.getBoundingClientRect(), s = src?.getBoundingClientRect(); if (!s?.width || small()) return null;
  const c = v => Math.max(0, v), l = c(s.left - r.left), t = c(s.top - r.top);
  return `inset(${Math.min(t, r.height - 40)}px ${Math.min(c(r.right - s.right), r.width - 40)}px ${Math.min(c(r.bottom - s.bottom), r.height - 40)}px ${Math.min(l, r.width - 40)}px round 28px)`;
}
function open(d, src) {
  if (d.open) return; d.src = src || null; d.showModal(); d.scrollTop = 0; for (const s of $$('.seg', d)) s.fit?.();
  const c = clipFrom(d, src);
  if (c) animate(d, { clipPath: [c, 'inset(0px 0px 0px 0px round 32px)'] }, 'slow'); else animate(d, small() || !d.classList.contains('mid') ? { translate: [small() ? '0 100%' : '60px 0', '0 0'], opacity: [small() ? 1 : 0, 1] } : { scale: [.86, 1], opacity: [0, 1] }, 'slow');
}
async function close(d) {
  if (!d.open || d.closing) return; d.closing = true; const o = { duration: calm.matches ? 1 : 190, easing: 'cubic-bezier(.3,0,.8,.15)', fill: 'forwards' }, a = d.animate(small() ? { translate: [d.style.translate || '0 0', '0 100%'] } : { opacity: [1, 0], scale: [1, .96] }, o);
  await Promise.race([a.finished, new Promise(s => setTimeout(s, 400))]); d.closing = false; d.style.translate = ''; d.close(); a.cancel();
}
function sheet(d, html, dismiss) {   // fills a dialog; `dismiss` runs when it is closed without choosing
  d.innerHTML = `<i class="grip"></i>${html}`; d.dismiss = dismiss; const shut = async () => { await close(d); d.dismiss?.(); };
  for (const b of $$('[data-close]', d)) b.onclick = shut; d.oncancel = e => { e.preventDefault(); shut(); }; d.onclick = e => { if (e.target === d && (e.detail || e.pointerType)) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) shut(); } };
  let y0 = null, t0 = 0, dy = 0; d.onpointerdown = e => { if (!small() || !e.target.closest('.grip,.head') || e.target.closest('button')) return; y0 = e.clientY; t0 = e.timeStamp; dy = 0; d.setPointerCapture(e.pointerId); };
  d.onpointermove = e => { if (y0 !== null) d.style.translate = `0 ${dy = Math.max(0, e.clientY - y0)}px`; };
  d.onpointerup = d.onpointercancel = e => { if (y0 === null) return; y0 = null; if (dy > 120 || dy / (e.timeStamp - t0 + 1) > .6 && dy > 30) shut(); else { const from = d.style.translate; d.style.translate = ''; animate(d, { translate: [from, '0 0'] }, 'fast'); } };
}
const head = (id, title, sub = '') => `<div class="head"><div><h2 id="${id}">${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div><button class="round" data-close aria-label="Close">${icon('close')}</button></div>`;

// ----------------------------------------------------------------
export function makeUI(on) {
  let city = 'chennai', sel = null, list = [], ready = false;
  const iris = new Iris($('#iris')), jobs = $('#jobs'), snack = $('#snack');
  for (const [id, k] of [['settings', 'tune'], ['bplaces', 'pin'], ['bpause', 'pause']]) $('#' + id).innerHTML = icon(k);
  for (const [t, k] of [['sprint', 'bolt'], ['hop', 'hop'], ['bell', 'bell'], ['view', 'eye']]) $(`#touch [data-t=${t}]`).innerHTML = icon(k); $('#coach button').innerHTML = icon('close');

  // ------------------------------------------------------------ home
  function menu(c, quiet) {
    const st = stars(); if (c !== city) { sel = null; ready = false; } city = c; B.classList.toggle('chennai', c === 'chennai'); B.classList.toggle('berlin', c === 'berlin'); list = [...JOBS[c], FREE[c]];
    $('meta[name=theme-color]').content = c === 'chennai' ? '#0b3b2a' : '#123047'; seg($('#cities'), c, v => on.city(v)); jobs.textContent = '';
    list.forEach((j, i) => { const b = document.createElement('button'), free = j === FREE[c]; b.className = 'card'; b.dataset.id = j[0]; b.innerHTML = `${sticker(j[0])}<b>${esc(j[2])}</b>${free ? '<span class="note">No clock</span>' : starRow(st[j[0]] || 0)}`; b.onclick = () => { if (sel === j) free ? places(b) : route(b); else select(j, true); }; jobs.append(b); if (!quiet) animate(b, { translate: ['0 60px', '0 0'], opacity: [0, 1] }, 'slow', { delay: 40 * i }); });
    const L = $('#level'); L.innerHTML = Object.keys(LEVEL).map(k => `<button role="radio" data-v="${k}">${LEVEL[k].name[2]}</button>`).join(''); seg(L, settings.level, v => { settings.level = v; save(); meta(); }); jobs.scrollLeft = 0; const keep = list.find(j => j === sel) || list[0]; sel = null; select(keep, true, true);
  }
  function meta() {
    const free = sel === FREE[city], t = !free && ready && on.trip(sel), li = (k, s) => `<li>${icon(k)}${esc(s)}</li>`;
    $('#meta').innerHTML = free ? li('pin', `${Object.keys(settings.seen[city] || {}).length} of ${(ready && on.places()?.length) || (city === 'chennai' ? 30 : 11)} places found`) : li('route', t ? dist(t.L) : `${sel[6].length} ${sel[6].length > 1 ? 'stops' : 'stop'}`) + li('clock', t ? clock(t.t) : LEVEL[settings.level].name[2]) + li('heart', `${LEVEL[settings.level].hearts} hearts`);
  }
  function select(j, scroll, quiet) {
    if (sel === j) return; const dir = Math.sign(list.indexOf(j) - list.indexOf(sel)) || 1; sel = j; const free = j === FREE[city];
    for (const b of jobs.children) { const me = b.dataset.id === j[0]; b.setAttribute('aria-pressed', me); const blob = $('.blob', b); morph(blob, me ? (art(j[0])[1] === 'circle' ? 'cookie9' : art(j[0])[1]) : 'circle', me ? Math.PI / 6 : 0); if (me && scroll) jobs.scrollTo({ left: b.offsetLeft - (jobs.clientWidth - b.offsetWidth) / 2, behavior: quiet || calm.matches ? 'instant' : 'smooth' }); }
    const n = $('#native'); n.lang = city === 'chennai' ? 'ta' : 'de'; n.textContent = j[1]; $('#title').textContent = j[2]; $('#text').textContent = j[3]; meta(); for (const [i, el] of [n, $('#title'), $('#text'), $('#meta')].entries()) animate(el, { translate: [`${dir * (60 - i * 12)}px 0`, '0 0'], opacity: [0, 1] }, 'std', { delay: i * 30 });
    $('#start').innerHTML = `${icon('play')}${free ? 'Start riding' : 'Start delivery'}`; $('#more').innerHTML = free ? `${icon('pin')}Choose a place` : `${icon('route')}Route`; B.classList.toggle('freepick', free); on.look(j);
  }
  // on a phone the card in the middle is the chosen one, like pages in a pager
  let st = 0; jobs.addEventListener('scroll', () => { if (!small() || !B.classList.contains('title')) return; clearTimeout(st); st = setTimeout(() => { const m = jobs.scrollLeft + jobs.clientWidth / 2; let best = null, bd = 1e9; for (const b of jobs.children) { const d = Math.abs(b.offsetLeft + b.offsetWidth / 2 - m); if (d < bd) { bd = d; best = b; } } const j = list.find(j => j[0] === best?.dataset.id); if (j && j !== sel) { buzz(8); select(j); } }, 90); }, { passive: true });
  jobs.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) jobs.scrollLeft += e.deltaY; }, { passive: true });
  addEventListener('keydown', e => { if (!B.classList.contains('title') || B.classList.contains('loading') || $('dialog[open]') || e.defaultPrevented) return; const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const j = list[(list.indexOf(sel) + d + list.length) % list.length]; select(j, true); if (jobs.contains(document.activeElement)) $(`[data-id=${j[0]}]`, jobs).focus({ preventScroll: true }); });
  addEventListener('resize', () => { for (const s of $$('.seg')) s.fit?.(); }); document.fonts?.ready.then(() => { for (const s of $$('.seg')) s.fit?.(); });
  const start = () => sel === FREE[city] ? on.free() : on.start(sel); $('#start').onclick = start; $('#more').onclick = e => sel === FREE[city] ? places(e.currentTarget) : route(e.currentTarget); $('#settings').onclick = e => panel(e.currentTarget);

  // ------------------------------------------------------------ the route of the chosen delivery
  function route(src) {
    const j = sel, t = ready && on.trip(j), d = $('#route'); if (!t) return; let sum = 0;
    sheet(d, `${head('route-h', j[2], `${dist(t.L)}, ${clock(t.t)} on the clock at ${LEVEL[settings.level].name[2]}`)}<canvas class="map" aria-label="Map of the route"></canvas>
      <ol class="stops"><li><i>${icon('flag')}</i><b>${esc(t.names[0])}</b><span>Pick up: ${esc(j[4])}</span></li>${t.legs.map((l, i) => `<li><i>${i + 1}</i><b>${esc(t.names[i + 1])}</b><span>${dist(sum += l)} from the start</span></li>`).join('')}</ol><button class="cta">${icon('play')}Start delivery</button>`);
    open(d, src); $('.cta', d).onclick = async () => { await close(d); on.start(j); }; const cv = $('canvas', d), draw = on.map(cv, t); run(1100, k => draw(1 - (1 - k) ** 3));
  }

  // ------------------------------------------------------------ places
  function places(src) {
    const d = $('#places'), all = ready && on.places(); if (!all) return; const seen = settings.seen[city] || {}, riding = !B.classList.contains('title'); if (riding) on.pause();
    sheet(d, `${head('places-h', 'Places', `${all.filter(p => seen[p.k]).length} of ${all.length} found by bicycle`)}<label class="find">${icon('search')}<input type="search" placeholder="Search places" aria-label="Search places" autocomplete="off"></label><ul class="list">${all.map(p => `<li data-f="${esc((p.title + ' ' + p.sub).toLowerCase())}"><button data-k="${p.k}"><i class="${seen[p.k] ? 'seen' : ''}">${icon(seen[p.k] ? 'check' : 'pin')}</i><b>${esc(p.title)}</b><span>${esc(p.sub)}</span>${riding ? `<em>${dist(p.d)}</em>` : ''}</button></li>`).join('')}</ul><p class="none" hidden>No place with that name. Try a shorter word.</p>`, () => { if (riding) on.resume(); });
    open(d, src); const inp = $('input', d); inp.oninput = () => { const q = inp.value.trim().toLowerCase(); let n = 0; for (const li of $$('li', d)) n += !(li.hidden = !li.dataset.f.includes(q)); $('.none', d).hidden = n > 0; };
    $('.list', d).onclick = async e => { const b = e.target.closest('button'); if (!b) return; await close(d); on.place(b.dataset.k); };
  }

  // ------------------------------------------------------------ pause and settings
  const KEYS = [['W', 'Pedal'], ['A D', 'Steer'], ['S', 'Brake'], ['Shift', 'Sprint'], ['Space', 'Hop'], ['B', 'Bell'], ['V', 'Camera'], ['R', 'Back to the road'], ['N', 'Time of day'], ['M', 'Places'], ['U', 'Sound'], ['Esc', 'Pause']];
  function panel(src) {
    const d = $('#panel'), s = on.state(), riding = !B.classList.contains('title'), touch = B.classList.contains('touch'); if (d.open) return; if (riding) on.pause();
    sheet(d, `${head('panel-h', riding ? 'Paused' : 'Settings', riding && s.job ? `${s.job[2]}, ${clock(s.left)} left` : '')}
      ${riding ? `<div class="acts"><button class="cta" data-close>${icon('play')}Keep riding</button>${s.job ? `<button class="quiet" id="p-again">${icon('redo')}Start over</button>` : ''}<button class="quiet" id="p-home">${icon('home')}End ride</button></div>` : ''}
      <h3>Light and weather</h3>${segHTML('p-time', 'Light and weather', [['0', 'Day'], ['1', 'Sunset'], ['3', 'After rain'], ['2', 'Night']])}
      ${riding ? `<h3>Camera</h3>${segHTML('p-view', 'Camera', [['0', 'Behind'], ['1', 'Rider’s eyes'], ['2', 'From above']])}` : ''}
      ${switchHTML('p-sound', 'Sound', settings.sound)}${touch && navigator.vibrate ? switchHTML('p-buzz', 'Vibration', settings.buzz) : ''}
      <h3>Graphics</h3>${segHTML('p-q', 'Graphics', [['low', 'Light'], ['mid', 'Balanced'], ['high', 'Detailed']])}<button class="quiet wide" id="p-load" hidden>${icon('redo')}Reload to apply${riding ? ', this ends the ride' : ''}</button>
      <h3>Controls</h3>${touch ? '<dl class="keys"><dt>Hold the screen</dt><dd>Pedal</dd><dt>Slide sideways</dt><dd>Steer</dd><dt>Slide down</dt><dd>Brake</dd></dl>' : `<dl class="keys">${KEYS.map(([k, n]) => `<dt>${k.split(' ').map(x => `<kbd>${x}</kbd>`).join('')}</dt><dd>${n}</dd>`).join('')}</dl>`}`, () => { if (riding) on.resume(); });
    seg($('#p-time'), String(s.tod), v => on.time(+v)); if (riding) seg($('#p-view'), String(s.view), v => on.view(+v)); let q = s.q; seg($('#p-q'), s.q, v => { q = v; $('#p-load').hidden = v === s.q; }); $('#p-load').onclick = () => { settings.q = q; save(); const u = new URL(location.href); u.searchParams.delete('q'); u.href === location.href ? location.reload() : location.replace(u); };
    for (const [id, k] of [['p-sound', 'sound'], ['p-buzz', 'buzz']]) { const b = $('#' + id); if (b) b.onclick = () => { settings[k] = !settings[k]; b.setAttribute('aria-checked', settings[k]); save(); on.sound(); buzz(15); }; }
    if (riding) { $('#p-home').onclick = async () => { await close(d); on.home(); }; if (s.job) $('#p-again').onclick = async () => { await close(d); on.start(s.job); }; } open(d, src); if (riding) $('.cta', d).focus();
  }
  $('#bpause').onclick = e => panel(e.currentTarget); $('#bplaces').onclick = $('#bmap').onclick = e => places(e.currentTarget);

  // ------------------------------------------------------------ ride display
  const wave = $('#wave'), speed = $('#speed'), turn = $('#turn'); let lowT = 0, tShown = '';
  function hud(h) {
    text($('b', speed), String(Math.round(h.kmh))); $('.val', speed).style.strokeDashoffset = 100 - Math.min(1, h.kmh / 55) * 100; speed.classList.toggle('boost', h.boost);
    const s = $('#street b'); if (s.textContent !== h.street[0]) { s.textContent = h.street[0]; text($('#street span'), h.street[1]); if (h.street[0]) animate(s, { rotate: ['x 80deg', 'x 0deg'] }, 'fast'); }
    if (!h.goal) return; text($('#goal'), h.goal); text($('#dist'), h.stops > 1 ? `${dist(h.left)}, stop ${h.stop + 1} of ${h.stops}` : dist(h.left)); text($('#time'), clock(h.t)); const low = h.t < 15; $('#clock').classList.toggle('low', low); if (low && Math.ceil(h.t) !== lowT) { lowT = Math.ceil(h.t); animate($('#time'), { scale: [1.25, 1] }, 'fast'); }
    const W = wave.clientWidth || 150; wavy(wave, W, 14, h.f, -h.f * 60); hearts(h.hearts, h.max);
    const key = h.turn ? h.turn.k + h.turn.name : ''; if (key !== tShown) { tShown = key; turn.classList.toggle('on', !!h.turn); if (h.turn) { $('i', turn).innerHTML = icon(h.turn.k); $('span', turn).textContent = h.turn.name; animate(turn, { translate: ['0 -14px', '0 0'], opacity: [0, 1] }, 'fast'); } } if (h.turn) text($('b', turn), h.turn.k === 'back' ? 'Turn around' : h.turn.d < 15 ? 'Now' : dist(h.turn.d));
  }
  let hv = ''; function hearts(n, max) { if (hv === n + '/' + max) return; const lost = hv.endsWith('/' + max) && n < +hv.split('/')[0]; hv = n + '/' + max; const el = $('#hearts'); el.setAttribute('aria-label', `${n} of ${max} hearts`); el.innerHTML = Array.from({ length: max }, (_, i) => `<span class="${i < n ? 'on' : ''}">${icon('heart')}</span>`).join(''); if (lost) { animate(el.children[n], { scale: [2.2, 1], rotate: ['-30deg', '0deg'] }, 'fast'); animate($('#pill'), { translate: ['-12px 0', '9px 0', '-5px 0', '0 0'] }, 'std', { easing: 'ease-out' }); } }
  function gain(s) { const g = $('#gains'), b = document.createElement('b'); b.textContent = s; g.append(b); b.animate({ translate: ['0 0', '0 34px'], opacity: [0, 1, 1, 0], scale: [.6, 1.15, 1, 1] }, { duration: 1100, easing: 'cubic-bezier(.2,.8,.2,1)' }).finished.finally(() => b.remove()); }
  let tt = 0; function toast(s, k, ms = 2300) { snack.innerHTML = `${k ? icon(k) : ''}<span></span>`; snack.lastChild.textContent = s; if (!snack.classList.contains('on')) animate(snack, { translate: ['0 30px', '0 0'], scale: [.85, 1] }, 'fast'); snack.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => snack.classList.remove('on'), ms); }
  let cn = null; function count(n) {   // 3, 2, 1 in changing shapes
    if (n === cn) return; const el = $('#count'), was = cn; cn = n; if (!n) { if (was) { el.innerHTML = ''; } return; } const sh = { 3: 'cookie6', 2: 'clover', 1: 'flower' }[n]; if (!$('svg', el)) el.innerHTML = `<svg viewBox="-50 -50 100 100"><path class="blob" data-shape="circle" d="${shapePath('circle', 'circle', 0, 48)}"/></svg><b></b>`; $('b', el).textContent = n; morph($('.blob', el), sh, Math.PI / 4); animate($('b', el), { scale: [.3, 1], opacity: [0, 1] }, 'fast'); buzz(12);
  }
  function mission(j) { hv = tShown = ''; turn.classList.remove('on'); $('#item').innerHTML = sticker(j[0]); }

  // ------------------------------------------------------------ first ride: one hint at a time, ticked off when done
  const stepsFor = t => t ? [['go', 'Hold your thumb on the screen to pedal'], ['steer', 'Slide it left or right to steer'], ['sprint', `Hold ${icon('bolt')} to sprint`], ['bell', `Tap ${icon('bell')} so people wait`]] : [['go', '<kbd>W</kbd> or <kbd>↑</kbd> to pedal'], ['steer', '<kbd>A</kbd> <kbd>D</kbd> or <kbd>←</kbd> <kbd>→</kbd> to steer'], ['sprint', 'Hold <kbd>Shift</kbd> to sprint'], ['bell', '<kbd>B</kbd> rings the bell, so people wait'], ['hop', '<kbd>Space</kbd> hops']];
  let steps = null, step = 0, wait = 0; const co = $('#coach');
  function coachShow() { if (step >= steps.length) { steps = null; co.hidden = true; settings.coached = true; save(); return; } co.classList.remove('ok'); $('i', co).innerHTML = ''; $('p', co).innerHTML = steps[step][1]; co.hidden = false; animate(co, { translate: ['-50% 24px', '-50% 0'], opacity: [0, 1] }, 'fast'); }
  function coach() { if (settings.coached || steps) return; steps = stepsFor(B.classList.contains('touch')); step = 0; wait = 0; coachShow(); }
  function did(k) { if (!steps || wait || steps[step][0] !== k) return; wait = 1; co.classList.add('ok'); $('i', co).innerHTML = icon('check'); animate($('i', co), { scale: [0, 1] }, 'fast'); setTimeout(() => { wait = 0; if (!steps) return; step++; coachShow(); }, 900); }
  $('#coach button').onclick = () => { step = 99; if (steps) coachShow(); };

  // ------------------------------------------------------------ result
  function result(r) {
    const d = $('#end'), i = JOBS[city].indexOf(r.job), nxt = JOBS[city][i + 1]; const easier = !r.ok && r.level !== 'easy';
    sheet(d, `<div class="prize">${sticker(r.job[0])}</div><h2 id="end-h">${esc(r.title)}</h2><p>${esc(r.text)}</p>${r.ok ? `${starRow(r.stars)}<dl class="stats"><div><dt>${r.best ? 'Time, your best' : 'Time'}</dt><dd data-n="${r.time}" data-f="t"></dd></div><div><dt>Distance</dt><dd data-n="${r.L}" data-f="d"></dd></div><div><dt>Close passes</dt><dd data-n="${r.near}"></dd></div></dl>` : ''}
      <div class="acts">${r.ok && nxt ? `<button class="cta" id="e-next">${icon('next')}Next: ${esc(nxt[2])}</button>` : ''}<button class="${r.ok && nxt ? 'quiet' : 'cta'}" id="e-again">${icon('redo')}${r.ok ? 'Ride again' : 'Try again'}</button>${easier ? '<button class="quiet" id="e-easy">Try on Easy</button>' : ''}<button class="quiet" id="e-home">${icon('home')}All deliveries</button></div>`, () => on.home());
    const go = async f => { await close(d); f(); }; if ($('#e-next')) $('#e-next').onclick = () => go(() => on.start(nxt)); $('#e-again').onclick = () => go(() => on.start(r.job)); $('#e-home').onclick = () => go(on.home); if (easier) $('#e-easy').onclick = () => go(() => { settings.level = 'easy'; save(); $('#level').set('easy'); on.start(r.job); });
    open(d); (r.ok ? $('.cta', d) : $('#e-again')).focus(); const blob = $('.prize .blob', d); if (r.ok) { blob.dataset.shape = 'circle'; setTimeout(() => morph(blob, art(r.job[0])[1], Math.PI / 2), 150); }
    $$('.stars .got', d).forEach((s, i) => { animate(s, { scale: [0, 1], rotate: ['-120deg', '0deg'] }, 'fast', { delay: 350 + i * 220 }); setTimeout(() => { on.ding(i); buzz(20); }, 350 + i * 220); });
    for (const el of $$('[data-n]', d)) { const n = +el.dataset.n, f = { t: clock, d: dist }[el.dataset.f] || Math.round; run(900, k => { el.textContent = f(n * (1 - (1 - k) ** 3)); }); } if (r.ok && !calm.matches) confetti(d);
  }
  function confetti(d) {
    const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true'); d.append(box); const cs = getComputedStyle(B), col = ['--cta', '--pop', '--ink'].map(v => cs.getPropertyValue(v)), names = Object.keys(SHAPES), all = [];
    for (let i = 0; i < 34; i++) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), z = 10 + Math.random() * 16, a = -Math.PI * Math.random(), v = 90 + Math.random() * 190, n = names[i % names.length]; s.setAttribute('viewBox', '-50 -50 100 100'); s.style.cssText = `width:${z}px;height:${z}px`; s.innerHTML = `<path fill="${col[i % 3]}" d="${shapePath(n, n, 0, 48, 0, 0, 0, 40)}"/>`; box.append(s); const x = Math.cos(a) * v, y = Math.sin(a) * v * .8; all.push(s.animate([{ transform: 'translate(0,0) scale(.2)', easing: 'cubic-bezier(.1,.7,.3,1)' }, { transform: `translate(${x}px,${y}px) rotate(${x}deg)`, offset: .35, easing: 'cubic-bezier(.5,0,.8,.6)' }, { transform: `translate(${x * 1.25}px,${y + 420}px) rotate(${x * 3}deg)`, opacity: 0 }], { duration: 1500 + Math.random() * 700, fill: 'both' }).finished); }
    Promise.allSettled(all).then(() => box.remove());
  }

  // ------------------------------------------------------------ loading
  const LOOP = ['cookie6', 'clover', 'flower', 'petal', 'cookie9']; let beat = 0, bf = 0;
  function bar(f) { bf = f; wavy($('#loadbar'), 240, 16, f, -f * 14, 4); }
  async function loading(title, id = 'free') {   // the city is covered once this resolves
    B.classList.add('loading'); $('#loadt').textContent = title; $('#loadart').innerHTML = sticker(id); bar(.02); clearInterval(beat); let i = 0; const b = $('#loadart .blob'); beat = setInterval(() => morph(b, LOOP[i++ % LOOP.length], Math.PI / 5), 700); if (!B.classList.contains('title')) animate($('#load'), { opacity: [0, 1] }, 'std'); await iris.to(0);
  }
  function loaded() { clearInterval(beat); B.classList.remove('loading'); iris.to(1); }
  function fail(s) { clearInterval(beat); $('#loadt').textContent = s; $('#load').classList.add('failed'); }

  return { menu, select, places, panel, hud, toast, gain, count, mission, coach, did, result, bar, loading, loaded, fail, iris, setReady(v) { ready = v; if (v && sel) meta(); }, get sel() { return sel; }, get open() { return !!$('dialog[open]'); }, close: () => Promise.all($$('dialog[open]').map(close)), SPRING };
}
