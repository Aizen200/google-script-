/**
 * Google Sheets API v4 client + flexible sheet → product normalizer.
 *
 * Flow: loadSheetInventory()
 *   1. GET spreadsheet metadata (title, tabs)          → resolve tab/range
 *   2. GET values for that range                       → rows
 *   3. sheetValuesToProducts(rows)                     → detect header row, map
 *      columns by alias, parse each row into the raw shape, then hand it to
 *      data/normalize.js, which computes total stock / status for every source.
 */
import { GoogleServiceError } from './errors.js';
import { normalizeProduct } from '../data/normalize.js';

const API = 'https://sheets.googleapis.com/v4/spreadsheets';

// ── Input parsing ────────────────────────────────────────────────────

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

export const quoteSheetName = (title) => `'${String(title).replace(/'/g, "''")}'`;

const A1_SPAN = /^\$?[A-Z]{1,3}\$?\d*:\$?[A-Z]{1,3}\$?\d*$/i;

/**
 * Normalizes what the user typed in the "tab / range" box:
 *   ""                → ""                 (auto: first tab)
 *   "Inventory"       → "'Inventory'"      (whole tab)
 *   "A:Z"             → "A:Z"              (first tab, those columns)
 *   "My Tab!A:Z"      → "'My Tab'!A:Z"
 */
export function normalizeRange(input) {
  const r = String(input ?? '').trim();
  if (!r) return '';
  const bang = r.lastIndexOf('!');
  if (bang === -1) return A1_SPAN.test(r) ? r : quoteSheetName(r.replace(/^'(.*)'$/, '$1'));
  const tab = r.slice(0, bang).trim();
  const cells = r.slice(bang + 1).trim();
  const quoted = /^'.*'$/.test(tab) ? tab : quoteSheetName(tab);
  return cells ? `${quoted}!${cells}` : quoted;
}

const tabFromRange = (range) => {
  const tab = range.includes('!') ? range.slice(0, range.lastIndexOf('!')) : A1_SPAN.test(range) ? '' : range;
  return tab.replace(/^'(.*)'$/, '$1').replace(/''/g, "'") || null;
};

// ── HTTP ─────────────────────────────────────────────────────────────

