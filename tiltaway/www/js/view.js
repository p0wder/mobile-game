// Draws the board, the waiting blocks and every animation on one canvas.
import { N, SHAPES, DIRS, slide, fullLines } from './core.js';
import { layout } from './layout.js';
import { shade } from './themes.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FONT = '"Titan One",Nunito,sans-serif';

/** Paints cells as joined blocks. cells: [{ x, y, v, color }] in cell units; cells sharing v join up. */
export function paint(c, cells, u, colors, ox = 0, oy = 0) {
  const has = new Set(cells.map(p => `${p.v}:${Math.round(p.x)}:${Math.round(p.y)}`));
  const gap = Math.max(1, u * 0.035), lip = u * 0.13, r = u * 0.2;
  const path = (p, bottom, top = 0) => {
    const at = (dx, dy) => has.has(`${p.v}:${Math.round(p.x) + dx}:${Math.round(p.y) + dy}`);
    const L = at(-1, 0), R = at(1, 0), U = at(0, -1), D = at(0, 1), x = ox + p.x * u, y = oy + p.y * u, e = c.globalAlpha < 1 ? 0 : 0.6; // solid blocks overlap a little to hide seams
    const x0 = L ? x - e : x + gap, x1 = R ? x + u + e : x + u - gap, y0 = U ? y - e : y + gap + top, y1 = D ? y + u + e : y + u - gap - bottom;
    c.beginPath(); c.roundRect(x0, y0, x1 - x0, y1 - y0, [L || U ? 0 : r, R || U ? 0 : r, R || D ? 0 : r, L || D ? 0 : r]); c.fill();
    return { U, D, L, R, x0, x1, y0, y1 };
  };
  for (const p of cells) { c.fillStyle = shade(colors[p.color], -0.34); path(p, 0); }
  for (const p of cells) { c.fillStyle = shade(colors[p.color], 0.42); path(p, lip); }
  for (const p of cells) { c.fillStyle = colors[p.color]; path(p, lip, u * 0.075); }
  // A soft shine on each cell keeps the grid countable inside a block.
  for (const p of cells) { const h = colors[p.color], pale = parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16) > 660; c.fillStyle = shade(h, pale ? -0.07 : 0.16); c.beginPath(); c.roundRect(ox + (p.x + 0.24) * u, oy + (p.y + 0.22) * u, u * 0.52, u * 0.46, u * 0.13); c.fill(); }
}
export const pieceCells = (id, v = 1) => SHAPES[id].cells.map(([x, y]) => ({ x, y, v, color: SHAPES[id].color }));

export class View {
  constructor(canvas) {
    this.cv = canvas; this.c = canvas.getContext('2d');
    this.grid = Array(N * N).fill(0); this.tray = [null, null, null]; this.trayAt = [0, 0, 0];
    this.tips = 0; this.drag = null; this.peek = null; this.lean = [0, 0]; this.leanTo = [0, 0];
    this.fx = []; this.pops = new Map(); this.sliding = null; this.shake = 0; this.grey = 0; this.last = 0; this.running = false;
  }
  resize(w, h, fold) {
    const d = Math.min(3, devicePixelRatio || 1);
    this.w = w; this.h = h; this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.d = d;
    this.l = layout(w, h, fold); this.draw(performance.now()); this.wake();
  }
  set(state, theme) { this.grid = state.grid.slice(); this.tray = state.tray.slice(); this.tips = state.tips; this.t = theme; this.grey = 0; this.fx = []; this.sliding = null; this.wake(); }
  wake() { if (!this.running && this.l && this.t) { this.running = true; this.last = performance.now(); requestAnimationFrame(t => this.frame(t)); } }
  frame(t) {
    const dt = Math.min(50, t - this.last); this.last = t;
    let busy = !!this.drag || !!this.peek || !!this.sliding || this.fx.length > 0 || this.pops.size > 0 || this.shake > 0.01 || !!this.greying || !!this.nudge;
    for (const i of [0, 1]) { const k = this.leanTo[i] - this.lean[i]; this.lean[i] += k * Math.min(1, dt / 55); if (Math.abs(k) > 0.004) busy = true; else this.lean[i] = this.leanTo[i]; }
    this.shake *= 0.86 ** (dt / 16);
    this.fx = this.fx.filter(f => t < f.at + f.dur);
    for (const [k, p] of this.pops) if (t > p.at + 220) this.pops.delete(k);
    if (this.trayAt.some(a => a && t < a + 320)) busy = true;
    this.draw(t);
    if (busy) requestAnimationFrame(n => this.frame(n)); else this.running = false;
  }

