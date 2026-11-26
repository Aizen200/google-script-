import { useCallback, useEffect, useState } from 'react';
import {
  GOOGLE_CLIENT_ID,
  loadGoogleIdentity,
  loadStoredToken,
  requestAccessToken,
  revokeAccessToken,
  storeToken,
} from '../services/googleAuth.js';
import { GoogleServiceError } from '../services/errors.js';

/**
 * Google sign-in state for the Sheets read-only scope.
 *
 * gisStatus : 'unconfigured' | 'loading' | 'ready' | 'failed'
 * token     : { accessToken, expiresAt } | null
 * expired   : true after the token lapsed or Google returned 401 (cleared on reconnect / sign-out)
 */
export function useGoogleAuth() {
  const configured = Boolean(GOOGLE_CLIENT_ID);
  const [gisStatus, setGisStatus] = useState(configured ? 'loading' : 'unconfigured');
  const [token, setToken] = useState(loadStoredToken);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Preload GIS so the popup opens synchronously from the user's click.
  useEffect(() => {
    if (!configured) return undefined;
    let live = true;
    loadGoogleIdentity().then(
      () => live && setGisStatus('ready'),
      (err) => {
        if (!live) return;
        setGisStatus('failed');
        setError(err);
      },
    );
    return () => {
      live = false;
    };
  }, [configured]);

  const expire = useCallback(() => {
    storeToken(null);
    setToken((t) => {
      if (t) setExpired(true);
      return null;
    });
  }, []);

  // Drop the token when it lapses so the UI can prompt for a reconnect.
  useEffect(() => {
    if (!token) return undefined;
    const t = setTimeout(expire, Math.max(0, token.expiresAt - Date.now()));
    return () => clearTimeout(t);
  }, [token, expire]);

  /** Opens the Google popup. Resolves to the token, or null on failure (see `error`). */
  const connect = useCallback(async ({ selectAccount = false } = {}) => {
    setError(null);
    setBusy(true);
    try {
      const t = await requestAccessToken({ selectAccount });
      storeToken(t);
      setToken(t);
      setExpired(false);
      return t;
    } catch (err) {
      setError(err instanceof GoogleServiceError ? err : new GoogleServiceError('auth_failed', err.message));
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    const current = token;
    storeToken(null);
    setToken(null);
    setExpired(false);
    setError(null);
    if (current) await revokeAccessToken(current.accessToken);
  }, [token]);

  return {
    configured,
    gisStatus,
    ready: gisStatus === 'ready',
    token,
    accessToken: token?.accessToken ?? null,
    isSignedIn: Boolean(token),
    expired,
    error,
    busy,
    connect,
    signOut,
    expire,
    clearError: useCallback(() => setError(null), []),
  };
}
