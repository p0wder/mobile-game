// Kittenpile rules. Pure functions, no DOM: shared by the game, the level generator and the tests.
//
// A state is { stacks, locks, popped, ice, sinks, puppy, turn }.
//   stacks: array of arrays, bottom to top. The low 4 bits of a cell are its colour;
//           the rest is an id the renderer uses to follow a kitten around.
//   locks:  locks[i] = groups that must leap before stack i opens (0 = open)
//   popped: groups of four that have leapt so far
//   ice:    ice[i] = true while stack i is frozen; a leap next door thaws it
//   sinks:  sinks[i] = hops pad i can still take (-1 = no limit)
//   puppy:  null or { row, every }: it blocks one stack and slides along every few moves
//   turn:   moves played, which is what the puppy follows

export const CAP = 6;
export const GROUP = 4;
export const ROW = 4; // stacks per row; "next door" never wraps between rows

export const RAINBOW = 8; // matches every colour

export const colour = c => c & 15;
export const makeCell = (col, id) => col | (id << 4);

const each = (level, given, none) => level.stacks.map((_, i) => given?.[i] ?? none);

export function makeState(level) {
  let id = 1;
  return {
    stacks: level.stacks.map(s => [...s].map(ch => makeCell(parseInt(ch, 16), id++))),
    locks: each(level, level.locks, 0),
    popped: 0,
    ice: each(level, level.ice, false),
    sinks: each(level, level.sinks, -1),
    puppy: level.puppy || null,
    turn: 0,
  };
}

export const clone = s => ({ ...s, stacks: s.stacks.map(t => t.slice()), ice: s.ice.slice(), sinks: s.sinks.slice() });
export const isWon = s => s.stacks.every(t => t.length === 0);

/** The stack the puppy is on, or -1. It goes along its row and back again. */
export function puppyAt(s, turn = s.turn) {
  if (!s.puppy) return -1;
  const start = s.puppy.row * ROW, last = Math.min(ROW, s.stacks.length - start) - 1;
  const step = Math.floor(turn / s.puppy.every) % (2 * last);
  return start + (step <= last ? step : 2 * last - step);
}
/** Moves before the puppy trots on. */
export const puppyWait = s => s.puppy.every - (s.turn % s.puppy.every);
export const isOpen = (s, i) => s.locks[i] <= s.popped && !s.ice[i] && puppyAt(s) !== i;

/** The colour of the run on top, or RAINBOW if it is all rainbow. */
export function runColour(t) {
  for (let i = t.length - 1; i >= 0; i--) if (colour(t[i]) !== RAINBOW) return colour(t[i]);
  return RAINBOW;
}
/** How many kittens at the top count as one colour. */
export function topRun(t) {
  const c = runColour(t);
  let n = 0;
  while (n < t.length && (colour(t[t.length - 1 - n]) === c || colour(t[t.length - 1 - n]) === RAINBOW)) n++;
  return n;
}
function rainbowsOnTop(t) {
  let n = 0;
  while (n < t.length && colour(t[t.length - 1 - n]) === RAINBOW) n++;
  return n;
}

/** How many kittens would go from a to b, going by colour and room. Rainbows may go alone. */
function fits(a, b) {
  if (!a.length || b.length >= CAP) return 0;
  const from = runColour(a), to = runColour(b), room = CAP - b.length;
  if (!b.length || from === to || from === RAINBOW || to === RAINBOW) return Math.min(topRun(a), room);
  return Math.min(rainbowsOnTop(a), room);
}

export const canMove = (s, from, to) =>
  from !== to && isOpen(s, from) && isOpen(s, to) && s.sinks[to] !== 0 && fits(s.stacks[from], s.stacks[to]) > 0;

export function legalMoves(s) {
  const out = [];
  for (let a = 0; a < s.stacks.length; a++)
    for (let b = 0; b < s.stacks.length; b++) if (canMove(s, a, b)) out.push([a, b]);
  return out;
}

/** Stacks beside i in the same row, left first. */
export function neighbours(i, count) {
  const out = [];
  if (i % ROW > 0) out.push(i - 1);
  if (i % ROW < ROW - 1 && i + 1 < count) out.push(i + 1);
  return out;
}

function shift(s, from, to, n) {
  const a = s.stacks[from], cells = a.splice(a.length - n, n);
  s.stacks[to].push(...cells);
  return cells;
}

