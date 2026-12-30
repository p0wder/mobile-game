// The soundtrack: slow chords, a wandering thumb piano and a little water, composed as it plays.
// It never loops exactly. Every note is in D major pentatonic, and so are the game's own sounds,
// so whatever the player does stays in tune.
const BEAT = 60 / 66, BAR = BEAT * 4;
const CHORDS = [ // semitones above D3: bass, then three soft voices
  [-12, 7, 11, 16], [-15, 4, 12, 14], [-7, 9, 12, 16], [-17, 7, 9, 14],
];
const PENTA = [0, 2, 4, 7, 9];
const hz = semis => 146.83 * 2 ** (semis / 12);
const step = i => PENTA[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);

export class Music {
  constructor(ac, out = ac.destination) {
    this.ac = ac;
    this.master = ac.createGain(); this.master.gain.value = 0;
    this.master.connect(out);
    // A long, dark echo ties everything together.
    const len = Math.floor(ac.sampleRate * 3.2), room = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = room.getChannelData(ch); let low = 0; for (let i = 0; i < len; i++) { low += ((Math.random() * 2 - 1) - low) * 0.35; d[i] = low * (1 - i / len) ** 2.6; } }
    this.wet = ac.createConvolver(); this.wet.buffer = room;
    const wetGain = ac.createGain(); wetGain.gain.value = 0.55;
    this.wet.connect(wetGain).connect(this.master);
    this.bar = 0; this.at = 0; this.walk = 7; this.glow = 0;
  }

  start(fade = 4) {
    const t = this.ac.currentTime;
    this.at = t + 0.1;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(0.5, t, fade / 3);
    this.fill();
    this.timer = setInterval(() => this.fill(), 700);
  }
  stop() {
    clearInterval(this.timer);
    this.master.gain.cancelScheduledValues(this.ac.currentTime);
    this.master.gain.setTargetAtTime(0, this.ac.currentTime, 0.25);
  }
  /** Chains brighten the music for a few bars. */
  lift(chain) { this.glow = Math.min(1, this.glow + 0.18 * chain); }

  /** Writes whole bars until the music is a little way ahead of the clock. */
  fill(ahead = 2.5) {
    if (this.at < this.ac.currentTime) this.at = this.ac.currentTime + 0.05; // back from a pause
    while (this.at < this.ac.currentTime + ahead) { this.playBar(this.at); this.at += BAR; this.bar++; this.glow *= 0.72; }
  }
  playBar(t) {
    const chord = CHORDS[Math.floor(this.bar / 2) % CHORDS.length];
    if (this.bar % 2 === 0) { chord.forEach((n, i) => this.pad(hz(n), t + i * 0.12, BAR * 2, i ? 0.05 : 0.085)); this.water(t, BAR * 2); }
    const busy = 0.3 + this.glow * 0.4;
    for (let k = 0; k < 8; k++) {
      if (Math.random() > (k % 4 === 0 ? busy + 0.25 : busy)) continue;
      this.walk += [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)];
      this.walk = Math.max(4, Math.min(13, this.walk));
      this.pluck(hz(step(this.walk)), t + k * BEAT / 2 + Math.random() * 0.02, 0.07 + Math.random() * 0.05);
    }
  }
  pad(f, t, dur, vol) {
    const { ac } = this, g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t); lp.frequency.linearRampToValueAtTime(900 + this.glow * 700, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(420, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur * 1.25);
    lp.connect(g); g.connect(this.master); g.connect(this.wet);
    for (const cents of [-6, 5]) { const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = cents; o.connect(lp); o.start(t); o.stop(t + dur * 1.3); }
  }
  pluck(f, t, vol) {
    const { ac } = this;
    for (const [mult, v, len] of [[1, vol, 1.6], [2, vol * 0.3, 0.7], [5.4, vol * 0.08, 0.12]]) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = f * mult;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(this.master); g.connect(this.wet); o.start(t); o.stop(t + len + 0.05);
    }
  }
  water(t, dur) {
    const { ac } = this;
    if (!this.noise) { const n = ac.sampleRate * 4; this.noise = ac.createBuffer(1, n, ac.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.7;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.02, t + dur / 2); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + dur);
  }
}