  // ---- What is under a point ----
  slotAt(x, y) { const i = this.l.slots.findIndex(s => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h); return i >= 0 && this.tray[i] !== null ? i : -1; }
  arrowAt(x, y) {
    const { board: b, size, rim } = this.l, px = x - b.x, py = y - b.y, out = 12;
    if (px < -rim - out || py < -rim - out || px > size + rim + out || py > size + rim + out) return null;
    if (px < 0 && py > size * 0.2 && py < size * 0.8) return 'left';
    if (px > size && py > size * 0.2 && py < size * 0.8) return 'right';
    if (py < 0 && px > size * 0.2 && px < size * 0.8) return 'up';
    if (py > size && px > size * 0.2 && px < size * 0.8) return 'down';
    return null;
  }
  onBoard(x, y) { const { board: b, size, rim } = this.l; return x > b.x - rim && y > b.y - rim && x < b.x + size + rim && y < b.y + size + rim; }
  setPeek(dir, state) {
    if (this.peek?.dir === dir) return;
    if (!dir) { this.peek = null; this.leanTo = [0, 0]; this.wake(); return; }
    const g = state.grid.slice(), moves = slide(g, dir);
    this.peek = { dir, cells: this.cellsOf(g), lines: fullLines(g), ok: state.tips > 0 && moves.length > 0 };
    this.leanTo = DIRS[dir].map(v => v * (this.peek.ok ? 0.6 : 0.2)); this.wake();
  }