async function sheetsGet(path, accessToken, signal) {
  let res;
  try {
    res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${accessToken}` }, signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new GoogleServiceError('network', 'Network request to Google failed.');
  }
  if (res.ok) return res.json();

  let body = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON error body */
  }
  const message = body.error?.message || res.statusText || `HTTP ${res.status}`;
  const blob = `${message} ${body.error?.status ?? ''} ${JSON.stringify(body.error?.details ?? '')}`;

  let code = 'api_error';
  if (res.status === 401) code = 'unauthorized';
  else if (res.status === 403) {
    if (/SERVICE_DISABLED|has not been used|is disabled/i.test(blob)) code = 'api_disabled';
    else if (/ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient.*scope/i.test(blob)) code = 'scope_denied';
    else code = 'forbidden';
  } else if (res.status === 404) code = 'not_found';
  else if (res.status === 400 && /parse range/i.test(message)) code = 'bad_range';
  else if (res.status === 429) code = 'rate_limited';

  throw new GoogleServiceError(code, message, { status: res.status });
}

export async function fetchSpreadsheetMeta({ spreadsheetId, accessToken, signal }) {
  const fields = 'properties.title,sheets.properties(sheetId,title,index,hidden,gridProperties(rowCount))';
  const data = await sheetsGet(
    `/${encodeURIComponent(spreadsheetId)}?fields=${encodeURIComponent(fields)}`,
    accessToken,
    signal,
  );
  const tabs = (data.sheets ?? [])
    .map((s) => s.properties)
    .sort((a, b) => a.index - b.index)
    .map((p) => ({ gid: String(p.sheetId), title: p.title, hidden: Boolean(p.hidden), rows: p.gridProperties?.rowCount ?? 0 }));
  return { spreadsheetId, title: data.properties?.title || 'Untitled spreadsheet', tabs };
}

export async function fetchSheetValues({ spreadsheetId, range, accessToken, signal }) {
  const qs = new URLSearchParams({
    majorDimension: 'ROWS',
    valueRenderOption: 'UNFORMATTED_VALUE', // currency/percent cells arrive as plain numbers
    dateTimeRenderOption: 'FORMATTED_STRING', // date cells arrive as text, parsed by parseDate()
  });
  const data = await sheetsGet(
    `/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?${qs}`,
    accessToken,
    signal,
  );
  return data.values ?? [];
}

/**
 * Loads and normalizes one connected sheet.
 * @returns {{ products: object[], meta: object }}
 */
export async function loadSheetInventory({ spreadsheetId, range, gid, accessToken, signal }) {
  if (!accessToken) throw new GoogleServiceError('unauthorized', 'Sign in with Google to load this sheet.');
  if (!spreadsheetId) throw new GoogleServiceError('invalid_input', 'No spreadsheet selected.');

  const sheet = await fetchSpreadsheetMeta({ spreadsheetId, accessToken, signal });
  let effectiveRange = normalizeRange(range);
  let tabTitle;
  if (effectiveRange) {
    tabTitle = tabFromRange(effectiveRange) ?? sheet.tabs.find((t) => !t.hidden)?.title ?? null;
  } else {
    const tab =
      (gid && sheet.tabs.find((t) => t.gid === String(gid))) ||
      sheet.tabs.find((t) => !t.hidden) ||
      sheet.tabs[0];
    if (!tab) throw new GoogleServiceError('empty_sheet', 'This spreadsheet has no tabs.');
    tabTitle = tab.title;
    effectiveRange = quoteSheetName(tab.title);
  }
  if (tabTitle && !sheet.tabs.some((t) => t.title === tabTitle)) {
    throw new GoogleServiceError('bad_range', `There’s no tab called “${tabTitle}” in “${sheet.title}”.`);
  }

  const values = await fetchSheetValues({ spreadsheetId, range: effectiveRange, accessToken, signal });
  const { products, meta } = sheetValuesToProducts(values);
  const where = tabTitle ? `“${tabTitle}”` : 'this range';

  if (!products.length) {
    const message =
      meta.headerRow === -1
        ? `Couldn’t find a header row in ${where}. Add a header row with a “Product Name” (or “SKU”) column plus a stock or price column.`
        : `Found headers on row ${meta.headerRow} of ${where}, but no product rows below it with a name or SKU.`;
    throw new GoogleServiceError('empty_sheet', message);
  }

  const gidUsed = sheet.tabs.find((t) => t.title === tabTitle)?.gid ?? gid ?? null;
  return {
    products,
    meta: { ...meta, spreadsheetId, spreadsheetTitle: sheet.title, tabTitle, gid: gidUsed, range: effectiveRange },
  };
}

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

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');
const toIso = (y, m, d) => {
  if (y < 100) y += 2000;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000 && y <= 2100)) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
};

/**
 * Returns an ISO date (YYYY-MM-DD) when it can be read, the original text when
 * it can't (e.g. "Mid Jan"), or null when blank. Numeric dates like 05/01/2027
 * are read day-first (Indian convention) unless the second part is > 12.
 */
export function parseDate(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    if (value > 30000 && value < 80000) {
      return new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000).toISOString().slice(0, 10);
    }
    return null;
  }
  const s = String(value).trim();
  if (!s || EMPTY_TOKENS.test(s)) return null;
  let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return toIso(+m[1], +m[2], +m[3]) ?? s;
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) {
    const [a, b] = [+m[1], +m[2]];
    return (b > 12 ? toIso(+m[3], a, b) : toIso(+m[3], b, a)) ?? s;
  }
  if ((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})\.?[\s,-]+(\d{2,4})/i))) {
    return toIso(+m[3], MONTHS[m[2].toLowerCase().slice(0, 4)] ?? MONTHS[m[2].toLowerCase().slice(0, 3)], +m[1]) ?? s;
  }
  if ((m = s.match(/^([a-z]{3,9})\.?[\s-]+(\d{1,2})(?:st|nd|rd|th)?,?[\s-]+(\d{2,4})/i))) {
    return toIso(+m[3], MONTHS[m[1].toLowerCase().slice(0, 4)] ?? MONTHS[m[1].toLowerCase().slice(0, 3)], +m[2]) ?? s;
  }
  return s;
}

const text = (v) => (v === null || v === undefined ? '' : String(v).trim());

const splitList = (v) =>
  text(v)
    .split(/[,;|\n]/)
    .map((t) => t.trim())
    .filter(Boolean);

const isUrl = (v) => /^https?:\/\/\S+$/i.test(text(v));

/** Converts Google Drive share links into an embeddable thumbnail URL. */
export function toImageUrl(value) {
  const s = text(value);
  if (!isUrl(s)) return null;
  const drive = s.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=)([a-zA-Z0-9_-]+)/);
  return drive ? `https://drive.google.com/thumbnail?id=${drive[1]}&sz=w800` : s;
}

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
  ['name', ['productname', 'name', 'itemname', 'product', 'item', 'title', 'producttitle', 'description', 'productdescription']],
  ['brand', ['brand', 'brandname', 'make', 'manufacturer']],
  ['category', ['category', 'type', 'producttype', 'productcategory', 'subcategory', 'segment', 'group']],
  ['imageUrl', ['imageurl', 'image', 'imagelink', 'img', 'photo', 'photourl', 'picture', 'thumbnail', 'productimage']],
  ['videoUrl', ['videourl', 'video', 'videolink', 'youtube', 'youtubelink', 'youtubeurl', 'productvideo']],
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
  ['blockedStock', ['blockedstock', 'totalblocked', 'blockedqty', 'blockedtotal', 'totalblock']],
  ['blocked', ['blocked', 'block', 'generalblock', 'hold', 'onhold']],
  ['b2bBlock', ['b2bblock', 'b2bblocked', 'b2b', 'b2breserved', 'b2bhold']],
  ['ecomBlock', ['ecomblock', 'ecomblocked', 'ecommerceblock', 'ecomreserved', 'ecomhold']],
  ['incomingDate', ['incomingdate', 'eta', 'incomingeta', 'expecteddate', 'arrivaldate', 'inbounddate', 'expectedarrival', 'date']],
  ['incoming', ['incomingstock', 'incoming', 'incomingqty', 'intransit', 'transit', 'expected', 'expectedqty', 'inbound', 'onorder', 'poqty', 'upcoming', 'upcomingstock']],
  ['components', ['components', 'componentsskd', 'skd', 'component', 'componentstock', 'skdcount', 'skdqty', 'parts', 'skdcomponents']],
  ['tags', ['tags', 'tag', 'keywords', 'labels', 'label']],
  ['warehouseBreakdown', ['warehousebreakdown', 'breakdown', 'stockbreakdown', 'warehouses', 'warehouse', 'locations', 'location']],
  ['readyStock', ['readystock', 'ready', 'readyqty', 'available', 'availablestock', 'availableqty', 'instock', 'currentstock', 'livestock', 'stock', 'quantity', 'qty', 'balance', 'closingstock']],
];

