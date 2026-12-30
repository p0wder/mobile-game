// Player save data. Missing fields are filled from DEFAULTS, so old saves keep loading.
import { isNative, loadBackup, saveBackup } from './native.js';
const KEY = 'tiltaway.v1';
const DEFAULTS = {
  best: 0, games: 0, lines: 0, taught: false, theme: 'toybox',
  daily: { day: '', best: 0, streak: 0 },
  combos: {}, // combo book: id -> times made
  runs: { endless: null, daily: null }, // games in progress
  sound: true, music: true, buzz: true,
};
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
/** The same number for everyone on the same day. */
export const daySeed = () => [...day()].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) | 0;
export const dayStreak = () => (save.daily.day === day() || save.daily.day === day(-1) ? save.daily.streak : 0);