/**
 * Play a move. Returns the new state and the ordered events, for animation.
 *
 * After the hop, if the target has four alike on top they leap away. The kitten
 * uncovered beneath them calls: matching kittens on top of the stacks next door
 * hop over. If that makes four, it happens again. Each extra leap is a chain.
 */
export function play(state, from, to) {
  if (!canMove(state, from, to)) return null;
  const s = clone(state), events = [];
  events.push({ type: 'hop', from, to, cells: shift(s, from, to, fits(s.stacks[from], s.stacks[to])) });
  if (s.sinks[to] > 0) events.push({ type: 'sink', at: to, left: --s.sinks[to] });
  const chain = settle(s, to, events);
  const was = puppyAt(s);
  s.turn++;
  if (puppyAt(s) !== was) events.push({ type: 'trot', from: was, to: puppyAt(s) });
  return done(s, events, chain);
}
const done = (state, events, chain) => ({ state, events, chain, bonus: Math.max(0, chain - 1) });

/* ---------- boosters and powers: none of these use a turn ---------- */

/** Big meow: the top kitten of one stack calls matches from the whole garden, not just next door. */
export function bigMeow(state, at) {
  if (!state.stacks[at].length || !isOpen(state, at)) return null;
  const s = clone(state), calls = gather(s, at, s.stacks.keys());
  if (!calls.length) return null;
  const events = [{ type: 'call', at, calls }];
  return done(s, events, settle(s, at, events));
}

/** Wings: the top run flies to any pad with room, whatever is in the way. */
export const canFly = (s, from, to) => from !== to && s.stacks[from].length > 0 && s.stacks[to].length < CAP;
export function fly(state, from, to) {
  if (!canFly(state, from, to)) return null;
  const s = clone(state), n = Math.min(topRun(s.stacks[from]), CAP - s.stacks[to].length);
  const events = [{ type: 'hop', from, to, cells: shift(s, from, to, n) }];
  return done(s, events, settle(s, to, events));
}

/** Storm: every kitten of one colour leaves at once, however deep, with any rainbows needed to make up fours. */
export function storm(state, col) {
  const s = clone(state), all = s.stacks.flat(), hit = new Set(all.filter(c => colour(c) === col));
  if (!hit.size || col === RAINBOW) return null;
  const short = (GROUP - (hit.size % GROUP)) % GROUP;
  all.filter(c => colour(c) === RAINBOW).slice(0, short).forEach(c => hit.add(c));
  const events = [{ type: 'storm', cells: [...hit] }], touched = [];
  s.stacks.forEach((t, i) => { const left = t.filter(c => !hit.has(c)); if (left.length < t.length) touched.push(i); s.stacks[i] = left; });
  for (let k = 0; k < Math.floor(hit.size / GROUP); k++) count(s, events);
  for (const i of touched) thaw(s, i, events, true);
  let chain = 0;
  s.stacks.forEach((_, i) => { if (isOpen(s, i)) chain += settle(s, i, events); });
  return done(s, events, chain);
}

/**
 * Each coat's own superpower. pads: how many stacks the player picks for it.
 * The number of each coat stays the same, or one becomes a rainbow, so groups of four always add up.
 */
