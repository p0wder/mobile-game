// Draws frogs. Each colour also has its own belly mark, so colour is never the only cue.
export const PALETTE = [
  { name: 'red', body: '#ee4433', dark: '#a81f17', belly: '#ffc2a8' },
  { name: 'yellow', body: '#ffcf2b', dark: '#b57c00', belly: '#fff3bd' },
  { name: 'pink', body: '#ff93c4', dark: '#c4447f', belly: '#ffe1ee' },
  { name: 'blue', body: '#3286f5', dark: '#1246a3', belly: '#c4e0ff' },
  { name: 'white', body: '#fbf7ea', dark: '#8f8873', belly: '#ffffff' },
  { name: 'violet', body: '#8f55e6', dark: '#4e2199', belly: '#dfcbff' },
  { name: 'lime', body: '#97dd33', dark: '#4a8010', belly: '#ecfcc4' },
  { name: 'black', body: '#443a57', dark: '#1a1426', belly: '#ffd23f' },
];
const SLEEP = { body: '#5c9a97', dark: '#1f5558', belly: '#8fc0bb' };

const marks = [
  c => { for (const x of [-9, 0, 9]) dot(c, x, 0, 3); },
  c => { c.fillRect(-12, -5, 24, 3.4); c.fillRect(-9, 2, 18, 3.4); },
  c => { c.beginPath(); c.moveTo(0, 7); c.bezierCurveTo(-16, -3, -6, -11, 0, -4); c.bezierCurveTo(6, -11, 16, -3, 0, 7); c.fill(); },
  c => { c.lineWidth = 3.4; c.beginPath(); c.moveTo(-10, -3); c.quadraticCurveTo(-5, -9, 0, -3); c.quadraticCurveTo(5, 3, 10, -3); c.stroke(); },
  c => { c.lineWidth = 3.4; c.beginPath(); c.arc(0, -1, 6, 0, 7); c.stroke(); },
  c => { c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 3.6 : 8.5, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(r * Math.cos(a), r * Math.sin(a) - 1); } c.fill(); },
  c => { c.beginPath(); c.moveTo(0, -9); c.lineTo(8, -1); c.lineTo(0, 7); c.lineTo(-8, -1); c.fill(); },
  c => { c.fillRect(-2, -8, 4, 14); c.fillRect(-7, -3, 14, 4); },
];
function dot(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
function oval(c, x, y, rx, ry, fill) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); }

const cache = new Map();
export const SPRITE = 100; // design size; the frog stands on y = 88

/** mood: 'calm' | 'blink' | 'croak' | 'sleep' */
export function frogSprite(col, mood, px) {
  const id = `${mood === 'sleep' ? 's' : col}${mood}${px}`;
  if (cache.has(id)) return cache.get(id);
  const cv = document.createElement('canvas');
  cv.width = cv.height = px;
  const c = cv.getContext('2d'), p = mood === 'sleep' ? SLEEP : PALETTE[col];
  c.scale(px / SPRITE, px / SPRITE);
  c.lineJoin = c.lineCap = 'round';
  const outlined = (path) => { path(); c.lineWidth = 6; c.strokeStyle = p.dark; c.stroke(); path(); c.fillStyle = p.body; c.fill(); };
  // feet
  for (const s of [-1, 1]) outlined(() => { c.beginPath(); c.ellipse(50 + s * 30, 83, 14, 6, 0, 0, 7); });
  // body and eye bumps as one silhouette
  outlined(() => {
    c.beginPath();
    c.ellipse(50, 60, 40, 27, 0, 0, 7);
    for (const x of [27, 73]) { c.moveTo(x + 15, 33); c.arc(x, 33, 15, 0, 7); }
  });
  oval(c, 50, 76, 25, 11, p.belly);
  oval(c, 34, 44, 13, 4, '#ffffff38');
  c.save(); c.translate(50, 77); c.scale(0.95, 0.95); c.fillStyle = c.strokeStyle = p.dark;
  if (mood !== 'sleep') marks[col](c);
  c.restore();
  // eyes
  for (const x of [27, 73]) {
    if (mood === 'calm' || mood === 'croak') {
      oval(c, x, 32, 10.5, 11, '#fff');
      oval(c, x + (x < 50 ? 1.5 : -1.5), 33, 6.2, 7.5, '#1a1426');
      oval(c, x + (x < 50 ? 4 : 1), 29.5, 2.2, 2.4, '#fff');
    } else {
      c.strokeStyle = p.dark; c.lineWidth = 4; c.beginPath(); c.arc(x, 30, 7, 0.3, Math.PI - 0.3); c.stroke();
    }
  }
  // cheeks, mouth
  if (mood !== 'sleep') for (const x of [18, 82]) oval(c, x, 55, 6, 4, '#ff5b7d66');
  if (mood === 'croak') { oval(c, 50, 58, 14, 9, '#5b1026'); oval(c, 50, 63, 8, 4, '#ff7f96'); }
  else { c.strokeStyle = p.dark; c.lineWidth = 3.6; c.beginPath(); c.moveTo(33, 53); c.quadraticCurveTo(50, 64, 67, 53); c.stroke(); }
  cache.set(id, cv);
  return cv;
}

export function lilyPad(c, x, y, r, fill = '#59b04a') {
  c.fillStyle = '#04474c';
  c.beginPath(); c.ellipse(x, y + r * 0.13, r * 1.04, r * 0.34, 0, 0, 7); c.fill();
  c.fillStyle = fill;
  c.beginPath(); c.moveTo(x, y); c.ellipse(x, y, r, r * 0.32, 0, 0.62, Math.PI * 2 + 0.34); c.closePath(); c.fill();
  c.strokeStyle = '#ffffff40'; c.lineWidth = Math.max(1, r * 0.035);
  for (const a of [1.4, 2.4, 3.5, 4.5, 5.6]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + r * 0.8 * Math.cos(a), y + r * 0.25 * Math.sin(a)); c.stroke(); }
}

export const starSvg = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="${on ? '#ffb400' : '#17333a2e'}" d="M12 2l3 6.6 7.2.8-5.4 4.8 1.5 7.1L12 17.7l-6.300 3.600 1.500-7.100L1.800 9.400 9 8.600z"/></svg>`;
