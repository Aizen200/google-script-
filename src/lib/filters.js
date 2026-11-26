/** Quantity tiers are evaluated against readyStock. */
export const QUANTITY_TIERS = [
  { id: 'all', label: 'All Quantity', test: () => true },
  { id: 'gt50000', label: '>50,000 pcs', test: (q) => q > 50000 },
  { id: 'gt20000', label: '>20,000 pcs', test: (q) => q > 20000 },
  { id: 'gt10000', label: '>10,000 pcs', test: (q) => q > 10000 },
  { id: 'gt5000', label: '>5,000 pcs', test: (q) => q > 5000 },
  { id: 'gt4000', label: '>4,000 pcs', test: (q) => q > 4000 },
  { id: 'gt3000', label: '>3,000 pcs', test: (q) => q > 3000 },
  { id: 'gt2000', label: '>2,000 pcs', test: (q) => q > 2000 },
  { id: 'gt1000', label: '>1,000 pcs', test: (q) => q > 1000 },
  { id: '100-500', label: '100 - 500 pcs', test: (q) => q >= 100 && q <= 500 },
  { id: 'lt100', label: 'Less than 100 pcs', test: (q) => q < 100 },
];

export const PRICE_BRACKETS = [
  { id: 'all', label: 'All budgets', test: () => true },
  { id: 'lt250', label: 'Below ₹250', test: (p) => p !== null && p < 250 },
  { id: '250-500', label: '₹250-₹500', test: (p) => p !== null && p >= 250 && p < 500 },
  { id: '500-1k', label: '₹500-₹1K', test: (p) => p !== null && p >= 500 && p < 1000 },
  { id: '1k-2k', label: '₹1K-₹2K', test: (p) => p !== null && p >= 1000 && p <= 2000 },
  { id: 'none', label: 'No Bulk Price', test: (p) => p === null },
];

export const STOCK_MODES = [
  { id: 'all', label: 'All stock', test: () => true },
  { id: 'ready', label: 'Ready only', test: (p) => p.readyStock > 0 },
  { id: 'incoming', label: 'Incoming only', test: (p) => p.incomingStock > 0 },
];

const byPrice = (dir) => (a, b) => {
  // Items without a bulk price always sink to the bottom.
  if (a.bulkPrice === null && b.bulkPrice === null) return 0;
  if (a.bulkPrice === null) return 1;
  if (b.bulkPrice === null) return -1;
  return dir * (a.bulkPrice - b.bulkPrice);
};

export const SORTS = [
  {
    id: 'recommended',
    label: 'Recommended',
    // Status first (high ready → ready → incoming), then total availability.
    compare: (a, b) =>
      a.status.rank - b.status.rank ||
      b.readyStock + b.incomingStock - (a.readyStock + a.incomingStock),
  },
  { id: 'price-asc', label: 'Bulk Price: Low -> High', compare: byPrice(1) },
  { id: 'price-desc', label: 'Bulk Price: High -> Low', compare: byPrice(-1) },
  { id: 'ready-desc', label: 'Ready Stock: High -> Low', compare: (a, b) => b.readyStock - a.readyStock },
  { id: 'ready-asc', label: 'Ready Stock: Low -> High', compare: (a, b) => a.readyStock - b.readyStock },
];

const find = (list, id) => list.find((x) => x.id === id) ?? list[0];

export function matchesSearch(p, rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const priceQuery = q.replace(/[₹,\s]/g, '');
  const priceHit =
    /^\d+(\.\d+)?$/.test(priceQuery) &&
    [p.bulkPrice, p.corporatePrice].some((v) => v !== null && String(v).includes(priceQuery));
  if (priceHit) return true;
  const haystack = [p.name, p.category, p.brand, p.sku, ...p.tags].join(' ').toLowerCase();
  return q.split(/\s+/).every((term) => haystack.includes(term));
}

export function applyFilters(products, f, { ignoreBrand = false } = {}) {
  const tier = find(QUANTITY_TIERS, f.tier);
  const bracket = find(PRICE_BRACKETS, f.bracket);
  const mode = find(STOCK_MODES, f.stockMode);
  return products.filter(
    (p) =>
      (ignoreBrand || f.brand === 'all' || p.brand === f.brand) &&
      mode.test(p) &&
      tier.test(p.readyStock) &&
      bracket.test(p.bulkPrice) &&
      matchesSearch(p, f.query),
  );
}

export function sortProducts(products, sortId) {
  const { compare } = find(SORTS, sortId);
  return [...products].sort((a, b) => compare(a, b) || a.name.localeCompare(b.name));
}

export function summarize(products) {
  return products.reduce(
    (acc, p) => {
      acc.count += 1;
      acc.ready += p.readyStock;
      acc.other += p.otherStock;
      acc.blocked += p.blockedStock;
      acc.incoming += p.incomingStock;
      return acc;
    },
    { count: 0, ready: 0, other: 0, blocked: 0, incoming: 0 },
  );
}
