// The rules, as pure functions on a plain-JSON state. No drawing, no clock, no Math.random.
//
// The board is 8 by 8. Each cell holds 0, or a body number * 8 + colour. Cells with the same
// body number belong to one block, and a block slides as one rigid shape when the board is tipped.
export const N = 8, SLOTS = 3, MAX_TIPS = 3, GRACE = 3;
// Lines needed for the next tip. Each one costs a little more, so every game has an end.
// Tuned with tools/simulate.mjs.
export const tipCost = s => Math.min(40, 4 + 2 * s.earned);
export const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

const parse = rows => rows.split('/').flatMap((r, y) => [...r].flatMap((c, x) => (c === '#' ? [[x, y]] : [])));
// Every way up of each shape is its own entry, because pieces can't be rotated. [picture, size class, colour]
export const SHAPES = [
  ['#', 0, 1], ['##', 0, 1], ['#/#', 0, 1],
  ['###', 1, 2], ['#/#/#', 1, 2], ['##/#.', 1, 3], ['##/.#', 1, 3], ['#./##', 1, 3], ['.#/##', 1, 3], ['##/##', 1, 4],
  ['####', 2, 2], ['#/#/#/#', 2, 2],
  ['###/.#.', 2, 5], ['.#./###', 2, 5], ['#./##/#.', 2, 5], ['.#/##/.#', 2, 5],
  ['##./.##', 2, 6], ['.##/##.', 2, 6], ['#./##/.#', 2, 6], ['.#/##/#.', 2, 6],
  ['###/#..', 2, 7], ['###/..#', 2, 7], ['#../###', 2, 7], ['..#/###', 2, 7], ['##/#./#.', 2, 7], ['##/.#/.#', 2, 7], ['#./#./##', 2, 7], ['.#/.#/##', 2, 7],
  ['###/###', 3, 6], ['##/##/##', 3, 6], ['#####', 3, 7], ['#/#/#/#/#', 3, 7],
  ['###/#../#..', 3, 3], ['###/..#/..#', 3, 3], ['#../#../###', 3, 3], ['..#/..#/###', 3, 3], ['###/###/###', 4, 1],
].map(([pic, size, color], id) => {
  const cells = parse(pic);
  return { id, size, color, cells, w: Math.max(...cells.map(c => c[0])) + 1, h: Math.max(...cells.map(c => c[1])) + 1 };
});

