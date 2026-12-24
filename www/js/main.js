import { makeState, play, bullfrog, canMove, legalMoves, isWon, isOpen, colour } from './core.js';
import { solve } from './solver.js';
import { LEVELS, DAILY } from './levels.js';
import { PALETTE, starSvg } from './art.js';
import { Pond, drawHero } from './pond.js';
import { save, commit, day, dayNumber, streak, PRICE } from './store.js';
import { watchFold } from './screen.js';
import { onBack } from './native.js';
import * as sfx from './sound.js';

const $ = id => document.getElementById(id);
const pond = new Pond($('pond'));
let run = null;      // { kind, n, state, left, used, asleep, past }
let level = null;
let busy = false, queued = null, bullMode = false;

/* ---------- screens ---------- */
function show(screen) {
  document.body.dataset.screen = screen;
  if (screen === 'home') drawHome();
  if (screen === 'map') drawMap();
}
function drawHome() {
  const done = save.next > LEVELS.length;
  $('playBtn').textContent = save.run ? (save.run.kind === 'daily' ? 'Back to daily pond' : `Back to level ${save.run.n}`) : done ? 'Replay a level' : `Play level ${save.next}`;
  const today = save.daily.last === day(), s = streak();
  $('dailyBtn').disabled = today;
  $('dailyNote').textContent = today ? `Done. ${s} day streak` : s ? `${s} day streak` : 'New every day';
  $('mapNote').textContent = `${Object.values(save.stars).reduce((a, b) => a + b, 0)} of ${LEVELS.length * 3} stars`;
  document.querySelector('.flyCount').textContent = save.flies;
  $('soundBtn').textContent = save.sound ? 'Sound on' : 'Sound off';
  $('soundBtn').setAttribute('aria-pressed', save.sound);
}
function drawMap() {
  $('grid').innerHTML = LEVELS.map((_, i) => {
    const n = i + 1, locked = n > save.next, s = save.stars[n];
    return `<button data-n="${n}" ${locked ? 'disabled' : ''} class="${n === save.next ? 'now' : ''}" aria-label="Level ${n}${locked ? ', locked' : s ? `, ${s} stars` : ''}">${n}${s ? `<span>${[1, 2, 3].map(k => starSvg(k <= s)).join('')}</span>` : ''}</button>`;
  }).join('');
  $('grid').querySelector('.now')?.scrollIntoView({ block: 'center' });
}

/* ---------- a puzzle ---------- */
const findLevel = (kind, n) => (kind === 'daily' ? DAILY[n] : LEVELS[n - 1]);

