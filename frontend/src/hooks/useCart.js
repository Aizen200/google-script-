import { useCallback, useEffect, useMemo, useState } from 'react';

const STORAGE_PREFIX = 'lqs-cart-v2';

const readStored = (key) => {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};

/**
 * Cart state: { [productId]: qty }, joined to live product data.
 * Each data source (demo, or a specific spreadsheet) keeps its own cart.
 */
export function useCart(products, sourceKey = 'sample') {
  const storageKey = `${STORAGE_PREFIX}:${sourceKey}`;
  const [store, setStore] = useState(() => ({ key: storageKey, q: readStored(storageKey) }));

  if (store.key !== storageKey) {
    // Source changed: switch to that source's saved cart (render-time state reset).
    setStore({ key: storageKey, q: readStored(storageKey) });
  }
  const quantities = store.key === storageKey ? store.q : {};

  useEffect(() => {
    try {
      localStorage.setItem(store.key, JSON.stringify(store.q));
    } catch {
      /* ignore */
    }
  }, [store]);

  const setQuantities = useCallback((fn) => setStore((s) => ({ ...s, q: fn(s.q) })), []);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const lines = useMemo(
    () =>
      Object.entries(quantities)
        .map(([id, qty]) => ({ product: byId.get(id), qty }))
        .filter((l) => l.product && l.qty > 0),
    [quantities, byId],
  );

  const totals = useMemo(() => {
    const gstByRate = {};
    let subtotal = 0;
    let pieces = 0;
    let unpriced = 0;
    lines.forEach(({ product, qty }) => {
      pieces += qty;
      if (product.bulkPrice === null) {
        unpriced += 1;
        return;
      }
      const amount = product.bulkPrice * qty;
      subtotal += amount;
      gstByRate[product.gstRate] = (gstByRate[product.gstRate] ?? 0) + (amount * product.gstRate) / 100;
    });
    const gst = Object.values(gstByRate).reduce((s, v) => s + v, 0);
    return { subtotal, gstByRate, gst, grandTotal: subtotal + gst, pieces, unpriced, lineCount: lines.length };
  }, [lines]);

  // Stable action identities so memoized product cards don't re-render on every cart change.
  const actions = useMemo(() => {
    const setQty = (id, qty) =>
      setQuantities((q) => {
        const next = { ...q };
        if (qty > 0) next[id] = Math.floor(qty);
        else delete next[id];
        return next;
      });
    return {
      setQty,
      add: (product, qty = product.moq) =>
        setQuantities((q) => ({ ...q, [product.id]: (q[product.id] ?? 0) + qty })),
      addMany: (list) =>
        setQuantities((q) => {
          const next = { ...q };
          list.forEach((p) => (next[p.id] = (next[p.id] ?? 0) + p.moq));
          return next;
        }),
      remove: (id) => setQty(id, 0),
      clear: () => setQuantities(() => ({})),
    };
  }, [setQuantities]);

  return { quantities, lines, totals, ...actions };
}
