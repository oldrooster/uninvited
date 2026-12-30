// Close-up puzzles. Each opens in the overlay and resolves true when solved, false when closed.
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const over = document.getElementById('over');
export function overlay(build, { closable = true } = {}) {
  return new Promise(res => {
    over.innerHTML = ''; const wrap = el('div'); over.append(wrap); let done = false;
    const close = v => { if (done) return; done = true; over.hidden = true; over.innerHTML = ''; over.onclick = null; over.close = null; res(v); };
    if (closable) { const x = el('button', 'x', 'Close'); x.onclick = () => close(false); over.append(x); over.onclick = e => { if (e.target === over) close(false); }; }
    over.close = closable ? () => close(false) : null; over.hidden = false; build(wrap, close);
  });
}
const later = (ms, f) => setTimeout(f, ms);
const url = n => `url(assets/cu/${n}.webp)`;

export const clock = (A) => overlay((w, close) => {
  let m = 0; const s = el('div', 'sq'); s.style.backgroundImage = url('clock');
  s.innerHTML = `<svg viewBox="-100 -100 200 200"><g id="hh"><path d="M-2.4 10 L-1.6 -34 Q-7 -40 0 -54 Q7 -40 1.6 -34 L2.4 10Z" fill="#1a1f29" stroke="#000" stroke-width=".5"/></g><g id="mh"><path d="M-1.8 14 L-1.1 -58 Q-5 -64 0 -80 Q5 -64 1.1 -58 L1.8 14Z" fill="#27344a" stroke="#000" stroke-width=".5"/><rect x="-9" y="-84" width="18" height="100" fill="transparent"/></g><circle r="4" fill="#7b5c2a" stroke="#000" stroke-width=".6"/></svg>`;
  const draw = () => { s.querySelector('#mh').setAttribute('transform', `rotate(${m % 60 * 6})`); s.querySelector('#hh').setAttribute('transform', `rotate(${m / 2})`); };
  const cap = el('p', 'cap', 'The hands move freely now. Drag the long one round.'); const svg = s.firstChild; let last = null;
  const ang = e => { const r = s.getBoundingClientRect(); return (Math.atan2(e.clientX - r.x - r.width / 2, -(e.clientY - r.y - r.height / 2)) / Math.PI * 180 + 360) % 360; };
  svg.onpointerdown = e => { svg.setPointerCapture(e.pointerId); last = ang(e); }; svg.onpointerup = svg.onpointercancel = () => { last = null; m = Math.round(m / 5) * 5; draw(); };
  svg.onpointermove = e => { if (last == null) return; const a = ang(e); let d = a - last; if (d > 180) d -= 360; if (d < -180) d += 360; const b = Math.floor(m / 5); m = (m + d / 6 + 720) % 720; last = a; if (Math.floor(m / 5) !== b) A.sfx('click', .5); draw(); };
  const c = el('div', 'ctl'); const add = (t, f, id) => { const b = el('button', 'btn', t); b.onclick = f; if (id) b.id = id; c.append(b); };
  add('Hour back', () => { m = (m + 660) % 720; A.sfx('click'); draw(); }); add('Hour on', () => { m = (m + 60) % 720; A.sfx('click'); draw(); }, 'pzH'); add('Five minutes on', () => { m = (m + 5) % 720; A.sfx('click'); draw(); }, 'pzM');
  add('Set the pendulum going', () => { if (Math.round(m) % 720 === 520) { cap.textContent = 'It catches.'; later(500, () => close(true)); } else { A.sfx('wrong'); cap.textContent = 'It ticks three times and stops, as if it had thought better of it. Wrong hour.'; } }, 'pzGo');
  draw(); w.append(s, c, cap); w.style.cssText = 'display:grid;justify-items:center';
});

export const piano = (A) => overlay((w, close) => {
  const p = el('div', 'pz'); p.style.backgroundImage = url('piano'); const k = el('div', 'keys'), cap = el('p', 'cap', 'Every key still sounds. Somebody has kept it in tune.'); let seq = '', done = false;
  for (const n of 'CDEFGAB') { const b = el('button', '', n); b.dataset.k = n; if (!'EB'.includes(n)) b.append(el('i')); b.onclick = () => { if (done) return; A.note(n); b.classList.add('on'); later(220, () => b.classList.remove('on')); seq = (seq + n).slice(-4); if (seq === 'CAGE') { done = true; cap.textContent = 'Something behind the fretwork lets go.'; later(1000, () => close(true)); } }; k.append(b); }
  p.append(k); w.append(p, cap);
});

