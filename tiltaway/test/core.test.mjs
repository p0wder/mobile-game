import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../www/js/core.js';
const board = rows => { // letters are blocks; '.' is empty
  const g = Array(64).fill(0), ids = {}; let n = 1;
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') g[y * 8 + x] = (ids[c] ||= n++) * 8 + 1 + (ids[c] - 1) % 3; })); return g;
};
const game = (rows, more = {}) => ({ ...G.newGame(1), grid: board(rows), next: 50, ...more });
const filled = g => g.map((v, i) => (v ? i : -1)).filter(i => i >= 0);
const blank = Array(8).fill('........');

test('a drop finishes a row, scores, and starts a streak', () => {
  const s = game([...blank.slice(1), 'aaa..bbb'], { tray: [1, 0, 0] });
  const ev = G.place(s, 0, 3, 7);
  assert.deepEqual(ev.map(e => e.t), ['place', 'clear', 'gift']);
  assert.equal(s.score, 2 + 20 + 300, 'the board is empty, so the bonus applies'); assert.equal(s.lines, 1); assert.equal(s.streak, 1); assert.ok(ev[1].empty);
});
test('a crossing row and column clear together', () => {
  const rows = [...Array(7).fill('b.......'), '.ccccccc'].map((r, i) => (i < 7 ? 'b.......' : r));
  const s = game(rows, { tray: [0, 0, 0] }); const e = G.place(s, 0, 0, 7)[1];
  assert.equal(e.n, 2); assert.equal(e.cells.length, 15); assert.ok(e.empty);
});
test('illegal drops change nothing', () => {
  const s = game(['aa......', ...blank.slice(1)], { tray: [1, 0, 0] }), before = JSON.stringify(s);
  assert.equal(G.place(s, 0, 1, 0), null); assert.equal(G.place(s, 0, 7, 3), null); assert.equal(JSON.stringify(s), before);
});
test('blocks slide as rigid shapes and rest on each other', () => {
  const g = board(['aaa.....', '..a.....', ...blank.slice(2, 6), 'b.......', '........']);
  G.slide(g, 'down');
  assert.deepEqual(filled(g), [48, 49, 50, 56, 58]); // the arm hangs beside b, which stops nothing below it... a rests on b
});
test('interlocked blocks slide together', () => {
  const g = board(['aaa.....', 'aba.....', 'aaa.....', ...blank.slice(3)]); G.slide(g, 'right');
  assert.deepEqual(filled(g), [5, 6, 7, 13, 14, 15, 21, 22, 23]);
});
test('tipping chains: a cut block splits and its halves fall again', () => {
  const s = G.firstGame(1); G.place(s, 0, 3, 7);
  const ev = G.tip(s, 'down');
  assert.ok(ev.some(e => e.t === 'clear'), 'the lesson clears a line'); assert.equal(s.tips, 0);
});
test('tips that move nothing are refused and not spent', () => {
  const s = game([...blank.slice(1), 'aaa.....']); assert.equal(G.tip(s, 'down'), null); assert.equal(s.tips, 1);
});
test('only placed lines earn tips, and each costs more', () => {
  const s = game(['c.......', ...blank.slice(2), 'aaa..bbb'], { tray: [1, 0, 0], charge: 3, tips: 0 });
  G.place(s, 0, 3, 7); assert.equal(s.tips, 1); assert.equal(s.charge, 0); assert.equal(G.tipCost(s), 6);
  const t = G.firstGame(1); G.place(t, 0, 3, 7); const c = t.charge; G.tip(t, 'down'); assert.equal(t.charge, c);
});
test('the same seed deals the same daily blocks whatever the player does', () => {
  const a = G.newGame(77, 'daily'), b = G.newGame(77, 'daily'), seen = [[], []];
  [a, b].forEach((s, who) => { for (let k = 0; k < 12; k++) { seen[who].push([...s.tray]); for (let i = 0; i < 3; i++) { s.grid.fill(0); const o = G.spots(s.grid, G.SHAPES[s.tray[i]]); G.place(s, i, ...o[who ? o.length - 1 : 0]); } } });
  assert.deepEqual(seen[0], seen[1]);
});
test('whole games: blocks stay whole, endless hands always fit, second chance works', () => {
  let rnd = 5; const r = n => (rnd = (rnd * 48271) % 2147483647) % n;
  for (let k = 0; k < 40; k++) {
    const s = G.newGame(k * 31);
    for (let m = 0; m < 400 && G.status(s) !== 'over'; m++) {
      const cells = filled(s.grid).length;
      if (G.status(s) === 'tip' || r(12) === 0) {
        const d = Object.keys(G.DIRS)[r(4)], ev = G.tip(s, d);
        if (ev) assert.equal(filled(s.grid).length, cells - ev.filter(e => e.t === 'clear').reduce((a, e) => a + e.cells.length, 0));
        continue;
      }
      const slot = r(3); if (s.tray[slot] === null) continue;
      const o = G.spots(s.grid, G.SHAPES[s.tray[slot]]); if (!o.length) continue;
      const ev = G.place(s, slot, ...o[r(o.length)]);
      if (ev.some(e => e.t === 'deal')) assert.ok(G.canPlace(s));
      assert.equal(G.fullLines(s.grid).n, 0);
    }
    if (G.status(s) === 'over') { assert.ok(G.revive(s)); assert.notEqual(G.status(s), 'over'); assert.equal(G.revive(s), false); }
  }
});

