// Builds www/js/levels.js. Deterministic: same seed, same levels.
//   node tools/generate-levels.mjs
// Each level is dealt at random, solved, then played by a careless bot to see how
// often it survives. The deal whose bot win rate is nearest the target is kept.
import { writeFileSync } from 'node:fs';
import { makeState, play, legalMoves, isWon, colour } from '../www/js/core.js';
import { solve } from '../www/js/solver.js';

let seed = 20261224;
const rnd = () => { // mulberry32
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = n => Math.floor(rnd() * n);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function deal({ colours, groups, stacks, empty, lock }) {
  const cols = shuffle([...Array(8).keys()]).slice(0, colours);
  const bag = [];
  for (let g = 0; g < groups; g++) bag.push(...Array(4).fill(cols[g % colours]));
  shuffle(bag);
  const filled = stacks - empty;
  const piles = Array.from({ length: filled }, () => []);
  bag.forEach((c, i) => piles[i % filled].push(c));
  const all = shuffle([...piles, ...Array.from({ length: empty }, () => [])]);
  const level = { stacks: all.map(p => p.map(c => c.toString(16)).join('')) };
  if (piles.some(p => p.some((c, i) => i > 2 && p.slice(i - 3, i).every(d => d === c)))) return deal(arguments[0]);
  if (lock) {
    const full = all.map((p, i) => (p.length ? i : -1)).filter(i => i >= 0);
    level.locks = { [full[int(full.length)]]: lock };
  }
  return level;
}

/** Bot: takes joining moves most of the time, never plans. */
function botWinRate(level, budget, runs) {
  let wins = 0;
  for (let r = 0; r < runs; r++) {
    let s = makeState(level), left = budget;
    while (left > 0 && !isWon(s)) {
      const moves = legalMoves(s);
      if (!moves.length) break;
      const joins = moves.filter(([, b]) => s.stacks[b].length);
      const pool = joins.length && rnd() < 0.8 ? joins : moves;
      const res = play(s, ...pool[int(pool.length)]);
      s = res.state; left += res.bonus - 1;
    }
    if (isWon(s)) wins++;
  }
  return wins / runs;
}

/** Sleeping frogs only sit under a different colour, so waking one never changes the rules. */
function addSleepers(level, share) {
  const spots = [];
  makeState(level).stacks.forEach((t, i) => t.forEach((c, j) => {
    if (j < t.length - 1 && colour(t[j + 1]) !== colour(c)) spots.push([i, j]);
  }));
  level.sleep = shuffle(spots).slice(0, Math.round(spots.length * share)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function build(spec) {
  let best = null, bestScore = Infinity;
  for (let i = 0; i < spec.tries; i++) {
    const level = deal(spec);
    const { path } = solve(makeState(level), { limit: 6000 });
    if (!path || path.length < spec.groups) continue;
    let s = makeState(level), chains = 0;
    for (const m of path) { const r = play(s, ...m); s = r.state; chains += r.bonus; }
    const budget = path.length + spec.slack;
    const rate = botWinRate(level, budget, 80);
    const score = Math.abs(rate - spec.target) + (chains ? 0 : 0.3);
    if (score < bestScore) {
      bestScore = score;
      best = { ...level, moves: budget, par: path.length, path: path.map(m => m.join('')).join(' '), rate };
    }
  }
  if (!best) throw new Error('no level for ' + JSON.stringify(spec));
  if (spec.sleep) addSleepers(best, spec.sleep);
  return best;
}

function specFor(n) {
  // Waves of five: ease in, build, spike, then a breather.
  const wave = [0.05, 0, -0.03, -0.1, 0.2][n % 5];
  const p = Math.min(1, (n - 4) / 46);
  const colours = Math.min(8, 3 + Math.floor((n - 4) / 6));
  const groups = Math.min(8, colours + (n > 12 && n % 3 === 0 ? 1 : 0));
  const empty = groups >= 5 ? 2 : 1;
  const stacks = Math.min(8, Math.ceil((groups * 4) / 5) + empty);
  return {
    colours, groups, stacks, empty,
    slack: Math.round(8 - 3 * p),
    target: Math.max(0.02, 0.6 - 0.5 * p + wave),
    lock: n >= 12 && n % 4 === 0 ? 1 + int(2) : 0,
    sleep: n >= 18 && n % 3 !== 1 ? 0.25 + 0.35 * p : 0,
    tries: 60,
  };
}

const lessons = [
  { stacks: ['011', '11', '000'], moves: 0, par: 2, path: '10 02', tip: 'Tap a frog, then tap where it should hop. Four alike leap away.' },
  { stacks: ['22', '0022', '00'], moves: 0, par: 1, path: '01', tip: 'The frog underneath calls its friends next door. Make four pink ones.' },
  { stacks: ['1133', '1300', '13', '00'], moves: 8, par: 1, path: '31', tip: 'Which way you hop matters. Can you clear the pond in one move?' },
];
const levels = [...lessons];
for (let n = 4; n <= 60; n++) { levels.push(build(specFor(n))); process.stdout.write('.'); }
const daily = [];
for (let i = 0; i < 31; i++) {
  daily.push(build({ colours: 6, groups: 7, stacks: 8, empty: 2, slack: 6, target: 0.35, lock: 0, sleep: i % 2 ? 0.3 : 0, tries: 40 }));
  process.stdout.write('d');
}
console.log();
levels.concat(daily).forEach((l, i) => l.rate !== undefined && console.log(i + 1, 'par', l.par, 'moves', l.moves, 'bot', l.rate.toFixed(2)));
const out = list => '[\n' + list.map(({ rate, ...l }) => '  ' + JSON.stringify(l)).join(',\n') + '\n]';
writeFileSync(new URL('../www/js/levels.js', import.meta.url),
  `// Generated by tools/generate-levels.mjs. Do not edit by hand.\n// stacks: bottom to top, one hex digit per frog colour. moves: 0 means unlimited.\nexport const LEVELS = ${out(levels)};\n\nexport const DAILY = ${out(daily)};\n`);
