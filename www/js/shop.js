// Powers sold for real money. Nothing here is needed to finish a level.
import { isNative, plugin } from './native.js';
import { save, commit } from './store.js';

export const POWERS = {
  storm: { name: 'Zoomies', text: 'Every kitten of one colour dashes off at once, however deep.' },
  wings: { name: 'Wings', text: 'Fly the top kittens to any cushion, past ice, yarn, puppies and colours.' },
  endless: { name: 'Nine lives', text: 'No move limit until you clear this garden.' },
};
// These ids must match the products created in App Store Connect and Google Play. Prices shown in the
// apps come from the store; usd is what the test version shows.
export const PACKS = [
  { id: 'com.p0wder.kittenpile.wings10', name: '10 wings', usd: '$1.99', gives: { wings: 10 } },
  { id: 'com.p0wder.kittenpile.storm5', name: '5 zoomies', usd: '$2.99', gives: { storm: 5 } },
  { id: 'com.p0wder.kittenpile.endless5', name: '5 nine lives', usd: '$2.99', gives: { endless: 5 } },
  { id: 'com.p0wder.kittenpile.bigcat', name: 'Big cat pack', note: '20 wings, 10 zoomies, 10 nine lives', usd: '$9.99', gives: { wings: 20, storm: 10, endless: 10 } },
];
const Store = plugin('NativePurchases');
const iOS = globalThis.Capacitor?.getPlatform?.() === 'ios';

/** Adds a pack once per transaction, even if the store reports it again. */
function grant(pack, transactionId) {
  if (transactionId && save.receipts.includes(transactionId)) return;
  for (const [k, n] of Object.entries(pack.gives)) save.powers[k] += n;
  if (transactionId) save.receipts = [...save.receipts, transactionId].slice(-200);
  commit();
}
async function settle(tx) {
  const pack = PACKS.find(p => p.id === tx.productIdentifier);
  // Google reports a purchase waiting on payment as pending: it comes back once paid.
  if (!pack || tx.verificationError || (!iOS && !['1', 'PURCHASED'].includes(String(tx.purchaseState)))) return false;
  grant(pack, tx.transactionId || tx.purchaseToken); // save first: an unfinished purchase is retried, a lost one is not
  if (iOS) await Store.finishTransaction({ transactionId: tx.transactionId });
  else await Store.consumePurchase({ purchaseToken: tx.purchaseToken });
  return true;
}

/** Collects purchases that were paid for but interrupted. */
export async function openStore(onChange) {
  if (!isNative) return;
  try {
    await Store.addListener('transactionUpdated', async tx => { if (await settle(tx).catch(() => false)) onChange(); });
    const { transactions = [] } = await Store.getUnfinishedTransactions();
    for (const tx of transactions) await settle(tx);
    if (transactions.length) onChange();
  } catch { /* no store on this device */ }
}
/** Pack id -> price text. Empty if the store can't be reached or has no products yet. */
export async function prices() {
  if (!isNative) return Object.fromEntries(PACKS.map(p => [p.id, p.usd]));
  try {
    const { products } = await Store.getProducts({ productIdentifiers: PACKS.map(p => p.id), productType: 'inapp' });
    return Object.fromEntries(products.map(p => [p.identifier, p.priceString]));
  } catch { return {}; }
}
/** Resolves to 'bought', 'waiting' or 'cancelled'. In a browser there is no store, so packs are free to test. */
export async function buy(pack) {
  if (!isNative) { grant(pack); return 'bought'; }
  try {
    const tx = await Store.purchaseProduct({ productIdentifier: pack.id, productType: 'inapp', quantity: 1, autoAcknowledgePurchases: false });
    return (await settle(tx)) ? 'bought' : 'waiting';
  } catch { return 'cancelled'; }
}
