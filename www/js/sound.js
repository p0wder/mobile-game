// All sound is synthesised, so there are no audio files to load or license.
import { buzz as vibrate } from './native.js';

let ac = null, on = true;
export const setSound = v => { on = v; };
function ctx() {
  if (!on) return null;
  try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { return null; }
  return ac;
}
function tone(type, f0, f1, dur, vol, delay = 0) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
export const tap = () => tone('sine', 420, 560, 0.07, 0.12);
export const nope = () => tone('triangle', 190, 130, 0.14, 0.16);
export const hop = () => tone('sine', 260, 620, 0.15, 0.16);
export function croak(step = 0) { // pulsed saw, like a throat pouch
  const f = 150 * 2 ** (step / 6);
  for (let i = 0; i < 4; i++) tone('sawtooth', f * 1.1, f * 0.8, 0.045, 0.09, i * 0.042);
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
export function leap(chain) { // climbs with every link in a chain
  const n = SCALE[Math.min(chain - 1, 7)];
  [0, 4, 7].forEach((k, i) => tone('triangle', 392 * 2 ** ((n + k) / 12), 396 * 2 ** ((n + k) / 12), 0.3, 0.12, i * 0.055));
  splash(0.3);
}
export function splash(delay = 0) {
  const a = ctx(); if (!a) return;
  const len = a.sampleRate * 0.25, b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = 1300; g.gain.value = 0.12;
  s.connect(f).connect(g).connect(a.destination); s.start(a.currentTime + delay);
}
export const win = () => [0, 4, 7, 12, 16].forEach((k, i) => tone('triangle', 523 * 2 ** (k / 12), 526 * 2 ** (k / 12), 0.4, 0.13, i * 0.09));
export const lose = () => [7, 3, 0].forEach((k, i) => tone('triangle', 262 * 2 ** (k / 12), 255 * 2 ** (k / 12), 0.35, 0.12, i * 0.16));
export const buzz = pattern => { if (on) vibrate(pattern); };
