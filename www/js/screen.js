// Tells the game where the fold is. The apps ask the phone; browsers use viewport segments.
import { Foldable, isNative } from './native.js';

const CLEAR = 40; // keep-clear band, in points. It matches iPhone Duo; many Androids report a zero-width fold.
let fold = null, notify = () => {};

/** null, or { x, y, w, h, vertical } in page coordinates. */
export const getFold = () => fold;

function band(x, y, w, h, vertical) {
  if (vertical) { const c = x + w / 2, k = Math.max(w, CLEAR); return { x: c - k / 2, y: 0, w: k, h: innerHeight, vertical }; }
  const c = y + h / 2, k = Math.max(h, CLEAR);
  return { x: 0, y: c - k / 2, w: innerWidth, h: k, vertical };
}

/** Turns the plugin's answer into a band, or null if there is no fold inside this window. */
export function fromNative(s) {
  const b = s?.hingeBounds;
  if (!b || !s.hingeOrientation) return null;
  const vertical = s.hingeOrientation === 'vertical', f = band(b.x, b.y, b.width, b.height, vertical);
  const inside = vertical ? f.x > 0 && f.x + f.w < innerWidth : f.y > 0 && f.y + f.h < innerHeight;
  return inside ? f : null;
}
function fromSegments() {
  const s = globalThis.viewport?.segments || globalThis.visualViewport?.segments;
  if (s?.length !== 2) return null;
  const [a, b] = s, vertical = b.left >= a.right - 1;
  return vertical ? band(a.right, 0, b.left - a.right, 0, true) : band(0, a.bottom, 0, b.top - a.bottom, false);
}

function use(next) {
  fold = next;
  const c = document.documentElement.classList, st = document.documentElement.style;
  c.toggle('fold-v', !!fold?.vertical); c.toggle('fold-h', !!fold && !fold.vertical);
  // The page reads these to keep buttons and text off the crease.
  if (fold) for (const k of ['x', 'y', 'w', 'h']) st.setProperty(`--f${k}`, `${fold[k]}px`);
  notify();
}
async function read() {
  if (!isNative) return use(fromSegments());
  try { use(fromNative(await Foldable.getFoldState())); } catch { use(null); }
}

export function watchFold(onChange) {
  notify = onChange;
  // A phone may pause the page while it changes screens and briefly report the old size, so look again.
  let later;
  const again = () => { read(); clearTimeout(later); later = setTimeout(read, 350); };
  for (const e of ['resize', 'focus']) addEventListener(e, again);
  document.addEventListener('visibilitychange', again);
  if (isNative) for (const e of ['foldStateChange', 'layoutChange']) Foldable.addListener(e, again)?.catch?.(() => {});
  read();
}
