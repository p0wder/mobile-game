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
export function setAudio(settings) { Object.assign(on, settings); runMusic(); }
// Phones only allow sound after a touch.
addEventListener('pointerup', () => { touched = true; if (ac && ac.state !== 'running') ac.resume(); runMusic(); }, true);
document.addEventListener('visibilitychange', () => { runMusic(); if (document.hidden) setTimeout(() => { if (document.hidden) ac?.suspend(); }, 900); else if (touched) ac?.resume(); });

const buzz = (kind, n) => { if (on.buzz) feel(kind, n); };
function tone(type, f0, f1, dur, vol, delay = 0) {
  if (!on.sound || !wake()) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
// Notes from the same scale as the music.
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
const note = i => 293.66 * 2 ** (SCALE[Math.max(0, Math.min(12, i))] / 12);
const bell = (i, vol = 0.12, delay = 0, len = 0.5) => { tone('sine', note(i), note(i), len, vol, delay); tone('sine', note(i) * 2, note(i) * 2, len * 0.5, vol * 0.3, delay); };

export const tap = () => { tone('sine', note(3), note(4), 0.08, 0.09); buzz('tick'); };
export const nope = () => { tone('triangle', 185, 138, 0.16, 0.12); buzz('no'); };
export const hop = () => tone('sine', 294, 587, 0.15, 0.12);
export const land = () => buzz('land');
/** A voice: a buzzy tone through two moving mouth shapes. path: pitch over time, in hertz. */
function voice(path, dur, vol, { open = 1, rough = 0, wobble = 0, delay = 0 } = {}) {
  if (!on.sound || !wake()) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), out = ac.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueCurveAtTime(new Float32Array(path), t, dur);
  if (wobble || rough) {
    const lfo = ac.createOscillator(), depth = ac.createGain();
    lfo.frequency.value = rough ? 34 : 7; depth.gain.value = rough || wobble;
    lfo.connect(depth).connect(o.frequency); lfo.start(t); lfo.stop(t + dur);
  }
  // "m" (closed), "ee-aa" (open), "ow" (closing)
  for (const [q, gain, shape] of [[5, 1, [350, 950 * open, 800 * open, 420]], [7, 0.55, [900, 2300 * open, 1500 * open, 800]]]) {
    const f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueCurveAtTime(new Float32Array(shape), t, dur); g.gain.value = gain;
    o.connect(f).connect(g).connect(out);
  }
  out.gain.setValueCurveAtTime(new Float32Array([0, 0.35, 1, 0.9, 0.5, 0]).map(v => v * vol), t, dur);
  out.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
// Every coat has its own meow: [pitch path], length, extras.
const MEOWS = [
  [[520, 760, 700, 480], 0.42, {}],                                  // ginger: a proper meow
  [[620, 900, 980, 760], 0.3, { open: 1.15 }],                       // golden: bright, asks a question
  [[780, 1050, 980, 820], 0.24, { open: 1.2 }],                      // pink: a tiny mew
  [[430, 560, 540, 380], 0.6, { wobble: 14 }],                       // blue: long and mournful
  [[600, 720, 700, 700, 560], 0.5, { wobble: 26 }],                  // white: fluttery
  [[480, 880, 520, 860, 500], 0.46, {}],                             // lilac: sing-song
  [[560, 640, 760, 940], 0.22, { rough: 90 }],                       // mint: a rolling "mrrp"
  [[330, 470, 430, 260], 0.55, { open: 0.85, rough: 26 }],           // black: low and raspy
  [[500, 700, 900, 1100, 1300], 0.5, { wobble: 30, open: 1.2 }],     // rainbow
];
export function meow(coat = 0) {
  const [path, dur, extra] = MEOWS[coat], k = 0.95 + Math.random() * 0.1; // never quite the same twice
  voice(path.map(f => f * k), dur, 0.32, extra);
  buzz('meow');
}
/** The bigger the cat, the deeper it gets: a grown-up meow, then growls, then a roar. */
export function evolved(form) {
  if (form === 1) return voice([380, 560, 500, 330], 0.4, 0.4, { delay: 0.05 });
  const low = 230 - form * 24;
  voice([low, low * 1.5, low * 1.2, low * 0.7], 0.45 + form * 0.09, 0.3 + form * 0.03, { rough: 18 + form * 6, open: 0.95 - form * 0.05, delay: 0.05 });
}
export function purr() {
  if (!on.sound || !wake()) return;
  for (let k = 0; k < 26; k++) tone('triangle', 62, 48, 0.036, 0.13 * Math.sin((k + 1) / 27 * Math.PI), k * 0.042);
}
export const power = () => { [0, 2, 5, 7].forEach((n, i) => bell(n + 2, 0.09, i * 0.05)); buzz('chain'); };
export function leap(chain) { // climbs with every link in a chain
  [0, 1, 2].forEach(i => bell(chain - 1 + i * 2, 0.1, i * 0.06));
  buzz('leap', chain);
  if (playing) music.lift(chain);
}
function whoosh(delay = 0) {
  if (!on.sound || !wake()) return;
  const len = Math.floor(ac.sampleRate * 0.25), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = 1300; g.gain.value = 0.1;
  s.connect(f).connect(g).connect(ac.destination); s.start(ac.currentTime + delay);
}
export const crack = () => { [9, 11, 12].forEach((n, i) => bell(n, 0.07, i * 0.04, 0.2)); buzz('land'); };
export const storm = () => { tone('sawtooth', 70, 40, 0.9, 0.16); [0, 3, 5, 8, 10, 12].forEach((n, i) => bell(n, 0.1, i * 0.05)); whoosh(0.1); buzz('storm'); };
export const win = () => { [0, 2, 4, 5, 7, 9].forEach((n, i) => bell(n, 0.12, i * 0.1, 0.8)); purr(); buzz('win'); };
export const lose = () => { [4, 2, 0].forEach((n, i) => bell(n, 0.09, i * 0.2, 0.7)); buzz('lose'); };
