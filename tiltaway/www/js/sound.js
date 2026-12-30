// All sound is synthesised, so there are no audio files to load or license.
import { Music } from './music.js';
import { feel } from './native.js';

let ac = null, music = null, playing = false, touched = false;
const on = { sound: true, music: true, buzz: true };
function wake() {
  try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch { return null; }
  return ac;
}
function runMusic() {
  const want = on.music && touched && !document.hidden;
  if (want === playing || (want && !wake())) return;
  playing = want;
  if (want) (music ||= new Music(ac)).start(); else music.stop();
}
/** settings: { sound, music, buzz } */
export function setAudio({ sound, music, buzz }) { Object.assign(on, { sound, music, buzz }); runMusic(); }
// Phones only allow sound after a touch.
addEventListener('pointerup', () => { touched = true; if (ac && ac.state !== 'running') ac.resume(); runMusic(); }, true);
document.addEventListener('visibilitychange', () => { runMusic(); if (document.hidden) setTimeout(() => { if (document.hidden) ac?.suspend(); }, 900); else if (touched) ac?.resume(); });

const buzz = (kind, n) => { if (on.buzz) feel(kind, n); };
function tone(type, f0, f1, dur, vol, delay = 0) {
  if (!on.sound || !wake()) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
function rush(dur, vol, f0, f1) { // moving air
  if (!on.sound || !wake()) return;
  const len = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0), t = ac.currentTime;
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = b; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.value = vol;
  s.connect(f).connect(g).connect(ac.destination); s.start(t);
}
// Notes from the same scale as the music.
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
const note = i => 293.66 * 2 ** (SCALE[Math.max(0, Math.min(12, i))] / 12);
const bell = (i, vol = 0.12, delay = 0, len = 0.5) => { tone('sine', note(i), note(i), len, vol, delay); tone('sine', note(i) * 2, note(i) * 2, len * 0.5, vol * 0.3, delay); };

export const tap = () => { tone('sine', note(3), note(4), 0.08, 0.09); buzz('tick'); };
export const lift = () => { tone('sine', 330, 494, 0.07, 0.08); buzz('tick'); };
export const nope = () => { tone('triangle', 185, 138, 0.16, 0.12); buzz('no'); };
export const drop = () => { tone('sine', 210, 92, 0.12, 0.3); tone('triangle', 900, 420, 0.035, 0.07); buzz('land'); };
/** step climbs with the streak and with each clear in one tip. */
export function clear(step, lines) {
  for (let i = 0; i < 2 + lines; i++) bell(Math.min(step, 7) + i, 0.11, i * 0.055, 0.6);
  buzz('leap', lines + step > 3 ? 2 : 1);
  if (playing) music.lift(Math.min(4, lines + step / 2));
}
export const pop = () => { tone('sine', 260, 45, 0.3, 0.45); tone('sawtooth', 200, 60, 0.12, 0.09); rush(0.22, 0.5, 1600, 200); buzz('leap', 2); };
export const boom = delay => setTimeout(() => { tone('sine', 150, 34, 0.5, 0.55); tone('sawtooth', 90, 30, 0.22, 0.12); rush(0.4, 0.7, 900, 120); buzz('storm'); }, delay);
export const zap = delay => setTimeout(() => { tone('sawtooth', 1900, 160, 0.24, 0.07); tone('square', 2600, 300, 0.16, 0.03); rush(0.22, 0.4, 2400, 5200); buzz('leap', 2); }, delay);
export const gift = () => { [5, 8, 10, 12].forEach((n, i) => bell(n, 0.08, 0.3 + i * 0.06, 0.6)); };
export const slide = () => rush(0.36, 0.5, 300, 1100);
export const bump = () => { tone('sine', 120, 48, 0.2, 0.42); tone('triangle', 620, 240, 0.04, 0.1); buzz('land'); };
export const earned = () => { [7, 9, 12].forEach((n, i) => bell(n, 0.09, 0.25 + i * 0.07, 0.7)); };
export const best = () => { [0, 2, 4, 5, 7, 9].forEach((n, i) => bell(n, 0.12, i * 0.1, 0.8)); buzz('win'); };
export const over = () => { [4, 2, 0].forEach((n, i) => bell(n, 0.09, i * 0.2, 0.7)); buzz('lose'); };