export const safe = (A) => overlay((w, close) => {
  const p = el('div', 'pz'); p.style.backgroundImage = url('safe'); const d = el('div', 'dials'), v = [0, 0, 0, 0], cap = el('p', 'cap', 'Four wheels, nought to nine.');
  v.forEach((_, i) => { const c = el('div'), u = el('button', '', '&#9650;'), b = el('b', '', '0'), n = el('button', '', '&#9660;'); u.id = 'pzU' + i; u.setAttribute('aria-label', 'Wheel ' + (i + 1) + ' up'); n.setAttribute('aria-label', 'Wheel ' + (i + 1) + ' down'); const go = x => { v[i] = (v[i] + x + 10) % 10; b.textContent = v[i]; A.sfx('click'); }; u.onclick = () => go(1); n.onclick = () => go(-1); c.append(u, b, n); d.append(c); });
  const c = el('div', 'ctl'), t = el('button', 'btn', 'Try the handle'); t.id = 'pzGo'; t.onclick = () => { if (v.join('') === '3525') { A.sfx('unlock'); cap.textContent = 'The bolts draw back.'; later(700, () => close(true)); } else { A.sfx('locked'); cap.textContent = 'It does not move.'; } }; c.append(t);
  p.append(d); w.append(p, c, cap);
});

export const taps = (A) => overlay((w, close) => {
  const p = el('div', 'pz'); p.style.backgroundImage = url('taps'); const cap = el('p', 'cap', 'Four lever taps feeding four planters. Someone has engraved the tags.'); let seq = [], lock = false;
  [['Marigold', 23], ['Sweet pea', 40], ['Rosemary', 58], ['Rhododendron', 79]].forEach(([n, x], i) => { const b = el('button', 'tag', n); b.style.left = x + '%'; b.style.top = [71, 78, 72, 78][i] + '%'; b.dataset.k = n; b.onclick = () => { if (lock || seq.includes(n)) return; seq.push(n); b.classList.add('on'); A.sfx('tap');
    if (seq.length === 4) { lock = true; if (seq.join() === 'Rosemary,Marigold,Rhododendron,Sweet pea') { cap.textContent = 'Deep under the floor, something swallows.'; later(1000, () => close(true)); } else later(900, () => { seq = []; lock = false; A.sfx('wrong'); p.querySelectorAll('.tag').forEach(t => t.classList.remove('on')); cap.textContent = 'The pipes knock, and all four levers swing back by themselves. The order matters.'; }); } }; p.append(b); });
  w.append(p, cap);
});