const STOCK_FIELDS = ['readyStock', 'bhiwandi', 'vasai', 'aquaWh', 'otherStores', 'ecom', 'otherStock', 'warehouseBreakdown'];
const WAREHOUSE_FIELDS = ['bhiwandi', 'vasai', 'aquaWh', 'otherStores', 'ecom'];

export const FIELD_LABELS = {
  sku: 'SKU', name: 'Product Name', brand: 'Brand', category: 'Category', imageUrl: 'Image URL', videoUrl: 'Video URL',
  corporatePrice: 'Corporate Price', bulkPrice: 'Bulk Price', gstRate: 'GST %', moq: 'MOQ', bhiwandi: 'Bhiwandi',
  vasai: 'Vasai', aquaWh: 'Aqua WH', otherStores: 'Other Stores', ecom: 'Ecom', otherStock: 'Other Stock',
  blockedStock: 'Blocked Stock', blocked: 'Blocked', b2bBlock: 'B2B Block', ecomBlock: 'Ecom Block',
  incomingDate: 'Incoming Date', incoming: 'Incoming Stock', components: 'Components / SKD', tags: 'Tags',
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
  const mapped = Object.entries(columns)
    .sort((a, b) => a[1] - b[1])
    .map(([field, i]) => ({ field, label: FIELD_LABELS[field], header: text(headerRow[i]) }));
  const ignored = headerRow.map(text).filter((h, i) => h && !used.has(i));
  return { columns, mapped, ignored };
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

/** "6000@2026-12-28; 4000@2027-01-20" or a plain quantity + separate date column. */
function parseIncoming(qtyCell, dateCell) {
  const s = text(qtyCell);
  if (s.includes('@')) {
    return s
      .split(/[;|\n]/)
      .map((part) => {
        const [qty, date] = part.split('@');
        return { qty: parseStock(qty), date: parseDate(date?.trim()) };
      })
      .filter((b) => b.qty > 0);
  }
  const qty = parseStock(qtyCell);
  return qty > 0 ? [{ qty, date: parseDate(dateCell) }] : [];
}

const SUMMARY_ROW = /^(grand\s*)?totals?:?$|^sub-?\s*totals?/i;

function rowToRaw(row, cols) {
  const has = (f) => cols[f] !== undefined;
  const get = (f) => (has(f) ? row[cols[f]] : undefined);

  const sku = text(get('sku'));
  const name = text(get('name')) || sku;
  if (!name || SUMMARY_ROW.test(name)) return null;

  const fromString = has('warehouseBreakdown') ? parseWarehouseBreakdown(get('warehouseBreakdown')) : {};
  const wh = (f) => (has(f) ? parseStock(get(f)) : (fromString[f] ?? 0));
  const video = text(get('videoUrl'));

  return {
    sku,
    name,
    brand: text(get('brand')) || 'Unbranded',
    category: text(get('category')) || 'Uncategorised',
    imageUrl: toImageUrl(get('imageUrl')),
    videoUrl: isUrl(video) ? video : null,
    hasVideo: isUrl(video) || /^(y|yes|true|1|✓|✔)$/i.test(video),
    bulkPrice: parsePrice(get('bulkPrice')),
    corporatePrice: parsePrice(get('corporatePrice')),
    gstRate: parseGst(get('gstRate')),
    moq: parseStock(get('moq')) || 1,
    warehouses: Object.fromEntries(WAREHOUSE_FIELDS.map((f) => [f, wh(f)])),
    blocks: { blocked: parseStock(get('blocked')), b2b: parseStock(get('b2bBlock')), ecom: parseStock(get('ecomBlock')) },
    // Explicit totals win over warehouse sums when the column exists (even if a cell is blank → 0).
    readyStock: has('readyStock') ? parseStock(get('readyStock')) : undefined,
    otherStock: has('otherStock') ? parseStock(get('otherStock')) : undefined,
    blockedStock: has('blockedStock') ? parseStock(get('blockedStock')) : undefined,
    incoming: parseIncoming(get('incoming'), get('incomingDate')),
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

  const { columns, mapped, ignored } = mapHeaders(rows[headerIndex]);
  const products = [];
  const idCounts = new Map();
  const brandSpelling = new Map(); // "xech" / "XECH" → one brand
  let skippedRows = 0;
  let duplicateSkus = 0;

  rows.slice(headerIndex + 1).forEach((row, i) => {
    if (row.every((c) => text(c) === '')) return;
    const raw = rowToRaw(row, columns);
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
