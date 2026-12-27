// Everything you hear is synthesised, so there are no audio files to load.
export class Sound {
  constructor() { this.on = true; }
  start(IN) {
    if (!this.c) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A(); this.out = c.createGain(); this.out.gain.value = .5; this.out.connect(c.destination); const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * .97 + (Math.random() * 2 - 1) * .03; d[i] = b * 6; } this.noise = n; const loop = (f, type, g) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const q = c.createBiquadFilter(); q.type = type; q.frequency.value = f; const v = c.createGain(); v.gain.value = g; s.connect(q).connect(v).connect(this.out); s.start(); return [q, v]; }; this.wind = loop(600, 'bandpass', 0); this.hum = loop(140, 'lowpass', .12); this.tyre = loop(2400, 'bandpass', 0); this.tick = 0; }
    this.IN = IN; this.c.resume();
  }
  tone(f, t, g = .2, type = 'sine', at = 0, f2) { if (!this.c || !this.on) return; const c = this.c, o = c.createOscillator(), v = c.createGain(), s = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, s); if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + t); v.gain.setValueAtTime(0, s); v.gain.linearRampToValueAtTime(g, s + .008); v.gain.exponentialRampToValueAtTime(.0001, s + t); o.connect(v).connect(this.out); o.start(s); o.stop(s + t + .02); }
  bell() { for (const d of [0, .16]) for (const [f, g] of [[2350, .16], [3870, .1], [5210, .05]]) this.tone(f, .7, g, 'sine', d); }
  honk(k, far) { const g = .16 * Math.max(0, 1 - far / 45); if (g < .01) return; if (k === 'auto') { this.tone(520, .13, g, 'square'); this.tone(520, .16, g, 'square', .18); } else if (k.startsWith('bus')) { this.tone(196, .6, g, 'sawtooth'); this.tone(247, .6, g, 'sawtooth'); } else if (k === 'cyclist') this.tone(2300, .5, g); else { this.tone(405, .3, g, 'square'); this.tone(505, .3, g * .7, 'square'); } }
  hit() { this.tone(110, .3, .5, 'triangle', 0, 45); this.tone(900, .08, .12, 'square'); }
  good() { [659, 784, 988, 1319].forEach((f, i) => this.tone(f, .35, .16, 'triangle', i * .09)); }
  pick() { this.tone(880, .12, .14, 'triangle'); this.tone(1320, .2, .14, 'triangle', .07); }
  bad() { [392, 330, 262].forEach((f, i) => this.tone(f, .4, .16, 'triangle', i * .16)); }
  quiet() { if (this.c) for (const [, g] of [this.wind, this.tyre, this.hum]) g.gain.setTargetAtTime(0, this.c.currentTime, .15); }
  ride(v, go, dt) { if (!this.c) return; const t = this.c.currentTime, on = this.on ? 1 : 0; this.wind[1].gain.setTargetAtTime(on * v * v * .0035, t, .2); this.wind[0].frequency.setTargetAtTime(350 + v * 70, t, .2); this.tyre[1].gain.setTargetAtTime(on * v * .006, t, .2); this.hum[1].gain.setTargetAtTime(on * (this.IN ? .22 : .11), t, .5); if (!go && v > 1) { this.tick += v * dt * 2.2; if (this.tick > 1) { this.tick = 0; this.tone(3100, .018, .03, 'square'); } } if (on && Math.random() < dt * (this.IN ? .12 : .16)) this.IN ? this.tone(560 + Math.random() * 60, .14, .018, 'square') : [0, .12, .22].forEach(d => this.tone(3200 + Math.random() * 900, .09, .018, 'sine', d, 2600)); }
}
