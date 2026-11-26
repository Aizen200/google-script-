import { WAREHOUSE_LABELS } from '../data/normalize.js';

const escape = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const CATALOGUE_COLUMNS = [
  ['SKU', (p) => p.sku],
  ['Brand', (p) => p.brand],
  ['Product Name', (p) => p.name],
  ['Category', (p) => p.category],
  ['Status', (p) => p.status.label],
  ['Bulk Price (INR)', (p) => p.bulkPrice ?? ''],
  ['Corporate Price (INR)', (p) => p.corporatePrice ?? ''],
  ['GST %', (p) => p.gstRate],
  ['MOQ', (p) => p.moq],
  ['Ready Stock', (p) => p.readyStock],
  ['Other Stock', (p) => p.otherStock],
  ['Blocked Stock', (p) => p.blockedStock],
  ['Total Stock', (p) => p.totalStock],
  ['Incoming Stock', (p) => p.incomingStock],
  ['Next Incoming Date', (p) => p.nextIncomingDate ?? ''],
  ['Components / SKD', (p) => p.components],
  ...Object.entries(WAREHOUSE_LABELS).map(([k, label]) => [label, (p) => p.warehouses[k]]),
  ['Tags', (p) => p.tags.join(', ')],
];

export function productsToCSV(products) {
  const header = CATALOGUE_COLUMNS.map(([h]) => escape(h)).join(',');
  const rows = products.map((p) => CATALOGUE_COLUMNS.map(([, get]) => escape(get(p))).join(','));
  return [header, ...rows].join('\r\n');
}

export function downloadCSV(filename, csv) {
  // BOM so Excel opens UTF-8 (₹ etc.) correctly.
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
