import { useEffect, useMemo, useState } from 'react';
import { applyFilters, sortProducts, summarize } from '../lib/filters.js';

export const DEFAULT_FILTERS = {
  brand: 'all',
  query: '',
  stockMode: 'all',
  tier: 'all',
  bracket: 'all',
  sort: 'recommended',
};

export function useInventoryFilters(products) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }));

  const derived = useMemo(() => {
    // Brand list comes from the data itself (sheet or demo), in first-seen order.
    const brandNames = [...new Set(products.map((p) => p.brand))].filter(Boolean);

    // Faceted counts: how many products each brand has under the *other* filters.
    const facet = applyFilters(products, filters, { ignoreBrand: true });
    const counts = Object.fromEntries(brandNames.map((b) => [b, 0]));
    facet.forEach((p) => (counts[p.brand] = (counts[p.brand] ?? 0) + 1));
    const brands = [
      { id: 'all', label: 'All Brands', count: facet.length },
      ...brandNames.map((b) => ({ id: b, label: b, count: counts[b] })),
    ];

    const visible = sortProducts(applyFilters(products, filters), filters.sort);
    return { brands, brandNames, visible, totals: summarize(visible) };
  }, [products, filters]);

  // Switching data source can remove the selected brand — fall back to "All Brands".
  useEffect(() => {
    if (products.length && filters.brand !== 'all' && !derived.brandNames.includes(filters.brand)) {
      setFilters((f) => ({ ...f, brand: 'all' }));
    }
  }, [products.length, filters.brand, derived.brandNames]);

  const isFiltered = Object.keys(DEFAULT_FILTERS).some(
    (k) => k !== 'sort' && filters[k] !== DEFAULT_FILTERS[k],
  );

  return {
    filters,
    setBrand: set('brand'),
    setQuery: set('query'),
    setStockMode: set('stockMode'),
    setTier: set('tier'),
    setBracket: set('bracket'),
    setSort: set('sort'),
    reset: () => setFilters((f) => ({ ...DEFAULT_FILTERS, sort: f.sort })),
    isFiltered,
    ...derived,
  };
}
