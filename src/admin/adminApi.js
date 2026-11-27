/**
 * Admin-only calls to this project's server (server/api.js). Lives in the
 * admin portal so none of it ships in the user portal's code. The server
 * checks the password on every call.
 */
import { call, toInventory } from '../services/dataEndpoint.js';

const post = (action, body) => call(`admin/${action}`, { method: 'POST', body });

export const adminLogin = (password) => post('login', { password });

/** Reads a sheet without publishing it. Returns { products, meta } or throws. */
export async function adminPreview(password, spreadsheet) {
  return toInventory(await post('preview', { password, spreadsheet }));
}

export async function adminConnect(password, spreadsheet) {
  const body = await post('connect', { password, spreadsheet });
  return { ...toInventory(body), config: body.config };
}

export const adminDisconnect = (password) => post('disconnect', { password });
