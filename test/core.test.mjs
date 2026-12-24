import test from 'node:test';
import assert from 'node:assert/strict';
import { makeState, play, evolve, bigMeow, fly, storm, canMove, isWon, puppyAt, RAINBOW, neighbours, colour, topRun } from '../www/js/core.js';
import { solve } from '../www/js/solver.js';
import { LEVELS, DAILY } from '../www/js/levels.js';

const st = (stacks, locks) => makeState({ stacks, locks });

test('four alike leap, three do not', () => {
  assert.equal(play(st(['11', '1']), 1, 0).chain, 0);
  assert.equal(play(st(['111', '1']), 1, 0).chain, 1);
});
test('uncovered kitten calls matching neighbours and chains', () => {
  const r = play(st(['1133', '1300', '13', '00']), 3, 1);
  assert.equal(r.chain, 3);
  assert.equal(r.bonus, 2);
  assert.ok(isWon(r.state));
});
test('calls do not wrap between rows', () => {
  assert.deepEqual(neighbours(3, 8), [2]);
  assert.deepEqual(neighbours(4, 8), [5]);
  assert.deepEqual(neighbours(0, 1), []);
});
test('hops respect colour, space and locks', () => {
  assert.equal(canMove(st(['1', '2']), 0, 1), false);
  assert.equal(canMove(st(['1', '121212']), 0, 1), false);
  assert.equal(canMove(st(['1', ''], { 0: 1 }), 0, 1), false);
  assert.equal(play(st(['11', '12121']), 0, 1).state.stacks[0].length, 1);
});
test('a leap opens a lock', () => {
  const r = play(st(['111', '1', '2'], { 2: 1 }), 1, 0);
  assert.ok(r.events.some(e => e.type === 'unlock' && e.at === 2));
});
test('bigMeow calls from the whole garden', () => {
  const r = bigMeow(st(['1', '2', '21', '2', '11']), 0);
  assert.equal(r.chain, 1);
  assert.equal(r.state.stacks[2].length, 1);
  assert.equal(bigMeow(st(['1', '2']), 0), null);
});
const on = (stacks, extra) => makeState({ stacks, ...extra });
test('ice holds a stack until a leap next door', () => {
  const s = on(['111', '2', '1'], { ice: { 1: true } });
  assert.equal(canMove(s, 1, 2), false);
  const r = play(s, 2, 0);
  assert.equal(r.state.ice[1], false);
  assert.ok(r.events.some(e => e.type === 'thaw' && e.at === 1));
  assert.equal(play(on(['2', '111', '1', '33'], { ice: { 3: true } }), 2, 1).state.ice[3], true, 'two away stays frozen');
});
test('a sinking pad takes a set number of hops, and kittens can still leave', () => {
  const r = play(on(['1', '', '2'], { sinks: { 1: 1 } }), 0, 1);
  assert.equal(r.state.sinks[1], 0);
  assert.equal(canMove(on(['1', '1', ''], { sinks: { 1: 0 } }), 0, 1), false);
  assert.equal(canMove(on(['1', '1', ''], { sinks: { 1: 0 } }), 1, 0), true);
});
test('the puppy blocks a stack, then slides along its row and back', () => {
  const s = on(['1', '1', '1', ''], { puppy: { row: 0, every: 2 } });
  assert.equal(canMove(s, 0, 1), false);
  assert.deepEqual([0, 2, 4, 6, 8, 10, 12].map(t => puppyAt(s, t)), [0, 1, 2, 3, 2, 1, 0]);
  const r = play(play(s, 1, 2).state, 2, 3);
  assert.deepEqual(r.events.at(-1), { type: 'trot', from: 0, to: 1 });
});
test('rainbows join any colour, and can leave a run on their own', () => {
  assert.equal(play(on(['111', '8']), 1, 0).chain, 1);
  assert.equal(play(on(['1181', '1']), 1, 0).chain, 1);
  const r = play(on(['18', '222']), 0, 1);
  assert.equal(r.chain, 1);
  assert.equal(r.state.stacks[0].length, 1);
  assert.equal(canMove(on(['81', '2']), 0, 1), false);
});
test('wings ignore colour, ice and yarn', () => {
  const s = on(['1', '2'], { ice: { 1: true } });
  assert.equal(fly(s, 0, 1).state.stacks[1].length, 2);
  assert.equal(fly(s, 0, 0), null);
});
test('a storm clears a colour and leaves a garden that can still be won', () => {
  const r = storm(on(['1212', '8122', '3333'.slice(1), '3']), 1); // three 1s and a rainbow
  const left = r.state.stacks.flat().map(colour);
  assert.ok(!left.includes(1) && !left.includes(RAINBOW));
  assert.ok(solve(r.state).path);
});
test('solver reports a position that cannot be won', () => {
  assert.deepEqual(solve(st(['12', '21'])), { path: null, exhausted: true });
});

for (const [name, list] of [['level', LEVELS], ['daily', DAILY]]) {
  test(`every ${name} is well formed and winnable within its moves`, () => {
    list.forEach((l, i) => {
      const at = `${name} ${i + 1}`;
      const count = {};
      l.stacks.join('').split('').forEach(c => (count[c] = (count[c] || 0) + 1));
      const wild = count[8] || 0;
      delete count[8];
      const short = Object.values(count).reduce((a, n) => a + ((4 - (n % 4)) % 4), 0);
      assert.equal(short, wild, at + ' groups of four, with rainbows filling the gaps');
      assert.ok(l.stacks.every(s => topRun([...s].map(Number)) < 4), at + ' no ready group');
      for (const [a, b] of l.sleep || []) assert.notEqual(l.stacks[a][b], l.stacks[a][b + 1], at + ' sleeper');
      let s = makeState(l), left = l.moves || 99;
      for (const m of l.path.split(' ')) {
        assert.ok(left > 0, at + ' out of moves');
        const r = play(s, +m[0], +m[1]);
        assert.ok(r, at + ' illegal ' + m);
        s = r.state; left += r.bonus - 1;
      }
      assert.ok(isWon(s), at + ' not cleared');
      assert.ok(s.stacks.flat().every(c => colour(c) <= RAINBOW));
    });
  });
}

test('groups in a row evolve further and score more', () => {
  const r = play(st(['1133', '1300', '13', '00']), 3, 1), one = evolve(r.events, 0);
  assert.deepEqual([one.roll, one.points, one.groups.map(g => g.form)], [3, 850, [1, 2, 3]]);
  assert.equal(evolve(play(st(['111', '1']), 1, 0).events, 9).groups[0].form, 6, 'tops out');
});
