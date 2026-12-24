// Draws the cats. Each coat also has its own forehead mark, so colour is never the only cue.
export const PALETTE = [
  { name: 'ginger', body: '#f5792a', dark: '#8f3507', light: '#ffd3a6' },
  { name: 'golden', body: '#ffd23c', dark: '#a06a00', light: '#fff3bd' },
  { name: 'pink', body: '#ff9cc4', dark: '#b8437a', light: '#ffe3ef' },
  { name: 'blue', body: '#4a93f0', dark: '#173f94', light: '#cfe4ff' },
  { name: 'white', body: '#fdf9ef', dark: '#8d8476', light: '#ffffff' },
  { name: 'lilac', body: '#9a62e8', dark: '#4c2196', light: '#e3d1ff' },
  { name: 'mint', body: '#7ee3a4', dark: '#1c7a49', light: '#dffbe8' },
  { name: 'black', body: '#453c58', dark: '#171122', light: '#8d82a6' },
  { name: 'rainbow', body: '#ffffff', dark: '#5a3b7a', light: '#ffffff' },
];
const SLEEP = { body: '#7fa79a', dark: '#2f5a50', light: '#a9c8bd' };

const marks = [
  c => { for (const x of [-8, 0, 8]) { c.beginPath(); c.moveTo(x * 0.8, 3); c.lineTo(x, -7 + Math.abs(x) * 0.3); c.stroke(); } },
  c => dot(c, 0, -2, 5),
  c => { c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(-14, -3, -5, -10, 0, -4); c.bezierCurveTo(5, -10, 14, -3, 0, 6); c.fill(); },
  c => { c.beginPath(); c.moveTo(-9, -1); c.quadraticCurveTo(-4.5, -8, 0, -1); c.quadraticCurveTo(4.5, 6, 9, -1); c.stroke(); },
  c => { c.beginPath(); c.arc(0, -2, 5.5, 0, 7); c.stroke(); },
  c => { c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 3.4 : 8.5, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(r * Math.cos(a), r * Math.sin(a) - 1); } c.fill(); },
  c => { c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(9, -2, 0, 6); c.quadraticCurveTo(-9, -2, 0, -9); c.fill(); },
  c => { c.fillStyle = '#ffd23c'; c.beginPath(); c.arc(0, -2, 7, 0.9, 5.4); c.arc(3.2, -3.4, 5.4, 4.9, 1.4, true); c.fill(); },
  () => {},
];
function dot(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
function oval(c, x, y, rx, ry, fill, turn = 0) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, 7); c.fill(); }

const cache = new Map();
export const SPRITE = 100; // design size; the cat sits on y = 88

/**
 * mood: 'calm' | 'blink' | 'meow' | 'sleep'
 * form: 0 for a kitten, or 1 to 6 for what it evolves into (see FORMS in core.js)
 */
