/**
 * Turns a raw inventory row (from sample data or Google Sheets) into the
 * product shape the UI consumes. All derived stock numbers live here so the
 * formulas are defined in exactly one place.
 *
 *   readyStock   = Bhiwandi + Vasai + Aqua WH        (sellable now)
 *   otherStock   = Other Stores + Ecom WH
 *   blockedStock = Blocked + B2B block + Ecom block  (held, not sellable)
 *   totalStock   = readyStock + otherStock + blockedStock
 *   incoming     = sum of incoming batches (not part of totalStock)
 *
 *   If a source supplies readyStock / otherStock / blockedStock directly
 *   (e.g. a sheet with a "Ready Stock" column), that value wins over the sum.
 */

export const HIGH_READY_THRESHOLD = 10000;

export const STATUS = {
  HIGH: { id: 'high', label: 'HIGH READY STOCK', rank: 0 },
  READY: { id: 'ready', label: 'READY STOCK', rank: 1 },
  INCOMING: { id: 'incoming', label: 'INCOMING', rank: 2 },
  OUT: { id: 'out', label: 'OUT OF STOCK', rank: 3 },
};

export const WAREHOUSE_LABELS = {
  bhiwandi: 'Bhiwandi',
  otherStores: 'Other Stores',
  vasai: 'Vasai',
  aquaWh: 'Aqua WH',
  ecom: 'Ecom',
};

export const BLOCK_LABELS = { blocked: 'Blocked', b2b: 'B2B block', ecom: 'Ecom block' };

const n = (v) => {
  const x = typeof v === 'string' ? Number(v.replace(/[₹,\s]/g, '')) : Number(v);
  return Number.isFinite(x) ? x : 0;
};
const priceOrNull = (v) => (v === null || v === undefined || v === '' ? null : n(v) || null);

export function normalizeProduct(raw) {
  const warehouses = {
    bhiwandi: n(raw.warehouses?.bhiwandi),
    otherStores: n(raw.warehouses?.otherStores),
    vasai: n(raw.warehouses?.vasai),
    aquaWh: n(raw.warehouses?.aquaWh),
    ecom: n(raw.warehouses?.ecom),
  };
  const blocks = {
    blocked: n(raw.blocks?.blocked),
    b2b: n(raw.blocks?.b2b),
    ecom: n(raw.blocks?.ecom),
  };
  const incoming = (raw.incoming ?? [])
    .map((b) => ({ qty: n(b.qty), date: b.date || null }))
    .filter((b) => b.qty > 0)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));

  const explicit = (v) => (v === undefined || v === null || v === '' ? null : n(v));
  const readyStock = explicit(raw.readyStock) ?? warehouses.bhiwandi + warehouses.vasai + warehouses.aquaWh;
  const otherStock = explicit(raw.otherStock) ?? warehouses.otherStores + warehouses.ecom;
  const blockedStock = explicit(raw.blockedStock) ?? blocks.blocked + blocks.b2b + blocks.ecom;
  const incomingStock = incoming.reduce((s, b) => s + b.qty, 0);
  const totalStock = readyStock + otherStock + blockedStock;

  // Only non-zero entries, so sheets with just a "Ready Stock" column don't show a wall of zeros.
  const breakdown = [
    ...Object.entries(WAREHOUSE_LABELS).map(([k, label]) => ({ kind: 'warehouse', label, qty: warehouses[k] })),
    ...Object.entries(BLOCK_LABELS).map(([k, label]) => ({ kind: 'block', label, qty: blocks[k] })),
    ...incoming.map((b) => ({ kind: 'incoming', label: 'Incoming', date: b.date, qty: b.qty })),
  ].filter((e) => e.qty > 0);

  let status = STATUS.OUT;
  if (readyStock >= HIGH_READY_THRESHOLD) status = STATUS.HIGH;
  else if (readyStock > 0) status = STATUS.READY;
  else if (incomingStock > 0) status = STATUS.INCOMING;

  return {
    id: String(raw.id ?? raw.sku),
    sku: String(raw.sku ?? raw.id),
    brand: String(raw.brand ?? '').trim(),
    name: String(raw.name ?? '').trim(),
    category: String(raw.category ?? '').trim(),
    imageUrl: raw.imageUrl || null,
    videoUrl: raw.videoUrl || null,
    hasVideo: Boolean(raw.videoUrl || raw.hasVideo),
    bulkPrice: priceOrNull(raw.bulkPrice),
    corporatePrice: priceOrNull(raw.corporatePrice),
    gstRate: raw.gstRate === undefined || raw.gstRate === null || raw.gstRate === '' ? 18 : n(raw.gstRate),
    moq: Math.max(1, n(raw.moq) || 1),
    components: n(raw.components),
    tags: Array.isArray(raw.tags) ? raw.tags.filter(Boolean) : [],
    warehouses,
    blocks,
    incoming,
    readyStock,
    otherStock,
    blockedStock,
    incomingStock,
    totalStock,
    breakdown,
    sheetRow: raw.sheetRow ?? null,
    nextIncomingDate: incoming[0]?.date ?? null,
    status,
  };
}
