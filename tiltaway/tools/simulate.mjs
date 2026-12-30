// Plays many games with simulated players, to check how long games last and how much tipping helps.
//   node tools/simulate.mjs [games]
import { newGame, place, tip, status, spots, slide, blast, moveGems, forecast, canTip, SHAPES, DIRS, N } from '../www/js/core.js';

function mess(g) { // lower is tidier: edges between full and empty cells, plus holes
  let m = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = !!g[y * N + x]; if (v) m += 0.6;
    if (x < N - 1 && v !== !!g[y * N + x + 1]) m++;
    if (y < N - 1 && v !== !!g[(y + 1) * N + x]) m++;
  }
  return m;
}
/** slip: how far off the best move a player strays. useTips: whether they tip at all. */
function game(seed, slip, useTips) {
  const s = newGame(seed); let moves = 0, tips = 0, chains = 0, deep = 0; const found = {};
  const note = ev => ev.forEach(e => e.found?.forEach(k => { found[k] = (found[k] || 0) + 1; }));
  for (; moves < 900;) {
    const st = status(s);
    if (st === 'over') break;
    let best = null;
    s.tray.forEach((id, slot) => { if (id !== null) for (const [x, y] of spots(s.grid, SHAPES[id])) {
      const g = s.grid.slice(); for (const [cx, cy] of SHAPES[id].cells) g[(y + cy) * N + x + cx] = 1;
      const b = forecast(s, slot, x, y); if (b) for (const i of b.hit) g[i] = 0;
      const v = mess(g) - (b ? 8 : 0) + Math.random() * slip;
      if (!best || v < best.v) best = { v, slot, x, y };
    } });
    const crowded = s.grid.filter(Boolean).length > 34;
    if (useTips && (!best || crowded)) {
      let bt = null;
      for (const d of Object.keys(DIRS)) if (canTip(s, d)) {
        const g = s.grid.slice(), gems = s.gems.slice(); let n = 0; for (;;) { moveGems(gems, slide(g, d)); const b = blast(g, gems); if (!b) break; n++; for (const i of b.hit) { g[i] = 0; gems[i] = 0; } }
        const v = mess(g) - n * 8; if (!bt || v < bt.v) bt = { v, d, n };
      }
      if (bt && (!best || bt.n > 0)) { const ev = tip(s, bt.d); note(ev); const c = ev.filter(e => e.t === 'clear').length; tips++; chains += c > 0; deep += c > 1; continue; }
    }
    if (!best) break;
    note(place(s, best.slot, best.x, best.y)); moves++;
  }
  return { moves, lines: s.lines, score: s.score, tips, chains, deep, found };
}
const n = +process.argv[2] || 200, q = (a, p) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
for (const [name, slip] of [['careless', 22], ['casual', 12], ['careful', 4]].filter(p => !process.argv[3] || p[0] === process.argv[3])) for (const useTips of [false, true]) {
  const r = Array.from({ length: n }, (_, i) => game(i * 7919 + 1, slip, useTips));
  const c = k => r.map(g => g[k]), sum = k => c(k).reduce((a, b) => a + b, 0);
  console.log(`${name.padEnd(9)} ${useTips ? 'tipping   ' : 'no tipping'} blocks placed ${[0.1, 0.5, 0.9].map(p => q(c('moves'), p)).join(' / ')}  score ${q(c('score'), 0.5)}  tips ${(sum('tips') / n).toFixed(1)}  tips that clear ${Math.round(100 * sum('chains') / (sum('tips') || 1))}%  chains ${Math.round(100 * sum('deep') / (sum('tips') || 1))}%`);
  const all = {}; for (const g of r) for (const k in g.found) all[k] = (all[k] || 0) + g.found[k];
  console.log('          combos per game: ' + Object.entries(all).map(([k, v]) => `${k} ${(v / n).toFixed(1)}`).join(', '));
}