// A small seeded generator (mulberry32), so a daily board deals everyone the same blocks.
function rand(s) {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function newGame(seed, mode = 'endless') {
  const s = { mode, seed: seed | 0, grid: Array(N * N).fill(0), next: 1, tray: [], score: 0, lines: 0, streak: 0, miss: 0, charge: 0, earned: 0, tips: 1, best: 0, revived: false, turn: 0 };
  upgrade(s);
  deal(s);
  return s;
}

/** Adds what games saved by an older version lack. */
export function upgrade(s) { s.gems ??= Array(N * N).fill(0); s.trayGems ??= [null, null, null]; s.owed ??= []; return s; }

/** The first game anyone plays: one drop finishes a row, then one tip down shows the trick. */
export function firstGame(seed) {
  const s = newGame(seed);
  for (const [id, x, y] of [[3, 0, 7], [3, 5, 7], [10, 0, 3], [9, 4, 1], [1, 6, 4]]) {
    const v = s.next++ * 8 + SHAPES[id].color;
    for (const [cx, cy] of SHAPES[id].cells) s.grid[(y + cy) * N + x + cx] = v;
  }
  s.tray = [1, 9, 5];
  return s;
}

// ---- Placing ----
export function fits(grid, shape, x, y) {
  if (x < 0 || y < 0 || x + shape.w > N || y + shape.h > N) return false;
  return shape.cells.every(([cx, cy]) => !grid[(y + cy) * N + x + cx]);
}
export function spots(grid, shape) {
  const out = [];
  for (let y = 0; y <= N - shape.h; y++) for (let x = 0; x <= N - shape.w; x++) if (fits(grid, shape, x, y)) out.push([x, y]);
  return out;
}
export function fullLines(grid) {
  const rows = [], cols = [];
  for (let a = 0; a < N; a++) {
    let r = true, c = true;
    for (let b = 0; b < N; b++) { r &&= !!grid[a * N + b]; c &&= !!grid[b * N + a]; }
    if (r) rows.push(a); if (c) cols.push(a);
  }
  return { rows, cols, n: rows.length + cols.length };
}
/** The lines a drop would finish, for the preview while dragging. */
export function preview(grid, shape, x, y) {
  const g = grid.slice();
  for (const [cx, cy] of shape.cells) g[(y + cy) * N + x + cx] = 1;
  return fullLines(g);
}
const linePoints = n => 10 * n * (n + 1);

// ---- Combos ----
// Gems ride inside a cell: 'bomb' clears the cells around it, 'bolt' clears its row and column.
// They go off when their cell is cleared, and can set each other off.
export const HOT = 5; // every fifth clear in a row earns a bomb
export const CRASH = 3, MEGA = 4; // touching blocks of one color that explode, and that take their surroundings along
/** Groups of touching blocks of one color, two blocks or more: [{ color, blocks, cells }]. */
export function groups(grid) {
  const seen = new Uint8Array(N * N), out = [];
  for (let i = 0; i < N * N; i++) {
    if (!grid[i] || seen[i]) continue;
    const color = grid[i] % 8, cells = [i], ids = new Set(); seen[i] = 1;
    for (const c of cells) {
      ids.add(grid[c]);
      const x = c % N, near = [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, c - N, c + N];
      for (const j of near) if (j >= 0 && j < N * N && grid[j] && !seen[j] && grid[j] % 8 === color) { seen[j] = 1; cells.push(j); }
    }
    if (ids.size > 1) out.push({ color, blocks: ids.size, cells });
  }
  return out;
}
/** Everything that goes when lines clear or blocks crash. Returns { hit, fired, colors, crashes }, or null if nothing does. */
export function blast(grid, gems, l = fullLines(grid)) {
  const crashes = groups(grid).filter(g => g.blocks >= CRASH);
  if (!l.n && !crashes.length) return null;
  const hit = new Set(), queue = [], fired = [], colors = new Set();
  const add = (x, y, by) => { const i = y * N + x; if (x >= 0 && y >= 0 && x < N && y < N && grid[i] && !hit.has(i)) { hit.add(i); if (gems[i]) queue.push([i, by]); } };
  const all = Array.from({ length: N }, (_, k) => k);
  for (const y of l.rows) { if (all.every(x => grid[y * N + x] % 8 === grid[y * N] % 8)) colors.add(grid[y * N] % 8); for (const x of all) add(x, y, 0); }
  for (const x of l.cols) { if (all.every(y => grid[y * N + x] % 8 === grid[x] % 8)) colors.add(grid[x] % 8); for (const y of all) add(x, y, 0); }
  grid.forEach((v, i) => { if (v && colors.has(v % 8)) add(i % N, (i / N) | 0, 0); });
  for (const g of crashes) {
    for (const i of g.cells) add(i % N, (i / N) | 0, 0);
    if (g.blocks >= MEGA) for (const i of g.cells) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) add(i % N + dx, ((i / N) | 0) + dy, 1);
  }
  for (const [i, by] of queue) {
    const x = i % N, y = (i / N) | 0; fired.push({ i, kind: gems[i], by });
    if (gems[i] === 'bomb') { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) < 4) add(x + dx, y + dy, by + 1); }
    else for (const k of all) { add(k, y, by + 1); add(x, k, by + 1); }
  }
  return { hit, fired, colors: [...colors], crashes };
}
/** What dropping tray piece `slot` at x, y would clear, for the preview while dragging. */
export function forecast(s, slot, x, y) {
  const g = s.grid.slice(), gems = s.gems.slice(), shape = SHAPES[s.tray[slot]];
  shape.cells.forEach(([cx, cy], k) => { const i = (y + cy) * N + x + cx; g[i] = 1e6 * 8 + shape.color; if (s.trayGems[slot]?.at === k) gems[i] = s.trayGems[slot].kind; });
  return blast(g, gems);
}
export function moveGems(gems, moves) {
  const held = moves.filter(([f]) => gems[f]).map(([f, to]) => [to, gems[f], f]);
  for (const [, , f] of held) gems[f] = 0;
  for (const [to, k] of held) gems[to] = k;
}
/** A free tip, or points if there is no room for one. */
function bonusTip(s) { if (s.tips < MAX_TIPS) { s.tips++; return true; } s.score += 100; return false; }
/** Tucks owed gems into waiting blocks. No randomness, so daily deals stay the same for everyone. */
function tuck(s) {
  const given = [];
  while (s.owed.length) {
    const slot = s.tray.findIndex((id, i) => id !== null && !s.trayGems[i]);
    if (slot < 0) break;
    const kind = s.owed.shift(); s.trayGems[slot] = { kind, at: (s.turn * 7) % SHAPES[s.tray[slot]].cells.length }; given.push({ slot, kind });
  }
  return given;
}
/** Looks at everything one drop or tip did and hands out the rewards. */
function reward(s, events, longer) {
  const clears = events.filter(e => e.t === 'clear'), found = [];
  if (!clears.length) { const g = tuck(s); if (g.length) events.push({ t: 'gift', given: g }); return; }
  const most = Math.max(...clears.map(c => c.n));
  if (most === 2) found.push('double');
  if (most > 2) found.push('triple');
  if (clears.length > 1) found.push('chain');
  const crash = Math.max(0, ...clears.flatMap(c => c.crashes.map(g => g.blocks)));
  if (crash >= MEGA) found.push('mega'); else if (crash) found.push('crash');
  if (clears.some(c => c.colors.length)) found.push('color');
  if (clears.some(c => c.fired.some(f => f.by))) found.push('bang');
  if (clears.some(c => c.empty)) { found.push('clean'); bonusTip(s); }
  if (longer && s.streak % HOT === 0) { found.push('hot'); s.owed.push('bomb'); }
  if (most > 2 || clears.length > 1) s.owed.push('bolt'); else if (most === 2) s.owed.push('bomb');
  s.owed = s.owed.slice(0, 3);
  events.push({ t: 'gift', given: tuck(s), found });
}

