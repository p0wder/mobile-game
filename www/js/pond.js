// Canvas renderer: owns where every frog is drawn and plays back rule events.
import { ROW, colour, isOpen, topRun } from './core.js';
import { frogSprite, lilyPad, SPRITE } from './art.js';
import * as sfx from './sound.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const PITCH = 0.56, TALL = 4.45; // in frog widths

export class Pond {
  constructor(canvas) {
    this.cv = canvas; this.c = canvas.getContext('2d');
    this.frogs = new Map(); this.tweens = []; this.fx = []; this.asleep = new Set();
    this.state = null; this.picked = -1; this.hint = null; this.speed = 1; this.shake = 0;
    this.last = 0;
  }

  setState(state, asleep) {
    this.state = state; this.shown = state; this.asleep = asleep; this.tweens = []; this.fx = []; this.picked = -1; this.hint = null; this.base = null;
    this.frogs.clear();
    state.stacks.forEach((t, i) => t.forEach((cell, j) => this.frogs.set(cell, { cell, ...this.spot(i, j), sq: 0, mouth: 0 })));
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    if (!r.width || !this.state) return;
    this.dpr = Math.min(3, devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.cv.width = Math.round(r.width * this.dpr); this.cv.height = Math.round(r.height * this.dpr);
    const n = this.state.stacks.length, rows = Math.ceil(n / ROW), cols = Math.min(ROW, n);
    this.u = Math.min(92, (this.w - 12) / (cols * 1.34), this.h / (rows * TALL));
    this.gap = Math.min(this.u * 1.6, (this.w - 12) / cols);
    this.base = [...Array(n).keys()].map(i => {
      const row = Math.floor(i / ROW), inRow = Math.min(ROW, n - row * ROW);
      const rowH = this.u * TALL, top = (this.h - rows * rowH) / 2;
      return { x: this.w / 2 + (i % ROW - (inRow - 1) / 2) * this.gap, y: top + (row + 1) * rowH - this.u * 0.42 };
    });
    if (!this.tweens.length) this.state.stacks.forEach((t, i) => t.forEach((cell, j) => Object.assign(this.frogs.get(cell) || {}, this.spot(i, j))));
  }

  spot(i, j) { return this.base ? { x: this.base[i].x, y: this.base[i].y - j * this.u * PITCH } : { x: 0, y: 0 }; }
  box(i) { return { x: this.base[i].x - this.gap / 2, y: this.base[i].y - this.u * (TALL - 0.5), w: this.gap, h: this.u * (TALL - 0.05) }; }

  tween(ms, step, delay = 0) {
    if (calm.matches) { ms *= 0.4; delay *= 0.4; }
    return new Promise(done => this.tweens.push({ t: -delay, ms, step, done }));
  }
  wait(ms) { return this.tween(ms, () => {}); }

  jump(cell, to, lift, ms, delay) {
    const f = this.frogs.get(cell); let from = null; f.air = true;
    return this.tween(ms, k => {
      from ||= { x: f.x, y: f.y };
      f.x = from.x + (to.x - from.x) * k;
      f.y = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * lift;
      f.sq = k < 1 ? 0.12 * Math.sin(k * Math.PI) : 0;
    }, delay).then(() => { f.air = false; this.land(f); });
  }
  land(f) { this.tween(170, k => { f.sq = -0.2 * Math.sin(k * Math.PI) * (1 - k); }); }
  nudge(i) {
    for (const cell of this.state.stacks[i]) { const f = this.frogs.get(cell), x = this.spot(i, 0).x; this.tween(220, k => { f.x = x + Math.sin(k * 18) * 5 * (1 - k); }); }
  }

  /** Animate events; piles tracks the board as shown, so heights are right mid-chain. */
  async playback(before, events, after) {
    const piles = before.stacks.map(t => t.slice());
    this.shown = { stacks: piles, locks: before.locks, popped: before.popped };
    this.state = after; this.picked = -1; this.hint = null;
    const send = (from, to, cells, wait = 0) => {
      piles[from].splice(piles[from].length - cells.length);
      return cells.slice().reverse().map((cell, k) => { // top frog goes first
        piles[to].push(cell);
        return this.jump(cell, this.spot(to, piles[to].length - 1), this.u * 1.1, 230, wait + k * 45);
      });
    };
    for (const e of events) {
      if (e.type === 'hop') { sfx.hop(); await Promise.all(send(e.from, e.to, e.cells)); }
      if (e.type === 'call') {
        const top = this.frogs.get(piles[e.at][piles[e.at].length - 1]);
        sfx.croak(colour(top.cell)); sfx.buzz(12);
        this.ring(top.x, top.y - this.u * 0.4);
        await this.tween(260, k => { top.mouth = k < 0.95; top.sq = 0.14 * Math.sin(k * 9); });
        top.mouth = 0;
        sfx.hop();
        await Promise.all(e.calls.flatMap((q, i) => send(q.from, e.at, q.cells, i * 60)));
      }
      if (e.type === 'leap') { piles[e.at].splice(piles[e.at].length - e.cells.length); this.shown.popped++; await this.leap(e); }
      if (e.type === 'unlock') { this.burst(this.base[e.at].x, this.base[e.at].y - this.u, '#c9e27a', 18); sfx.croak(6); }
    }
    // Same-colour frogs keep board order, so settle each one exactly.
    after.stacks.forEach((t, i) => t.forEach((cell, j) => Object.assign(this.frogs.get(cell), this.spot(i, j))));
    this.shown = after;
  }

  async leap(e) {
    sfx.leap(e.chain); sfx.buzz(e.chain > 1 ? [20, 30, 40] : 18);
    const b = this.base[e.at], top = this.frogs.get(e.cells[e.cells.length - 1]);
    if (e.chain > 1) {
      this.shake = Math.min(9, 3 + e.chain * 1.5);
      this.fx.push({ kind: 'text', x: b.x, y: top.y - this.u * 0.6, t: 0, life: 1.25, text: `Chain ×${e.chain}`, sub: '+1 move' });
    }
    this.burst(b.x, top.y, '#fff', 10 + e.chain * 5);
    const jumps = e.cells.map((cell, k) => {
      const side = k % 2 ? 1 : -1, f = this.frogs.get(cell);
      const to = { x: b.x + side * this.u * (0.7 + k * 0.42), y: b.y + this.u * 0.35 };
      f.leaving = true;
      return this.jump(cell, to, this.u * (2.2 + k * 0.3), 430, (3 - k) * 35).then(() => {
        this.frogs.delete(cell);
        this.fx.push({ kind: 'ripple', x: to.x, y: to.y, t: 0, life: 0.6 });
        this.burst(to.x, to.y, '#bfeee6', 6);
      });
    });
    await this.wait(230); // the next call starts while they are still in the air
    this.leaving = Promise.all(jumps);
  }

  ring(x, y) { for (const d of [0, 0.12, 0.24]) this.fx.push({ kind: 'ring', x, y, t: -d, life: 0.5 }); }
  burst(x, y, fill, n) {
    if (calm.matches) return;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = 60 + Math.random() * 190; this.fx.push({ kind: 'drop', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, r: 2 + Math.random() * 4, fill, t: 0, life: 0.7 }); }
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0); this.last = now;
    if (!this.base || !this.state) return;
    const live = this.tweens; this.tweens = [];
    for (const w of live) {
      w.t += dt * 1000 * this.speed;
      if (w.t >= 0) w.step(ease(Math.min(1, w.t / w.ms)));
      if (w.t >= w.ms) w.done(); else this.tweens.push(w);
    }
    this.draw(now / 1000, dt);
  }

  draw(t, dt) {
    const { c, u, base, shown } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    if (this.shake > 0.2 && !calm.matches) { c.translate(Math.sin(t * 70) * this.shake, Math.cos(t * 55) * this.shake * 0.6); this.shake *= 0.88; }
    // stems join pads that can hear each other
    c.strokeStyle = '#2f8a4c'; c.lineWidth = u * 0.09; c.lineCap = 'round';
    base.forEach((b, i) => { const n = base[i + 1]; if (n && (i + 1) % ROW) { c.beginPath(); c.moveTo(b.x, b.y + u * 0.08); c.quadraticCurveTo((b.x + n.x) / 2, b.y + u * 0.3, n.x, b.y + u * 0.08); c.stroke(); } });
    const src = this.picked >= 0 ? shown.stacks[this.picked] : null;
    base.forEach((b, i) => {
      const target = this.targets?.has(i), hint = this.hint && (this.hint[0] === i || this.hint[1] === i);
      lilyPad(c, b.x, b.y + u * 0.06, u * 0.62, hint ? '#ffd23f' : target ? '#a6e05a' : '#59b04a');
    });
    const px = Math.max(8, Math.round(u * this.dpr * 1.06));
    const paint = (f, lift, awake) => {
      const cycle = (t * 0.37 + (f.cell * 0.618) % 1) % 1;
      const mood = !awake ? 'sleep' : f.mouth ? 'croak' : cycle > 0.965 ? 'blink' : 'calm';
      const s = u * 1.06, sq = f.sq + (f.air ? 0 : Math.sin(t * 2.2 + f.cell) * 0.008);
      c.save(); c.translate(f.x, f.y - lift); c.scale(1 - sq * 0.6, 1 + sq);
      c.drawImage(frogSprite(colour(f.cell), mood, px), -s / 2, -s * 88 / SPRITE, s, s);
      c.restore();
    };
    const drawn = new Set();
    shown.stacks.forEach((pile, i) => {
      const run = src && i === this.picked ? topRun(pile) : 0;
      for (let j = pile.length - 1; j >= 0; j--) { // top down, so lower eyes sit in front
        const f = this.frogs.get(pile[j]); drawn.add(pile[j]);
        if (!f || f.air) continue;
        if (this.asleep.has(f.cell) && j === pile.length - 1) this.asleep.delete(f.cell);
        const up = pile.length - j <= run;
        paint(f, up ? u * 0.34 + Math.sin(t * 7) * u * 0.03 : 0, !this.asleep.has(f.cell));
      }
      if (!isOpen(shown, i)) this.reeds(base[i], shown.locks[i] - shown.popped, pile.length);
    });
    for (const f of this.frogs.values()) if (f.air || !drawn.has(f.cell)) paint(f, 0, true);
    if (this.hint) this.arrow(t);
    this.effects(dt);
  }

  reeds(b, need, tall) {
    const { c, u } = this, h = u * (0.75 + Math.max(tall, 2) * PITCH), y = b.y + u * 0.12;
    c.lineCap = 'round';
    for (const [w, col] of [[0.13, '#1f5b3c'], [0.075, '#c9e27a']]) {
      c.strokeStyle = col; c.lineWidth = u * w;
      for (const k of [-0.52, -0.18, 0.18, 0.52]) { c.beginPath(); c.moveTo(b.x + k * u, y); c.quadraticCurveTo(b.x + k * u * 1.35, y - h * 0.6, b.x + k * u * 0.35, y - h); c.stroke(); }
    }
    const by = y - h * 0.45;
    c.fillStyle = '#17333a'; c.beginPath(); c.arc(b.x, by, u * 0.31, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.font = `${u * 0.36}px "Titan One", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(need, b.x, by + u * 0.02);
  }

  arrow(t) {
    const { c, u } = this, [a, b] = this.hint, i = this.picked === a ? b : a;
    const n = this.state.stacks[i].length, p = this.spot(i, n), y = p.y - u * 0.5 - Math.abs(Math.sin(t * 4)) * u * 0.18;
    c.fillStyle = '#ff4f8b'; c.strokeStyle = '#fff'; c.lineWidth = u * 0.07; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(p.x, y + u * 0.3); c.lineTo(p.x - u * 0.27, y - u * 0.05); c.lineTo(p.x - u * 0.1, y - u * 0.05); c.lineTo(p.x - u * 0.1, y - u * 0.38);
    c.lineTo(p.x + u * 0.1, y - u * 0.38); c.lineTo(p.x + u * 0.1, y - u * 0.05); c.lineTo(p.x + u * 0.27, y - u * 0.05); c.closePath(); c.stroke(); c.fill();
  }

  effects(dt) {
    const { c, u } = this;
    this.fx = this.fx.filter(p => (p.t += dt) < p.life);
    for (const p of this.fx) {
      if (p.t < 0) continue;
      const k = p.t / p.life;
      c.globalAlpha = p.kind === 'text' ? Math.min(1, (1 - k) * 3) : 1 - k;
      if (p.kind === 'drop') { p.vy += 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt; c.fillStyle = p.fill; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); }
      if (p.kind === 'ripple') { c.strokeStyle = '#d6f7ef'; c.lineWidth = 3; c.beginPath(); c.ellipse(p.x, p.y, u * k * 0.8, u * k * 0.26, 0, 0, 7); c.stroke(); }
      if (p.kind === 'ring') { c.strokeStyle = '#fff'; c.lineWidth = 4 * (1 - k); c.beginPath(); c.arc(p.x, p.y, u * (0.3 + k * 1.5), 0, 7); c.stroke(); }
      if (p.kind === 'text') {
        const s = Math.min(1, k * 7) * (1 + 0.25 * Math.max(0, 0.25 - k)), size = Math.min(44, u * 0.62);
        c.font = `${size}px "Titan One", sans-serif`;
        const half = c.measureText(p.text).width / 2 + 10;
        c.save(); c.translate(Math.max(half, Math.min(this.w - half, p.x)), Math.max(size, p.y - k * 34)); c.scale(s, s);
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = '#17333a'; c.lineWidth = 9; c.fillStyle = '#ffd23f';
        c.strokeText(p.text, 0, 0); c.fillText(p.text, 0, 0);
        c.font = `${size * 0.52}px "Titan One", sans-serif`; c.lineWidth = 6; c.fillStyle = '#fff';
        c.strokeText(p.sub, 0, size * 0.8); c.fillText(p.sub, 0, size * 0.8);
        c.restore();
      }
    }
    c.globalAlpha = 1;
  }
}
const ease = k => k * k * (3 - 2 * k);

/** Home screen: a wobbling pile of every frog. */
export function drawHero(cv, now) {
  const r = cv.getBoundingClientRect(); if (!r.width || r.height < 40) return;
  const dpr = Math.min(3, devicePixelRatio || 1), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, r.width, r.height);
  const rows = [[4], [2, 1], [3, 0, 6], [5, 1, 2, 7]];
  const u = Math.min(r.width / 4.3, r.height / 3.9), t = calm.matches ? 0 : now / 1000;
  const cx = r.width / 2, floor = r.height - u * 0.8;
  lilyPad(c, cx, floor, u * 2.02);
  rows.forEach((row, y) => row.forEach((col, x) => {
    const k = y * 7 + x * 3, up = rows.length - 1 - y;
    const beat = (t * 0.22 + k * 0.137) % 1, mood = beat > 0.95 ? 'croak' : beat > 0.5 && beat < 0.53 ? 'blink' : 'calm';
    const sq = Math.sin(t * 2.4 + k) * 0.025, s = u * 1.12, px = Math.round(s * dpr);
    c.save(); c.translate(cx + (x - (row.length - 1) / 2) * u * 0.98 + Math.sin(t * 1.3) * up * 2.5, floor - up * u * 0.68);
    c.scale(1 - sq, 1 + sq); c.drawImage(frogSprite(col, mood, px), -s / 2, -s * 0.88, s, s); c.restore();
  }));
}
