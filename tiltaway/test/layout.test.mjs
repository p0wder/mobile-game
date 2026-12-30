import test from 'node:test';
import assert from 'node:assert/strict';
import { layout } from '../www/js/layout.js';
const V = (x, h) => ({ x: x - 20, y: 0, w: 40, h, vertical: true }), H = (y, w) => ({ x: 0, y: y - 20, w, h: 40, vertical: false });
const stages = { // the space under the score bar, in points
  'small phone': [320, 460], phone: [390, 680], 'tall phone': [412, 800], 'phone on its side': [740, 280], 'beside a chat': [700, 720],
  'iPhone Duo closed': [382, 480], 'iPhone Duo open': [867, 560, V(475, 560)], 'iPhone Duo open, upright': [669, 780, H(420, 669)],
  'book-style Android open': [840, 700, V(420, 700)], 'flip phone half folded': [412, 720, H(350, 412)], tablet: [1024, 1200],
};
for (const [name, [w, h, fold]] of Object.entries(stages)) test(`everything fits: ${name}`, () => {
  const l = layout(w, h, fold), full = l.size + l.rim * 2, b = { x: l.board.x - l.rim, y: l.board.y - l.rim, w: full, h: full };
  assert.ok(l.cell >= 24, `cells are big enough to aim at (${l.cell})`);
  assert.ok(Math.min(l.slots[0].w, l.slots[0].h) >= 54, 'waiting blocks can be seen');
  const boxes = [b, ...l.slots];
  boxes.forEach((p, i) => {
    assert.ok(p.x >= -0.5 && p.y >= -0.5 && p.x + p.w <= w + 0.5 && p.y + p.h <= h + 0.5, `box ${i} is off the screen`);
    for (const o of boxes.slice(i + 1).concat(fold || [])) assert.ok(p.x + p.w <= o.x + 0.5 || o.x + o.w <= p.x + 0.5 || p.y + p.h <= o.y + 0.5 || o.y + o.h <= p.y + 0.5, `box ${i} overlaps`);
  });
});