/** Clears full lines and returns what happened, or null. chain: 1 for a drop, then 2, 3... within one tip. */
function clear(s, chain, streak, tipped = false) {
  const l = fullLines(s.grid), b = blast(s.grid, s.gems, l);
  if (!b) return null;
  const lineCells = [...b.hit].filter(i => l.rows.includes((i / N) | 0) || l.cols.includes(i % N)).length;
  const cells = [...b.hit].map(i => [i, s.grid[i] % 8]);
  for (const i of b.hit) { s.grid[i] = 0; s.gems[i] = 0; }
  split(s);
  const empty = s.grid.every(v => !v), bang = b.fired.some(f => f.by) ? 2 : 1;
  const points = (linePoints(l.n) + 5 * (cells.length - lineCells) + 100 * b.colors.length + b.crashes.reduce((a, g) => a + 10 * g.blocks * (g.blocks - 1), 0)) * chain * streak * bang + (empty ? 300 : 0);
  s.score += points; s.lines += l.n;
  // Only lines finished by placing blocks fill the meter. Otherwise tips would pay for more tips forever.
  let earned = 0;
  if (!tipped) {
    s.charge += l.n;
    while (s.charge >= tipCost(s)) {
      if (s.tips >= MAX_TIPS) { s.charge = tipCost(s); break; }
      s.charge -= tipCost(s); s.earned++; s.tips++; earned++;
    }
  }
  return { t: 'clear', ...l, cells, points, chain, streak, empty, earned, fired: b.fired, colors: b.colors, crashes: b.crashes, grid: s.grid.slice(), gems: s.gems.slice() };
}
/** A block cut in two by a clear becomes two blocks. */
function split(s) {
  const seen = new Set(), used = new Set();
  for (let i = 0; i < N * N; i++) {
    const v = s.grid[i];
    if (!v || seen.has(i)) continue;
    const part = [i]; seen.add(i);
    for (const c of part) for (const [dx, dy] of Object.values(DIRS)) {
      const x = c % N + dx, y = ((c / N) | 0) + dy, j = y * N + x;
      if (x >= 0 && y >= 0 && x < N && y < N && s.grid[j] === v && !seen.has(j)) { seen.add(j); part.push(j); }
    }
    if (used.has(v)) { const nv = s.next++ * 8 + v % 8; for (const c of part) s.grid[c] = nv; }
    used.add(v);
  }
}

