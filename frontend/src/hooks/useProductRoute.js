import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIX = '#product=';

const readHash = () => {
  const h = window.location.hash;
  if (!h.startsWith(PREFIX)) return null;
  try {
    return decodeURIComponent(h.slice(PREFIX.length)) || null;
  } catch {
    return null;
  }
};

const urlFor = (id) =>
  id ? `${window.location.pathname}${window.location.search}${PREFIX}${encodeURIComponent(id)}` : `${window.location.pathname}${window.location.search}`;

/**
 * Keeps the open product in the URL (#product=SKU) so the browser Back button
 * closes the product page and product links can be shared or bookmarked.
 */
export function useProductRoute() {
  const [productId, setProductId] = useState(readHash);
  const pushedRef = useRef(false); // true when we added the history entry ourselves

  useEffect(() => {
    const onPop = () => {
      pushedRef.current = false;
      setProductId(readHash());
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
    };
  }, []);

  const open = useCallback((id) => {
    window.history.pushState(null, '', urlFor(id));
    pushedRef.current = true;
    setProductId(id);
  }, []);

  /** Prev / Next: swap the product without growing the history stack. */
  const replace = useCallback((id) => {
    window.history.replaceState(null, '', urlFor(id));
    setProductId(id);
  }, []);

  const close = useCallback(() => {
    if (pushedRef.current) {
      window.history.back(); // popstate clears productId
    } else {
      window.history.replaceState(null, '', urlFor(null));
      setProductId(null);
    }
  }, []);

  return { productId, open, replace, close };
}
