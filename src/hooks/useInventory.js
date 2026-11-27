import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchInventory } from '../data/inventorySource.js';

/**
 * Loads the inventory the admin published (via GET /api/inventory).
 *
 * status : 'loading' | 'refreshing' | 'ready' | 'error'
 * source : 'sheet' | 'sample'
 *
 * On a failed refresh the last good data is kept and `error` is set, so
 * viewers keep seeing products if the service has a hiccup.
 */
export function useInventory({ refreshMs = 60_000 } = {}) {
  const [state, setState] = useState({
    status: 'loading',
    source: 'sheet',
    products: [],
    meta: null,
    error: null,
    updatedAt: null,
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const ctrl = useRef(null);

  const load = useCallback(async () => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setState((s) => ({ ...s, status: s.products.length ? 'refreshing' : 'loading' }));
    try {
      const res = await fetchInventory({ signal: c.signal });
      if (c.signal.aborted) return;
      setState({ status: 'ready', source: res.source, products: res.products, meta: res.meta, error: null, updatedAt: new Date() });
    } catch (err) {
      if (err.name === 'AbortError' || c.signal.aborted) return;
      // "No sheet connected" means there is genuinely nothing to show, so clear the products.
      setState((s) => ({ ...s, status: 'error', error: err, ...(err.code === 'not_connected' ? { products: [], meta: null } : {}) }));
    }
  }, []);

  useEffect(() => {
    load();
    return () => ctrl.current?.abort();
  }, [load]);

  // Live polling + refresh when the tab regains focus.
  useEffect(() => {
    if (!refreshMs) return undefined;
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
  }, [refreshMs, load]);

  return { ...state, refresh: load };
}