  // ---- Playing back what the rules did ----
  /** Plays events in order. on(event) is called as each one starts. */
  async play(events, on) {
    for (const e of events) {
      const now = performance.now();
      if (e.t === 'place') { on(e); for (const i of e.cells) { this.grid[i] = e.v; this.pops.set(i, { at: now }); } this.wake(); }
      if (e.t === 'deal') { this.tray = e.tray.slice(); this.trayAt = [0, 1, 2].map(i => now + 90 + i * 70); this.wake(); }
      if (e.t === 'cool') on(e);
      if (e.t === 'slide') {
        on(e);
        const far = Math.max(...e.moves.map(([f, to]) => Math.abs((f % N) - (to % N)) + Math.abs(((f / N) | 0) - ((to / N) | 0))));
        const dur = calm.matches ? 90 : 120 + 42 * far;
        for (const [f] of e.moves) this.grid[f] = 0;
        this.sliding = { moves: e.moves, at: now, dur }; this.leanTo = DIRS[e.dir].slice(); this.wake();
        await wait(dur);
        for (const [, to, v] of e.moves) this.grid[to] = v;
        this.sliding = null; if (!calm.matches) this.shake = 1; this.dir = DIRS[e.dir]; on({ t: 'bump' }); this.wake();
        await wait(70);
      }
      if (e.t === 'clear') { this.clear(e, now); on(e); if (events.some(x => x.t === 'slide')) await wait(calm.matches ? 160 : 330); }
    }
    this.leanTo = [0, 0]; this.wake();
  }
  clear(e, now) {
    const mid = e.cols.length && !e.rows.length ? [e.cols[0], 3.5] : [3.5, e.rows[0] ?? 3.5];
    for (const [i, color] of e.cells) {
      this.grid[i] = 0;
      const x = i % N, y = (i / N) | 0, delay = 22 * (Math.abs(x - mid[0]) + Math.abs(y - mid[1]));
      this.fx.push({ kind: 'cell', x, y, color, at: now + delay, dur: 260 });
      if (!calm.matches) for (let k = 0; k < 3; k++) {
        const a = Math.random() * 7, s = 1.2 + Math.random() * 2.6;
        this.fx.push({ kind: 'bit', x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5, size: 0.1 + Math.random() * 0.13, color, at: now + delay, dur: 480 + Math.random() * 260 });
      }
    }
    this.grid = e.grid.slice(); // blocks that were cut in two are separate now
    for (const r of e.rows) this.fx.push({ kind: 'beam', row: r, at: now, dur: 300 });
    for (const c of e.cols) this.fx.push({ kind: 'beam', col: c, at: now, dur: 300 });
    const word = e.empty ? 'Clean board!' : e.chain > 1 ? `Chain ×${e.chain}` : e.n > 1 ? ['', '', 'Double', 'Triple', 'Quad'][e.n] || `${e.n} lines` : e.streak > 1 ? `Streak ×${e.streak}` : '';
    const cy = e.rows.length ? e.rows.reduce((a, b) => a + b) / e.rows.length + 0.5 : 4, cx = e.cols.length ? e.cols.reduce((a, b) => a + b) / e.cols.length + 0.5 : 4;
    this.fx = this.fx.filter(f => f.kind !== 'text');
    this.fx.push({ kind: 'text', text: `+${e.points}`, word, x: Math.max(1.6, Math.min(6.4, cx)), y: Math.max(1.4, Math.min(6.8, cy)), at: now + 60, dur: word ? 1150 : 850 });
    if (e.n + e.chain > 2 && !calm.matches) this.shake = Math.min(1.4, 0.4 + 0.25 * (e.n + e.chain));
    this.wake();
  }
  async end() { this.greying = performance.now(); this.wake(); await wait(calm.matches ? 200 : 900); this.greying = 0; this.grey = 1; this.draw(performance.now()); }

