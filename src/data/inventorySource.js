import { SAMPLE_INVENTORY } from './sampleInventory.js';
import { normalizeProduct } from './normalize.js';
import { loadSheetInventory } from '../services/googleSheets.js';

let sampleCache = null;
/** Built-in demo dataset, normalized once. */
export function getSampleProducts() {
  sampleCache ??= SAMPLE_INVENTORY.map(normalizeProduct);
  return sampleCache;
}

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

/**
 * Single entry point the UI uses to load inventory.
 * - connection + accessToken → the user's Google Sheet
 * - otherwise                → the built-in demo dataset
 * @returns {Promise<{ source: 'sheet'|'sample', products: object[], meta: object|null }>}
 */
export async function fetchInventory({ connection, accessToken, signal } = {}) {
  if (connection?.spreadsheetId && accessToken) {
    const { products, meta } = await loadSheetInventory({ ...connection, accessToken, signal });
    return { source: 'sheet', products, meta };
  }
  await wait(200, signal);
  return { source: 'sample', products: getSampleProducts(), meta: null };
}