export const SUPERPOWERS = [
  { name: 'Pounce', pads: 2, text: 'One top kitten jumps to any cushion with room.' },
  { name: 'Sunbeam', pads: 0, text: 'Melts ice, loosens yarn, plumps cushions and sends the puppy home.' },
  { name: 'Swap', pads: 2, text: 'The top kittens of two stacks trade places.' },
  { name: 'Chill', pads: 0, text: 'Gives you 4 extra moves.', moves: 4 },
  { name: 'Groom', pads: 1, text: 'Tidies one stack so matching kittens sit together.' },
  { name: 'Magic', pads: 1, text: 'Turns a top kitten into a rainbow.' },
  { name: 'Somersault', pads: 1, text: 'Flips a stack upside down.' },
  { name: 'Shadow', pads: 1, text: 'The bottom kitten sneaks up to the top.' },
];
/** Returns a result like play(), or null if it would do nothing there. */
export function superpower(state, coat, a, b) {
  const s = clone(state), events = [], pads = SUPERPOWERS[coat].pads;
  if (pads > 0 && !(s.stacks[a]?.length && isOpen(s, a))) return null;
  if (pads > 1 && (a === b || !isOpen(s, b))) return null;
  const A = s.stacks[a], B = s.stacks[b], look = t => t.map(colour).join(), before = s.stacks.map(look), touched = [a, b].slice(0, pads);
  switch (coat) {
    case 0: if (B.length >= CAP) return null; B.push(A.pop()); break;
    case 1:
      if (!s.ice.includes(true) && !s.puppy && s.sinks.every(n => n < 0) && s.locks.every(n => n <= s.popped)) return null;
      s.ice.fill(false); s.sinks.fill(-1); s.puppy = null; s.locks = s.locks.map(() => 0);
      events.push({ type: 'sunbeam' });
      break;
    case 2: { if (!B.length) return null; const x = A.pop(); A.push(B.pop()); B.push(x); break; }
    case 3: events.push({ type: 'chill' }); break;
    case 4: { // the coat on top stays on top; rainbows sit just beneath it
      const top = runColour(A), first = c => (colour(c) === top ? 99 : colour(c) === RAINBOW ? 98 : A.findIndex(x => colour(x) === colour(c)));
      const order = new Map(A.map(c => [c, first(c)]));
      A.sort((x, y) => order.get(x) - order.get(y)); break;
    }
    case 5: { const old = A[A.length - 1]; if (colour(old) === RAINBOW) return null; const cell = (old & ~15) | RAINBOW; A[A.length - 1] = cell; events.push({ type: 'magic', at: a, old, cell }); break; }
    case 6: A.reverse(); break;
    case 7: A.push(A.shift()); break;
  }
  if (pads && s.stacks.every((t, i) => look(t) === before[i])) return null;
  if (pads && coat !== 5) events.push({ type: 'rearrange', stacks: touched.map(i => [i, s.stacks[i].slice()]) });
  let chain = 0;
  for (const i of touched) chain += settle(s, i, events);
  return done(s, events, chain);
}

/* ---------- evolving ---------- */

/** What four combined kittens turn into, and the points for it. */
export const FORMS = [
  { name: 'Cat', points: 100 }, { name: 'Lynx', points: 250 }, { name: 'Leopard', points: 500 },
  { name: 'Tiger', points: 1000 }, { name: 'Lion', points: 2000 }, { name: 'Sabretooth', points: 4000 },
];
/**
 * Every group evolves one step further than the last: roll counts the groups so far, and the game
 * resets it when the player goes too long without one. Marks each leap event with its form; returns the new roll, points and groups per coat.
 */
export function evolve(events, roll) {
  let points = 0; const groups = [];
  for (const e of events) {
    if (e.type === 'storm') points += Math.floor(e.cells.length / GROUP) * FORMS[0].points;
    if (e.type !== 'leap') continue;
    e.form = Math.min(FORMS.length, ++roll);
    points += FORMS[e.form - 1].points;
    groups.push({ coat: runColour(e.cells), form: e.form });
  }
  return { roll, points, groups };
}

/* ---------- what happens after kittens land ---------- */

function count(s, events) {
  s.popped++;
  s.locks.forEach((need, i) => { if (need === s.popped) events.push({ type: 'unlock', at: i }); });
}
function thaw(s, at, events, self = false) {
  for (const i of [...(self ? [at] : []), ...neighbours(at, s.stacks.length)])
    if (s.ice[i]) { s.ice[i] = false; events.push({ type: 'thaw', at: i }); }
}
function gather(s, at, from) {
  const calls = [];
  for (const n of from) {
    if (n === at || !isOpen(s, n)) continue;
    const k = fits(s.stacks[n], s.stacks[at]);
    if (k) calls.push({ from: n, cells: shift(s, n, at, k) });
  }
  return calls;
}
function settle(s, at, events) {
  const t = s.stacks[at];
  let chain = 0;
  while (t.length && topRun(t) >= GROUP) {
    chain++;
    events.push({ type: 'leap', at, cells: t.splice(t.length - GROUP, GROUP), chain });
    count(s, events);
    thaw(s, at, events);
    if (!t.length || topRun(t) >= GROUP) continue;
    const calls = gather(s, at, neighbours(at, s.stacks.length));
    if (calls.length) events.push({ type: 'call', at, calls });
  }
  return chain;
}
