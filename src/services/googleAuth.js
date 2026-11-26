/**
 * Google Identity Services — Token Client (implicit / "Option B").
 *
 * - Loads https://accounts.google.com/gsi/client on demand.
 * - Requests a short-lived access token for spreadsheets.readonly.
 * - Keeps the token in sessionStorage (cleared when the tab closes) so a page
 *   reload within the token's lifetime doesn't need another popup.
 */
import { GoogleServiceError } from './errors.js';

export const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

const GIS_SRC = 'https://accounts.google.com/gsi/client';
const TOKEN_KEY = 'lqs-google-token-v1';
// Treat tokens as expired a minute early so in-flight requests don't race the real expiry.
const EXPIRY_SKEW_MS = 60_000;

let gisPromise = null;

export function loadGoogleIdentity() {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google);
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const fail = () => {
        gisPromise = null;
        script.remove();
        reject(new GoogleServiceError('gis_load_failed', 'Failed to load Google Identity Services.'));
      };
      const script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => (window.google?.accounts?.oauth2 ? resolve(window.google) : fail());
      script.onerror = fail;
      document.head.appendChild(script);
    });
  }
  return gisPromise;
}

let tokenClient = null;
let pending = null; // { resolve, reject } for the in-flight requestAccessToken call

function settle(fn) {
  const p = pending;
  pending = null;
  if (p) fn(p);
}

function getTokenClient(google) {
  if (tokenClient) return tokenClient;
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: SHEETS_SCOPE,
    callback: (resp) =>
      settle(({ resolve, reject }) => {
        if (resp.error) {
          const code = resp.error === 'access_denied' ? 'scope_denied' : 'auth_failed';
          reject(new GoogleServiceError(code, resp.error_description || resp.error));
        } else if (!google.accounts.oauth2.hasGrantedAllScopes(resp, SHEETS_SCOPE)) {
          reject(new GoogleServiceError('scope_denied', 'Sheets permission was not granted.'));
        } else {
          const ttl = (Number(resp.expires_in) || 3600) * 1000;
          resolve({ accessToken: resp.access_token, expiresAt: Date.now() + ttl - EXPIRY_SKEW_MS });
        }
      }),
    error_callback: (err) =>
      settle(({ reject }) => {
        const code =
          err?.type === 'popup_closed'
            ? 'popup_closed'
            : err?.type === 'popup_failed_to_open'
              ? 'popup_blocked'
              : 'auth_failed';
        reject(new GoogleServiceError(code, err?.message || code));
      }),
  });
  return tokenClient;
}

/**
 * Opens the Google consent popup. Call directly from a click handler, after
 * loadGoogleIdentity() has resolved, or the browser may block the popup.
 */
export function requestAccessToken({ selectAccount = false } = {}) {
  if (!GOOGLE_CLIENT_ID) {
    return Promise.reject(new GoogleServiceError('unconfigured', 'VITE_GOOGLE_CLIENT_ID is not set.'));
  }
  const google = window.google;
  if (!google?.accounts?.oauth2) {
    return Promise.reject(new GoogleServiceError('gis_load_failed', 'Google sign-in is still loading.'));
  }
  const client = getTokenClient(google);
  return new Promise((resolve, reject) => {
    settle(({ reject: prev }) => prev(new GoogleServiceError('popup_closed', 'Superseded by a new sign-in.')));
    pending = { resolve, reject };
    client.requestAccessToken({ prompt: selectAccount ? 'select_account' : '' });
  });
}

export function revokeAccessToken(accessToken) {
  return new Promise((resolve) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2 || !accessToken) return resolve();
    try {
      oauth2.revoke(accessToken, () => resolve());
    } catch {
      resolve();
    }
  });
}

export function loadStoredToken() {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY));
    return t?.accessToken && t.expiresAt > Date.now() ? t : null;
  } catch {
    return null;
  }
}

export function storeToken(token) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, JSON.stringify(token));
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable (private mode) — token simply lives in memory */
  }
}
