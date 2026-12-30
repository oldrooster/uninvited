import { Engine } from './engine.js';
import { Audio2 } from './audio.js';
import { overlay } from './puzzles.js';
import { ROOMS, ITEMS, DOCS, PHOTOS, HINTS, ENDINGS } from './world.js';

const $ = id => document.getElementById(id), KEY = 'uninvited.save', CP = 'uninvited.attic', SET = 'uninvited.settings', END = 'uninvited.endings';
const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }, del: k => { try { localStorage.removeItem(k); } catch { } } };
const meta = await (await fetch('assets/rooms/meta.json')).json();
// artwork fractions -> cropped room fractions
for (const id in ROOMS) {
  const R = ROOMS[id], c = meta.crops[id]; R.id = id;
  const f = (x, y) => [(x - c[2]) / (c[3] - c[2]), (y - c[0]) / (c[1] - c[0])], box = r => { const a = f(r[0], r[1]), b = f(r[2], r[3]); return [Math.max(0, a[0]), Math.max(0, a[1]), Math.min(1, b[0]), Math.min(1, b[1])]; };
  R.hot.forEach(h => { h.b = [box(h.r)]; if (h.alt) h.b.push(box(h.alt)); }); R.lights = (R.lights || []).map(l => { const p = f(l[0], l[1]); return [p[0], p[1], l[2], l[3]]; });
}
const LOTS = Object.values(ROOMS).flatMap(r => r.hot.filter(h => h.lot).map(h => r.id + '.' + h.id));
const lotText = id => { const [r, h] = id.split('.'); return ROOMS[r].hot.find(x => x.id === h).lot; };
const val = (v, s) => typeof v === 'function' ? v(s) : v;

