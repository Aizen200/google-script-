import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchInventory, getSampleProducts } from '../data/inventorySource.js';

const keyOf = (c) => (c?.spreadsheetId ? `${c.spreadsheetId}|${c.range || ''}|${c.gid || ''}` : '');

/**
 * Loads inventory from the connected sheet (when signed in) or the demo dataset.
 *
 * status : 'loading' | 'refreshing' | 'ready' | 'stale' | 'error'
 * source : 'sheet' | 'sample'
 *
 * - keepStale: when the Google session has expired, keep showing the last
 *   loaded sheet data (status 'stale') instead of swapping to demo data.
 * - On a sheet error, the last good data for the *same* sheet is kept;
 *   otherwise the demo dataset is shown alongside the error.
 */
export function useInventory({ connection, accessToken, keepStale = false, onUnauthorized, refreshMs = 60_000 }) {
  const [state, setState] = useState({
    status: 'loading',
    source: 'sample',
    key: '',
    products: [],
    meta: null,
    error: null,
    updatedAt: null,
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const connRef = useRef(connection);
  connRef.current = connection;
  const unauthorizedRef = useRef(onUnauthorized);
  unauthorizedRef.current = onUnauthorized;
  const ctrl = useRef(null);

  const key = keyOf(connection);
  const wantsSheet = Boolean(key && accessToken);

  const load = useCallback(async () => {
    const prev = stateRef.current;
    if (key && !accessToken && keepStale && prev.source === 'sheet' && prev.key === key) {
      ctrl.current?.abort();
      setState((s) => ({ ...s, status: 'stale' }));
      return;
    }

    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setState((s) => ({ ...s, status: s.products.length ? 'refreshing' : 'loading' }));

    try {
      const res = await fetchInventory({ connection: connRef.current, accessToken, signal: c.signal });
      if (c.signal.aborted) return;
      setState({
        status: 'ready',
        source: res.source,
        key: res.source === 'sheet' ? key : '',
        products: res.products,
        meta: res.meta,
        error: null,
        updatedAt: new Date(),
      });
    } catch (err) {
      if (err.name === 'AbortError' || c.signal.aborted) return;
      if (err.code === 'unauthorized') unauthorizedRef.current?.();
      setState((s) =>
        s.source === 'sheet' && s.key === key && s.products.length
          ? { ...s, status: 'error', error: err }
          : {
              status: 'error',
              source: 'sample',
              key: '',
              products: getSampleProducts(),
              meta: null,
              error: err,
              updatedAt: s.updatedAt,
            },
      );
    }
  }, [key, accessToken, keepStale]);

  useEffect(() => {
    load();
    return () => ctrl.current?.abort();
  }, [load]);

  // Live polling + refresh when the tab regains focus (sheet mode only).
  useEffect(() => {
    if (!wantsSheet || !refreshMs) return undefined;
    const interval = setInterval(() => document.visibilityState === 'visible' && load(), refreshMs);
    const onVisible = () => {
      const last = stateRef.current.updatedAt?.getTime() ?? 0;
      if (document.visibilityState === 'visible' && Date.now() - last > 30_000) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [wantsSheet, refreshMs, load]);

  return { ...state, refresh: load };
}
