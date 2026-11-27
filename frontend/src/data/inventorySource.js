import { loadPublishedInventory } from '../services/dataEndpoint.js';

/**
 * Single entry point the UI uses to load inventory: the sheet the admin
 * connected in the admin portal, read through this project's server.
 * @returns {Promise<{ source: 'sheet', products: object[], meta: object }>}
 */
export async function fetchInventory({ signal } = {}) {
  const { products, meta } = await loadPublishedInventory({ signal });
  return { source: 'sheet', products, meta };
}