const engine = new Engine($('c')), audio = new Audio2(), settings = Object.assign({ music: .55, sfx: .8 }, store.get(SET)); Object.assign(audio.vol, settings);
engine.onstep = () => audio.sfx('step', .55);
const fresh = () => ({ room: 'porch', x: .2, inv: ['letter'], docs: [], photos: [], lots: [], hints: {}, triedDoor: 0 });
const g = {
  s: fresh(), e: engine, audio, busy: 0, sel: null, playing: false,
  wait: ms => new Promise(r => setTimeout(r, ms / engine.speed)),
  save() { if (this.playing) { const { _dark, _figure, ...s } = this.s; s.x = engine.player.x; store.set(KEY, s); } },
  checkpoint() { this.save(); store.set(CP, store.get(KEY)); },
  note(t) { const n = $('toast'); n.textContent = t; n.style.opacity = 1; clearTimeout(this._n); this._n = setTimeout(() => n.style.opacity = 0, 2800); },
  give(i) { if (!this.s.inv.includes(i)) this.s.inv.push(i); audio.sfx('pickup'); this.note('Taken: ' + ITEMS[i][0]); this.inv(); this.save(); },
  take(i) { this.s.inv = this.s.inv.filter(x => x !== i); if (this.sel === i) this.sel = null; this.inv(); this.save(); },
  inv() { const b = $('inv'); b.innerHTML = ''; for (const i of this.s.inv) { const e = document.createElement('button'); e.dataset.i = i; e.title = ITEMS[i][0]; e.setAttribute('aria-label', ITEMS[i][0]); e.className = this.sel === i ? 'sel' : ''; const m = new Image(); m.src = `assets/items/${i}.webp`; m.alt = ''; e.append(m); e.onclick = () => { if (this.busy) return; if (this.sel === i) { this.sel = null; this.inv(); this.run(() => i === 'letter' ? this.doc('letter') : this.say(ITEMS[i][1])); } else { this.sel = i; audio.sfx('click', .5); this.inv(); this.note(`${ITEMS[i][0]}: click something to use it, or click again to look`); } }; b.append(e); } },
  layers() { return val(ROOMS[this.s.room].layers, this.s); },
  async refresh(d) { await engine.setLayers(this.layers(), meta.patches, d); this.save(); },
  async go(id, x) {
    const from = ROOMS[this.s.room]; if (from.id !== 'porch' || id !== 'hall') audio.sfx('door', .55); from.leave?.(this); engine.fadeTo = 0; $('edges').innerHTML = '';
    await Promise.all([this.wait(480), engine.loadImage(id), engine.loadImage(id + '_d')]); this.s.room = id; await this.enter(x);
    if (from.id === 'porch') { audio.sfx('slam'); engine.shake = 1; await this.wait(700); await this.say('The door shuts behind me with some decision.', 'Marrowby House. Twenty-five years of dust, and candles burning. Well. To the last spoon, the letter said.', 'I\u2019ll list what I look at in the ledger as I go. It steadies one.'); }
    await ROOMS[id].enter?.(this); this.save();
  },
  async enter(x) {
    const R = ROOMS[this.s.room], P = engine.player; P.x = x ?? R.start; P.face = P.x > .5 ? -1 : 1; await engine.setRoom(R, this.layers(), meta.patches);
    audio.music(R.music); audio.ambient(val(R.amb, this.s)); engine.fadeTo = 1; const pl = $('place'); pl.textContent = R.name; pl.style.opacity = 1; clearTimeout(this._p); this._p = setTimeout(() => pl.style.opacity = 0, 2400);
    const ed = $('edges'); ed.innerHTML = ''; for (const e of R.edge || []) { const b = document.createElement('button'); b.className = e.side; b.textContent = e.n; b.dataset.id = e.id; b.onclick = () => this.interact(e); b.ondblclick = () => engine.skip?.(); ed.append(b); }
    this.save(); setTimeout(() => { for (const h of Object.keys(ROOMS)) if (h !== this.s.room) engine.loadImage(h).catch(() => { }); }, 2500);
  },
  walk: x => engine.walkTo(x),
  say(...lines) { return lines.reduce((p, l) => p.then(() => this.line(l)), Promise.resolve()); },
  line(l, opts) {
    const o = typeof l === 'string' ? { t: l } : l, T = $('talk'); T.hidden = false; T.className = o.who ? 'v' : ''; $('who').textContent = o.who || ''; $('choices').innerHTML = ''; $('more').hidden = !!opts;
    const p = $('line'); clearInterval(this._ty); let i = 0; const full = o.t; p.textContent = '';
    const span = document.createElement('span'), rest = document.createElement('span'); rest.style.opacity = 0; p.append(span, rest); const put = () => { span.textContent = full.slice(0, i); rest.textContent = full.slice(i); }; put();
    this._ty = setInterval(() => { i += 2 * engine.speed; if (i >= full.length) { i = full.length; clearInterval(this._ty); } put(); }, 28);
    return new Promise(res => {
      const fin = v => { T.hidden = true; T.onclick = null; this.adv = null; clearInterval(this._ty); res(v); };
      if (opts) { opts.forEach((c, n) => { const b = document.createElement('button'); b.textContent = c; b.onclick = e => { e.stopPropagation(); audio.sfx('click', .4); fin(c); }; $('choices').append(b); }); T.onclick = this.adv = () => { i = full.length; put(); }; }
      else T.onclick = this.adv = () => { if (i < full.length) { i = full.length; put(); clearInterval(this._ty); } else fin(); };
    });
  },
  choose(prompt, opts) { return this.line(prompt, opts); },
  async doc(id) { if (!this.s.docs.includes(id)) { this.s.docs.push(id); this.note(`${DOCS[id][0]}: kept in the ledger`); this.save(); } audio.sfx('paper'); await overlay(w => { w.className = 'paper'; w.innerHTML = DOCS[id][1]; }); },
  photo: y => overlay(w => { w.className = 'photo'; w.innerHTML = `<img src="assets/cu/ph${y}.webp" alt=""><p>${PHOTOS[y][1]}</p>`; }),
  picture: (n, t) => overlay(w => { w.className = 'photo'; w.innerHTML = `<img src="assets/cu/${n}.webp" alt=""><p>${t}</p>`; }),
  cine(img, lines, last) {
    const C = $('cine'), I = C.querySelector('img'), P = C.querySelector('p'); I.src = img; I.style.animation = 'none'; void I.offsetWidth; I.style.animation = ''; C.hidden = false; requestAnimationFrame(() => C.classList.add('on')); let i = 0; P.textContent = lines[0]; let t0 = performance.now();
    return new Promise(res => { C.onclick = this.adv = () => { if (performance.now() - t0 < 350 / engine.speed) return; t0 = performance.now(); if (++i < lines.length) P.textContent = lines[i]; else { C.onclick = this.adv = null; C.classList.remove('on'); C.hidden = true; res(); } }; });
  },
  async end(id) {
    const E = ENDINGS[id]; if (id !== 'stay') audio.sfx('door'); audio.music(E.music, 1500); engine.fadeTo = 0; await this.wait(900); await this.cine(`assets/cu/${E.img}.webp`, E.lines);
    const seen = [...new Set([...(store.get(END) || []), id])]; store.set(END, seen); this.playing = false; const left = 3 - seen.length;
    await overlay((w, close) => { w.className = 'panel'; w.style.textAlign = 'center'; w.innerHTML = `<p style="color:var(--dim)">Ending ${seen.length} of 3</p><h2 style="font-size:54px">${E.t}</h2><p>Lots catalogued: ${this.s.lots.length} of ${LOTS.length}</p><p style="margin:16px 0 24px;color:#cbbd9f">${left ? `The night can go ${left === 1 ? 'one other way' : 'two other ways'}.` : 'You have seen every way the night can go. Thank you for coming.'}</p><div class="ctl"><button class="btn" id="eA">Go back to the attic</button><button class="btn" id="eT">Title</button></div>`; w.querySelector('#eA').onclick = () => close('a'); w.querySelector('#eT').onclick = () => close('t'); }, { closable: false }).then(async v => {
      if (v === 'a') { this.s = store.get(CP); this.playing = true; this.inv(); await this.enter(this.s.x); } else { store.set(KEY, store.get(CP)); showTitle(); }
    });
  },
  async run(f) { if (this.busy) return; this.busy++; $('c').classList.add('busy'); hover(null); try { await f(); } catch (e) { console.error(e); this.note('Something went wrong. Your progress is saved.'); } finally { this.busy--; $('c').classList.remove('busy'); this.save(); } },
  async interact(h, quick) {
    if (this.busy) return; const R = ROOMS[this.s.room], P = engine.player, item = this.sel; let x = h.x;
    if (x == null && h.b) { const b = h.b[0], c = (b[0] + b[2]) / 2, side = P.x < c ? -1 : 1, ex = val(h.exit, this.s); x = ex ? c : c + side * Math.min(.075, .04 + (b[2] - b[0]) / 4); }
    if (x == null) x = P.x; x = Math.max(.05, Math.min(.95, x)); const tok = this._tok = {}; audio.sfx('click', .2);
    if (Math.abs(P.x - x) > .015) { if (quick) P.x = x; else if (!await engine.walkTo(x) || this._tok !== tok) return; } if (this.busy) return;
    if (h.b) { const c = (h.b[0][0] + h.b[0][2]) / 2; if (Math.abs(c - P.x) > .01) P.face = Math.sign(c - P.x); }
    await this.run(async () => {
      if (item) { this.sel = null; this.inv(); const u = h.use?.[item]; if (u && this.s.inv.includes(item)) return u(this); return this.say(item === 'letter' ? 'The letter won\u2019t help with that.' : NO[Math.floor(Math.random() * NO.length)]); }
      const id = R.id + '.' + h.id; if (h.lot && !this.s.lots.includes(id)) { this.s.lots.push(id); this.note(`Lot ${this.s.lots.length}. ${h.lot}`); }
      await h.act(this);
    });
  }
};
const NO = ['That wouldn\u2019t accomplish anything.', 'I can\u2019t see those two getting along.', 'No. One must respect the lots.', 'Not that, and not there.'];