/** Drops tray piece `slot` at x, y. Changes s and returns the events to animate. */
export function place(s, slot, x, y) {
  const shape = SHAPES[s.tray[slot]];
  if (!shape || !fits(s.grid, shape, x, y)) return null;
  const v = s.next++ * 8 + shape.color, cells = shape.cells.map(([cx, cy]) => (y + cy) * N + x + cx);
  for (const c of cells) s.grid[c] = v;
  const gem = s.trayGems[slot];
  if (gem) s.gems[cells[gem.at]] = gem.kind;
  s.trayGems[slot] = null; s.tray[slot] = null; s.score += cells.length; s.turn++;
  const events = [{ t: 'place', cells, v, gems: s.gems.slice() }];
  const c = clear(s, 1, s.streak + 1), before = s.streak;
  if (c) events.push(c);
  if (c?.n) { s.streak++; s.miss = 0; } else if (s.streak && ++s.miss >= GRACE) { s.streak = 0; s.miss = 0; events.push({ t: 'cool' }); }
  s.best = Math.max(s.best, s.streak);
  if (s.tray.every(p => p === null)) { deal(s); events.push({ t: 'deal', tray: s.tray.slice() }); }
  reward(s, events, s.streak > before);
  return events;
}

// ---- Tipping ----
/** Slides every block as far as it goes. Returns [[from, to, value]...] for the cells that moved. */
export function slide(grid, dir) {
  const [dx, dy] = DIRS[dir];
  const at = new Map(); // value -> its cells now
  const from = new Map(); // value -> its cells at the start
  grid.forEach((v, i) => { if (v) { if (!at.has(v)) { at.set(v, []); from.set(v, []); } at.get(v).push(i); from.get(v).push(i); } });
  for (;;) {
    // A block is held if it touches the wall or another held block. Everything else moves one step together.
    const held = new Set(); let grew = true;
    while (grew) {
      grew = false;
      for (const [v, cells] of at) {
        if (held.has(v)) continue;
        if (cells.some(i => { const x = i % N + dx, y = ((i / N) | 0) + dy; return x < 0 || y < 0 || x >= N || y >= N || held.has(grid[y * N + x]); })) { held.add(v); grew = true; }
      }
    }
    if (held.size === at.size) break;
    const moving = [...at].filter(([v]) => !held.has(v));
    for (const [, cells] of moving) for (const i of cells) grid[i] = 0;
    for (const [v, cells] of moving) { const to = cells.map(i => i + dx + dy * N); at.set(v, to); for (const i of to) grid[i] = v; }
  }
  const moves = [];
  for (const [v, cells] of at) from.get(v).forEach((f, k) => { if (f !== cells[k]) moves.push([f, cells[k], v]); });
  return moves;
}
export const canTip = (s, dir) => s.tips > 0 && slide(s.grid.slice(), dir).length > 0;

/** Tips the board: slide, clear, slide again, until it rests. Each clear in a row is worth more. */
export function tip(s, dir) {
  if (!canTip(s, dir)) return null;
  s.tips--;
  const events = [];
  for (let chain = 1; ; chain++) {
    const moves = slide(s.grid, dir);
    moveGems(s.gems, moves);
    if (moves.length) events.push({ t: 'slide', dir, moves });
    const c = clear(s, chain, s.streak + 1, true);
    if (!c) break;
    events.push(c);
  }
  const lined = events.some(e => e.n);
  if (lined) { s.streak++; s.miss = 0; s.best = Math.max(s.best, s.streak); }
  reward(s, events, lined);
  return events;
}

