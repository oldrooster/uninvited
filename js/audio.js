// Music (generated tracks) + sound effects. Any effect listed in assets/sfx/manifest.json plays from file; the rest are synthesised.
const N = { C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392, A: 440, B: 493.88 };
export class Audio2 {
  constructor() { this.vol = { music: .55, sfx: .8 }; this.files = {}; this.track = null; this.amb = {}; }
  async start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.out = C.createGain(); this.out.gain.value = this.vol.sfx; this.out.connect(C.destination);
    // convolution "old house" reverb
    const L = C.sampleRate * 2.6, ir = C.createBuffer(2, L, C.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < L; i++) { const t = i / L; lp += ((Math.random() * 2 - 1) - lp) * (.6 - .5 * t); d[i] = lp * (1 - t) ** 3; } }
    const rv = C.createConvolver(); rv.buffer = ir; this.wet = C.createGain(); this.wet.gain.value = .5; this.wet.connect(rv).connect(this.out);
    this.dry = C.createGain(); this.dry.connect(this.out); this.dry.connect(this.wet);
    const nb = this.nb = C.createBuffer(1, C.sampleRate * 3, C.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    try { const m = await (await fetch('assets/sfx/manifest.json')).json(); await Promise.all(m.map(async n => { try { this.files[n] = await C.decodeAudioData(await (await fetch(`assets/sfx/${n}.mp3`)).arrayBuffer()); } catch { } })); } catch { }
    this.ready = true; if (this._want) this.ambient(this._want);
  }
  setVol(k, v) { this.vol[k] = v; if (k === 'sfx' && this.out) this.out.gain.value = v; if (k === 'music' && this.track) this.track.volume = v; }
  music(name, fade = 2500) {
    if (this.name === name) return; this.name = name; const old = this.track; this.track = null;
    const ramp = (a, to, ms, done) => { const from = a.volume, t0 = performance.now(); const id = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); a.volume = Math.max(0, Math.min(1, from + (to() - from) * k)); if (k === 1) { clearInterval(id); done?.(); } }, 60); };
    if (old) ramp(old, () => 0, fade, () => { old.pause(); old.src = ''; });
    if (!name) return;
    const a = new Audio(`assets/music/${name}.mp3`); a.loop = true; a.volume = 0; this.track = a; a.play().catch(() => { });
    ramp(a, () => this.track === a ? this.vol.music : 0, fade);
  }
  noise(t, dur, type, f, q, g, f2, at = .005) { const C = this.ctx, s = C.createBufferSource(); s.buffer = this.nb; s.loop = true; const b = C.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); const a = C.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + at); a.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(b).connect(a).connect(this.dry); s.start(t, Math.random() * 2); s.stop(t + dur + .05); }
  tone(t, dur, f, g, type = 'sine', f2, at = .004) { const C = this.ctx, o = C.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); const a = C.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + at); a.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(a).connect(this.dry); o.start(t); o.stop(t + dur + .05); }
  bell(t, f, g, d) { [[1, 1], [2.01, .5], [2.74, .45], [4.1, .25], [5.43, .18]].forEach(([m, a]) => this.tone(t, d / Math.sqrt(m), f * m, g * a)); }
  note(l) { if (!this.ctx) return; const t = this.ctx.currentTime, f = N[l]; [1, 2.002, 3.01, 4.03, 5.06].forEach((m, i) => { this.tone(t, 2.4 / (1 + i * .5), f * m * .997, .22 / (i + 1) ** 1.4, 'sine'); this.tone(t, 2 / (1 + i * .5), f * m * 1.004, .12 / (i + 1) ** 1.5, 'sine'); }); this.noise(t, .05, 'lowpass', 900, 1, .15); }
  sfx(n, v = 1) {
    if (!this.ctx) return; const t = this.ctx.currentTime + .01, r = Math.random;
    if (this.files[n]) { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); g.gain.value = v; s.buffer = this.files[n]; if (n === 'step') s.playbackRate.value = .9 + r() * .2; s.connect(g).connect(this.dry); s.start(); return; }
    const S = {
      step: () => { this.noise(t, .09, 'lowpass', 340 + r() * 120, 1, .3 * v); this.tone(t, .08, 90 + r() * 15, .16 * v, 'sine', 50); if (r() < .12) this.creak(t + .03, .35, .035); },
      door: () => { this.noise(t, .05, 'bandpass', 1800, 3, .3); this.creak(t + .1, 1.3, .1); this.noise(t + 1.35, .22, 'lowpass', 260, 1, .7); },
      slam: () => { this.noise(t, .5, 'lowpass', 300, 1, 1.4, 60); this.tone(t, .5, 70, .9, 'sine', 34); this.noise(t + .02, .15, 'bandpass', 1200, 2, .3); },
      locked: () => [0, .11, .2].forEach(o => { this.noise(t + o, .05, 'bandpass', 1500 + r() * 700, 5, .5); this.tone(t + o, .06, 180, .12, 'square', 120); }),
      unlock: () => { [0, .12].forEach(o => this.noise(t + o, .04, 'bandpass', 2600, 7, .6)); this.noise(t + .3, .1, 'bandpass', 700, 3, .9); this.tone(t + .3, .14, 130, .35, 'triangle', 80); },
      paper: () => [0, .06, .15].forEach(o => this.noise(t + o, .13, 'highpass', 2600 + r() * 1500, .6, .12)),
      pickup: () => { this.noise(t, .08, 'bandpass', 1400, 2, .25); this.bell(t + .03, 880, .025, .7); },
      click: () => this.noise(t, .025, 'bandpass', 2300, 5, .4),
      stone: () => { this.noise(t, .75, 'lowpass', 420, 2, .55, 150, .1); this.noise(t + .68, .16, 'lowpass', 200, 1, .9); },
      sweep: () => [0, .5, 1].forEach(o => this.noise(t + o, .42, 'bandpass', 3000, .7, .25, 1300, .15)),
      snip: () => [0, .3].forEach(o => { this.noise(t + o, .12, 'highpass', 4200, 2, .25); this.noise(t + o + .12, .03, 'bandpass', 5200, 6, .5); }),
      bell: () => this.bell(t, 1180, .16, 1.8),
      handbell: () => [0, .16, .31, .48, .62].forEach((o, i) => this.bell(t + o, 1500 + (i % 2) * 14, .09, .8)),
      chime: () => [0, 1.5, 3].forEach(o => this.bell(t + o, 196, .3, 3.6)),
      thunder: () => { this.noise(t, 3.6, 'lowpass', 420, .7, 1.3, 50, .06); this.noise(t + .5, 3.4, 'lowpass', 150, .7, 1.1, 40, .4); },
      sting: () => { [55, 58.3, 82.4, 233, 247, 262, 277.2, 739, 784].forEach(f => this.tone(t, 3.2, f, .085, 'sawtooth', f * .985, .02)); this.noise(t, 1.8, 'bandpass', 900, 1, .3, 200); this.tone(t, 2, 46, .9, 'sine', 30); },
      dread: () => [41, 43.6, 61.7, 87.3].forEach(f => this.tone(t, 5.5, f, .14, 'sawtooth', f * .94, 2.2)),
      drain: () => { this.noise(t, 4, 'bandpass', 650, 1.5, .7, 170, .5); for (let i = 0; i < 22; i++) this.tone(t + .4 + r() * 3.3, .13, 150 + r() * 200, .13, 'sine', 420 + r() * 250); },
      tap: () => { this.noise(t, .4, 'bandpass', 1900, 14, .5, 2700, .1); this.noise(t + .3, 1, 'highpass', 1700, .5, .14, null, .2); },
      wood: () => { this.creak(t, .7, .16); this.noise(t + .6, .3, 'bandpass', 700, 1, 1.2); this.noise(t + .75, .16, 'lowpass', 300, 1, 1); },
      whisper: () => { for (let i = 0; i < 13; i++) this.noise(t + i * .14 + r() * .06, .15, 'bandpass', 1500 + r() * 2600, 3.5, .12, null, .05); },
      win: () => [392, 466.2, 587.3].forEach((f, i) => this.bell(t + i * .2, f, .06, 2)),
      wrong: () => { this.tone(t, .4, 110, .3, 'triangle', 80); this.noise(t, .14, 'lowpass', 300, 1, .5); },
      ladder: () => { this.creak(t, 1, .12); [.9, 1.1, 1.32].forEach(o => this.noise(t + o, .1, 'bandpass', 480, 2, 1)); }
    }; S[n]?.();
  }
  creak(t, d, g) { const C = this.ctx, o = C.createOscillator(), b = C.createBiquadFilter(), a = C.createGain(); o.type = 'sawtooth'; b.type = 'bandpass'; b.frequency.value = 760; b.Q.value = 5; const f = 26 + Math.random() * 12; o.frequency.setValueAtTime(f, t); for (let i = 1; i < 9; i++) o.frequency.linearRampToValueAtTime(f * (1 + Math.random() * 1.8), t + d * i / 8); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g * 4, t + d * .3); a.gain.linearRampToValueAtTime(0, t + d); o.connect(b).connect(a).connect(this.dry); o.start(t); o.stop(t + d); }
  ambient(list) {
    this._want = list; if (!this.ready) return; const C = this.ctx;
    for (const k in this.amb) if (!list.includes(k)) { const a = this.amb[k]; a.g.gain.setTargetAtTime(0, C.currentTime, .6); clearInterval(a.id); setTimeout(() => a.s?.stop(), 3500); delete this.amb[k]; }
    for (const k of list) {
      if (this.amb[k]) continue; const g = C.createGain(); g.gain.value = 0; g.connect(this.out); const a = this.amb[k] = { g };
      const loop = (type, f, q, v) => { const s = a.s = C.createBufferSource(); s.buffer = this.files[k] || this.nb; s.loop = true; if (this.files[k]) { s.loopStart = .06; s.loopEnd = s.buffer.duration - .06; s.connect(g); } else { const b = a.b = C.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(g); } s.start(0, .06); g.gain.setTargetAtTime(this.files[k] ? .8 : v, C.currentTime, 1.2); };
      if (k === 'rain') loop('bandpass', 2600, .4, .11); if (k === 'rainin') loop('lowpass', 650, .4, .07);
      if (k === 'wind') { loop('bandpass', 380, 3, .1); if (a.b) { const l = C.createOscillator(), lg = C.createGain(); l.frequency.value = .09; lg.gain.value = 170; l.connect(lg).connect(a.b.frequency); l.start(); } }
      const every = (ms, f) => { a.id = setInterval(() => { if (!document.hidden) f(C.currentTime + .02); }, ms); };
      if (k === 'fire' && this.files.fire) loop(); else if (k === 'fire') every(170, t => { if (Math.random() < .55) this.noise(t + Math.random() * .1, .025, 'highpass', 1500 + Math.random() * 3000, 1, .03 + Math.random() * .07); });
      if (k === 'clock') { let i = 0; every(1000, t => this.noise(t, .03, 'bandpass', i++ % 2 ? 1500 : 1900, 9, .22)); }
      if (k === 'drip') every(2300, t => { if (Math.random() < .7) this.tone(t + Math.random(), .12, 900 + Math.random() * 500, .07, 'sine', 1900); });
    }
  }
}
