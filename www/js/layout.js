// Where the pads go. Pure, so every phone shape can be tested without a phone.
import { ROW } from './core.js';

export const TALL = 4.45;  // height one stack needs, in kitten widths
const WIDE = 1.34;         // width one stack needs
const MAX = 110;

/**
 * n pads in a w by h board. fold is { x, y, w, h, vertical } in board coordinates, or null.
 * Rows of four stay whole, because kittens only call within a row. With a fold, each row gets
 * its own side of it. Without one, rows stack or sit side by side, whichever gives bigger kittens.
 */
export function layoutPads(n, w, h, fold = null) {
  const rows = [];
  for (let i = 0; i < n; i += ROW) rows.push(Math.min(ROW, n - i));
  const crosses = fold && (fold.vertical ? fold.x > 0 && fold.x + fold.w < w : fold.y > 0 && fold.y + fold.h < h);
  let best;
  if (crosses) {
    const parts = fold.vertical
      ? [{ x: 0, y: 0, w: fold.x, h }, { x: fold.x + fold.w, y: 0, w: w - fold.x - fold.w, h }]
      : [{ x: 0, y: 0, w, h: fold.y }, { x: 0, y: fold.y + fold.h, w, h: h - fold.y - fold.h }];
    if (rows.length === 2) best = fit(rows, parts);
    else {
      // One row: keep it on one side, or share it across an upright fold if that is bigger.
      best = parts.map(p => fit(rows, [p])).reduce(bigger);
      if (fold.vertical && n > 1) best = bigger(best, fit([Math.ceil(n / 2), Math.floor(n / 2)], parts));
    }
  } else if (rows.length === 1) best = fit(rows, [{ x: 0, y: 0, w, h }]);
  else {
    const stacked = fit(rows, [{ x: 0, y: 0, w, h: h / 2 }, { x: 0, y: h / 2, w, h: h / 2 }]);
    const gap = Math.min(40, w * 0.04), half = (w - gap) / 2;
    const beside = fit(rows, [{ x: 0, y: 0, w: half, h }, { x: half + gap, y: 0, w: half, h }]);
    best = bigger(stacked, beside);
  }
  return best;
}
const bigger = (a, b) => (b.u > a.u + 0.01 ? b : a);

function fit(counts, parts) {
  // Pads stay in line and evenly spaced across parts, so all share the tightest size.
  const cols = Math.max(...counts);
  const u = Math.max(1, Math.min(MAX, ...parts.map(p => Math.min((p.w - 8) / (cols * WIDE), p.h / TALL))));
  const gap = Math.min(u * 1.6, ...parts.map(p => (p.w - 8) / cols));
  const base = [];
  const level = parts.length < 2 || parts[0].y === parts[1].y;
  counts.forEach((count, r) => {
    const p = parts[r];
    // Stacked rows huddle towards each other, so tall screens don't pull them apart.
    const slack = p.h - u * TALL, down = level ? 0.5 : r ? 0.25 : 0.75;
    for (let i = 0; i < count; i++) base.push({ x: p.x + p.w / 2 + (i - (count - 1) / 2) * gap, y: p.y + slack * down + u * (TALL - 0.42) });
  });
  return { u, gap, base };
}

/** The area that belongs to pad i: its touch target. */
export const padBox = ({ u, gap, base }, i) => ({ x: base[i].x - gap / 2, y: base[i].y - u * (TALL - 0.5), w: gap, h: u * (TALL - 0.08) });