const SY = {
  sun: '<circle r="4"/><path d="M0-9V-6M0 9V6M-9 0H-6M9 0H6M-6.4-6.4-4.4-4.4M6.4 6.4 4.4 4.4M6.4-6.4 4.4-4.4M-6.4 6.4-4.4 4.4"/>', moon: '<path d="M3-8A8 8 0 1 0 3 8 6.5 6.5 0 0 1 3-8Z"/>', key: '<circle cy="-5" r="3.4"/><path d="M0-1.6V9M0 8H4M0 5H3"/>',
  moth: '<path d="M0-5V6M0-3C-3-9-10-7-9-1-8 3-3 2 0 0 3 2 8 3 9-1 10-7 3-9 0-3M0 1C-4 2-6 6-4 8-2 9 0 5 0 4 0 5 2 9 4 8 6 6 4 2 0 1M0-5-2-9M0-5 2-9"/>', bell: '<path d="M-6 5C-4 2-5-6 0-7 5-6 4 2 6 5ZM-1.5 7A1.6 1.6 0 0 0 1.5 7M0-7V-9"/>', hand: '<path d="M-4 9V1L-6-3M-4 1V-6M-1.4 0V-9M1.4 0V-8M4 1V-6M4 1V9Z"/>', eye: '<path d="M-9 0Q0-8 9 0 0 8-9 0Z"/><circle r="2.6"/>', thorn: '<path d="M-6 9C-2 3 2-3 6-9M-2 3-7 1M1-1 6 1M3-4-2-6"/>'
};
export const sym = n => `<svg viewBox="-12 -12 24 24" width="54" height="54" style="stroke:#7d2a20;fill:none;stroke-width:1.5;stroke-linecap:round">${SY[n]}</svg>`;
export const rings = (A) => overlay((w, close) => {
  const R = [['key', 'thorn', 'sun', 'eye', 'moon', 'bell', 'moth', 'hand'], ['bell', 'hand', 'sun', 'moon', 'thorn', 'moth', 'key', 'eye'], ['moth', 'eye', 'hand', 'key', 'sun', 'thorn', 'bell', 'moon']];
  const goal = ['sun', 'moth', 'key'], rad = [81, 57, 33], v = [3, 1, 6], shown = [3, 1, 6]; let done = false;
  const s = el('div', 'sq'); s.style.backgroundImage = url('stone');
  s.innerHTML = `<svg viewBox="-100 -100 200 200" style="stroke:#2a251f;fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round"><g opacity=".85"><circle r="94"/><circle r="69"/><circle r="45"/><circle r="21"/></g>${R.map((r, i) => `<g class="rg" style="transition:transform .7s ease-in-out">${r.map((n, j) => `<g transform="rotate(${j * 45}) translate(0 ${-rad[i]})"><g transform="scale(.95)">${SY[n]}</g></g>`).join('')}</g>`).join('')}<path d="M-9-99H9L0-88Z" fill="#7d2a20" stroke="none"/><path d="M-13-94V-22M13-94V-22" stroke="#7d2a20" stroke-width=".8" opacity=".7"/></svg>`;
  const gs = s.querySelectorAll('.rg'), draw = () => gs.forEach((g, i) => g.setAttribute('style', `transition:transform .7s ease-in-out;transform:rotate(${shown[i] * 45}deg)`));
  const at = i => R[i][((-v[i]) % 8 + 8) % 8], cap = el('p', 'cap', 'Three rings, cut to turn. A red mark is worn into the northern edge.'), c = el('div', 'ctl');
  const turn = ch => { if (done) return; ch.forEach(([i, d]) => { v[i] = (v[i] + d + 8) % 8; shown[i] += d; }); A.sfx('stone'); draw(); if (goal.every((g, i) => at(i) === g)) { done = true; later(900, () => { cap.textContent = 'All three rings drop a finger\u2019s breadth, together.'; A.sfx('slam', .6); }); later(2200, () => close(true)); } };
  [['Push the outer ring', [[0, 1], [1, 1]]], ['Push the middle ring', [[1, 1], [2, -1]]], ['Push the inner ring', [[2, 1]]]].forEach(([t, ch], i) => { const b = el('button', 'btn', t); b.id = 'pzR' + i; b.onclick = () => turn(ch); c.append(b); });
  draw(); w.style.cssText = 'display:grid;justify-items:center'; w.append(s, c, cap); s.dataset.at = ''; over._rings = () => v.slice();
});

export const seating = (A, saved, save) => overlay((w, close) => {
  const P = ['Clement Vane', 'Oriel Vane', 'Miss Sabine Vane', 'Capt. Arden', 'Miss Lisle', 'Dr. Marsh', 'Rev. Fenn'];
  const S = { H: [8, 50, 'Head (by the fire)'], W1: [28, 17, 'Window side'], W2: [50, 17, 'Window side'], W3: [72, 17, 'Window side'], F: [92, 50, 'Foot'], D1: [28, 83, 'Wall side'], D2: [50, 83, 'Wall side'], D3: [72, 83, 'Wall side'] };
  const goal = { H: P[0], F: P[6], W3: P[1], W2: P[3], D2: P[4], D1: P[2], D3: P[5] }; const at = { ...saved }; let sel = null, done = false;
  const p = el('div', 'pz'); p.style.backgroundImage = url('table'); const cards = el('div', 'cards'), cap = el('p', 'cap', 'Eight places. Seven cards with names on, and one left blank.');
  const draw = () => {
    p.innerHTML = ''; for (const k in S) { const b = el('button', 'seat' + (at[k] ? ' f' : ''), at[k] || S[k][2]); b.dataset.s = k; b.style.left = S[k][0] + '%'; b.style.top = S[k][1] + '%'; b.onclick = () => { if (done) return; A.sfx('paper', .6); if (sel) { for (const q in at) if (at[q] === sel) delete at[q]; at[k] = sel; sel = null; } else if (at[k]) { sel = at[k]; delete at[k]; } save({ ...at }); draw(); check(); }; p.append(b); }
    cards.innerHTML = ''; P.filter(n => !Object.values(at).includes(n)).forEach(n => { const b = el('button', n === sel ? 'on' : '', n); b.dataset.k = n; b.onclick = () => { sel = sel === n ? null : n; A.sfx('click'); draw(); }; cards.append(b); });
  };
  const check = () => { if (Object.keys(at).length < 7) return; if (Object.keys(goal).every(k => at[k] === goal[k])) { done = true; cap.textContent = 'One by one, down the length of the table, the candles light.'; A.sfx('win'); later(1900, () => close(true)); } else { A.sfx('wrong'); cap.textContent = 'All seven are placed, but the room stays cold. Somebody would never have sat there.'; } };
  draw(); w.append(p, cards, cap);
});
