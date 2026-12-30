// Screens, touch controls, scoring display and sheets.
import * as G from './core.js';
import { View, paint, gemIcon } from './view.js';
import { COMBOS } from './combos.js';
import { THEMES, themeById } from './themes.js';
import { save, commit, day, daySeed, dayStreak } from './store.js';
import { getFold, watchFold } from './screen.js';
import { onBack } from './native.js';
import * as sfx from './sound.js';

const $ = id => document.getElementById(id), num = n => n.toLocaleString('en-US');
const view = new View($('board'));
let s = null, busy = false, lesson = 0, beaten = false, shown = 0;
const theme = () => themeById(save.theme);

// ---- Look ----
$('rays').innerHTML = Array.from({ length: 9 }, (_, i) => { const a = i * 40 * Math.PI / 180, b = a + 0.35; return `<path d="M0 -14L${Math.sin(a) * 300} ${-14 - Math.cos(a) * 300}L${Math.sin(b) * 300} ${-14 - Math.cos(b) * 300}Z"/>`; }).join('');
function dress() {
  const t = theme(), st = document.documentElement.style;
  for (const k of ['ground', 'ray', 'ink', 'tray', 'side', 'btn', 'btnd', 'arrow']) st.setProperty(`--${k}`, t[k]);
  // Pale trays need dark words on them.
  const pale = parseInt(t.tray.slice(1, 3), 16) > 200; st.setProperty('--on', pale ? t.ink : '#fff');
  document.querySelector('meta[name=theme-color]').content = t.ground;
  view.t = t; view.wake(); demo.t = t;
}