// ---- input
const cv = $('c'), label = $('label'); let hov = null, last = 0, lastH = null, pos = null;
const visible = () => ROOMS[g.s.room].hot.filter(h => !h.hide?.(g.s));
const hit = (x, y) => { const p = engine.toRoom(x, y); let best = null, ba = 9; for (const h of visible()) for (const b of h.b) if (p.x >= b[0] && p.x <= b[2] && p.y >= b[1] && p.y <= b[3]) { const a = (b[2] - b[0]) * (b[3] - b[1]); if (a < ba) { ba = a; best = h; } } return best; };
function hover(h) { hov = h; cv.classList.toggle('hot', !!h); label.style.opacity = h ? 1 : 0; if (h) { const n = val(h.n, g.s); label.textContent = g.sel ? `Use ${ITEMS[g.sel][0].toLowerCase()} on: ${n}` : n; } }
const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
cv.addEventListener('pointermove', e => { const p = pos = local(e); engine.mouse = { x: p.x / engine.w * 2 - 1, y: p.y / engine.hh * 2 - 1 }; label.style.left = Math.max(110, Math.min(engine.w - 110, p.x)) + 'px'; label.style.top = Math.max(60, p.y) + 'px'; hover(g.busy || !g.playing ? null : hit(p.x, p.y)); });
cv.addEventListener('pointerleave', () => hover(null));
cv.addEventListener('click', e => {
  if (g.busy || !g.playing) return; const p = local(e), h = hit(p.x, p.y), now = performance.now(), dbl = now - last < 380 && h === lastH; last = now; lastH = h;
  if (h) g.interact(h, dbl && val(h.exit, g.s)); else { g._tok = null; if (g.sel) { g.sel = null; g.inv(); } engine.walkTo(Math.max(.05, Math.min(.95, engine.toRoom(p.x, p.y).x))); }
});
const marks = on => { const m = $('marks'); m.innerHTML = ''; if (!on || !g.playing) return; for (const h of visible()) for (const b of h.b.slice(0, 1)) { const i = document.createElement('i'), p = engine.toScreen((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); i.style.left = p.x + 'px'; i.style.top = p.y + 'px'; m.append(i); } };
addEventListener('keydown', e => {
  if (e.target.matches?.('input')) return; const ov = $('over');
  if (e.key === 'Escape') { if (!ov.hidden) ov.close?.(); else if (g.playing && !g.busy) menu(); }
  else if ((e.key === ' ' || e.key === 'Enter') && g.adv && ov.hidden) { if (e.target.closest?.('#choices')) return; e.preventDefault(); g.adv(); }
  else if (e.key === ' ' && !e.repeat && !g.busy && ov.hidden && e.target.tagName !== 'BUTTON') { e.preventDefault(); marks(true); }
  else if (e.key.toLowerCase() === 'l' && g.playing && !g.busy) ledger();
});
addEventListener('keyup', e => { if (e.key === ' ') marks(false); });
$('bShow').onclick = () => { if (g.busy) return; marks(true); setTimeout(() => marks(false), 1800); };
$('bBook').onclick = () => ledger(); $('bMenu').onclick = () => menu(); $('bHint').onclick = () => hint();

// ---- panels
const ledger = () => g.run(async () => {
  for (; ;) {
    const pick = await overlay((w, close) => {
      w.className = 'panel'; w.innerHTML = `<h2>Ledger</h2><p style="color:var(--dim)">${g.s.lots.length} of ${LOTS.length} lots catalogued</p><h3>Papers</h3><div class="docs" id="ld"></div><h3>Photographs</h3><div class="docs" id="lp"></div><h3>Lots</h3><ol class="lots">${g.s.lots.map((l, i) => `<li>${i + 1}. ${lotText(l)}</li>`).join('') || '<li>Nothing yet.</li>'}</ol>`;
      const add = (p, t, v) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => close(v); w.querySelector(p).append(b); };
      g.s.docs.forEach(d => add('#ld', DOCS[d][0], () => g.doc(d))); [...g.s.photos].sort().forEach(y => add('#lp', PHOTOS[y][0], () => g.photo(y)));
      if (!g.s.docs.length) w.querySelector('#ld').textContent = 'None yet.'; if (!g.s.photos.length) w.querySelector('#lp').textContent = 'None yet.';
    }); if (!pick) return; await pick();
  }
});
const hint = () => g.run(() => overlay(w => {
  const i = HINTS.findIndex(h => !h[0](g.s)), txt = val(HINTS[i][1], g.s), k = i + '.' + (Array.isArray(HINTS[i][1]) ? '' : g.s.photos.length); w.className = 'panel'; w.style.maxWidth = '640px';
  const draw = () => { const n = Math.max(1, g.s.hints[k] || 1); g.s.hints[k] = n; w.innerHTML = `<h2>Hint</h2>${txt.slice(0, n).map(t => `<p style="margin:14px 0;font-size:22px">${t}</p>`).join('')}`; if (n < 3) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = n === 1 ? 'Tell me more' : 'Just give me the answer'; b.onclick = () => { g.s.hints[k] = n + 1; draw(); }; w.append(b); } }; draw();
}));
const menu = () => g.run(async () => {
  const v = await overlay((w, close) => {
    w.className = 'panel'; w.style.maxWidth = '640px'; w.innerHTML = `<h2>Menu</h2><div class="row"><label for="vm">Music</label><input id="vm" type="range" min="0" max="1" step=".05" value="${settings.music}"></div><div class="row"><label for="vs">Sound</label><input id="vs" type="range" min="0" max="1" step=".05" value="${settings.sfx}"></div><p style="color:#b5a88f;margin:18px 0">Your progress saves by itself. Hold Space, or press Look, to see everything you can click. Double click a doorway to go straight through. Click an item to hold it, and again to examine it.</p><div class="row"><button class="btn" id="mf">Full screen</button><button class="btn" id="mt">Title</button></div>`;
    w.querySelector('#vm').oninput = e => { settings.music = +e.target.value; audio.setVol('music', settings.music); store.set(SET, settings); }; w.querySelector('#vs').oninput = e => { settings.sfx = +e.target.value; audio.setVol('sfx', settings.sfx); store.set(SET, settings); };
    w.querySelector('#mf').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); }; w.querySelector('#mt').onclick = () => close('t');
  }); if (v === 't') { g.save(); g.playing = false; showTitle(); }
});
const showTitle = () => { $('title').classList.remove('off'); $('tCont').hidden = !store.get(KEY); $('tNew').textContent = store.get(KEY) ? 'Begin again' : 'Begin'; audio.music('title'); audio.ambient(['rain', 'wind']); engine.fadeTo = 0; };
const play = async (s, isNew) => {
  if (g.starting) return; g.starting = true; audio.start(); g.s = s; g.sel = null; g.inv(); $('title').classList.add('off'); g.playing = true; g.busy++; await g.enter(s.x); g.busy--; g.starting = false;
  if (isNew) g.run(async () => { await g.wait(1400); audio.sfx('thunder'); engine.flash = 1.4; await g.say('Marrowby House. I\u2019d know it anywhere.', 'That\u2019s an odd thing to think about a place I\u2019ve never been.', 'Well, I have a letter, and a lantern, and a job to do. It would be nice to do it indoors.'); await g.doc('letter'); });
};
$('tNew').onclick = async () => { if (store.get(KEY) && !confirm('Begin again? Your saved game will be replaced.')) return; play(fresh(), true); };
$('tCont').onclick = () => play(Object.assign(fresh(), store.get(KEY)));
document.addEventListener('visibilitychange', () => { const a = audio.track; if (document.hidden) { a?.pause(); audio.ctx?.suspend(); g.save(); } else { a?.play().catch(() => { }); audio.ctx?.resume(); } });

let t = performance.now(), storm = 9;
const loop = n => { const dt = (n - t) / 1000; t = n; if (g.playing && $('cine').hidden) { storm -= dt; if (storm < 0) { storm = 25 + Math.random() * 50; if (['porch', 'dining', 'conservatory', 'bedroom', 'attic', 'landing'].includes(g.s.room)) { engine.flash = .5 + Math.random() * .5; setTimeout(() => audio.sfx('thunder', .6), 700 + Math.random() * 1600); } } engine.frame(dt); } requestAnimationFrame(loop); };
g.interactId = id => { const R = ROOMS[g.s.room]; return g.interact(R.hot.find(h => h.id === id) || R.edge.find(h => h.id === id)); };
g.rooms = ROOMS; g.total = LOTS.length; window.__game = g; showTitle(); requestAnimationFrame(loop);
