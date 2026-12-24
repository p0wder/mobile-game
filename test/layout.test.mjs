import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutPads, padBox } from '../www/js/layout.js';

// Board areas left after bars and safe areas, in points.
const V = (x, h) => ({ x: x - 20, y: 0, w: 40, h, vertical: true }), H = (y, w) => ({ x: 0, y: y - 20, w, h: 40, vertical: false });
const boards = {
  'small phone': [320, 420], 'phone': [390, 600], 'phone on its side': [520, 370],
  'iPhone Duo closed': [382, 470], 'iPhone Duo closed, sideways': [360, 430],
  'iPhone Duo open': [867, 460, V(475.5, 460)], 'iPhone Duo open, upright': [669, 760, H(400, 669)],
  'iPhone Duo split view': [469, 480],
  'book-style Android open': [840, 700, V(420, 700)], 'book-style Android upright': [700, 640, V(350, 640)],
  'flip phone half folded': [412, 700, H(330, 412)], 'fold near one end': [700, 500, V(560, 500)],
  'tablet': [1024, 1100],
};
for (const [name, [w, h, fold]] of Object.entries(boards)) {
  test(`pads fit: ${name}`, () => {
    for (let n = 3; n <= 8; n++) {
      const l = layoutPads(n, w, h, fold), boxes = l.base.map((_, i) => padBox(l, i));
      assert.equal(boxes.length, n);
      boxes.forEach((b, i) => {
        assert.ok(b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= w + 0.5 && b.y + b.h <= h + 0.5, `${n} pads: pad ${i} is off the board`);
        assert.ok(b.w >= 27, `${n} pads: pad ${i} is too narrow to tap (${b.w})`);
        for (const o of boxes.slice(i + 1).concat(fold || [])) {
          const apart = b.x + b.w <= o.x + 0.5 || o.x + o.w <= b.x + 0.5 || b.y + b.h <= o.y + 0.5 || o.y + o.h <= b.y + 0.5;
          assert.ok(apart, `${n} pads: pad ${i} overlaps a pad or the fold`);
        }
      });
    }
  });
}
test('a row of four is never split over a fold when there are two rows', () => {
  const l = layoutPads(8, 867, 460, V(475.5, 460));
  assert.ok(l.base.slice(0, 4).every(b => b.x < 455) && l.base.slice(4).every(b => b.x > 495));
});
