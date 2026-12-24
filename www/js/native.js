// The bridge to the iPhone and Android apps. In a browser every export is a harmless no-op.
export const isNative = !!globalThis.Capacitor?.isNativePlatform?.();
const plugin = isNative ? (await import('../vendor/capacitor.js')).registerPlugin : () => null;

export const Foldable = plugin('Foldable');
const Haptics = plugin('Haptics'), Preferences = plugin('Preferences'), App = plugin('App');
const quiet = p => p?.catch?.(() => {});

/** pattern: one length in ms, or a list alternating buzz and pause. */
export function buzz(pattern) {
  if (!isNative) { try { navigator.vibrate?.(pattern); } catch { /* not supported */ } return; }
  const list = [pattern].flat();
  let at = 0;
  list.forEach((ms, i) => { if (i % 2 === 0) setTimeout(() => quiet(Haptics.impact({ style: ms < 15 ? 'LIGHT' : ms < 35 ? 'MEDIUM' : 'HEAVY' })), at); at += ms; });
}

// iOS may clear a web view's storage when space runs low, so the apps keep a second copy.
export async function loadBackup(key) { try { return (await Preferences.get({ key })).value; } catch { return null; } }
export function saveBackup(key, value) { if (isNative) quiet(Preferences.set({ key, value })); }

/** Android's back gesture. handler returns false when there is nowhere left to go back to. */
export function onBack(handler) {
  if (isNative) quiet(App.addListener('backButton', () => { if (handler() === false) quiet(App.minimizeApp()); }));
}
