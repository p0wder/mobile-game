import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES } from '../www/js/themes.js';
const lab = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92));
  const f = v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map(f);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
for (const t of THEMES) test(`block colors are easy to tell apart: ${t.name}`, () => {
  const all = [...t.blocks.slice(1), t.cell];
  all.forEach((a, i) => all.slice(i + 1).forEach(b => { const [p, q] = [lab(a), lab(b)], d = Math.hypot(...p.map((v, k) => v - q[k])); assert.ok(d > 25, `${a} and ${b} are too close (${d.toFixed(0)})`); }));
});
