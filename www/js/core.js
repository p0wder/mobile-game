// Frogpile rules. Pure functions, no DOM: shared by the game, the level generator and the tests.
//
// A state is { stacks, locks, popped }.
//   stacks: array of arrays, bottom to top. The low 4 bits of a cell are its colour;
//           the rest is an id the renderer uses to follow a frog around.
//   locks:  locks[i] = groups that must leap before stack i opens (0 = open)
//   popped: groups of four that have leapt so far

export const CAP = 6;
export const GROUP = 4;
export const ROW = 4; // stacks per row; "next door" never wraps between rows

export const colour = c => c & 15;
export const makeCell = (col, id) => col | (id << 4);

export function makeState(level) {
  let id = 1;
  return {
    stacks: level.stacks.map(s => [...s].map(ch => makeCell(parseInt(ch, 16), id++))),
    locks: level.stacks.map((_, i) => (level.locks && level.locks[i]) || 0),
    popped: 0,
  };
}

export const clone = s => ({ stacks: s.stacks.map(t => t.slice()), locks: s.locks, popped: s.popped });
export const isOpen = (s, i) => s.locks[i] <= s.popped;
export const isWon = s => s.stacks.every(t => t.length === 0);

/** How many frogs of one colour sit together at the top. */
export function topRun(t) {
  let n = 0;
  while (n < t.length && colour(t[t.length - 1 - n]) === colour(t[t.length - 1])) n++;
  return n;
}

export function canMove(s, from, to) {
  if (from === to) return false;
  const a = s.stacks[from], b = s.stacks[to];
  if (!a.length || b.length >= CAP || !isOpen(s, from) || !isOpen(s, to)) return false;
  return !b.length || colour(a[a.length - 1]) === colour(b[b.length - 1]);
}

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

function shift(s, from, to) {
  const a = s.stacks[from], b = s.stacks[to];
  const n = Math.min(topRun(a), CAP - b.length);
  const cells = a.splice(a.length - n, n);
  b.push(...cells);
  return cells;
}

/**
 * Play a move. Returns the new state and the ordered events, for animation.
 *
 * After the hop, if the target has four alike on top they leap away. The frog
 * uncovered beneath them calls: matching frogs on top of the stacks next door
 * hop over. If that makes four, it happens again. Each extra leap is a chain.
 */
export function play(state, from, to) {
  if (!canMove(state, from, to)) return null;
  const s = clone(state);
  const events = [{ type: 'hop', from, to, cells: shift(s, from, to) }];
  return settle(s, to, events);
}

/** Bullfrog booster: the top frog of one stack calls matches from the whole pond, not just next door. */
export function bullfrog(state, at) {
  if (!state.stacks[at].length || !isOpen(state, at)) return null;
  const s = clone(state);
  const calls = gather(s, at, s.stacks.keys());
  return calls.length ? settle(s, at, [{ type: 'call', at, calls }]) : null;
}

function gather(s, at, from) {
  const t = s.stacks[at], calls = [];
  for (const n of from) {
    const o = s.stacks[n];
    if (n !== at && o.length && t.length < CAP && isOpen(s, n) && colour(o[o.length - 1]) === colour(t[t.length - 1]))
      calls.push({ from: n, cells: shift(s, n, at) });
  }
  return calls;
}

function settle(s, at, events) {
  const t = s.stacks[at];
  let chain = 0;
  while (t.length && topRun(t) >= GROUP) {
    chain++;
    events.push({ type: 'leap', at, cells: t.splice(t.length - GROUP, GROUP), chain });
    s.popped++;
    s.locks.forEach((need, i) => { if (need === s.popped) events.push({ type: 'unlock', at: i }); });
    if (!t.length || topRun(t) >= GROUP) continue;
    const calls = gather(s, at, neighbours(at, s.stacks.length));
    if (calls.length) events.push({ type: 'call', at, calls });
  }
  return { state: s, events, chain, bonus: Math.max(0, chain - 1) };
}
