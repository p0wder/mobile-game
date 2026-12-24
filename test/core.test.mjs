import test from 'node:test';
import assert from 'node:assert/strict';
import { makeState, play, bullfrog, canMove, isWon, neighbours, colour, topRun } from '../www/js/core.js';
import { solve } from '../www/js/solver.js';
import { LEVELS, DAILY } from '../www/js/levels.js';

const st = (stacks, locks) => makeState({ stacks, locks });

test('four alike leap, three do not', () => {
  assert.equal(play(st(['11', '1']), 1, 0).chain, 0);
  assert.equal(play(st(['111', '1']), 1, 0).chain, 1);
});
test('uncovered frog calls matching neighbours and chains', () => {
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
test('bullfrog calls from the whole pond', () => {
  const r = bullfrog(st(['1', '2', '21', '2', '11']), 0);
  assert.equal(r.chain, 1);
  assert.equal(r.state.stacks[2].length, 1);
  assert.equal(bullfrog(st(['1', '2']), 0), null);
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
      assert.ok(Object.values(count).every(n => n % 4 === 0), at + ' groups of four');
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
      assert.ok(s.stacks.flat().every(c => colour(c) < 8));
    });
  });
}
