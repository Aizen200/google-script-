/**
 * Turns a raw inventory row (from sample data or Google Sheets) into the
 * product shape the UI consumes. All derived stock numbers live here so the
 * formulas are defined in exactly one place.
 *
 *   readyStock = Bhiwandi + Vasai + Aqua WH   (sellable now)
 *   otherStock = Other Stores + Ecom WH
 *   totalStock = readyStock + otherStock
 *
 *   If a source supplies readyStock / otherStock directly (e.g. a sheet with a
 *   "Ready Stock" column), that value wins over the warehouse sum.
 */

export const HIGH_READY_THRESHOLD = 10000;

export const STATUS = {
  HIGH: { id: 'high', label: 'HIGH READY STOCK', rank: 0 },
  READY: { id: 'ready', label: 'READY STOCK', rank: 1 },
  OTHER: { id: 'other', label: 'OTHER STOCK', rank: 2 },
  OUT: { id: 'out', label: 'OUT OF STOCK', rank: 3 },
};

export const WAREHOUSE_LABELS = {
  bhiwandi: 'Bhiwandi',
  otherStores: 'Other Stores',
  vasai: 'Vasai',
  aquaWh: 'Aqua WH',
  ecom: 'Ecom',
};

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

  const explicit = (v) => (v === undefined || v === null || v === '' ? null : n(v));
  const readyStock = explicit(raw.readyStock) ?? warehouses.bhiwandi + warehouses.vasai + warehouses.aquaWh;
  const otherStock = explicit(raw.otherStock) ?? warehouses.otherStores + warehouses.ecom;
  const totalStock = readyStock + otherStock;

  // Only non-zero warehouses, so sheets with just a "Ready Stock" column don't show a wall of zeros.
  const breakdown = Object.entries(WAREHOUSE_LABELS)
    .map(([k, label]) => ({ label, qty: warehouses[k] }))
    .filter((e) => e.qty > 0);

  const unique = (list) => [...new Set(list.filter(Boolean).map(String))];
  const images = unique([raw.imageUrl, ...(raw.images ?? [])]);
  const videos = unique([raw.videoUrl, ...(raw.videos ?? [])]);
  const specs = (raw.specs ?? []).filter((s) => s && String(s.value ?? '').trim());

  let status = STATUS.OUT;
  if (readyStock >= HIGH_READY_THRESHOLD) status = STATUS.HIGH;
  else if (readyStock > 0) status = STATUS.READY;
  else if (otherStock > 0) status = STATUS.OTHER;

  return {
    id: String(raw.id ?? raw.sku),
    sku: String(raw.sku ?? raw.id),
    brand: String(raw.brand ?? '').trim(),
    name: String(raw.name ?? '').trim(),
    category: String(raw.category ?? '').trim(),
    description: String(raw.description ?? '').trim(),
    images,
    videos,
    specs,
    imageUrl: images[0] ?? null,
    videoUrl: videos[0] ?? null,
    hasVideo: Boolean(videos.length || raw.hasVideo),
    bulkPrice: priceOrNull(raw.bulkPrice),
    corporatePrice: priceOrNull(raw.corporatePrice),
    gstRate: raw.gstRate === undefined || raw.gstRate === null || raw.gstRate === '' ? 18 : n(raw.gstRate),
    moq: Math.max(1, n(raw.moq) || 1),
    components: n(raw.components),
    tags: Array.isArray(raw.tags) ? raw.tags.filter(Boolean) : [],
    warehouses,
    readyStock,
    otherStock,
    totalStock,
    breakdown,
    sheetRow: raw.sheetRow ?? null,
    status,
  };
}
