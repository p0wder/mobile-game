import { SUPERPOWERS, FORMS, superpower, evolve, makeState, play, bigMeow, storm, fly, canFly, canMove, legalMoves, isWon, isOpen, puppyAt, runColour, RAINBOW, colour } from './core.js';
import { solve } from './solver.js';
import { LEVELS, DAILY } from './levels.js';
import { PALETTE, catSprite, starSvg } from './art.js';
import { Garden, drawHero } from './garden.js';
import { save, commit, day, dayNumber, streak, PRICE, FULL } from './store.js';
import { watchFold } from './screen.js';
import { onBack } from './native.js';
import { POWERS, PACKS, prices, buy, openStore } from './shop.js';
import * as sfx from './sound.js';

const $ = id => document.getElementById(id);
const garden = new Garden($('garden'));
const GRACE = 2;     // moves without a combine before evolving starts over
let run = null;      // { kind, n, state, left, used, asleep, past }
let level = null;
let busy = false, queued = null;
let mode = null; // 'meow', 'storm', 'wings' or a coat number while the player picks a stack for that power

/* ---------- screens ---------- */
function show(screen) {
  document.body.dataset.screen = screen;
  if (screen === 'home') drawHome();
  if (screen === 'map') drawMap();
}
function drawHome() {
  const done = save.next > LEVELS.length;
  $('playBtn').textContent = save.run ? (save.run.kind === 'daily' ? 'Back to daily garden' : `Back to level ${save.run.n}`) : done ? 'Replay a level' : `Play level ${save.next}`;
  const today = save.daily.last === day(), s = streak();
  $('dailyBtn').disabled = today;
  $('dailyNote').textContent = today ? `Done. ${s} day streak` : s ? `${s} day streak` : 'New every day';
  $('mapNote').textContent = `${Object.values(save.stars).reduce((a, b) => a + b, 0)} of ${LEVELS.length * 3} stars`;
  document.querySelector('.fishCount').textContent = save.fish;
  $('bookNote').textContent = `${found()} of ${8 * FORMS.length} found`;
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

const gardenId = (kind, n) => `${kind}${n}`;

function start(kind, n) {
  level = findLevel(kind, n);
  const state = makeState(level);
  const free = !level.moves || save.endlessOn === gardenId(kind, n);
  run = { kind, n, sig: level.path, state, left: free ? null : level.moves, used: 0, score: 0, roll: 0, idle: 0, past: [], asleep: (level.sleep || []).map(([a, b]) => state.stacks[a][b]) };
  open();
}
function resume(r) {
  level = findLevel(r.kind, r.n);
  if (level?.path !== r.sig) return start(r.kind, level ? r.n : 1); // the level changed in an update
  run = r; open();
}
function open() {
  busy = false; queued = null; mode = null;
  $('sheet').hidden = true;
  show('game');
  garden.setState(run.state, new Set(run.asleep));
  layout();
  $('levelName').textContent = run.kind === 'daily' ? 'Daily garden' : `Level ${run.n}`;
  $('tip').textContent = tipFor();
  refresh(); coach(); keep(); check();
}
function tipFor() {
  if (level.tip) return level.tip;
  if (run.kind === 'daily') return 'Clear it before midnight to keep your streak.';
  const first = f => LEVELS.findIndex(f) + 1;
  if (run.n === first(l => l.locks)) return 'Yarn comes loose after that many groups have combined.';
  if (run.n === first(l => l.sleep)) return 'Sleeping kittens show their colour once nothing sits on them.';
  if (run.n === first(l => l.ice)) return 'Make four next door to melt the ice.';
  if (run.n === first(l => l.sinks)) return 'The gold cushion goes flat after that many landings. Kittens can still hop off.';
  if (run.n === first(l => l.puppy)) return 'The puppy blocks a stack, then trots on. The number is how many moves it stays.';
  if (run.n === first(l => l.stacks.join('').includes('8'))) return 'Rainbow kittens match any colour. One colour is a kitten short, so spend it there.';
  if (run.n === 3) return 'Combine kittens to charge the superpower for that coat. Ginger is ready: tap its face.';
  if (run.n === 4) return 'Every extra link in a chain gives you a move back.';
  if (run.n === 5) return 'Keep combining within 3 moves of the last one to evolve bigger cats.';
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
  $('score').textContent = run.score ? run.score.toLocaleString() : '';
  $('supers').hidden = run.kind === 'level' && run.n < 3;
  [...$('supers').children].forEach((b, coat) => {
    const have = Math.min(FULL, save.charge[coat]), ready = have === FULL;
    b.style.setProperty('--k', have / FULL); b.className = ready ? 'ready' : ''; b.setAttribute('aria-pressed', mode === coat);
    b.setAttribute('aria-label', `${PALETTE[coat].name}: ${SUPERPOWERS[coat].name}, ${ready ? 'ready' : `${have} of ${FULL}`}`);
  });
  for (const b of document.querySelectorAll('[data-boost]')) {
    const kind = b.dataset.boost, tag = b.querySelector('i');
    if (tag) { const have = save.boosts[kind]; tag.textContent = have || PRICE[kind]; tag.className = have ? '' : 'cost'; b.setAttribute('aria-label', `${b.querySelector('span').textContent}, ${have ? `${have} left` : `costs ${PRICE[kind]} fish`}`); }
    if (kind === 'undo') b.disabled = !run.past.length;
    if (kind === 'meow') b.setAttribute('aria-pressed', mode === 'meow');
    if (kind === 'powers') b.setAttribute('aria-pressed', mode === 'storm' || mode === 'wings');
  }
  aim();
  labelPads();
}
function aim() {
  const p = garden.picked;
  const ok = typeof mode === 'number' ? (s, a, b) => superpower(s, mode, a, b) : mode === 'wings' ? canFly : canMove;
  const all = run.state.stacks.map((_, i) => i);
  garden.targets = new Set(p >= 0 ? all.filter(i => ok(run.state, p, i)) : typeof mode === 'number' && SUPERPOWERS[mode].pads === 1 ? all.filter(i => superpower(run.state, mode, i)) : []);
}
function layout() {
  if (document.body.dataset.screen !== 'game' || !run) return;
  garden.resize();
  if (!garden.base) return;
  const n = run.state.stacks.length, host = $('pads');
  while (host.children.length > n) host.lastChild.remove();
  while (host.children.length < n) { const b = document.createElement('button'); b.dataset.i = host.children.length; host.append(b); }
  [...host.children].forEach((b, i) => { const r = garden.box(i); b.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`; });
}
function padNotes(i) {
  const s = run.state, need = s.locks[i] - s.popped;
  return (need > 0 ? `, tied with yarn for ${need} more groups` : '') + (s.ice[i] ? ', frozen' : '') + (puppyAt(s) === i ? ', blocked by the puppy' : '')
    + (s.sinks[i] === 0 ? ', flat' : s.sinks[i] > 0 ? `, goes flat after ${s.sinks[i]} landings` : '');
}
function labelPads() {
  [...$('pads').children].forEach((b, i) => {
    const t = run.state.stacks[i];
    const names = t.map((c, j) => (garden.asleep.has(c) && j < t.length - 1 ? 'sleeping' : PALETTE[colour(c)].name)).reverse();
    b.setAttribute('aria-label', `Cushion ${i + 1}: ${t.length ? names.join(', ') : 'empty'}${padNotes(i)}`);
    b.setAttribute('aria-pressed', garden.picked === i);
  });
}
function keep() {
  run.asleep = [...garden.asleep];
  save.run = { ...run, past: run.past.slice(-20) };
  commit();
}

function tapPad(i) {
  if (busy) { queued = i; garden.speed = 2.5; return; } // hurry up for quick fingers
  if (!run || !$('sheet').hidden || isWon(run.state)) return;
  const s = run.state, p = garden.picked;
  if (mode === 'meow') return callMeow(i);
  if (mode === 'storm') return callStorm(i);
  if (mode === 'wings') return takeWing(i);
  if (mode !== null) return aimSuper(i);
  if (p === i) { garden.picked = -1; sfx.tap(); }
  else if (p >= 0 && canMove(s, p, i)) return move(p, i);
  else if (s.stacks[i].length && isOpen(s, i)) { garden.picked = i; sfx.tap(); }
  else if (s.stacks[i].length || p >= 0) { garden.nudge(p >= 0 ? p : i); sfx.nope(); }
  refresh();
}
const snapshot = () => ({ state: run.state, left: run.left, used: run.used, score: run.score, roll: run.roll, idle: run.idle, charge: save.charge.slice() });

async function move(from, to) {
  const res = play(run.state, from, to);
  run.past.push(snapshot());
  run.used++;
  if (run.left !== null) run.left += res.bonus - 1;
  if (res.chain) run.idle = 0;
  else if (++run.idle > GRACE) run.roll = 0;
  await animate(res);
  if (run.over || !$('sheet').hidden || mode !== null) return;
  if (run.roll) {
    const f = FORMS[Math.min(run.roll, FORMS.length - 1)], n = GRACE + 1 - run.idle;
    say(`Combine ${n > 1 ? `within ${n} moves` : 'on your next move'} for a ${f.name}, +${f.points}.`);
  } else if ($('tip').textContent.startsWith('Combine ')) say('');
}
async function animate(res) {
  const before = run.state, { roll, points, groups } = evolve(res.events, run.roll);
  run.roll = roll; run.score += points;
  for (const { coat, form } of groups) {
    if (coat === RAINBOW) continue;
    save.charge[coat] = Math.min(FULL, save.charge[coat] + 1);
    save.found[coat] = [...new Set([...(save.found[coat] || []), form])];
  }
  run.state = res.state;
  busy = true; keep();
  refresh();
  await garden.playback(before, res.events, res.state);
  busy = false; garden.speed = 1;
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
  if (run.kind === 'level' && run.n <= 2 && !isWon(run.state)) garden.hint = solve(run.state).path?.[0] || null;
}

async function won() {
  const r = run, stars = starsFor(r.used);
  run.over = true; save.run = null; save.endlessOn = '';
  let fish, text;
  if (r.kind === 'daily') {
    const s = streak() + 1;
    if (save.daily.last !== day()) { save.daily = { last: day(), streak: s }; fish = 30 + Math.min(s, 7) * 10; } else fish = 0;
    text = `${s} day streak. You caught ${fish} fish.`;
  } else {
    const had = save.stars[r.n] || 0;
    fish = had ? Math.max(0, stars - had) * 5 : 10 + stars * 5;
    save.stars[r.n] = Math.max(had, stars);
    if (r.n === save.next) save.next++;
    text = fish ? `You caught ${fish} fish.` : 'You matched your best.';
  }
  const best = save.best[r.n] || 0, level = r.kind === 'level';
  if (level) save.best[r.n] = Math.max(best, r.score);
  text = `${r.score.toLocaleString()} points${level && best && r.score > best ? ', a new best' : ''}. ${text}`;
  save.fish += fish; commit();
  await garden.wait(520);
  if (run !== r) return;
  sfx.win();
  const more = r.kind === 'level' && r.n < LEVELS.length;
  sheet({
    stars, title: ['Garden cleared', 'Nicely done', 'Purrfect!'][stars - 1], text,
    actions: [
      more && ['Next level', () => start('level', r.n + 1), true],
      !more && ['Done', () => show('home'), true],
      stars < 3 && r.kind === 'level' && ['Try for 3 stars', () => start('level', r.n)],
    ],
  });
}
function outOfMoves() {
  sfx.lose();
  const left = run.state.stacks.flat().length, can = save.fish >= PRICE.moves;
  sheet({
    title: 'Out of moves', text: `${left} kittens still in the garden. You have ${save.fish} fish.`,
    actions: [
      can && [`5 more moves for ${PRICE.moves} fish`, () => { save.fish -= PRICE.moves; run.left += 5; refresh(); keep(); check(); }, true],
      ['Use a power', openPowers],
      ['Try again', () => start(run.kind, run.n), !can],
    ],
  });
}
function stuck() {
  sfx.lose();
  sheet({
    title: 'Nowhere to hop', text: 'No kitten can move from here.',
    actions: [
      run.past.length && ['Take back a move, free', () => undo(), true],
      ['Use a power', openPowers],
      ['Try again', () => start(run.kind, run.n), !run.past.length],
    ],
  });
}
function sheet({ stars, title, text = '', actions, list = '' }) {
  $('sheetStars').innerHTML = stars ? [1, 2, 3].map(k => starSvg(k <= stars)).join('') : '';
  $('sheetTitle').textContent = title; $('sheetText').textContent = text; $('sheetText').hidden = !text;
  $('sheetList').innerHTML = list; $('sheet').firstElementChild.classList.toggle('wide', !!list);
  $('sheetActions').replaceChildren(...actions.filter(Boolean).map(([label, fn, main]) => {
    const b = document.createElement('button'); b.textContent = label; if (main) b.className = 'big';
    b.onclick = () => { $('sheet').hidden = true; fn(); };
    return b;
  }));
  $('sheet').hidden = false;
  $('sheetActions').firstChild.focus({ preventScroll: true, focusVisible: false });
}

/* ---------- boosters ---------- */
const afford = k => save.boosts[k] > 0 || save.fish >= PRICE[k];
function pay(k) { if (save.boosts[k] > 0) save.boosts[k]--; else save.fish -= PRICE[k]; }
function say(text) { $('tip').textContent = text; }

function undo() {
  const last = run.past.pop();
  const { charge, ...rest } = last;
  Object.assign(run, rest); if (charge) save.charge = charge;
  const asleep = garden.asleep;
  garden.setState(run.state, asleep); layout(); refresh(); coach(); keep();
}
async function callMeow(i) {
  const res = bigMeow(run.state, i);
  if (!res) { garden.nudge(i); sfx.nope(); return say('No match can reach that stack. Try another kitten.'); }
  mode = null; say(''); pay('meow');
  run.past.push(snapshot());
  if (run.left !== null) run.left += res.bonus;
  await animate(res);
}
function hint() {
  const { path, exhausted } = solve(run.state, { limit: 30000 });
  if (!path) return say(exhausted ? 'This garden can’t be cleared from here. Take back a move.' : 'No clear path from here. Take back a move or two.');
  pay('hint'); garden.picked = -1; garden.hint = path[0];
  say(run.left !== null && path.length > run.left ? `Best route needs about ${path.length} moves. You have ${run.left}.` : 'Follow the arrow.');
  refresh(); keep();
}
$('boosts').onclick = e => {
  const kind = e.target.closest('button')?.dataset.boost;
  if (!kind || busy || !run || run.over) return;
  if (kind === 'retry') return start(run.kind, run.n);
  if (mode !== null) { const same = mode === kind || (kind === 'powers' && (mode === 'storm' || mode === 'wings')); mode = null; garden.picked = -1; say(''); refresh(); if (same) return; }
  if (kind === 'powers') { sfx.tap(); return openPowers(); }
  if (!afford(kind)) { sfx.nope(); return say(`That costs ${PRICE[kind]} fish. You have ${save.fish}.`); }
  sfx.tap();
  if (kind === 'undo') { pay('undo'); undo(); }
  if (kind === 'hint') hint();
  if (kind === 'meow') { mode = 'meow'; garden.picked = -1; say('Pick a stack. Its top kitten calls every match in the garden, for no moves.'); refresh(); }
};

/* ---------- superpowers: one for each coat ---------- */
$('supers').replaceChildren(...SUPERPOWERS.map((_, coat) => {
  const b = document.createElement('button'), cv = catSprite(coat, 'calm', 120);
  const face = document.createElement('canvas'); face.width = face.height = 120;
  face.getContext('2d').drawImage(cv, 0, 0); b.append(face);
  b.onclick = () => tapSuper(coat);
  return b;
}));
function tapSuper(coat) {
  if (busy || !run || run.over) return;
  const p = SUPERPOWERS[coat], need = FULL - save.charge[coat];
  garden.picked = -1;
  if (mode === coat) { mode = null; say(''); return refresh(); }
  mode = null;
  if (need > 0) { sfx.meow(coat); say(`${p.name}: ${p.text} Combine ${need} more ${PALETTE[coat].name} ${need === 1 ? 'group' : 'groups'} to charge it.`); return refresh(); }
  if (p.moves && run.left === null) { sfx.nope(); say('This garden has no move limit. Save it for later.'); return refresh(); }
  if (!p.pads) return useSuper(coat);
  sfx.meow(coat); mode = coat;
  say(`${p.name}: ${p.text} ${p.pads === 2 ? 'Pick two stacks.' : 'Pick a stack.'}`);
  refresh();
}
function aimSuper(i) {
  const p = garden.picked;
  if (SUPERPOWERS[mode].pads === 1) return useSuper(mode, i);
  if (p < 0 && run.state.stacks[i].length && isOpen(run.state, i)) { garden.picked = i; sfx.tap(); return refresh(); }
  if (p === i) { garden.picked = -1; sfx.tap(); return refresh(); }
  if (p < 0) { garden.nudge(i); return sfx.nope(); }
  useSuper(mode, p, i);
}
async function useSuper(coat, a, b) {
  const res = superpower(run.state, coat, a, b), p = SUPERPOWERS[coat];
  if (!res) { if (a >= 0) garden.nudge(a); sfx.nope(); return say(`${p.name} would change nothing there.`); }
  run.past.push(snapshot());
  save.charge[coat] = 0; mode = null; say('');
  if (run.left !== null) run.left += res.bonus + (p.moves || 0);
  sfx.meow(coat);
  await animate(res);
}

/* ---------- cat book ---------- */
const found = () => Object.values(save.found).reduce((n, f) => n + f.length, 0);
function openBook() {
  sheet({
    title: 'Cat book', text: 'Combine four alike for a cat. Combine again within 3 moves and the next one is bigger.',
    list: SUPERPOWERS.map((p, coat) => `<h3>${PALETTE[coat].name[0].toUpperCase()}${PALETTE[coat].name.slice(1)}</h3><p class="left"><b>${p.name}.</b> ${p.text}</p><div class="book">${FORMS.map((f, k) => {
      const have = save.found[coat]?.includes(k + 1);
      return `<canvas width="120" height="120" data-cat="${coat},${k + 1}" class="${have ? '' : 'no'}" role="img" aria-label="${have ? f.name : 'Not found yet'}"></canvas>`;
    }).join('')}</div>`).join(''),
    actions: [['Done', () => show('home'), true]],
  });
  for (const cv of $('sheetList').querySelectorAll('canvas')) { const [coat, form] = cv.dataset.cat.split(',').map(Number); cv.getContext('2d').drawImage(catSprite(coat, 'calm', 120, form), 0, 0); }
  $('sheet').firstElementChild.scrollTop = 0;
}

/* ---------- powers, shop, settings ---------- */
const row = (name, text, button) => `<div class="row"><div><b>${name}</b><span>${text}</span></div>${button}</div>`;

function openPowers() {
  sheet({
    title: 'Powers',
    list: Object.entries(POWERS).map(([id, p]) => {
      const n = save.powers[id], off = id === 'endless' && run.left === null;
      return row(p.name, off ? 'This garden already has no move limit.' : p.text, off ? '' : n ? `<button data-power="${id}">Use<br>${n} left</button>` : `<button data-shop>Get more</button>`);
    }).join(''),
    actions: [['Back to the garden', () => check()], ['Shop', () => openShop(openPowers)]],
  });
}
function usePower(id) {
  $('sheet').hidden = true; garden.picked = -1;
  if (id === 'endless') {
    save.powers.endless--; save.endlessOn = gardenId(run.kind, run.n);
    run.left = null; run.past.forEach(p => { p.left = null; });
    sfx.win(); say('Take all the moves you like.');
    refresh(); keep(); check();
  } else {
    mode = id;
    say(id === 'storm' ? 'Pick a stack. Every kitten matching its top one dashes off.' : 'Pick any stack, then any cushion with room.');
    refresh();
  }
}
async function callStorm(i) {
  const t = run.state.stacks[i], col = runColour(t), res = t.length && storm(run.state, col);
  if (!res) { garden.nudge(i); sfx.nope(); return say(t.length ? 'Pick a stack with a colour on top, not a rainbow.' : 'Pick a stack with kittens on it.'); }
  mode = null; say(''); save.powers.storm--;
  run.past = []; // zoomies can't be taken back, so undo never loses one
  await animate(res);
}
async function takeWing(i) {
  const p = garden.picked;
  if (p < 0 || p === i) { garden.picked = p === i || !run.state.stacks[i].length ? -1 : i; sfx.tap(); return refresh(); }
  const res = fly(run.state, p, i);
  if (!res) { garden.nudge(p); sfx.nope(); return say('That cushion is full.'); }
  mode = null; say(''); save.powers.wings--;
  run.past = [];
  if (run.left !== null) run.left += res.bonus;
  await animate(res);
}

async function openShop(back = () => show('home')) {
  const draw = (cost, note) => sheet({
    title: 'Shop', text: note,
    list: PACKS.map((p, i) => row(p.name, p.note || POWERS[Object.keys(p.gives)[0]].text, cost[p.id] ? `<button class="pay" data-pack="${i}">${cost[p.id]}</button>` : '')).join('')
      + `<p>You have ${save.powers.wings} wings, ${save.powers.storm} zoomies and ${save.powers.endless} nine lives.</p>`,
    actions: [['Done', back]],
  });
  const web = !globalThis.Capacitor?.isNativePlatform?.(), usual = 'Every garden can be cleared without these.';
  draw({}, 'Opening the shop…');
  const cost = await prices(), note = web ? 'Test version: packs are free here and no money is taken.' : Object.keys(cost).length ? usual : 'The shop can’t be reached right now.';
  if ($('sheetTitle').textContent !== 'Shop' || $('sheet').hidden) return;
  draw(cost, note);
  $('sheetList').onclick = async e => {
    const b = e.target.closest('[data-pack]');
    if (!b || b.disabled) return;
    b.disabled = true;
    const pack = PACKS[b.dataset.pack], result = await buy(pack);
    if (result === 'bought') sfx.win();
    draw(cost, result === 'bought' ? `${pack.name} added.` : result === 'waiting' ? 'Waiting for the payment to be approved. It will appear when it is.' : note);
  };
}
function openSettings() {
  const names = { music: ['Music', 'Slow, quiet, and never quite the same'], sound: ['Sounds', 'Meows, purrs and roars'], buzz: ['Vibration', 'A light tap as kittens land and combine'] };
  const draw = () => sheet({
    title: 'Settings',
    list: Object.entries(names).map(([k, [n, t]]) => row(n, t, `<button data-set="${k}" aria-pressed="${save[k]}" aria-label="${n}">${save[k] ? 'On' : 'Off'}</button>`)).join(''),
    actions: [['Done', () => show('home'), true]],
  });
  draw();
  $('sheetList').onclick = e => {
    const k = e.target.closest('[data-set]')?.dataset.set;
    if (!k) return;
    save[k] = !save[k]; commit(); sfx.setAudio(save); sfx.tap(); draw();
  };
}
$('sheet').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b?.dataset.power) usePower(b.dataset.power);
  if (b && 'shop' in b.dataset) openShop(openPowers);
});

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
$('shopBtn').onclick = () => { sfx.tap(); openShop(); };
$('bookBtn').onclick = () => { sfx.tap(); openBook(); };
$('setBtn').onclick = () => { sfx.tap(); openSettings(); };
new ResizeObserver(layout).observe($('board'));
watchFold(layout);

sfx.setAudio(save);
openStore(() => { if (document.body.dataset.screen === 'home') drawHome(); });
if (save.run?.kind === 'daily' && save.run.n !== dayNumber() % DAILY.length) save.run = null; // yesterday's garden
show('home');
(function loop(now) {
  if (document.body.dataset.screen === 'game') garden.frame(now);
  else if (document.body.dataset.screen === 'home') drawHero($('hero'), now);
  requestAnimationFrame(loop);
})(performance.now());