const gem = (at, kind) => { const g = Array(64).fill(0); g[at] = kind; return g; };
const mixed = rows => board(rows).map((v, i) => (v ? v - (v % 8) + 1 + (i % 3) : 0)); // no line is all one colour
test('a bomb clears around it and a bolt clears its row and column', () => {
  const s = { ...game(blank), grid: mixed(['ab.defgh', '........', 'a..d...h', '........', '........', '........', '........', 'x.......']), gems: gem(3, 'bomb'), tray: [0, 0, 0] };
  const e = G.place(s, 0, 2, 0)[1]; assert.equal(e.n, 1); assert.deepEqual(filled(s.grid), [16, 23, 56]); // the cell two below went too
  const b = { ...game(blank), grid: mixed(['ab.defgh', '...x....', ...blank.slice(4), '...y....', '.....z..']), gems: gem(3, 'bolt'), tray: [0, 0, 0] };
  G.place(b, 0, 2, 0); assert.deepEqual(filled(b.grid), [61]);
});
test('gems set each other off, for double points', () => {
  const gems = gem(3, 'bolt'); gems[51] = 'bomb';
  const s = { ...game(blank), grid: mixed(['ab.defgh', ...blank.slice(3), '...y....', '..z.....', '........']), gems, tray: [0, 0, 0] };
  const ev = G.place(s, 0, 2, 0); assert.deepEqual(filled(s.grid), []); assert.ok(ev.find(e => e.t === 'gift').found.includes('bang'));
});
test('a line of one colour clears that colour everywhere', () => {
  const g = board(['aaa.aaaa', '........', 'b.......', ...blank.slice(3)]); g[16] = 30 * 8 + 1; g[40] = 40 * 8 + 5;
  const s = { ...game(blank), grid: g, tray: [0, 0, 0] }; G.place(s, 0, 3, 0); assert.deepEqual(filled(s.grid), [40]);
});
test('two lines at once earn a bomb, which rides in a waiting block and then slides with it', () => {
  const s = game([...Array(7).fill('b.......'), '.ccccccc'], { tray: [0, 9, 9] }); s.grid[5] = 60 * 8 + 2; G.place(s, 0, 0, 7);
  assert.equal(s.trayGems[1].kind, 'bomb'); const at = G.SHAPES[9].cells[s.trayGems[1].at];
  G.place(s, 1, 2, 2); const i = (2 + at[1]) * 8 + 2 + at[0]; assert.equal(s.gems[i], 'bomb');
  s.tips = 1; G.tip(s, 'down'); assert.equal(s.gems[i], 0); assert.equal(s.gems[i + 32], 'bomb');
});
test('games saved before combos still load', () => { const s = G.newGame(3); delete s.gems; delete s.trayGems; delete s.owed; G.upgrade(s); assert.ok(G.place(s, 0, 0, 0)); });

test('three touching blocks of one color explode, two do not, and different colors do not', () => {
  const g = Array(64).fill(0); g[0] = 11 * 8 + 1; g[9] = 12 * 8 + 1; g[2] = 13 * 8 + 5;
  const two = { ...game(blank), grid: g.slice(), tray: [0, 0, 0] }; two.grid[9] = 0;
  assert.ok(!G.place(two, 0, 1, 0).some(e => e.t === 'clear'));
  const s = { ...game(blank), grid: g.slice(), tray: [0, 9, 9] }, ev = G.place(s, 0, 1, 0);
  assert.equal(ev[1].crashes[0].blocks, 3); assert.deepEqual(filled(s.grid), [2]);
  assert.equal(s.streak, 0); assert.equal(s.charge, 0); assert.ok(ev.at(-1).found.includes('crash'));
});
test('four take everything around them, and set off bombs', () => {
  const g = Array(64).fill(0); [[0, 1], [2, 1], [9, 1], [11, 5], [32, 5], [60, 5]].forEach(([i, k], n) => { g[i] = (20 + n) * 8 + k; });
  const s = { ...game(blank), grid: g, tray: [0, 0, 0], gems: gem(11, 'bolt') }; g[59] = 50 * 8 + 6;
  const ev = G.place(s, 0, 1, 0); assert.deepEqual(filled(s.grid), [32, 60]);
  assert.ok(ev.at(-1).found.includes('mega') && ev.at(-1).found.includes('bang'));
});
test('tilting matching blocks together explodes them', () => {
  const g = Array(64).fill(0); g[56] = 11 * 8 + 1; g[59] = 12 * 8 + 1; g[63] = 13 * 8 + 1;
  const s = { ...game(blank), grid: g }; assert.ok(G.tip(s, 'left')); assert.ok(s.grid.every(v => !v));
});
