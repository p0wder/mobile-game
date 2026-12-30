// Works out where the board and the three waiting blocks go. Sizes are in points.
import { N } from './core.js';

/** fold: null or { x, y, w, h, vertical }, in the same coordinates as the stage. */
export function layout(w, h, fold = null) {
  const pad = 8;
  const inside = fold && (fold.vertical ? fold.x > 200 && fold.x + fold.w < w - 100 : fold.y > 200 && fold.y + fold.h < h - 90);
  let a, b, side; // the board's area, the tray's area, and whether they sit side by side
  if (inside) {
    side = fold.vertical;
    a = side ? { x: 0, y: 0, w: fold.x, h } : { x: 0, y: 0, w, h: fold.y };
    b = side ? { x: fold.x + fold.w, y: 0, w: w - fold.x - fold.w, h } : { x: 0, y: fold.y + fold.h, w, h: h - fold.y - fold.h };
  } else {
    side = w > h * 1.05;
    if (side) { const t = Math.min(w * 0.34, h * 0.42); a = { x: 0, y: 0, w: w - t, h }; b = { x: w - t, y: 0, w: t, h }; }
    else { const t = Math.min(h * 0.27, w * 0.42); a = { x: 0, y: 0, w, h: h - t }; b = { x: 0, y: h - t, w, h: t }; }
  }
  const outer = Math.min(a.w - pad * 2, a.h - pad * 2, 680);
  const rim = Math.max(26, Math.min(44, outer * 0.085)), cell = Math.floor((outer - rim * 2) / N);
  const size = cell * N, full = size + rim * 2;
  if (side && !inside) { const spare = Math.max(0, a.w - full - 40) / 2; a = { ...a, x: spare, w: full + 40 }; b.x = a.x + a.w; }
  const bx = a.x + (a.w - full) / 2 + rim;
  // Keep the board and the tray together when there is space to spare.
  if (!inside && !side) { const gap = Math.max(0, a.h - full - pad * 2); a.y += gap * 0.45; a.h -= gap * 0.45; b.y -= gap * 0.2; }
  const by = side || inside ? a.y + (a.h - full) / 2 + rim : a.y + pad + rim;
  const col = side && b.h > b.w; // waiting blocks in a column
  const len = Math.min(col ? b.h : b.w, 560) / 3, start = col ? b.y + (b.h - len * 3) / 2 : b.x + (b.w - len * 3) / 2;
  const slots = [0, 1, 2].map(i => (col ? { x: b.x, y: start + i * len, w: b.w, h: len } : { x: start + i * len, y: b.y, w: len, h: b.h }));
  return { cell, size, rim, board: { x: Math.round(bx), y: Math.round(by) }, slots, side };
}
