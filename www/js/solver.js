import { GROUP, colour, isWon, legalMoves, play, clone } from './core.js';

const key = s => s.stacks.map(t => t.map(c => colour(c).toString(16)).join('')).join('|');

// Every move joins at most one pair of runs, so runs beyond one per remaining group cost a move each.
function estimate(s) {
  let runs = 0, frogs = 0;
  for (const t of s.stacks) {
    frogs += t.length;
    for (let i = 0; i < t.length; i++) if (!i || colour(t[i]) !== colour(t[i - 1])) runs++;
  }
  return Math.max(frogs ? 1 : 0, runs - frogs / GROUP);
}

/**
 * Weighted A*. Returns { path, exhausted }: path is a list of [from, to] or null,
 * and exhausted is true when every reachable position was tried (so it cannot be won).
 */
export function solve(start, { limit = 40000, weight = 1.6 } = {}) {
  const root = { s: clone(start), g: 0, prev: null, move: null };
  const buckets = [[root]];
  const seen = new Map([[key(start), 0]]);
  let tried = 0;
  for (let f = 0; f < buckets.length; f++) {
    const bucket = buckets[f];
    while (bucket && bucket.length) {
      const n = bucket.pop();
      if (isWon(n.s)) {
        const path = [];
        for (let k = n; k.move; k = k.prev) path.push(k.move);
        return { path: path.reverse(), exhausted: false };
      }
      if (seen.get(key(n.s)) < n.g) continue;
      if (++tried > limit) return { path: null, exhausted: false };
      for (const [a, b] of legalMoves(n.s)) {
        const s = play(n.s, a, b).state, g = n.g + 1, k = key(s);
        if (seen.has(k) && seen.get(k) <= g) continue;
        seen.set(k, g);
        const at = Math.max(f, Math.round(g + weight * estimate(s)));
        (buckets[at] ||= []).push({ s, g, prev: n, move: [a, b] });
      }
    }
  }
  return { path: null, exhausted: true };
}