// ---- Home, with a board that keeps tipping itself ----
const demo = new View($('demo'));
{
  demo.wake = () => {}; // drawn by its own loop below
  let from = 0, phase = 0, moves = [], grid = Array(64).fill(0), turn = 0;
  const seed = () => { grid.fill(0); let v = 1; for (const [id, x, y] of [[9, 0, 0], [22, 3, 0], [16, 5, 2], [12, 0, 3], [10, 4, 5], [25, 2, 5], [14, 6, 4], [3, 0, 7]]) { const p = G.SHAPES[id]; if (G.fits(grid, p, x, y)) { for (const [cx, cy] of p.cells) grid[(y + cy) * 8 + x + cx] = v * 8 + p.color; v++; } } };
  seed();
  const order = ['down', 'right', 'up', 'left'], still = matchMedia('(prefers-reduced-motion: reduce)');
  const loop = t => {
    if (document.body.dataset.screen === 'home' && !document.hidden) {
      const cv = $('demo'), w = cv.clientWidth, h = cv.clientHeight, d = Math.min(3, devicePixelRatio || 1), c = cv.getContext('2d'), th = demo.t;
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
      const dir = order[turn % 4], [dx, dy] = G.DIRS[dir];
      if (t - from > 1500 && !still.matches) { from = t; turn++; const g = grid.slice(); moves = G.slide(g, order[turn % 4]); phase = 1; grid = g; }
      const q = phase ? Math.min(1, (t - from) / 420) : 1, e = q * q, full = Math.min(w - 40, h - 40, 460), rim = full * 0.085, u = (full - rim * 2) / 8;
      const lean = phase ? Math.sin(Math.min(1, (t - from) / 800) * Math.PI) : 0;
      demo.l = { board: { x: (w - full) / 2 + rim, y: (h - full) / 2 + rim }, rim, size: u * 8, cell: u }; demo.tips = 3;
      c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
      c.save(); c.translate(w / 2, h / 2); c.rotate(-0.05 + dx * lean * 0.05); c.translate(-w / 2 + dx * lean * 12, -h / 2 + dy * lean * 12);
      demo.frameBox(c, demo.l, th, dx * lean, dy * lean); c.translate(demo.l.board.x, demo.l.board.y);
      c.fillStyle = th.cell; for (let i = 0; i < 64; i++) { c.beginPath(); c.roundRect((i % 8) * u + 1, ((i / 8) | 0) * u + 1, u - 2, u - 2, u * 0.17); c.fill(); }
      const off = new Map(moves.map(([a, b]) => [b, [((a % 8) - (b % 8)) * (1 - e), (((a / 8) | 0) - ((b / 8) | 0)) * (1 - e)]]));
      const by = new Map(); grid.forEach((v, i) => { if (v) by.set(v, [...(by.get(v) || []), i]); });
      for (const [v, is] of by) { const [ox, oy] = off.get(is[0]) || [0, 0]; paint(c, is.map(i => ({ x: i % 8, y: (i / 8) | 0, v, color: v % 8 })), u, th.blocks, ox * u, oy * u); }
      c.restore();
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
function home() {
  document.body.dataset.screen = 'home';
  $('playBtn').textContent = save.runs.endless ? `Keep going: ${num(save.runs.endless.score)}` : 'Play';
  const n = dayStreak(), done = save.daily.day === day();
  $('dailyNote').textContent = done ? `Best ${num(save.daily.best)}` : n ? `${n}-day streak` : 'New today';
  const next = THEMES.find(t => t.lines > save.lines);
  $('looksNote').textContent = next ? `${next.name} in ${next.lines - save.lines}` : 'All open';
  $('bookNote').textContent = `${COMBOS.filter(c => save.combos[c.id]).length} of ${COMBOS.length} found`;
}

// ---- A game ----
function start(mode, fresh = false) {
  const kept = save.runs[mode];
  if (kept && !fresh && (mode !== 'daily' || kept.day === day())) s = G.upgrade(structuredClone(kept));
  else if (mode === 'daily') { s = G.newGame(daySeed(), 'daily'); s.day = day(); }
  else s = save.taught ? G.newGame((Math.random() * 2 ** 32) | 0) : G.firstGame((Math.random() * 2 ** 32) | 0);
  lesson = mode === 'endless' && !save.taught ? (s.turn ? 0 : 1) : 0;
  beaten = s.score >= record(); shown = s.score; busy = false; view.drag = null; view.pick = undefined;
  document.body.dataset.screen = 'game';
  size(); view.set(s, theme()); hud(); check();
}
const record = () => (s.mode === 'daily' ? (save.daily.day === s.day ? save.daily.best : 0) : save.best);
function keep() { save.runs[s.mode] = structuredClone(s); commit(); }

let ticking = 0;
function hud() {
  cancelAnimationFrame(ticking);
  const from = shown, t0 = performance.now(), to = s.score;
  const tick = t => { const q = Math.min(1, (t - t0) / 350); shown = Math.round(from + (to - from) * q); $('score').textContent = num(shown); if (q < 1) ticking = requestAnimationFrame(tick); };
  tick(t0); ticking = requestAnimationFrame(tick);
  const r = record();
  $('bestNote').textContent = s.score > r && r ? 'New best!' : r ? `Best ${num(r)}` : s.mode === 'daily' ? 'Daily board' : `${s.lines} line${s.lines === 1 ? '' : 's'}`;
  [...$('tipPips').children].forEach((p, i) => p.classList.toggle('on', i < s.tips));
  const need = G.tipCost(s), full = s.tips >= G.MAX_TIPS;
  $('tipBar').firstElementChild.style.width = `${full ? 100 : 100 * s.charge / need}%`;
  $('tipNote').textContent = full ? 'Tilts full' : `Tilt in ${need - s.charge} line${need - s.charge === 1 ? '' : 's'}`;
  view.trayGems = s.trayGems.slice(); view.tips = s.tips; view.dead = s.tray.map(id => id !== null && !G.spots(s.grid, G.SHAPES[id]).length);
}
const say = t => { $('say').textContent = t; };
const LESSONS = ['', 'Drag the small block into the gap to finish the row.', 'Now swipe down on the board. Everything slides!'];

function onEvent(e) {
  if (e.t === 'place') sfx.drop();
  if (e.t === 'slide') sfx.slide();
  if (e.t === 'bump') sfx.bump();
  if (e.t === 'gift') { if (e.given.length) sfx.gift(); if (e.found?.includes('clean')) sfx.earned(); view.trayGems = s.trayGems.slice(); }
  if (e.t === 'clear') { e.fired.forEach(f => (f.kind === 'bomb' ? sfx.boom : sfx.zap)(f.by * 90)); for (const g of e.crashes) g.blocks >= G.MEGA ? sfx.boom(60) : sfx.pop(); if (e.colors.length) sfx.zap(0); if (e.n) sfx.clear(e.streak + e.chain - 2, e.n); if (e.earned) { sfx.earned(); $('tipBox').classList.remove('new'); void $('tipBox').offsetWidth; $('tipBox').classList.add('new'); } }
}
function tally(events) { for (const e of events) for (const k of e.found || []) save.combos[k] = (save.combos[k] || 0) + 1; const n = events.reduce((a, e) => a + (e.t === 'clear' ? e.n : 0), 0); save.lines += n; return n; }

/** One line about what a combo just earned. */
let gift = '';
function news(events) {
  const g = events.find(e => e.t === 'gift'); gift = '';
  if (!g) return;
  const c = COMBOS.find(c => g.found?.includes(c.id) && c.gem), kinds = new Set(g.given.map(x => x.kind));
  if (kinds.size && c) gift = `${c.name}! ${kinds.has('bolt') ? 'Lightning' : 'A bomb'} is in one of your blocks.`;
}

function drop(slot, x, y) {
  const events = G.place(s, slot, x, y);
  if (!events) return false;
  view.tray[slot] = null;
  const n = tally(events);
  view.play(events, onEvent).then(settle);
  if (lesson === 1 && n) lesson = 2;
  news(events);
  if (!beaten && record() && s.score > record()) { beaten = true; sfx.best(); }
  keep(); hud(); check(n);
  return true;
}
async function doTip(dir) {
  view.setPeek(null);
  if (busy) return;
  const events = G.tip(s, dir);
  if (!events) {
    sfx.nope(); const need = G.tipCost(s) - s.charge;
    say(s.tips ? 'Nothing can slide that way.' : `No tilts left. Finish ${need} more line${need === 1 ? '' : 's'} to earn one.`); return;
  }
  busy = true; tally(events); view.nudge = false; keep();
  view.tips = s.tips; [...$('tipPips').children].forEach((p, i) => p.classList.toggle('on', i < s.tips));
  const run = s; await view.play(events, onEvent);
  if (run !== s) return;
  busy = false; settle();
  const n = events.filter(e => e.t === 'clear').length;
  if (lesson) { lesson = 0; save.taught = true; commit(); }
  news(events); hud(); check(n, true);
}
/** Makes the picture match the rules exactly once an animation ends. */
function settle() { if (!busy && s) { view.grid = s.grid.slice(); view.gems = s.gems.slice(); view.wake(); } }

function check(cleared = 0, tipped = false) {
  const st = G.status(s);
  view.nudge = st === 'tip' || lesson === 2; view.wake();
  if (lesson) return say(LESSONS[lesson]);
  if (st === 'tip') return say('No room! Tilt the board to make some.');
  if (st === 'over') { say(''); return finish(); }
  if (tipped && s.turn < 3) return say('Finish lines to earn more tilts. Save them for a tight spot.');
  if (gift) { say(gift); gift = ''; return; }
  if (!save.combos.crash && !save.combos.mega && G.groups(s.grid).length) return say('Two matching blocks touch. Add a third to blow them up!');
  const left = G.HOT - s.streak % G.HOT;
  say(s.streak > 1 && left <= 3 ? `Hot streak! ${left} more clear${left === 1 ? '' : 's'} for a bomb.` : '');
}
async function finish() {
  busy = true; const run = s;
  sfx.over(); await view.end(); if (run !== s || document.body.dataset.screen !== 'game') return;
  const r = record(), first = s.score > r;
  if (s.mode === 'daily') {
    if (save.daily.day !== s.day) save.daily = { day: s.day, best: 0, streak: save.daily.day === day(-1) ? save.daily.streak + 1 : 1 };
    save.daily.best = Math.max(save.daily.best, s.score);
  } else save.best = Math.max(save.best, s.score);
  const second = !s.revived;
  if (!second) { save.runs[s.mode] = null; save.games++; }
  commit();
  if (first && s.score) sfx.best();
  sheet({
    title: first && r ? 'New best!' : s.mode === 'daily' ? 'Daily board done' : 'No more room', big: num(s.score),
    text: `${s.lines} lines cleared, best streak ${s.best}` + (first ? '' : `\n${num(r - s.score)} short of your best`),
    actions: [
      ...(second ? [['One more chance', () => { G.revive(s); keep(); busy = false; view.set(s, theme()); hud(); say('Three small blocks, a bomb and a full set of tilts.'); }, 'big']] : []),
      [second ? 'Start over' : 'Play again', () => { save.games++; start(s.mode, true); keep(); }, second ? 'plain' : 'big'],
      ['Home', () => { save.runs[s.mode] = null; commit(); home(); }, 'plain'],
    ],
  });
}

// ---- Sheets ----
let closable = null;
function sheet({ title, big = '', text = '', list = [], actions, close = null }) {
  $('sheetTitle').textContent = title; $('sheetBig').textContent = big; $('sheetText').textContent = text;
  $('sheetList').replaceChildren(...list); closable = close;
  $('sheetActions').replaceChildren(...actions.map(([label, fn, cls]) => { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.onclick = () => { sfx.tap(); $('sheet').hidden = true; fn(); }; return b; }));
  $('sheet').hidden = false; $('sheetActions').lastElementChild.focus({ preventScroll: true, focusVisible: false });
}
const row = (label, note, pressed, onclick) => { const b = document.createElement('button'), n = document.createElement('span'); b.append(label); n.textContent = note; b.append(n); b.setAttribute('aria-pressed', pressed); b.onclick = onclick; return b; };
function settings() {
  const list = [['sound', 'Sound'], ['music', 'Music'], ['buzz', 'Vibration']].map(([k, name]) => row(name, save[k] ? 'On' : 'Off', save[k], () => { save[k] = !save[k]; commit(); sfx.setAudio(save); sfx.tap(); settings(); }));
  sheet({ title: 'Settings', list, close: home, actions: [['How to play', help, 'plain'], ['Done', home, 'big']] });
}
const help = () => sheet({ title: 'How to play', close: home, text: 'Drag blocks onto the board. Fill a whole row or column to clear it. Get three blocks of one color touching and they explode. A star marks two that are ready.\n\nSwipe the board to tilt it: every block slides that way, and any lines or matches it makes go off. Hold your swipe to see where things will land.\n\nCombos earn bombs and lightning, which ride inside your blocks and go off when their line clears.\n\nLines you finish by placing blocks earn more tilts. The game ends when nothing fits and no tilt can help.', actions: [['Got it', home, 'big']] });
function looks() {
  const list = THEMES.map(t => {
    const open = save.lines >= t.lines;
    const b = row('', open ? (save.theme === t.id ? 'On' : '') : `${t.lines - save.lines} lines to go`, save.theme === t.id, () => { if (!open) return sfx.nope(); save.theme = t.id; commit(); dress(); sfx.tap(); looks(); });
    b.setAttribute('aria-disabled', !open);
    const em = document.createElement('em'); em.style.background = t.ground; em.innerHTML = [2, 5, 3, 6].map(i => `<i style="background:${t.blocks[i]}"></i>`).join('');
    b.prepend(em, t.name); return b;
  });
  sheet({ title: 'Looks', text: `Every line you clear counts. You’re at ${num(save.lines)}.`, list, close: home, actions: [['Done', home, 'big']] });
}
function book() {
  const list = COMBOS.map(k => {
    const el = document.createElement('div'), n = save.combos[k.id] || 0; el.className = 'combo'; el.innerHTML = `<canvas width="132" height="132"></canvas><div><b>${k.name}</b><span>${k.how}. ${k.earns}.</span></div><i>${n ? '×' + num(n) : 'New'}</i>`;
    const c = el.firstChild.getContext('2d'), th = theme(), u = 60, base = k.gem ? [] : { crash: [[0, 0, 2], [1, 0, 2], [0, 1, 2]], mega: [[0, 0, 7], [1, 0, 7], [0, 1, 7], [1, 1, 7]], color: [[0, 0, 5], [1, 0, 5], [0, 1, 5], [1, 1, 5]], bang: [[0, 0, 2], [1, 1, 3]], clean: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] }[k.id];
    if (k.gem) { paint(c, [{ x: 0, y: 0, v: 1, color: k.gem === 'bomb' ? 2 : 6 }], 120, th.blocks, 6, 6); gemIcon(c, k.gem, 6, 6, 120); }
    else if (k.id === 'clean') { c.fillStyle = th.cell; for (const [x, y] of base) { c.beginPath(); c.roundRect(8 + x * u, 8 + y * u, u - 6, u - 6, 11); c.fill(); } } else {
      paint(c, base.map(([x, y, color], v) => ({ x, y, v: v + 1, color })), u, th.blocks, 6, 6);
      if (k.id === 'bang') { gemIcon(c, 'bomb', 6, 6, u); gemIcon(c, 'bolt', 6 + u, 6 + u, u); }
    }
    return el;
  });
  sheet({ title: 'Combos', list, close: home, actions: [['Done', home, 'big']] });
}
$('sheet').onclick = e => { if (e.target === $('sheet') && closable) { const c = closable; $('sheet').hidden = true; c(); } };

// ---- Touch ----
const pos = e => { const r = $('board').getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
let hold = null; // { kind: 'block' | 'swipe' | 'arrow', id, ... }
function aim(px, py, id) { // nearest place this block fits, within most of a cell
  const { board: b, cell: u } = view.l, fx = (px - b.x) / u, fy = (py - b.y) / u, p = G.SHAPES[id];
  let best = null;
  for (let y = Math.floor(fy); y <= Math.floor(fy) + 1; y++) for (let x = Math.floor(fx); x <= Math.floor(fx) + 1; x++) {
    const d = Math.hypot(x - fx, y - fy); if (d < 0.95 && (!best || d < best.d) && G.fits(s.grid, p, x, y)) best = { x, y, d };
  }
  return best && { ...best, lines: G.preview(s.grid, p, best.x, best.y), hit: G.forecast(s, view.drag.slot, best.x, best.y)?.hit };
}
function carry(x, y) {
  const d = view.drag, u = view.l.cell, p = G.SHAPES[d.id];
  d.px = x - p.w * u / 2; d.py = y - p.h * u - hold.up; // held above the finger, so it stays in sight
  const was = d.spot; d.spot = aim(d.px, d.py, d.id);
  if (d.spot?.hit && (d.spot.x !== was?.x || d.spot.y !== was?.y)) sfx.tap();
}
$('board').addEventListener('pointerdown', e => {
  if (hold || busy || !e.isPrimary) return;
  const [x, y] = pos(e), slot = view.slotAt(x, y); view.pick = undefined;
  if (slot >= 0 && lesson === 2) return sfx.nope();
  if (slot >= 0) {
    const id = s.tray[slot], u = view.l.cell; hold = { kind: 'block', slot, up: e.pointerType === 'mouse' ? -G.SHAPES[id].h * u / 2 : u * 1.1 };
    view.drag = { slot, id, px: 0, py: 0, spot: null }; carry(x, y); sfx.lift(); view.wake();
  } else {
    const dir = view.arrowAt(x, y);
    if (dir) { hold = { kind: 'arrow', dir, x, y }; view.setPeek(dir, s); } else if (view.onBoard(x, y)) hold = { kind: 'swipe', x, y };
  }
  if (hold) { hold.id = e.pointerId; try { $('board').setPointerCapture(e.pointerId); } catch { /* already lifted */ } }
});
$('board').addEventListener('pointermove', e => {
  if (!hold || e.pointerId !== hold.id) return;
  const [x, y] = pos(e);
  if (hold.kind === 'block') { carry(x, y); view.wake(); return; }
  const dx = x - hold.x, dy = y - hold.y, far = Math.hypot(dx, dy);
  if (hold.kind === 'arrow') { if (far < 22) return; hold.kind = 'swipe'; }
  hold.dir = far < 22 ? null : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  view.setPeek(hold.dir, s);
});
function release(e, cancelled) {
  if (!hold || e.pointerId !== hold.id) return;
  const h = hold; hold = null;
  if (h.kind === 'block') {
    const d = view.drag; view.drag = null;
    if (!cancelled && d.spot) drop(d.slot, d.spot.x, d.spot.y);
    else { view.trayAt[d.slot] = performance.now() - 60; if (!cancelled && view.onBoard(d.px + 10, d.py + 10)) sfx.nope(); }
    view.wake(); return;
  }
  view.setPeek(null);
  if (!cancelled && h.dir) { if (lesson === 1) { sfx.nope(); return; } doTip(h.dir); }
}
$('board').addEventListener('pointerup', e => release(e, false));
$('board').addEventListener('pointercancel', e => release(e, true));

// ---- Keyboard ----
const ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
addEventListener('keydown', e => {
  if (!$('sheet').hidden) { if (e.key === 'Escape' && closable) $('sheet').click(); return; }
  if (document.body.dataset.screen !== 'game' || busy || hold) return;
  const dir = ARROWS[e.key], slot = '123'.indexOf(e.key);
  if (dir && e.shiftKey) { e.preventDefault(); if (lesson !== 1) doTip(dir); return; }
  const put = (x, y) => { const p = G.SHAPES[s.tray[view.pick]], { board: b, cell: u } = view.l; view.kb = [Math.max(0, Math.min(8 - p.w, x)), Math.max(0, Math.min(8 - p.h, y))]; const [kx, ky] = view.kb; view.drag = { slot: view.pick, id: p.id, px: b.x + kx * u, py: b.y + ky * u - u * 0.15, spot: G.fits(s.grid, p, kx, ky) ? { x: kx, y: ky, lines: G.preview(s.grid, p, kx, ky), hit: G.forecast(s, view.pick, kx, ky)?.hit } : null }; view.wake(); };
  if (slot >= 0 && e.key && s.tray[slot] != null && lesson !== 2) { view.pick = slot; put(3, 3); }
  else if (dir && view.pick !== undefined && view.drag) { e.preventDefault(); put(view.kb[0] + G.DIRS[dir][0], view.kb[1] + G.DIRS[dir][1]); }
  else if (e.key === 'Enter' && view.drag) { e.preventDefault(); const d = view.drag; if (d.spot) { view.drag = null; view.pick = undefined; drop(d.slot, d.spot.x, d.spot.y); } else sfx.nope(); }
  else if (e.key === 'Escape' && view.drag) { view.drag = null; view.pick = undefined; view.wake(); }
});

// ---- Buttons, size, start ----
$('playBtn').onclick = () => { sfx.tap(); start('endless'); };
$('dailyBtn').onclick = () => { sfx.tap(); start('daily'); };
$('bookBtn').onclick = () => { sfx.tap(); book(); };
$('looksBtn').onclick = () => { sfx.tap(); looks(); };
$('setBtn').onclick = () => { sfx.tap(); settings(); };
$('back').onclick = () => { sfx.tap(); home(); };
function size() {
  const r = $('stage').getBoundingClientRect(), f = getFold();
  if (r.width && r.height) view.resize(r.width, r.height, f && { ...f, x: f.x - r.left, y: f.y - r.top });
}
new ResizeObserver(size).observe($('stage'));
onBack(() => { if (!$('sheet').hidden) { if (closable) $('sheet').click(); return true; } if (document.body.dataset.screen === 'game') { home(); return true; } return false; });
sfx.setAudio(save); dress(); home(); watchFold(size);
document.fonts?.load('20px "Titan One"').then(() => view.wake());
