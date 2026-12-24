// Player save data. Bump nothing: missing fields are filled from DEFAULTS, so old saves keep loading.
import { isNative, loadBackup, saveBackup } from './native.js';

const KEY = 'frogpile.v1';
const DEFAULTS = {
  next: 1,            // highest unlocked level
  stars: {},          // level number -> best stars
  flies: 120,         // soft currency, earned by playing
  boosts: { undo: 5, hint: 3, bull: 2 },
  daily: { last: '', streak: 0 },
  sound: true,
  run: null,          // puzzle in progress
};
export const PRICE = { undo: 15, hint: 40, bull: 60, moves: 80 };

let data;
try { data = JSON.parse(localStorage.getItem(KEY) || (isNative && await loadBackup(KEY))) || {}; } catch { data = {}; }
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
