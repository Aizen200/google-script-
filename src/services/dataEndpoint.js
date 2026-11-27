/**
 * Talks to this project's own server (server/api.js). The user portal only
 * calls GET /api/inventory; the admin portal's calls are in src/admin/adminApi.js.
 */
import { ServiceError } from './errors.js';
import { sheetValuesToProducts } from './googleSheets.js';

export async function call(path, { method = 'GET', body, signal } = {}) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ServiceError('network', 'Couldn’t reach the server.');
  }
  let data;
  try {
    data = await res.json();
  } catch {
    throw new ServiceError('server_unreachable', `The server didn’t return data (HTTP ${res.status}).`);
  }
  if (!data.ok) throw new ServiceError(data.code || 'server_error', data.message || 'The server returned an error.');
  return data;
}

/** Turns sheet rows into products plus the column-mapping report. */
export function toInventory(body) {
  const { products, meta } = sheetValuesToProducts(body.values);
  if (!products.length) {
    throw new ServiceError(
      'empty_sheet',
      meta.headerRow === -1
        ? 'Couldn’t find a header row in this tab. Add a header row with a “Product Name” (or “SKU”) column plus a stock or price column.'
        : `Found headers on row ${meta.headerRow}, but no product rows below it with a name or SKU.`,
    );
  }
  return {
    products,
    meta: { ...meta, spreadsheetId: body.spreadsheetId ?? null, gid: body.gid ?? null, readAt: body.readAt ?? null },
  };
}

/** Public: what every visitor loads. */
export async function loadPublishedInventory({ signal } = {}) {
  return toInventory(await call('inventory', { signal }));
}