function start(kind, n) {
  level = findLevel(kind, n);
  const state = makeState(level);
  run = { kind, n, state, left: level.moves || null, used: 0, past: [], asleep: (level.sleep || []).map(([a, b]) => state.stacks[a][b]) };
  open();
}
function resume(r) {
  level = findLevel(r.kind, r.n);
  if (!level) { save.run = null; return show('home'); }
  run = r; open();
}
function open() {
  busy = false; queued = null; bullMode = false;
  $('sheet').hidden = true;
  show('game');
  pond.setState(run.state, new Set(run.asleep));
  layout();
  $('levelName').textContent = run.kind === 'daily' ? 'Daily pond' : `Level ${run.n}`;
  $('tip').textContent = tipFor();
  refresh(); coach(); keep(); check();
}
function tipFor() {
  if (level.tip) return level.tip;
  if (run.kind === 'daily') return 'Clear it before midnight to keep your streak.';
  const first = f => LEVELS.findIndex(f) + 1;
  if (run.n === first(l => l.locks)) return 'Reeds open after that many groups have leapt.';
  if (run.n === first(l => l.sleep)) return 'Sleeping frogs show their colour once nothing sits on them.';
  if (run.n === 4) return 'Every extra link in a chain gives you a move back.';
  return '';
}
function starsFor(used) {
  const over = used - level.par;
  return over <= 2 ? 3 : over <= 5 ? 2 : 1;
}
function refresh() {
  const free = run.left === null;
  $('moves').textContent = free ? run.used : run.left;
  $('movesLabel').textContent = free ? 'moves made' : run.left === 1 ? 'move left' : 'moves left';
  $('movesBox').classList.toggle('low', !free && run.left <= 3);
  $('stars').innerHTML = [1, 2, 3].map(k => starSvg(k <= starsFor(run.used))).join('');
  for (const b of document.querySelectorAll('[data-boost]')) {
    const kind = b.dataset.boost, tag = b.querySelector('i');
    if (tag) { const have = save.boosts[kind]; tag.textContent = have || PRICE[kind]; tag.className = have ? '' : 'cost'; b.setAttribute('aria-label', `${b.querySelector('span').textContent}, ${have ? `${have} left` : `costs ${PRICE[kind]} flies`}`); }
    if (kind === 'undo') b.disabled = !run.past.length;
    if (kind === 'bull') b.setAttribute('aria-pressed', bullMode);
  }
  aim();
  labelPads();
}
function aim() {
  const p = pond.picked;
  pond.targets = new Set(p < 0 ? [] : run.state.stacks.map((_, i) => i).filter(i => canMove(run.state, p, i)));
}
function layout() {
  if (document.body.dataset.screen !== 'game' || !run) return;
  pond.resize();
  if (!pond.base) return;
  const n = run.state.stacks.length, host = $('pads');
  while (host.children.length > n) host.lastChild.remove();
  while (host.children.length < n) { const b = document.createElement('button'); b.dataset.i = host.children.length; host.append(b); }
  [...host.children].forEach((b, i) => { const r = pond.box(i); b.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`; });
}
function labelPads() {
  [...$('pads').children].forEach((b, i) => {
    const t = run.state.stacks[i];
    const names = t.map((c, j) => (pond.asleep.has(c) && j < t.length - 1 ? 'sleeping' : PALETTE[colour(c)].name)).reverse();
    b.setAttribute('aria-label', `Pad ${i + 1}: ${t.length ? names.join(', ') : 'empty'}${isOpen(run.state, i) ? '' : `, closed for ${run.state.locks[i] - run.state.popped} more leaps`}`);
    b.setAttribute('aria-pressed', pond.picked === i);
  });
}
function keep() {
  run.asleep = [...pond.asleep];
  save.run = { ...run, past: run.past.slice(-20) };
  commit();
}

function tapPad(i) {
  if (busy) { queued = i; pond.speed = 2.5; return; } // hurry up for quick fingers
  if (!run || !$('sheet').hidden || isWon(run.state)) return;
  const s = run.state, p = pond.picked;
  if (bullMode) return callBull(i);
  if (p === i) { pond.picked = -1; sfx.tap(); }
  else if (p >= 0 && canMove(s, p, i)) return move(p, i);
  else if (s.stacks[i].length && isOpen(s, i)) { pond.picked = i; sfx.tap(); sfx.buzz(6); }
  else if (s.stacks[i].length || p >= 0) { pond.nudge(p >= 0 ? p : i); sfx.nope(); }
  refresh();
}
const snapshot = () => ({ state: run.state, left: run.left, used: run.used });

async function move(from, to) {
  const res = play(run.state, from, to);
  run.past.push(snapshot());
  run.used++;
  if (run.left !== null) run.left += res.bonus - 1;
  await animate(res);
}
async function animate(res) {
  const before = run.state;
  run.state = res.state;
  busy = true; keep();
  refresh();
  await pond.playback(before, res.events, res.state);
  busy = false; pond.speed = 1;
  refresh(); coach();
  if (check()) return;
  keep();
  if (queued !== null) { const q = queued; queued = null; tapPad(q); }
}

/** Ends the attempt if it is won, out of moves, or has nowhere to hop. */
function check() {
  if (isWon(run.state)) { won(); return true; }
  if (run.left !== null && run.left <= 0) { outOfMoves(); return true; }
  if (!legalMoves(run.state).length) { stuck(); return true; }
  return false;
}

/** Levels 1 and 2 point at the next tap. */
function coach() {
  if (run.kind === 'level' && run.n <= 2 && !isWon(run.state)) pond.hint = solve(run.state).path?.[0] || null;
}

async function won() {
  const r = run, stars = starsFor(r.used);
  run.over = true; save.run = null;
  let flies, text;
  if (r.kind === 'daily') {
    const s = streak() + 1;
    if (save.daily.last !== day()) { save.daily = { last: day(), streak: s }; flies = 30 + Math.min(s, 7) * 10; } else flies = 0;
    text = `${s} day streak. You caught ${flies} flies.`;
  } else {
    const best = save.stars[r.n] || 0;
    flies = best ? Math.max(0, stars - best) * 5 : 10 + stars * 5;
    save.stars[r.n] = Math.max(best, stars);
    if (r.n === save.next) save.next++;
    text = flies ? `You caught ${flies} flies.` : 'You matched your best.';
  }
  save.flies += flies; commit();
  await pond.wait(520);
  if (run !== r) return;
  sfx.win(); sfx.buzz([30, 40, 30, 40, 60]);
  const more = r.kind === 'level' && r.n < LEVELS.length;
  sheet({
    stars, title: ['Pond cleared', 'Nicely done', 'Ribbiting!'][stars - 1], text,
    actions: [
      more && ['Next level', () => start('level', r.n + 1), true],
      !more && ['Back to the pond', () => show('home'), true],
      stars < 3 && r.kind === 'level' && ['Try for 3 stars', () => start('level', r.n)],
    ],
  });
}
function outOfMoves() {
  sfx.lose();
  const left = run.state.stacks.flat().length, can = save.flies >= PRICE.moves;
  sheet({
    title: 'Out of moves', text: `${left} frogs still on the pond. You have ${save.flies} flies.`,
    actions: [
      can && [`5 more moves for ${PRICE.moves} flies`, () => { save.flies -= PRICE.moves; run.left += 5; refresh(); keep(); check(); }, true],
      ['Try again', () => start(run.kind, run.n), !can],
    ],
  });
}
function stuck() {
  sfx.lose();
  sheet({
    title: 'Nowhere to hop', text: 'No frog can move from here.',
    actions: [
      run.past.length && ['Take back a move, free', () => undo(), true],
      ['Try again', () => start(run.kind, run.n), !run.past.length],
    ],
  });
}
function sheet({ stars, title, text, actions }) {
  $('sheetStars').innerHTML = stars ? [1, 2, 3].map(k => starSvg(k <= stars)).join('') : '';
  $('sheetTitle').textContent = title; $('sheetText').textContent = text;
  $('sheetActions').replaceChildren(...actions.filter(Boolean).map(([label, fn, main]) => {
    const b = document.createElement('button'); b.textContent = label; if (main) b.className = 'big';
    b.onclick = () => { $('sheet').hidden = true; fn(); };
    return b;
  }));
  $('sheet').hidden = false;
  $('sheetActions').firstChild.focus({ preventScroll: true, focusVisible: false });
}

/* ---------- boosters ---------- */
const afford = k => save.boosts[k] > 0 || save.flies >= PRICE[k];
function pay(k) { if (save.boosts[k] > 0) save.boosts[k]--; else save.flies -= PRICE[k]; }
function say(text) { $('tip').textContent = text; }

function undo() {
  const last = run.past.pop();
  Object.assign(run, last);
  const asleep = pond.asleep;
  pond.setState(run.state, asleep); layout(); refresh(); coach(); keep();
}
async function callBull(i) {
  const res = bullfrog(run.state, i);
  if (!res) { pond.nudge(i); sfx.nope(); return say('No match can reach that pad. Try another frog.'); }
  bullMode = false; say(''); pay('bull');
  run.past.push(snapshot());
  if (run.left !== null) run.left += res.bonus;
  await animate(res);
}
function hint() {
  const { path, exhausted } = solve(run.state, { limit: 30000 });
  if (!path) return say(exhausted ? 'This pond can’t be cleared from here. Take back a move.' : 'No clear path from here. Take back a move or two.');
  pay('hint'); pond.picked = -1; pond.hint = path[0];
  say(run.left !== null && path.length > run.left ? `Best route needs about ${path.length} moves. You have ${run.left}.` : 'Follow the arrow.');
  refresh(); keep();
}
$('boosts').onclick = e => {
  const kind = e.target.closest('button')?.dataset.boost;
  if (!kind || busy || !run || run.over) return;
  if (kind === 'retry') return start(run.kind, run.n);
  if (kind === 'bull' && bullMode) { bullMode = false; say(''); return refresh(); }
  if (!afford(kind)) { sfx.nope(); return say(`That costs ${PRICE[kind]} flies. You have ${save.flies}.`); }
  sfx.tap();
  if (kind === 'undo') { pay('undo'); undo(); }
  if (kind === 'hint') hint();
  if (kind === 'bull') { bullMode = true; pond.picked = -1; say('Pick a stack. Its top frog calls every match on the pond, for no moves.'); refresh(); }
};

/* ---------- wiring ---------- */
$('pads').onclick = e => { const b = e.target.closest('button'); if (b) tapPad(+b.dataset.i); };
$('playBtn').onclick = () => { sfx.tap(); if (save.run) resume(save.run); else if (save.next > LEVELS.length) show('map'); else start('level', save.next); };
$('dailyBtn').onclick = () => { sfx.tap(); if (save.run?.kind === 'daily' && save.run.n === dayNumber() % DAILY.length) resume(save.run); else start('daily', dayNumber() % DAILY.length); };
$('mapBtn').onclick = () => { sfx.tap(); show('map'); };
$('grid').onclick = e => { const n = +e.target.closest('button')?.dataset.n; if (n) { sfx.tap(); start('level', n); } };
function goBack() {
  if (document.body.dataset.screen === 'home') return false;
  if (!busy) { sfx.tap(); $('sheet').hidden = true; show('home'); }
}
$('back').onclick = goBack;
onBack(goBack);
$('soundBtn').onclick = () => { save.sound = !save.sound; sfx.setSound(save.sound); commit(); sfx.tap(); drawHome(); };
new ResizeObserver(layout).observe($('board'));
watchFold(layout);

sfx.setSound(save.sound);
if (save.run?.kind === 'daily' && save.run.n !== dayNumber() % DAILY.length) save.run = null; // yesterday's pond
show('home');
(function loop(now) {
  if (document.body.dataset.screen === 'game') pond.frame(now);
  else if (document.body.dataset.screen === 'home') drawHero($('hero'), now);
  requestAnimationFrame(loop);
})(performance.now());