export function catSprite(col, mood, px, form = 0) {
  const id = `${mood === 'sleep' ? 's' : col}${mood}${px}.${form}`;
  if (cache.has(id)) return cache.get(id);
  const cv = document.createElement('canvas');
  cv.width = cv.height = px;
  const c = cv.getContext('2d'), p = mood === 'sleep' ? SLEEP : PALETTE[col];
  c.scale(px / SPRITE, px / SPRITE);
  c.lineJoin = c.lineCap = 'round';
  let skin = p.body;
  if (col === 8 && mood !== 'sleep') {
    skin = c.createLinearGradient(8, 0, 92, 0);
    ['#ff7a6b', '#ffc04d', '#fff06b', '#8fe37a', '#6fbcff', '#c08cff'].forEach((k, i) => { skin.addColorStop(i / 6, k); skin.addColorStop((i + 1) / 6, k); });
  }
  const outlined = (path, fill = skin) => { c.beginPath(); path(); c.lineWidth = 6; c.strokeStyle = p.dark; c.stroke(); c.fillStyle = fill; c.fill(); };
  const big = form > 0, mane = form === 5 || form === 6;

  // tail, body, paws
  c.beginPath(); c.moveTo(76, 80); c.bezierCurveTo(95, 82, 94, 60, 87, 58);
  c.lineWidth = 13; c.strokeStyle = p.dark; c.stroke(); c.lineWidth = 7.5; c.strokeStyle = skin; c.stroke();
  outlined(() => c.ellipse(50, 74, 31, 15, 0, 0, 7));
  oval(c, 50, 78, 17, 9, p.light);
  for (const x of [34, 66]) outlined(() => c.ellipse(x, 85, 11, 5.5, 0, 0, 7));
  if (mane) {
    c.fillStyle = p.dark; c.beginPath();
    for (let i = 0; i <= 36; i++) { const a = i / 36 * Math.PI * 2, r = i % 2 ? 1 : 0.86; c.lineTo(50 + Math.cos(a) * 49 * r, 46 + Math.sin(a) * 42 * r); }
    c.fill();
  }
  // ears and head
  for (const s of [-1, 1]) {
    const e = (x, y) => [50 + s * x, y];
    if (form >= 3) outlined(() => c.arc(50 + s * 27, 23, 11, 0, 7));
    else outlined(() => { c.moveTo(...e(37, 42)); c.quadraticCurveTo(...e(41, 14), ...e(34, 9)); c.quadraticCurveTo(...e(25, 11), ...e(10, 25)); c.closePath(); });
    if (form === 2) { c.strokeStyle = p.dark; c.lineWidth = 4; c.beginPath(); c.moveTo(...e(34, 9)); c.lineTo(...e(38, 0)); c.stroke(); }
  }
  outlined(() => {
    c.ellipse(50, 46, 38, 27, 0, 0, 7);
    if (form === 2) for (const s of [-1, 1]) { c.moveTo(50 + s * 34, 44); c.lineTo(50 + s * 46, 62); c.lineTo(50 + s * 24, 68); c.closePath(); }
  });
  c.beginPath(); c.ellipse(50, 46, 38, 27, 0, 0, 7); c.fillStyle = skin; c.fill();
  for (const s of [-1, 1]) {
    if (form >= 3) dot2(c, 50 + s * 27, 22, 5.5, mood === 'sleep' ? p.light : '#ff9db0');
    else { c.fillStyle = mood === 'sleep' ? p.light : '#ff9db0'; c.beginPath(); c.moveTo(50 + s * 33, 30); c.lineTo(50 + s * 33, 16); c.lineTo(50 + s * 19, 24); c.fill(); }
  }
  // coats of the bigger cats
  c.fillStyle = c.strokeStyle = p.dark;
  if (form === 3) for (const [x, y] of [[20, 40], [24, 56], [80, 40], [76, 56], [38, 25], [62, 25], [30, 74], [70, 74]]) { c.lineWidth = 2.6; c.beginPath(); c.arc(x, y, 3.6, 0.6, 5.6); c.stroke(); }
  if (form === 4) { c.lineWidth = 4.5; for (const s of [-1, 1]) for (const y of [38, 47, 56]) { c.beginPath(); c.moveTo(50 + s * 37, y); c.lineTo(50 + s * 27, y + 2); c.stroke(); } for (const x of [36, 64]) { c.beginPath(); c.moveTo(x, 66); c.lineTo(x + (x < 50 ? 4 : -4), 74); c.stroke(); } }
  c.save(); c.translate(50, 30); c.lineWidth = 3.4;
  if (mood !== 'sleep') marks[col](c);
  c.restore();
  // muzzle, eyes, nose
  oval(c, 43, 57, 9.5, 7.5, p.light); oval(c, 57, 57, 9.5, 7.5, p.light);
  for (const x of [30, 70]) {
    if (mood === 'calm' || mood === 'meow') {
      oval(c, x, 45, big ? 9 : 10.5, big ? 9 : 11.5, '#fff');
      if (big) oval(c, x, 45, 7.4, 8, ['#6cc04a', '#3fa6d8'][col % 2]);
      oval(c, x + (x < 50 ? 1 : -1), 46, big ? 3.6 : 7.6, big ? 7 : 9, '#1a1426');
      oval(c, x + (x < 50 ? 4 : 1), 41.5, 2.6, 3, '#fff');
    } else {
      c.strokeStyle = p.dark; c.lineWidth = 4; c.beginPath(); c.arc(x, 43, 7.5, 0.3, Math.PI - 0.3); c.stroke();
    }
  }
  if (mood !== 'sleep') for (const x of [18, 82]) oval(c, x, 55, 5, 3.4, '#ff5b7d55');
  if (mood === 'meow') { oval(c, 50, 64, 7.5, 7, '#5b1026'); oval(c, 50, 67, 4.6, 3.4, '#ff7f96'); }
  c.fillStyle = mood === 'sleep' ? p.dark : '#e8527a'; c.beginPath(); c.moveTo(45, 51); c.quadraticCurveTo(50, 49, 55, 51); c.quadraticCurveTo(54, 56, 50, 57); c.quadraticCurveTo(46, 56, 45, 51); c.fill();
  c.strokeStyle = p.dark; c.lineWidth = 2.4;
  if (mood !== 'meow') { c.beginPath(); c.moveTo(43, 61); c.quadraticCurveTo(48, 64, 50, 58); c.quadraticCurveTo(52, 64, 57, 61); c.stroke(); }
  c.lineWidth = 1.7; c.strokeStyle = col === 7 && mood !== 'sleep' ? '#b8aed0' : p.dark;
  for (const s of [-1, 1]) for (const [y, d] of [[55, -3], [60, 2]]) { c.beginPath(); c.moveTo(50 + s * 24, y); c.lineTo(50 + s * 42, y + d); c.stroke(); }
  if (form === 6) for (const x of [42, 58]) { c.fillStyle = '#fffdf2'; c.strokeStyle = p.dark; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 4, 61); c.lineTo(x + 4, 61); c.quadraticCurveTo(x + 2, 74, x, 80); c.quadraticCurveTo(x - 3, 72, x - 4, 61); c.fill(); c.stroke(); }
  if (form === 1) { c.strokeStyle = '#e02f5b'; c.lineWidth = 5; c.beginPath(); c.arc(50, 48, 26, 0.75, Math.PI - 0.75); c.stroke(); oval(c, 50, 76, 5, 5, '#ffd23c'); }
  cache.set(id, cv);
  return cv;
}
function dot2(c, x, y, r, fill) { c.fillStyle = fill; dot(c, x, y, r); }

/** A round cushion seen from the side. */
export function cushion(c, x, y, r, fill = '#e8507f') {
  c.fillStyle = '#0d3b2e66';
  c.beginPath(); c.ellipse(x, y + r * 0.24, r * 1.06, r * 0.26, 0, 0, 7); c.fill();
  c.fillStyle = fill; c.strokeStyle = '#0000002e'; c.lineWidth = Math.max(1.5, r * 0.06);
  c.beginPath(); c.ellipse(x, y + r * 0.04, r, r * 0.3, 0, 0, 7); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(x, y - r * 0.03, r * 0.8, r * 0.17, 0, 0, 7); c.fillStyle = '#ffffff30'; c.fill();
  c.fillStyle = '#ffe7a6';
  for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * 0.98, y + r * 0.05, r * 0.09, 0, 7); c.fill(); }
}

export const starSvg = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="${on ? '#ffb400' : '#17333a2e'}" d="M12 2l3 6.600 7.200.800-5.400 4.800 1.500 7.100L12 17.700l-6.300 3.600 1.500-7.100L1.800 9.400 9 8.600z"/></svg>`;