// ---- Dealing ----
const WEIGHTS = [[6, 25, 46, 20, 3], [2, 11, 38, 34, 15], [0, 4, 24, 42, 30]]; // chance of each size class: at the start, after 130 blocks, after 260
export const hardness = s => Math.min(2, s.turn / 130);

function draw(s, h) {
  const k = Math.min(1, Math.floor(h)), w = WEIGHTS[k].map((a, i) => a + (WEIGHTS[k + 1][i] - a) * (h - k)), sum = w.reduce((a, b) => a + b);
  let r = rand(s) * sum, size = 0;
  while (r >= w[size] && size < 4) r -= w[size++];
  const pool = SHAPES.filter(p => p.size === size);
  return pool[Math.floor(rand(s) * pool.length)].id;
}
/** Can these pieces all be placed, in some order, with everything that clears on the way? Gives up after a while. */
export function solvable(grid, gems, ids, budget = { n: 1500 }) {
  if (!ids.length) return true;
  for (let k = 0; k < ids.length; k++) {
    if (ids.indexOf(ids[k]) < k) continue;
    const rest = ids.filter((_, j) => j !== k), shape = SHAPES[ids[k]];
    for (const [x, y] of spots(grid, shape)) {
      if (!rest.length) return true;
      if (--budget.n < 0) return false;
      const g = grid.slice();
      for (const [cx, cy] of shape.cells) g[(y + cy) * N + x + cx] = (1e6 + rest.length) * 8 + shape.color;
      const b = blast(g, gems);
      if (b) for (const i of b.hit) g[i] = 0;
      if (solvable(g, b?.fired.length ? gems.map((v, i) => (b.hit.has(i) ? 0 : v)) : gems, rest, budget)) return true;
    }
  }
  return false;
}
const finishes = (grid, id) => spots(grid, SHAPES[id]).some(([x, y]) => preview(grid, SHAPES[id], x, y).n);

function deal(s) {
  const h = hardness(s);
  if (s.mode === 'daily') { // the same blocks for everyone, whatever is on their board
        s.tray = Array.from({ length: SLOTS }, () => draw(s, h));
    return;
  }
  // Endless never deals three blocks that can't all be placed. Early on it also likes to deal one that finishes a line.
  const kind = rand(s) < 0.75 - 0.35 * h;
  let ok = null;
  for (let k = 0; k < 24; k++) {
    const t = Array.from({ length: SLOTS }, () => draw(s, h));
    if (!solvable(s.grid, s.gems, t)) continue;
    ok = t;
    if (!kind || t.some(id => finishes(s.grid, id))) break;
  }
  for (let k = 0; !ok && k < 60; k++) { // a crowded board: fall back to small blocks
    const t = Array.from({ length: SLOTS }, () => Math.floor(rand(s) * (k < 40 ? 10 : 3)));
    if (solvable(s.grid, s.gems, t)) ok = t;
  }
  s.tray = ok || [0, 0, 0];
}

// ---- Ending ----
export const canPlace = s => s.tray.some(id => id !== null && spots(s.grid, SHAPES[id]).length > 0);
/** 'play', 'tip' (nothing fits, but a tip can still help) or 'over'. */
export function status(s) {
  if (canPlace(s)) return 'play';
  return Object.keys(DIRS).some(d => canTip(s, d)) ? 'tip' : 'over';
}
/** The one second chance per game: three small blocks and a full set of tips. */
export function revive(s) {
  if (s.revived) return false;
  s.revived = true; s.tips = MAX_TIPS; s.tray = [0, 1, 2]; s.trayGems = [null, null, null]; s.owed = ['bomb']; tuck(s);
  if (!canPlace(s)) s.tray = [0, 0, 0];
  return true;
}
