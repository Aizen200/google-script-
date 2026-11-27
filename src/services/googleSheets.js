/**
 * Sheet rows → products. The rows come from this project's server
 * (services/dataEndpoint.js); this module only interprets them:
 * sheetValuesToProducts() detects the header row, maps columns by alias,
 * parses each row into the raw shape, then hands it to data/normalize.js,
 * which computes total stock / status for every source.
 */
import { normalizeProduct } from '../data/normalize.js';
import { splitUrls, toImageUrl } from '../lib/media.js';

export { toImageUrl };

// ── Links ────────────────────────────────────────────────────────────

/** Accepts a full Sheets URL or a bare spreadsheet ID. Returns { spreadsheetId, gid } or null. */
export function parseSpreadsheetInput(input) {
  const s = String(input ?? '').trim();
  if (!s) return null;
  const m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (m) {
    if (m[1] === 'e') return null; // "Publish to web" links (…/d/e/2PACX…) can't be used with the API
    return { spreadsheetId: m[1], gid: s.match(/[#&?]gid=(\d+)/)?.[1] ?? null };
  }
  if (/^[a-zA-Z0-9_-]{25,}$/.test(s)) return { spreadsheetId: s, gid: null };
  return null;
}

export const spreadsheetUrl = (id, gid) =>
  `https://docs.google.com/spreadsheets/d/${id}/edit${gid ? `#gid=${gid}` : ''}`;

// ── Value parsing ────────────────────────────────────────────────────

const EMPTY_TOKENS =
  /^(n\/?a|na|nil|none|null|nan|-+|—|–|tbd|tba|x|not available|on request|price on request|por|ask|#n\/a|#ref!|#value!|#div\/0!)$/i;

/** "30,652" → 30652 · "₹350" → 350 · "Rs. 1,299.50" → 1299.5 · "12k" → 12000 · "N/A" / "" → null */
export function parseNumber(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const s = String(value).trim();
  if (!s || EMPTY_TOKENS.test(s)) return null;
  const negative = /^\(.*\)$/.test(s) || /^-\s*[₹$]?\s*\d/.test(s);
  const cleaned = s.replace(/₹|rs\.?|inr|\$|pcs|nos|units|%|\s|,|\(|\)/gi, '');
  const m = cleaned.match(/^-?(\d+(?:\.\d+)?)(k|lakhs?|lacs?)?$/i);
  if (!m) return null;
  let n = Number(m[1]);
  if (m[2]) n *= /^k$/i.test(m[2]) ? 1e3 : 1e5;
  return negative ? -n : n;
}

/** Stock: never negative, never null. */
export const parseStock = (v) => Math.max(0, Math.round(parseNumber(v) ?? 0));

/** Price: positive number or null ("no bulk price"). */
export const parsePrice = (v) => {
  const n = parseNumber(v);
  return n !== null && n > 0 ? n : null;
};

/** GST: "18%", 18 or 0.18 (a %-formatted cell) → 18. Blank / unreadable → 18. */
export const parseGst = (v) => {
  const n = parseNumber(v);
  if (n === null || n < 0) return 18;
  return n > 0 && n < 1 ? Math.round(n * 10000) / 100 : n;
};

const text = (v) => (v === null || v === undefined ? '' : String(v).trim());

const splitList = (v) =>
  text(v)
    .split(/[,;|\n]/)
    .map((t) => t.trim())
    .filter(Boolean);

// ── Column mapping ───────────────────────────────────────────────────

/** Lowercase, "&"→"and", strip everything that isn't a-z / 0-9. "GST %" → "gst". */
export const headerKey = (h) =>
  String(h ?? '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');

const UNIT_SUFFIX = /(inr|rs|rupees|pcs|pieces|units|nos|percent|percentage|qty)$/;

/**
 * Field → accepted header keys, in priority order. Fields are resolved top to
 * bottom and each sheet column is claimed by at most one field, so specific
 * names (e.g. "Other Stock") win over generic ones (e.g. "Stock").
 */
const FIELD_ALIASES = [
  ['sku', ['sku', 'skucode', 'skuid', 'id', 'productid', 'itemid', 'itemcode', 'productcode', 'code', 'articleno', 'articlecode', 'modelno', 'model', 'partno']],
  ['name', ['productname', 'name', 'itemname', 'product', 'item', 'title', 'producttitle']],
  ['description', ['description', 'productdescription', 'desc', 'details', 'productdetails', 'about', 'overview', 'longdescription', 'summary']],
  ['brand', ['brand', 'brandname', 'make', 'manufacturer']],
  ['category', ['category', 'type', 'producttype', 'productcategory', 'subcategory', 'segment', 'group']],
  ['imageUrl', ['imageurl', 'image', 'imagelink', 'img', 'photo', 'photourl', 'picture', 'thumbnail', 'productimage']],
  ['videoUrl', ['videourl', 'video', 'videolink', 'youtube', 'youtubelink', 'youtubeurl', 'productvideo']],
  ['images', ['images', 'photos', 'gallery', 'imageurls', 'imagelinks', 'pictures', 'productimages', 'morephotos', 'moreimages', 'additionalimages']],
  ['videos', ['videos', 'videourls', 'videolinks', 'youtubelinks', 'morevideos']],
  ['specs', ['specifications', 'specs', 'specification', 'features', 'keyfeatures', 'attributes', 'productspecs']],
  ['corporatePrice', ['corporateprice', 'corporate', 'corpprice', 'corporaterate', 'corprate']],
  ['bulkPrice', ['bulkprice', 'bulk', 'bulkrate', 'b2bprice', 'b2brate', 'wholesaleprice', 'wholesale', 'price', 'rate', 'sellingprice', 'unitprice']],
  ['gstRate', ['gst', 'gstrate', 'gstpct', 'tax', 'taxrate', 'igst']],
  ['moq', ['moq', 'minorder', 'minimumorder', 'minimumorderquantity', 'minqty', 'minorderqty']],
  ['bhiwandi', ['bhiwandi', 'bhiwandiwh', 'bhiwandistock', 'bhiwandiwarehouse', 'bwd']],
  ['vasai', ['vasai', 'vasaiwh', 'vasaistock', 'vasaiwarehouse']],
  ['aquaWh', ['aquawh', 'aqua', 'aquawarehouse', 'aquastock']],
  ['otherStores', ['otherstores', 'otherstore', 'stores', 'storestock']],
  ['ecom', ['ecom', 'ecomwh', 'ecomstock', 'ecommerce', 'ecommercewh', 'ecommercestock', 'online']],
  ['otherStock', ['otherstock', 'other', 'otherqty', 'otherwh', 'otherwarehouses', 'others']],
  ['components', ['components', 'componentsskd', 'skd', 'component', 'componentstock', 'skdcount', 'skdqty', 'parts', 'skdcomponents']],
  ['tags', ['tags', 'tag', 'keywords', 'labels', 'label']],
  ['warehouseBreakdown', ['warehousebreakdown', 'breakdown', 'stockbreakdown', 'warehouses', 'warehouse', 'locations', 'location']],
  ['readyStock', ['readystock', 'ready', 'readyqty', 'available', 'availablestock', 'availableqty', 'instock', 'currentstock', 'livestock', 'stock', 'quantity', 'qty', 'balance', 'closingstock']],
];

const STOCK_FIELDS = ['readyStock', 'bhiwandi', 'vasai', 'aquaWh', 'otherStores', 'ecom', 'otherStock', 'warehouseBreakdown'];
const WAREHOUSE_FIELDS = ['bhiwandi', 'vasai', 'aquaWh', 'otherStores', 'ecom'];

export const FIELD_LABELS = {
  sku: 'SKU', name: 'Product Name', description: 'Description', brand: 'Brand', category: 'Category',
  imageUrl: 'Image URL', videoUrl: 'Video URL', images: 'Photos', videos: 'Videos', specs: 'Specifications',
  corporatePrice: 'Corporate Price', bulkPrice: 'Bulk Price', gstRate: 'GST %', moq: 'MOQ', bhiwandi: 'Bhiwandi',
  vasai: 'Vasai', aquaWh: 'Aqua WH', otherStores: 'Other Stores', ecom: 'Ecom', otherStock: 'Other Stock',
  components: 'Components / SKD', tags: 'Tags',
  warehouseBreakdown: 'Warehouse breakdown', readyStock: 'Ready Stock',
};

export function mapHeaders(headerRow) {
  const keys = headerRow.map(headerKey);
  const stripped = keys.map((k) => k.replace(UNIT_SUFFIX, ''));
  const used = new Set();
  const columns = {};
  for (const [field, aliases] of FIELD_ALIASES) {
    for (const alias of aliases) {
      let idx = keys.findIndex((k, i) => k && k === alias && !used.has(i));
      if (idx === -1) idx = stripped.findIndex((k, i) => k && k === alias && !used.has(i));
      if (idx !== -1) {
        columns[field] = idx;
        used.add(idx);
        break;
      }
    }
  }
  // Numbered media columns ("Image 2", "Photo 3 URL", "Video 2") and explicit
  // spec columns ("Spec: Material", "Detail - Capacity"). Spec columns must be
  // prefixed so internal columns (cost price, supplier…) are never shown to buyers.
  const gallery = { images: [], videos: [] };
  const specColumns = [];
  headerRow.forEach((h, i) => {
    if (used.has(i)) return;
    const k = keys[i];
    if (/^(image|img|photo|picture|pic)\d+(url|link)?$|^(image|img|photo|picture|pic)(url|link)\d+$/.test(k)) {
      gallery.images.push(i);
      used.add(i);
    } else if (/^(video|youtube)\d+(url|link)?$|^(video|youtube)(url|link)\d+$/.test(k)) {
      gallery.videos.push(i);
      used.add(i);
    } else {
      const m = text(h).match(/^(?:spec|specs|detail|details|attribute|feature)\s*[:\-–]\s*(.+)$/i);
      if (m) {
        specColumns.push({ index: i, label: m[1].trim() });
        used.add(i);
      }
    }
  });

  const mapped = [
    ...Object.entries(columns).map(([field, i]) => ({ i, field, label: FIELD_LABELS[field], header: text(headerRow[i]) })),
    ...gallery.images.map((i) => ({ i, field: `image@${i}`, label: 'Photo', header: text(headerRow[i]) })),
    ...gallery.videos.map((i) => ({ i, field: `video@${i}`, label: 'Video', header: text(headerRow[i]) })),
    ...specColumns.map(({ index, label }) => ({ i: index, field: `spec@${index}`, label: `Spec: ${label}`, header: text(headerRow[index]) })),
  ]
    .sort((a, b) => a.i - b.i)
    .map(({ i, ...rest }) => rest); // eslint-disable-line no-unused-vars
  const ignored = headerRow.map(text).filter((h, i) => h && !used.has(i));
  return { columns, gallery, specColumns, mapped, ignored };
}

/** Picks the row (within the first 10) whose cells match the most known fields. */
export function detectHeaderRow(rows) {
  let best = { index: -1, score: 0 };
  rows.slice(0, 10).forEach((row, index) => {
    const { columns } = mapHeaders(row);
    const hasIdentity = 'name' in columns || 'sku' in columns;
    const score = Object.keys(columns).length;
    if (hasIdentity && score >= 2 && score > best.score) best = { index, score };
  });
  return best.index;
}

/** "Bhiwandi: 1,200 | Vasai: 300; Aqua WH = 50" → { bhiwandi: 1200, vasai: 300, aquaWh: 50 } */
export function parseWarehouseBreakdown(value) {
  const out = {};
  const re = /([A-Za-z][A-Za-z0-9 .&/_-]*?)\s*[:=]\s*([\d,.]+\s*k?)/gi;
  let m;
  while ((m = re.exec(text(value)))) {
    const key = headerKey(m[1]);
    const field =
      WAREHOUSE_FIELDS.find((f) => FIELD_ALIASES.find(([name]) => name === f)[1].includes(key)) ?? 'otherStores';
    out[field] = (out[field] ?? 0) + parseStock(m[2]);
  }
  return out;
}

/** "Material: Steel | Capacity: 750 ml" (separated by | ; or new lines) → [{ label, value }] */
export function parseSpecs(value) {
  return text(value)
    .split(/[|;\n]/)
    .map((part) => {
      const idx = part.indexOf(':');
      if (idx === -1) return part.trim() ? { label: '', value: part.trim() } : null;
      return { label: part.slice(0, idx).trim(), value: part.slice(idx + 1).trim() };
    })
    .filter((s) => s && s.value);
}

const SUMMARY_ROW = /^(grand\s*)?totals?:?$|^sub-?\s*totals?/i;

function rowToRaw(row, cols, gallery = { images: [], videos: [] }, specColumns = []) {
  const has = (f) => cols[f] !== undefined;
  const get = (f) => (has(f) ? row[cols[f]] : undefined);

  const sku = text(get('sku'));
  const name = text(get('name')) || sku;
  if (!name || SUMMARY_ROW.test(name)) return null;

  const fromString = has('warehouseBreakdown') ? parseWarehouseBreakdown(get('warehouseBreakdown')) : {};
  const wh = (f) => (has(f) ? parseStock(get(f)) : (fromString[f] ?? 0));
  const videoCell = text(get('videoUrl'));
  const images = [
    ...splitUrls(get('imageUrl')),
    ...gallery.images.flatMap((i) => splitUrls(row[i])),
    ...splitUrls(get('images')),
  ]
    .map(toImageUrl)
    .filter(Boolean);
  const videos = [...splitUrls(videoCell), ...gallery.videos.flatMap((i) => splitUrls(row[i])), ...splitUrls(get('videos'))];
  const specs = [
    ...specColumns.map(({ index, label }) => ({ label, value: text(row[index]) })).filter((s) => s.value),
    ...parseSpecs(get('specs')),
  ];

  return {
    sku,
    name,
    brand: text(get('brand')) || 'Unbranded',
    category: text(get('category')) || 'Uncategorised',
    description: text(get('description')),
    images,
    videos,
    specs,
    hasVideo: videos.length > 0 || /^(y|yes|true|1|✓|✔)$/i.test(videoCell),
    bulkPrice: parsePrice(get('bulkPrice')),
    corporatePrice: parsePrice(get('corporatePrice')),
    gstRate: parseGst(get('gstRate')),
    moq: parseStock(get('moq')) || 1,
    warehouses: Object.fromEntries(WAREHOUSE_FIELDS.map((f) => [f, wh(f)])),
    // Explicit totals win over warehouse sums when the column exists (even if a cell is blank → 0).
    readyStock: has('readyStock') ? parseStock(get('readyStock')) : undefined,
    otherStock: has('otherStock') ? parseStock(get('otherStock')) : undefined,
    components: parseStock(get('components')),
    tags: splitList(get('tags')),
  };
}

/**
 * Converts a Sheets `values` array into normalized products plus a report of
 * how the columns were understood (shown in the Connect Sheet modal).
 */
export function sheetValuesToProducts(values) {
  const rows = (values ?? []).map((r) => (Array.isArray(r) ? r : []));
  const headerIndex = detectHeaderRow(rows);
  if (headerIndex === -1) {
    return { products: [], meta: { headerRow: -1, mapped: [], ignored: [], skippedRows: 0, warnings: [] } };
  }

  const { columns, gallery, specColumns, mapped, ignored } = mapHeaders(rows[headerIndex]);
  const products = [];
  const idCounts = new Map();
  const brandSpelling = new Map(); // "xech" / "XECH" → one brand
  let skippedRows = 0;
  let duplicateSkus = 0;

  rows.slice(headerIndex + 1).forEach((row, i) => {
    if (row.every((c) => text(c) === '')) return;
    const raw = rowToRaw(row, columns, gallery, specColumns);
    if (!raw) {
      skippedRows += 1;
      return;
    }
    const sheetRow = headerIndex + i + 2; // 1-based row number in the sheet
    const baseId = raw.sku || `ROW-${sheetRow}`;
    const seen = idCounts.get(baseId) ?? 0;
    idCounts.set(baseId, seen + 1);
    if (seen && raw.sku) duplicateSkus += 1;

    const brandKey = raw.brand.toLowerCase();
    if (!brandSpelling.has(brandKey)) brandSpelling.set(brandKey, raw.brand);

    products.push(
      normalizeProduct({
        ...raw,
        id: seen ? `${baseId}#${seen + 1}` : baseId,
        sku: baseId,
        brand: brandSpelling.get(brandKey),
        sheetRow,
      }),
    );
  });

  const warnings = [];
  if (!STOCK_FIELDS.some((f) => f in columns)) {
    warnings.push('No stock column found (e.g. “Ready Stock”, “Bhiwandi”) — every product shows 0 ready stock.');
  }
  if (!('bulkPrice' in columns)) warnings.push('No “Bulk Price” column — all products fall under “No Bulk Price”.');
  if (!('brand' in columns)) warnings.push('No “Brand” column — products are grouped as “Unbranded”.');
  if (!('gstRate' in columns)) warnings.push('No “GST %” column — 18% GST is assumed.');
  if (duplicateSkus) warnings.push(`${duplicateSkus} duplicate SKU${duplicateSkus > 1 ? 's' : ''} — kept as separate products.`);

  return {
    products,
    meta: { headerRow: headerIndex + 1, mapped, ignored, skippedRows, warnings, rowCount: products.length },
  };
}