  // ---- Drawing ----
  cellsOf(g) { const out = []; g.forEach((v, i) => { if (v) out.push({ x: i % N, y: (i / N) | 0, v, color: v % 8 }); }); return out; }
  draw(t) {
    if (!this.t || !this.l) return;
    const { c, l, t: th } = this, u = l.cell, [lx, ly] = this.lean, k = calm.matches ? 0.3 : 1;
    c.setTransform(this.d, 0, 0, this.d, 0, 0); c.clearRect(0, 0, this.w, this.h);
    const sh = this.shake > 0.02 ? Math.sin(t / 18) * this.shake * 4 : 0, sd = this.dir || [0, 1];
    c.save(); c.translate(lx * 9 * k + sd[0] * sh, ly * 9 * k + sd[1] * sh);
    this.frameBox(c, l, th, lx * k, ly * k);
    c.translate(l.board.x, l.board.y);
    c.fillStyle = th.cell; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { c.beginPath(); c.roundRect(x * u + 1.5, y * u + 1.5, u - 3, u - 3, u * 0.17); c.fill(); }

    // The lines a drop or a tip would finish
    const g = this.drag?.spot, glow = g?.lines.n ? g.lines : this.peek?.ok && this.peek.lines.n ? this.peek.lines : null;
    const cells = this.cellsOf(this.grid).filter(p => !this.pops.has(p.y * N + p.x));
    if (this.sliding) {
      const q = Math.min(1, (t - this.sliding.at) / this.sliding.dur), e = q * q;
      const moved = this.sliding.moves.map(([f, to, v]) => ({ x: f % N, y: (f / N) | 0, v, color: v % 8, dx: (to % N) - (f % N), dy: ((to / N) | 0) - ((f / N) | 0) }));
      paint(c, cells, u, th.blocks);
      const groups = Map.groupBy ? Map.groupBy(moved, m => m.v) : moved.reduce((m, p) => m.set(p.v, [...(m.get(p.v) || []), p]), new Map());
      for (const group of groups.values()) paint(c, group, u, th.blocks, group[0].dx * e * u, group[0].dy * e * u);
    } else if (this.peek?.ok) {
      c.globalAlpha = 0.28; paint(c, cells, u, th.blocks); c.globalAlpha = 0.8;
      paint(c, this.peek.cells, u, th.blocks); c.globalAlpha = 1;
    } else paint(c, cells, u, th.blocks);
    for (const [i, p] of this.pops) {
      const v = this.grid[i]; if (!v) continue;
      const q = Math.min(1, (t - p.at) / 200), s = 1 + 0.16 * Math.sin(q * Math.PI);
      const group = this.cellsOf(this.grid).filter(o => o.v === v), mx = group.reduce((a, o) => a + o.x + 0.5, 0) / group.length * u, my = group.reduce((a, o) => a + o.y + 0.5, 0) / group.length * u;
      if (i !== group[0].y * N + group[0].x) continue;
      c.save(); c.translate(mx, my); c.scale(s, s); c.translate(-mx, -my); paint(c, group, u, th.blocks); c.restore();
    }
    if (glow) {
      c.fillStyle = '#fff'; c.globalAlpha = 0.3 + 0.14 * Math.sin(t / 110);
      for (const r of glow.rows) { c.beginPath(); c.roundRect(0, r * u, N * u, u, u * 0.2); c.fill(); }
      for (const q of glow.cols) { c.beginPath(); c.roundRect(q * u, 0, u, N * u, u * 0.2); c.fill(); }
      c.globalAlpha = 1;
    }
    if (g) { c.globalAlpha = 0.5; paint(c, pieceCells(this.drag.id), u, th.blocks, g.x * u, g.y * u); c.globalAlpha = 1; }
    if (this.greying || this.grey) { // the board fades from the bottom up when the game ends
      const q = this.grey || Math.min(1, (t - this.greying) / 800);
      c.fillStyle = th.side; c.globalAlpha = 0.62; const h = N * u * q; c.fillRect(0, N * u - h, N * u, h); c.globalAlpha = 1;
    }
    this.effects(c, u, t);
    c.restore();
    this.drawTray(c, l, th, t);
    if (this.drag) { const d = this.drag; c.save(); c.shadowColor = 'rgba(40,10,0,.35)'; c.shadowOffsetY = u * 0.25 * this.d; c.shadowBlur = 0; c.globalAlpha = 1; paint(c, pieceCells(d.id), u, th.blocks, d.px, d.py); c.restore(); }
  }
  frameBox(c, l, th, lx, ly) {
    const { x, y } = l.board, r = l.rim, f = l.size + r * 2, rad = r * 0.95;
    c.fillStyle = th.side; // the thick side shows more as the board leans
    c.beginPath(); c.roundRect(x - r - lx * 14, y - r + 9 - ly * 14, f, f, rad); c.fill();
    c.beginPath(); c.roundRect(x - r - lx * 7, y - r + 5 - ly * 7, f, f, rad); c.fill();
    c.fillStyle = th.tray; c.beginPath(); c.roundRect(x - r, y - r, f, f, rad); c.fill();
    const live = this.tips > 0, beat = this.nudge ? Math.sin(performance.now() / 160) * 3 : 0;
    for (const [d, [dx, dy]] of Object.entries(DIRS)) {
      const on = this.peek?.dir === d, m = l.size / 2, a = r * 0.27;
      c.save(); c.translate(x + m + dx * (m + r / 2 + beat), y + m + dy * (m + r / 2 + beat)); c.rotate(Math.atan2(dy, dx));
      c.strokeStyle = th.arrow; c.globalAlpha = on ? 1 : live ? 0.9 : 0.28; c.lineWidth = on ? r * 0.2 : r * 0.15; c.lineCap = c.lineJoin = 'round';
      for (const off of live ? [-l.size * 0.13, 0, l.size * 0.13] : [0]) { c.beginPath(); c.moveTo(-a * 0.55, off - a); c.lineTo(a * 0.55, off); c.lineTo(-a * 0.55, off + a); c.stroke(); }
      c.restore();
    }
  }
  drawTray(c, l, th, t) {
    this.tray.forEach((id, i) => {
      if (id === null || this.drag?.slot === i) return;
      const s = l.slots[i], p = SHAPES[id], born = this.trayAt[i], q = born ? Math.max(0, Math.min(1, (t - born) / 220)) : 1;
      if (!q) return;
      const u = Math.min(l.cell * 0.72, (s.w - 14) / p.w, (s.h - 14) / p.h) * (q < 1 ? q * (1 + 0.5 * (1 - q)) : 1), back = this.drag?.home === i ? 0 : 1;
      c.globalAlpha = this.dead?.[i] ? 0.4 : back;
      paint(c, pieceCells(id), u, th.blocks, s.x + (s.w - p.w * u) / 2, s.y + (s.h - p.h * u) / 2);
      if (this.pick === i) { c.strokeStyle = th.ink; c.lineWidth = 3; c.beginPath(); c.roundRect(s.x + 5, s.y + 5, s.w - 10, s.h - 10, 14); c.stroke(); }
      c.globalAlpha = 1;
    });
  }
  effects(c, u, t) {
    const th = this.t;
    for (const f of this.fx) {
      const q = (t - f.at) / f.dur; if (q < 0) { if (f.kind === 'cell') paint(c, [{ x: f.x, y: f.y, v: 1, color: f.color }], u, th.blocks); continue; }
      if (f.kind === 'cell') { const s = 1 - q * q; c.save(); c.translate((f.x + 0.5) * u, (f.y + 0.5) * u); c.rotate(q * 0.7); c.scale(s, s); c.fillStyle = shade(th.blocks[f.color], 0.55 * (1 - q)); c.beginPath(); c.roundRect(-u * 0.46, -u * 0.46, u * 0.92, u * 0.92, u * 0.2); c.fill(); c.restore(); }
      if (f.kind === 'bit') { const s = f.dur / 1000 * q, z = f.size * u * (1 - q); c.fillStyle = th.blocks[f.color]; c.fillRect((f.x + f.vx * s * 2) * u - z / 2, (f.y + f.vy * s * 2 + 9 * s * s) * u - z / 2, z, z); }
      if (f.kind === 'beam') { c.globalAlpha = 0.75 * (1 - q); c.fillStyle = '#fff'; const w = u * (1 - q * 0.8), o = (u - w) / 2; if (f.row !== undefined) c.fillRect(0, f.row * u + o, N * u, w); else c.fillRect(f.col * u + o, 0, w, N * u); c.globalAlpha = 1; }
    }
    for (const f of this.fx) if (f.kind === 'text') {
      const q = (t - f.at) / f.dur; if (q < 0) continue;
      const s = q < 0.15 ? 0.5 + q / 0.15 * 0.6 : 1.1 - Math.min(0.1, (q - 0.15) * 0.8); 
      c.save(); c.globalAlpha = q > 0.75 ? (1 - q) * 4 : 1; c.translate(f.x * u, (f.y - q * 0.7) * u); c.scale(s, s);
      c.textAlign = 'center'; c.lineJoin = 'round'; c.strokeStyle = th.side; c.fillStyle = '#fff';
      const line = (str, size, y) => { c.font = `${size}px ${FONT}`; const w = c.measureText(str).width, room = 2 * Math.min(f.x, N - f.x) * u + u; if (w > room) c.font = `${size * room / w}px ${FONT}`; c.lineWidth = size * 0.24; c.strokeText(str, 0, y); c.fillText(str, 0, y); };
      if (f.word) line(f.word, u * 0.95, -u * 0.25);
      line(f.text, u * (f.word ? 0.72 : 0.95), f.word ? u * 0.55 : u * 0.3);
      c.restore();
    }
  }
}
