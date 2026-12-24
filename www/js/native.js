// The bridge to the iPhone and Android apps. In a browser every export is a harmless no-op.
export const isNative = !!globalThis.Capacitor?.isNativePlatform?.();
export const plugin = isNative ? (await import('../vendor/capacitor.js')).registerPlugin : () => null;

export const Foldable = plugin('Foldable');
const Haptics = plugin('Haptics'), Preferences = plugin('Preferences'), App = plugin('App');
const quiet = p => p?.catch?.(() => {});

// What each moment feels like. Browsers get [buzz, pause, buzz...] in ms; the apps use the phone's own haptics.
const FEEL = {
  tick: { web: 8, app: () => Haptics.impact({ style: 'LIGHT' }) },
  land: { web: 10, app: () => Haptics.impact({ style: 'LIGHT' }) },
  meow: { web: [6, 20, 6], app: () => Haptics.impact({ style: 'LIGHT' }) },
  no: { web: [14, 40, 14], app: () => Haptics.notification({ type: 'WARNING' }) },
  leap: { web: 28, app: () => Haptics.impact({ style: 'MEDIUM' }) },
  chain: { web: [30, 40, 45], app: () => { Haptics.impact({ style: 'HEAVY' }); setTimeout(() => quiet(Haptics.impact({ style: 'HEAVY' })), 90); } },
  storm: { web: [60, 30, 60, 30, 120], app: () => Haptics.vibrate({ duration: 350 }) },
  win: { web: [30, 50, 30, 50, 90], app: () => Haptics.notification({ type: 'SUCCESS' }) },
  lose: { web: 60, app: () => Haptics.notification({ type: 'ERROR' }) },
};
export function feel(kind, chain = 1) {
  const f = FEEL[kind === 'leap' && chain > 1 ? 'chain' : kind];
  if (isNative) quiet(f.app());
  else try { navigator.vibrate?.(f.web); } catch { /* not supported */ }
}

// iOS may clear a web view's storage when space runs low, so the apps keep a second copy.
export async function loadBackup(key) { try { return (await Preferences.get({ key })).value; } catch { return null; } }
export function saveBackup(key, value) { if (isNative) quiet(Preferences.set({ key, value })); }

/** Android's back gesture. handler returns false when there is nowhere left to go back to. */
export function onBack(handler) {
  if (isNative) quiet(App.addListener('backButton', () => { if (handler() === false) quiet(App.minimizeApp()); }));
}
