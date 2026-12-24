// Builds www/js/levels.js. Deterministic: each level has its own seed, so one can change without moving the rest.
//   node tools/generate-levels.mjs
// Each level is dealt at random, solved, then played by a careless bot to see how
// often it survives. The deal whose bot win rate is nearest the target is kept.
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { makeState, play, legalMoves, isWon, colour, RAINBOW, ROW } from '../www/js/core.js';
import { solve } from '../www/js/solver.js';

let seed = 0;
const rnd = () => { // mulberry32
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = n => Math.floor(rnd() * n);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function deal({ colours, groups, stacks, empty, lock, ice, sink, puppy, rainbow }) {
  const cols = shuffle([...Array(8).keys()]).slice(0, colours);
  const bag = [];
  for (let g = 0; g < groups; g++) bag.push(...Array(4).fill(cols[g % colours]));
  // Rainbows stand in for kittens of different colours, so each has a best place to go.
  for (const c of cols.slice(0, rainbow || 0)) bag[bag.indexOf(c)] = RAINBOW;
  shuffle(bag);
  const filled = stacks - empty;
  const piles = Array.from({ length: filled }, () => []);
  bag.forEach((c, i) => piles[i % filled].push(c));
  const all = shuffle([...piles, ...Array.from({ length: empty }, () => [])]);
  const level = { stacks: all.map(p => p.map(c => c.toString(16)).join('')) };
  if (piles.some(p => p.some((c, i) => i > 2 && p.slice(i - 3, i).every(d => d === c)))) return deal(arguments[0]);
  const full = shuffle([...all.keys()].filter(i => all[i].length)), bare = shuffle([...all.keys()].filter(i => !all[i].length));
  if (lock) level.locks = { [full.pop()]: lock };
  if (ice) level.ice = Object.fromEntries(full.splice(0, ice).map(i => [i, true]));
  if (sink) level.sinks = Object.fromEntries([...bare, ...full].slice(0, sink).map(i => [i, 2 + int(2)]));
  if (puppy) level.puppy = { row: all.length >= ROW + 3 ? int(2) : 0, every: 3 };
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

/** Sleeping kittens only sit under a different colour, so waking one never changes the rules. */
function addSleepers(level, share) {
  const spots = [];
  makeState(level).stacks.forEach((t, i) => t.forEach((c, j) => {
    if (j < t.length - 1 && colour(t[j + 1]) !== colour(c) && ![c, t[j + 1]].some(x => colour(x) === RAINBOW)) spots.push([i, j]);
  }));
  level.sleep = shuffle(spots).slice(0, Math.round(spots.length * share)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function build(spec) {
  let best = null, bestScore = Infinity;
  for (let i = 0; i < spec.tries; i++) {
    const level = deal(spec);
    const { path } = solve(makeState(level), { limit: 5000 });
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

// A new idea about every ten levels. Each opens with an easy level that teaches it,
// returns in the next two, then mixes with the ones before it.
const INTRO = { lock: 12, sleep: 18, ice: 25, sink: 35, puppy: 45, rainbow: 55 };
const LAST = 80;

function specFor(n) {
  // Waves of five: ease in, build, spike, then a breather.
  const wave = [0.05, 0, -0.03, -0.1, 0.2][n % 5];
  const p = Math.min(1, (n - 4) / 60);
  const fresh = Object.keys(INTRO).find(k => n >= INTRO[k] && n < INTRO[k] + 3);
  const teach = fresh && n === INTRO[fresh], soft = fresh && !teach; // easy, then gentle
  const known = Object.keys(INTRO).filter(k => n >= INTRO[k] + 3);
  const on = new Set(fresh ? [fresh] : []);
  if (!teach && known.length && n % 5 !== 4) {
    on.add(known[(n * 7) % known.length]);
    if (n > 50) on.add(known[(n * 3 + 1) % known.length]);
  }
  const colours = teach || soft ? Math.min(teach ? 5 : 6, 3 + Math.floor((n - 4) / 7)) : Math.min(8, 3 + Math.floor((n - 4) / 7));
  const groups = Math.min(soft ? 6 : 8, colours + (n > 12 && n % 3 === 0 && !teach ? 1 : 0));
  const empty = groups >= 5 ? 2 : 1;
  return {
    colours, groups, empty, stacks: Math.min(8, Math.ceil((groups * 4) / 5) + empty),
    slack: Math.round(8 - 3 * p) + (teach ? 2 : soft ? 3 : 0) + (on.has('rainbow') ? 3 : 0),
    target: teach ? 0.7 : soft ? 0.4 : Math.max(0.03, 0.6 - 0.5 * p + wave),
    lock: on.has('lock') ? 1 + int(2) : 0,
    sleep: on.has('sleep') ? 0.25 + 0.3 * p : 0,
    ice: on.has('ice') ? (n < 45 || n % 2 ? 1 : 2) : 0,
    sink: on.has('sink') ? (teach || n % 2 ? 1 : 2) : 0,
    puppy: on.has('puppy'),
    rainbow: on.has('rainbow') ? 1 + (n % 2) : 0,
    tries: 50,
  };
}

const lessons = [
  { stacks: ['011', '11', '000'], moves: 0, par: 2, path: '10 02', tip: 'Tap a kitten, then tap where it should hop. Four alike become a cat.' },
  { stacks: ['22', '0022', '00'], moves: 0, par: 1, path: '01', tip: 'The kitten underneath calls its friends next door. Make four pink ones.' },
  { stacks: ['1133', '1300', '13', '00'], moves: 8, par: 1, path: '31', tip: 'Which way you hop matters. Can you clear the garden in one move?' },
];
const jobs = [];
for (let n = 4; n <= LAST; n++) jobs.push({ n });
for (let i = 0; i < 31; i++) jobs.push({ daily: i });

function work(job, index) {
  seed = 20261224 + index * 7919;
  if (job.n) return build(specFor(job.n));
  const extra = [{}, { sleep: 0.3 }, { ice: 1 }, { puppy: true }, { rainbow: 2 }, { sink: 1 }][job.daily % 6];
  return build({ colours: 6, groups: 7, stacks: 8, empty: 2, slack: 6, target: 0.35, tries: 40, ...extra });
}

if (!isMainThread) {
  const { from, step } = workerData;
  for (let i = from; i < jobs.length; i += step) parentPort.postMessage([i, work(jobs[i], i)]);
} else {
const made = [], step = availableParallelism();
await Promise.all([...Array(step).keys()].map(from => new Promise((ok, fail) => {
  const w = new Worker(new URL(import.meta.url), { workerData: { from, step } });
  w.on('message', ([i, level]) => { made[i] = level; });
  w.on('error', fail); w.on('exit', ok);
})));
const levels = [...lessons, ...made.slice(0, LAST - 3)], daily = made.slice(LAST - 3);
levels.concat(daily).forEach((l, i) => l.rate !== undefined && console.log(i + 1, 'par', l.par, 'moves', l.moves, 'bot', l.rate.toFixed(2)));
const out = list => '[\n' + list.map(({ rate, ...l }) => '  ' + JSON.stringify(l)).join(',\n') + '\n]';
writeFileSync(new URL('../www/js/levels.js', import.meta.url),
  `// Generated by tools/generate-levels.mjs. Do not edit by hand.\n// stacks: bottom to top, one hex digit per kitten colour. moves: 0 means unlimited.\nexport const LEVELS = ${out(levels)};\n\nexport const DAILY = ${out(daily)};\n`);
}
