// Player save data. Bump nothing: missing fields are filled from DEFAULTS, so old saves keep loading.
import { isNative, loadBackup, saveBackup } from './native.js';

const KEY = 'kittenpile.v1';
const DEFAULTS = {
  next: 1,            // highest unlocked level
  stars: {},          // level number -> best stars
  fish: 120,          // soft currency, earned by playing
  boosts: { undo: 5, hint: 3, meow: 2 },
  daily: { last: '', streak: 0 },
  sound: true,
  music: true,
  buzz: true,
  powers: { wings: 3, storm: 1, endless: 1 }, // sold in the shop; everyone starts with a few to try
  charge: [3, 0, 0, 0, 0, 0, 0, 0], // groups combined per coat, towards its superpower. Ginger starts ready to try
  found: {},          // cat book: coat -> evolved forms seen, e.g. { 0: [1, 2] }
  best: {},           // level number -> best score
  receipts: [],       // store transactions already granted
  endlessOn: '',      // the garden an endless-moves power is running on
  run: null,          // puzzle in progress
};
export const FULL = 3; // groups of a coat that charge its superpower
export const PRICE = { undo: 15, hint: 40, meow: 60, moves: 80 };

let data;
try { data = JSON.parse(localStorage.getItem(KEY) || (isNative && await loadBackup(KEY))) || {}; } catch { data = {}; }
if (!data.next) { // progress from when this was a game about frogs
  try { const { next, stars } = JSON.parse(localStorage.getItem('frogpile.v1')); data = { next, stars }; } catch { /* none */ }
}
export const save = { ...structuredClone(DEFAULTS), ...data };
export function commit() {
  const text = JSON.stringify(save);
  try { localStorage.setItem(KEY, text); } catch { /* private mode: play on without saving */ }
  saveBackup(KEY, text);
}

/** Local calendar day as YYYY-MM-DD, offset in days. */
export function day(offset = 0) {
  const d = new Date(); d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const dayNumber = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
export const streak = () => (save.daily.last === day() || save.daily.last === day(-1) ? save.daily.streak : 0);
