// Canvas renderer: owns where every kitten is drawn and plays back rule events.
import { FORMS, ROW, clone, colour, puppyAt, puppyWait, runColour, topRun } from './core.js';
import { layoutPads, padBox } from './layout.js';
import { getFold } from './screen.js';
import { catSprite, cushion, SPRITE } from './art.js';
import * as sfx from './sound.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const PITCH = 0.56; // in kitten widths

export class Garden {
  constructor(canvas) {
    this.cv = canvas; this.c = canvas.getContext('2d');
    this.kittens = new Map(); this.tweens = []; this.fx = []; this.asleep = new Set();
    this.state = null; this.picked = -1; this.hint = null; this.speed = 1; this.shake = 0;
    this.last = 0;
  }

  setState(state, asleep) {
    this.playing = false; this.state = state; this.shown = state; this.asleep = asleep; this.tweens = []; this.fx = []; this.picked = -1; this.hint = null; this.base = null;
    this.kittens.clear();
    state.stacks.forEach((t, i) => t.forEach((cell, j) => this.kittens.set(cell, { cell, ...this.spot(i, j), sq: 0, mouth: 0 })));
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    if (!r.width || !this.state) return;
    this.dpr = Math.min(3, devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.cv.width = Math.round(r.width * this.dpr); this.cv.height = Math.round(r.height * this.dpr);
    const f = getFold(), fold = f && { ...f, x: f.x - r.left, y: f.y - r.top };
    Object.assign(this, layoutPads(this.state.stacks.length, r.width, r.height, fold));
    // Mid-move, kittens finish their hop and playback puts them on the new spots.
    if (!this.playing) this.settle();
  }
  settle() { this.state.stacks.forEach((t, i) => t.forEach((cell, j) => Object.assign(this.kittens.get(cell) || {}, this.spot(i, j)))); }

  spot(i, j) { return this.base ? { x: this.base[i].x, y: this.base[i].y - j * this.u * PITCH } : { x: 0, y: 0 }; }
  box(i) { return padBox(this, i); }

  tween(ms, step, delay = 0) {
    if (calm.matches) { ms *= 0.4; delay *= 0.4; }
    return new Promise(done => this.tweens.push({ t: -delay, ms, step, done }));
  }
  wait(ms) { return this.tween(ms, () => {}); }

  jump(cell, to, lift, ms, delay) {
    const f = this.kittens.get(cell); let from = null; f.air = true;
    return this.tween(ms, k => {
      from ||= { x: f.x, y: f.y };
      f.x = from.x + (to.x - from.x) * k;
      f.y = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * lift;
      f.sq = k < 1 ? 0.12 * Math.sin(k * Math.PI) : 0;
    }, delay).then(() => { f.air = false; this.land(f); });
  }
  land(f) { this.tween(170, k => { f.sq = -0.2 * Math.sin(k * Math.PI) * (1 - k); }); }
  nudge(i) {
    for (const cell of this.state.stacks[i]) { const f = this.kittens.get(cell), x = this.spot(i, 0).x; this.tween(220, k => { f.x = x + Math.sin(k * 18) * 5 * (1 - k); }); }
  }

  /** Animate events; piles tracks the board as shown, so heights are right mid-chain. */
  async playback(before, events, after) {
    const piles = before.stacks.map(t => t.slice());
    this.shown = { ...clone(before), stacks: piles };
    this.state = after; this.picked = -1; this.hint = null; this.playing = true;
    const send = (from, to, cells, wait = 0) => {
      piles[from].splice(piles[from].length - cells.length);
      return cells.slice().reverse().map((cell, k) => { // top kitten goes first
        piles[to].push(cell);
        return this.jump(cell, this.spot(to, piles[to].length - 1), this.u * 1.1, 230, wait + k * 45);
      });
    };
    for (const e of events) {
      if (e.type === 'hop') { sfx.hop(); await Promise.all(send(e.from, e.to, e.cells)); sfx.land(); }
      if (e.type === 'sink') { this.shown.sinks[e.at] = e.left; this.fx.push({ kind: 'ripple', x: this.base[e.at].x, y: this.base[e.at].y, t: 0, life: 0.7 }); }
      if (e.type === 'thaw') { this.shown.ice[e.at] = false; const b = this.base[e.at]; for (const h of [0.4, 1.4, 2.4]) this.burst(b.x, b.y - this.u * h, '#dff6ff', 9); sfx.crack(); await this.wait(120); }
      if (e.type === 'trot') { const a = this.base[e.from], b = this.base[e.to]; await this.tween(420, k => { this.puppyPos = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; }); this.puppyPos = null; this.shown.turn = after.turn; }
      if (e.type === 'storm') await this.storm(e, piles);
      if (e.type === 'sunbeam') { Object.assign(this.shown, { ice: after.ice, sinks: after.sinks, puppy: null, locks: after.locks }); this.flash = 1; this.base.forEach(b => this.burst(b.x, b.y - this.u, '#ffe98a', 10)); sfx.power(); await this.wait(450); }
      if (e.type === 'chill') { this.burst(this.w / 2, this.h / 2, '#cfefff', 40); sfx.power(); await this.wait(300); }
      if (e.type === 'magic') {
        const f = this.kittens.get(e.old); this.kittens.delete(e.old); f.cell = e.cell; this.kittens.set(e.cell, f); this.asleep.delete(e.old);
        piles[e.at][piles[e.at].length - 1] = e.cell; this.burst(f.x, f.y - this.u * 0.5, '#e3d1ff', 24); sfx.power(); await this.wait(350);
      }
      if (e.type === 'rearrange') {
        sfx.power();
        for (const [i, order] of e.stacks) piles[i].splice(0, piles[i].length, ...order);
        await Promise.all(e.stacks.flatMap(([i, order]) => order.map((cell, j) => { this.asleep.delete(cell); return this.jump(cell, this.spot(i, j), this.u * 0.5, 320, j * 30); })));
      }
      if (e.type === 'call') {
        const top = this.kittens.get(piles[e.at][piles[e.at].length - 1]);
        sfx.meow(colour(top.cell));
        this.ring(top.x, top.y - this.u * 0.4);
        await this.tween(260, k => { top.mouth = k < 0.95; top.sq = 0.14 * Math.sin(k * 9); });
        top.mouth = 0;
        sfx.hop();
        await Promise.all(e.calls.flatMap((q, i) => send(q.from, e.at, q.cells, i * 60)));
      }
      if (e.type === 'leap') { piles[e.at].splice(piles[e.at].length - e.cells.length); this.shown.popped++; await this.leap(e); }
      if (e.type === 'unlock') { this.burst(this.base[e.at].x, this.base[e.at].y - this.u, '#ffb3d0', 18); sfx.meow(2); }
    }
    // Same-colour kittens keep board order, so settle each one exactly.
    this.playing = false;
    this.settle();
    this.shown = after;
  }

  /** Four kittens rush together, become one bigger cat, and it bounds away. */
  async leap(e) {
    const form = e.form || 1, b = this.base[e.at], top = this.kittens.get(e.cells[e.cells.length - 1]);
    const mid = { x: b.x, y: top.y + this.u * PITCH * 1.5 }, coat = runColour(e.cells);
    await Promise.all(e.cells.map((cell, k) => { this.kittens.get(cell).leaving = true; return this.jump(cell, { x: mid.x, y: mid.y }, 0, 150, k * 12); }));
    for (const cell of e.cells) this.kittens.delete(cell);
    sfx.leap(e.chain); sfx.evolved(form);
    if (form > 1) this.shake = Math.min(10, 2 + form * 1.6);
    this.burst(mid.x, mid.y - this.u * 0.5, '#fff', 10 + form * 5);
    this.ring(mid.x, mid.y - this.u * 0.5);
    this.fx.push({ kind: 'cat', x: mid.x, y: mid.y, side: b.x < this.w / 2 ? 1 : -1, t: 0, life: 1.25, coat, form });
    this.fx.push({ kind: 'text', x: b.x, y: mid.y + this.u * 0.42, t: 0, life: 1.3, text: `${FORMS[form - 1].name}!`, sub: `+${FORMS[form - 1].points}${e.chain > 1 ? ', +1 move' : ''}` });
    await this.wait(330); // the next call starts while it is still showing off
  }

  async storm(e, piles) {
    sfx.storm(); this.shake = 14; this.flash = 1;
    const hit = new Set(e.cells);
    piles.forEach((t, i) => t.splice(0, t.length, ...t.filter(c => !hit.has(c))));
    await Promise.all(e.cells.map((cell, k) => {
      const f = this.kittens.get(cell);
      f.leaving = true;
      this.burst(f.x, f.y - this.u * 0.4, '#fff', 4);
      return this.jump(cell, { x: f.x + (k % 2 ? 1 : -1) * this.u * (1 + (k % 5) * 0.5), y: this.h + this.u }, this.u * 3, 620, k * 22).then(() => this.kittens.delete(cell));
    }));
    // The rest drop into the gaps.
    await Promise.all(piles.flatMap((t, i) => t.map((cell, j) => this.jump(cell, this.spot(i, j), 0, 180, 0))));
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
    c.strokeStyle = '#ffd1dd'; c.lineWidth = u * 0.09; c.lineCap = 'round';
    base.forEach((b, i) => { const n = base[i + 1]; if (n && (i + 1) % ROW) { c.beginPath(); c.moveTo(b.x, b.y + u * 0.08); c.quadraticCurveTo((b.x + n.x) / 2, b.y + u * 0.3, n.x, b.y + u * 0.08); c.stroke(); } });
    if (this.flash > 0.02) { c.fillStyle = `rgba(255,255,255,${this.flash * 0.7})`; c.fillRect(0, 0, this.w, this.h); this.flash *= 0.86; }
    const src = this.picked >= 0 ? shown.stacks[this.picked] : null;
    base.forEach((b, i) => {
      const target = this.targets?.has(i), hint = this.hint && (this.hint[0] === i || this.hint[1] === i);
      const left = shown.sinks[i];
      if (left === 0) c.globalAlpha = shown.stacks[i].length ? 0.55 : 0.25; // flat: kittens can leave but not land
      cushion(c, b.x, b.y + u * (left === 0 ? 0.14 : 0.05), u * 0.6, hint ? '#ffe14d' : target ? '#ffa24d' : left >= 0 ? '#e0a92e' : '#e8507f');
      c.globalAlpha = 1;
    });
    const px = Math.max(8, Math.round(u * this.dpr * 1.06));
    const paint = (f, lift, awake) => {
      const cycle = (t * 0.37 + (f.cell * 0.618) % 1) % 1;
      const mood = !awake ? 'sleep' : f.mouth ? 'meow' : cycle > 0.965 ? 'blink' : 'calm';
      const s = u * 1.06, sq = f.sq + (f.air ? 0 : Math.sin(t * 2.2 + f.cell) * 0.008);
      c.save(); c.translate(f.x, f.y - lift); c.scale(1 - sq * 0.6, 1 + sq);
      c.drawImage(catSprite(colour(f.cell), mood, px), -s / 2, -s * 88 / SPRITE, s, s);
      c.restore();
    };
    const drawn = new Set();
    shown.stacks.forEach((pile, i) => {
      const run = src && i === this.picked ? topRun(pile) : 0;
      for (let j = pile.length - 1; j >= 0; j--) { // top down, so lower eyes sit in front
        const f = this.kittens.get(pile[j]); drawn.add(pile[j]);
        if (!f || f.air) continue;
        if (this.asleep.has(f.cell) && pile.length - j <= topRun(pile)) this.asleep.delete(f.cell);
        const up = pile.length - j <= run;
        paint(f, up ? u * 0.34 + Math.sin(t * 7) * u * 0.03 : 0, !this.asleep.has(f.cell));
      }
      if (shown.ice[i]) this.iceBlock(base[i], pile.length);
      if (shown.locks[i] > shown.popped) this.yarn(base[i], shown.locks[i] - shown.popped, pile.length);
      if (shown.sinks[i] > 0) this.badge(base[i].x, base[i].y + u * 0.24, shown.sinks[i], '#fff6e0', '#17333a');
    });
    if (shown.puppy) { const at = puppyAt(shown); this.puppy(this.puppyPos || base[at], this.puppyPos ? 0 : puppyWait(shown), puppyAt(shown, shown.turn + shown.puppy.every) - at, t); }
    for (const f of this.kittens.values()) if (f.air || !drawn.has(f.cell)) paint(f, 0, true);
    if (this.hint) this.arrow(t);
    this.effects(dt);
  }

  yarn(b, need, tall) {
    const { c, u } = this, h = u * (0.75 + Math.max(tall, 2) * PITCH), y = b.y + u * 0.12;
    c.lineCap = 'round';
    for (const [w, col] of [[0.13, '#8e1f52'], [0.075, '#ff9cc4']]) {
      c.strokeStyle = col; c.lineWidth = u * w;
      for (const k of [-0.52, -0.18, 0.18, 0.52]) { c.beginPath(); c.moveTo(b.x + k * u, y); c.quadraticCurveTo(b.x + k * u * 1.35, y - h * 0.6, b.x + k * u * 0.35, y - h); c.stroke(); }
    }
    this.badge(b.x, y - h * 0.45, need, '#17333a', '#fff');
  }

  badge(x, y, text, fill, ink) {
    const { c, u } = this, r = Math.max(11, u * 0.24);
    c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.fillStyle = ink; c.font = `${r * 1.25}px "Titan One", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, x, y + r * 0.08);
  }

  iceBlock(b, tall) {
    const { c, u } = this, h = u * (0.5 + Math.max(1, tall) * PITCH), x = b.x - u * 0.6, y = b.y + u * 0.14 - h, w = u * 1.2;
    c.fillStyle = '#c9efffa0'; c.strokeStyle = '#f2fcff'; c.lineWidth = u * 0.05; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x + u * 0.12, y); c.lineTo(x + w - u * 0.2, y - u * 0.05); c.lineTo(x + w, y + u * 0.15); c.lineTo(x + w - u * 0.03, y + h); c.lineTo(x + u * 0.03, y + h); c.lineTo(x, y + u * 0.2); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#ffffffd0'; c.lineWidth = u * 0.06; c.beginPath();
    c.moveTo(x + u * 0.2, y + u * 0.55); c.lineTo(x + u * 0.5, y + u * 0.2); c.moveTo(x + u * 0.2, y + u * 0.85); c.lineTo(x + u * 0.8, y + u * 0.2);
    c.moveTo(x + w - u * 0.45, y + h - u * 0.15); c.lineTo(x + w - u * 0.14, y + h - u * 0.5); c.stroke();
  }

  /** wait: moves until it trots on; dir: which way it goes next. */
  puppy(b, wait, dir, t) {
    const { c, u } = this, s = u * 1.3, y = b.y + u * 0.2, fur = '#c98a4b', dark = '#5f3612';
    const hop = wait ? 0 : Math.abs(Math.sin(t * 14)) * u * 0.14;
    c.save(); c.translate(b.x, y - hop); c.scale(s / 100, s / 100);
    c.lineJoin = c.lineCap = 'round'; c.strokeStyle = dark; c.lineWidth = 5;
    const shape = (fill, path) => { c.beginPath(); path(); c.fillStyle = fill; c.fill(); c.stroke(); };
    c.lineWidth = 9; c.beginPath(); c.moveTo(34, -16); c.quadraticCurveTo(50, -26 + Math.sin(t * 9) * 5, 49, -40 + Math.sin(t * 9) * 6); c.stroke(); c.lineWidth = 5;
    shape(fur, () => c.ellipse(0, -18, 38, 19, 0, 0, 7));
    for (const x of [-20, 20]) shape('#fff3df', () => c.ellipse(x, -4, 12, 6, 0, 0, 7));
    shape(fur, () => c.ellipse(0, -52, 34, 28, 0, 0, 7));
    for (const k of [-1, 1]) shape(dark, () => { c.moveTo(k * 24, -74); c.quadraticCurveTo(k * 50, -74, k * 42, -38); c.quadraticCurveTo(k * 32, -34, k * 27, -52); c.closePath(); });
    c.fillStyle = '#fff3df'; c.beginPath(); c.ellipse(0, -42, 17, 13, 0, 0, 7); c.fill();
    for (const x of [-14, 14]) { c.fillStyle = '#1a1426'; c.beginPath(); c.arc(x, -58, 5.5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 1.8, -60, 2, 0, 7); c.fill(); }
    c.fillStyle = '#ff7f96'; c.beginPath(); c.ellipse(0, -31, 5, 7, 0, 0, 7); c.fill();
    c.fillStyle = '#1a1426'; c.beginPath(); c.ellipse(0, -47, 6.5, 4.6, 0, 0, 7); c.fill();
    c.restore();
    if (wait) {
      const by = b.y + u * 0.27, r = Math.max(11, u * 0.24), k = Math.sign(dir);
      c.fillStyle = dark; c.beginPath(); c.moveTo(b.x + k * r * 2, by); c.lineTo(b.x + k * r * 0.6, by - r * 0.9); c.lineTo(b.x + k * r * 0.6, by + r * 0.9); c.fill();
      this.badge(b.x, by, wait, dark, '#fff');
    }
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
    this.fx.sort((a, b) => (a.kind === 'text') - (b.kind === 'text'));
    for (const p of this.fx) {
      if (p.t < 0) continue;
      const k = p.t / p.life;
      c.globalAlpha = p.kind === 'text' ? Math.min(1, (1 - k) * 3) : 1 - k;
      if (p.kind === 'drop') { p.vy += 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt; c.fillStyle = p.fill; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); }
      if (p.kind === 'ripple') { c.strokeStyle = '#d6f7ef'; c.lineWidth = 3; c.beginPath(); c.ellipse(p.x, p.y, u * k * 0.8, u * k * 0.26, 0, 0, 7); c.stroke(); }
      if (p.kind === 'cat') {
        const grow = Math.min(1, p.t / 0.16), go = Math.max(0, (p.t - 0.55) / 0.7), size = u * (1.45 + p.form * 0.17) * (0.5 + 0.5 * grow + 0.18 * Math.sin(grow * Math.PI));
        c.globalAlpha = 1 - go * go;
        c.save(); c.translate(p.x + p.side * go * u * 3.2, p.y - Math.sin(Math.min(1, go * 1.1) * Math.PI) * u * 1.8 + go * u * 0.8); c.rotate(p.side * go * 0.25);
        c.drawImage(catSprite(p.coat, 'meow', Math.round(u * 2.5 * this.dpr), p.form), -size / 2, -size * 0.88, size, size); c.restore();
      }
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

/** Home screen: a wobbling pile of every kitten. */
export function drawHero(cv, now) {
  const r = cv.getBoundingClientRect(); if (!r.width || r.height < 40) return;
  const dpr = Math.min(3, devicePixelRatio || 1), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, r.width, r.height);
  const rows = [[4], [2, 1], [3, 0, 6], [5, 1, 2, 7]];
  const u = Math.min(r.width / 4.3, r.height / 3.9), t = calm.matches ? 0 : now / 1000;
  const cx = r.width / 2, floor = r.height - u * 0.8;
  cushion(c, cx, floor, u * 1.86);
  rows.forEach((row, y) => row.forEach((col, x) => {
    const k = y * 7 + x * 3, up = rows.length - 1 - y;
    const beat = (t * 0.22 + k * 0.137) % 1, mood = beat > 0.95 ? 'meow' : beat > 0.5 && beat < 0.53 ? 'blink' : 'calm';
    const sq = Math.sin(t * 2.4 + k) * 0.025, s = u * 1.12, px = Math.round(s * dpr);
    c.save(); c.translate(cx + (x - (row.length - 1) / 2) * u * 0.98 + Math.sin(t * 1.3) * up * 2.5, floor - up * u * 0.68);
    c.scale(1 - sq, 1 + sq); c.drawImage(catSprite(col, mood, px), -s / 2, -s * 0.88, s, s); c.restore();
  }));
}
