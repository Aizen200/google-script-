/**
 * Builds a product catalogue PowerPoint (.pptx) in the browser.
 *
 * Slide 1  : cover (title, source, date, product count)
 * Slide 2+ : one product per slide: photo, brand, name, category/SKU,
 *            bulk + corporate price, ready / other stock, MOQ, description,
 *            specifications, tags.
 *
 * pptxgenjs (~400 KB) is loaded only when someone actually downloads.
 */
import { inr, num } from './format.js';

const W = 13.333; // LAYOUT_WIDE, inches
const H = 7.5;
const INK = '0F172A';
const MUTED = '475569';
const LINE = 'E2E8F0';
const GREEN_BG = 'E3F6EC';
const GREEN = '166534';
const FONT = 'Calibri';

// ── Images ────────────────────────────────────────────────────────────

/** Drive thumbnail links → direct googleusercontent URL (CORS-friendly). */
function fetchableUrl(src) {
  const id = src.match(/drive\.google\.com\/thumbnail\?id=([a-zA-Z0-9_-]+)/)?.[1];
  return id ? `https://lh3.googleusercontent.com/d/${id}=w1600` : src;
}

/**
 * Downloads an image and re-encodes it as JPEG (PowerPoint can't read WebP/SVG
 * reliably, and this keeps the file small). Returns null if the host blocks it.
 */
async function loadImage(src, maxPx = 1400) {
  for (const url of [...new Set([fetchableUrl(src), src])]) {
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) continue;
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob);
      const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bitmap, 0, 0, w, h);
      bitmap.close?.();
      return { data: canvas.toDataURL('image/jpeg', 0.85), w, h };
    } catch {
      /* CORS / network / decode error → try next URL */
    }
  }
  return null;
}

/** Runs async jobs with limited parallelism, reporting progress. */
async function mapLimit(items, limit, fn, onEach) {
  const out = new Array(items.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
      onEach?.(++done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

const clip = (s, max) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const initialsOf = (p) =>
  (p.name.replace(new RegExp(`^${p.brand}\\s+`, 'i'), '').match(/\b[A-Za-z]/g) ?? ['?']).slice(0, 2).join('').toUpperCase();

// ── Slides ────────────────────────────────────────────────────────────

function addCover(pptx, { title, subtitle, count, date }) {
  const s = pptx.addSlide();
  s.background = { color: '0B1220' };
  s.addText('B2B PRODUCT CATALOGUE', { x: 0.8, y: 1.6, w: 11, h: 0.4, fontFace: FONT, fontSize: 14, bold: true, color: '93C5FD', charSpacing: 4 });
  s.addText(title, { x: 0.8, y: 2.1, w: 11.5, h: 1.3, fontFace: FONT, fontSize: 48, bold: true, color: 'FFFFFF' });
  s.addText(subtitle, { x: 0.8, y: 3.4, w: 11.5, h: 0.6, fontFace: FONT, fontSize: 20, color: 'CBD5E1' });
  s.addText(`${num(count)} products  ·  ${date}`, { x: 0.8, y: 5.9, w: 11.5, h: 0.5, fontFace: FONT, fontSize: 16, color: '94A3B8' });
}

function addProductSlide(pptx, p, img, footer) {
  const s = pptx.addSlide();
  s.background = { color: 'FFFFFF' };

  // Left: photo panel
  const box = { x: 0.45, y: 0.45, w: 6.1, h: 6.6 };
  s.addShape(pptx.ShapeType.roundRect, { ...box, fill: { color: 'F1F3F7' }, line: { color: 'F1F3F7' }, rectRadius: 0.15 });
  if (img) {
    const pad = 0.2;
    const maxW = box.w - pad * 2;
    const maxH = box.h - pad * 2;
    const ratio = Math.min(maxW / img.w, maxH / img.h);
    const w = img.w * ratio;
    const h = img.h * ratio;
    s.addImage({ data: img.data, x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h });
  } else {
    s.addText(initialsOf(p), { ...box, align: 'center', valign: 'middle', fontFace: FONT, fontSize: 96, bold: true, color: '94A3B8' });
    if (p.images.length) {
      s.addText('Photo not embeddable — open link', {
        x: box.x, y: box.y + box.h - 0.6, w: box.w, h: 0.4, align: 'center', fontFace: FONT, fontSize: 11, color: '2547D0',
        hyperlink: { url: p.images[0] },
      });
    }
  }

  // Right: details
  const x = 6.95;
  const w = W - x - 0.5;
  const bottom = H - 0.55; // keep clear of the footer line
  let y = 0.5;

  s.addText(p.brand, {
    x, y, w: Math.min(3.5, 0.35 + p.brand.length * 0.17), h: 0.42, fontFace: FONT, fontSize: 14, bold: true, color: 'FFFFFF',
    fill: { color: INK }, align: 'center', valign: 'middle', rectRadius: 0.08, shape: pptx.ShapeType.roundRect,
  });
  y += 0.52;
  s.addText(clip(p.name, 80), { x, y, w, h: 0.8, fontFace: FONT, fontSize: 24, bold: true, color: INK, valign: 'top', fit: 'shrink' });
  y += 0.8;
  s.addText(`${p.category}  ·  ${p.sku}`, { x, y, w, h: 0.3, fontFace: FONT, fontSize: 12, color: MUTED });
  y += 0.42;

  // Price + stock tiles (2 × 2)
  const tileW = (w - 0.2) / 2;
  const tileH = 0.82;
  const tile = (tx, ty, label, value, sub, tone) => {
    s.addShape(pptx.ShapeType.roundRect, {
      x: tx, y: ty, w: tileW, h: tileH, rectRadius: 0.1,
      fill: { color: tone === 'price' ? GREEN_BG : 'FFFFFF' }, line: { color: tone === 'price' ? 'B7E4CB' : LINE, width: 1 },
    });
    s.addText(label.toUpperCase(), { x: tx + 0.15, y: ty + 0.06, w: tileW - 0.3, h: 0.22, fontFace: FONT, fontSize: 9, bold: true, color: MUTED, charSpacing: 1 });
    s.addText(value, { x: tx + 0.15, y: ty + 0.26, w: tileW - 0.3, h: 0.36, fontFace: FONT, fontSize: 18, bold: true, color: tone ? GREEN : INK });
    if (sub) s.addText(sub, { x: tx + 0.15, y: ty + 0.58, w: tileW - 0.3, h: 0.2, fontFace: FONT, fontSize: 9, color: MUTED });
  };
  tile(x, y, 'Bulk Price / pc', p.bulkPrice !== null ? inr(p.bulkPrice) : 'On request', p.bulkPrice !== null ? `per piece + ${p.gstRate}% GST` : null, 'price');
  tile(x + tileW + 0.2, y, 'Corporate Price / pc', p.corporatePrice !== null ? inr(p.corporatePrice) : 'Not available', p.corporatePrice !== null ? 'per piece' : null);
  y += tileH + 0.14;
  tile(x, y, 'Ready Stock', `${num(p.readyStock)} pcs`, null, 'ready');
  tile(x + tileW + 0.2, y, 'Other Stock', `${num(p.otherStock)} pcs`, `MOQ ${num(p.moq)} pcs`);
  y += tileH + 0.18;

  // Tags
  if (p.tags.length) {
    s.addText(p.tags.slice(0, 6).join('   •   '), { x, y, w, h: 0.3, fontFace: FONT, fontSize: 11, bold: true, color: GREEN, fit: 'shrink' });
    y += 0.38;
  }

  // Description: leave room for up to 4 spec rows when specs exist
  const specRows = Math.min(p.specs.length, 6);
  if (p.description) {
    const room = bottom - y - (specRows ? Math.min(specRows, 4) * 0.28 + 0.12 : 0);
    const descH = Math.max(0.5, Math.min(room, specRows ? 1.0 : 2.2));
    s.addText(clip(p.description.replace(/\s*\n+\s*/g, ' '), specRows ? 300 : 600), {
      x, y, w, h: descH, fontFace: FONT, fontSize: 11, color: MUTED, valign: 'top', fit: 'shrink',
    });
    y += descH + 0.1;
  }

  // Specifications: as many rows as fit
  if (specRows && y < bottom - 0.28) {
    const maxRows = Math.max(1, Math.min(specRows, Math.floor((bottom - y) / 0.28)));
    const rows = p.specs.slice(0, maxRows).map((sp) => [
      { text: sp.label || '—', options: { color: MUTED } },
      { text: clip(sp.value, 70), options: { bold: true, color: INK } },
    ]);
    s.addTable(rows, {
      x, y, w, colW: [w * 0.38, w * 0.62], fontFace: FONT, fontSize: 10, rowH: 0.28,
      border: { type: 'solid', pt: 0.5, color: LINE }, margin: [0.02, 0.08, 0.02, 0.08], valign: 'middle',
    });
  }

  // Footer
  s.addShape(pptx.ShapeType.line, { x: 0.45, y: H - 0.38, w: W - 0.9, h: 0, line: { color: LINE, width: 0.75 } });
  s.addText(footer, { x: 0.45, y: H - 0.35, w: W - 0.9, h: 0.28, fontFace: FONT, fontSize: 9, color: '94A3B8' });
}

/**
 * @param {object[]} products  normalized products, in the order to print
 * @param {{ fileName: string, sourceLabel: string, onProgress?: (done: number, total: number) => void }} opts
 */
export async function downloadCataloguePpt(products, { fileName, sourceLabel, onProgress }) {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = 'Product Catalogue';
  pptx.company = 'Live Quantity Snapshot';

  const date = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  addCover(pptx, { title: 'Product Catalogue', subtitle: sourceLabel, count: products.length, date });

  const total = products.length;
  onProgress?.(0, total);
  const images = await mapLimit(products, 6, (p) => (p.images[0] ? loadImage(p.images[0]) : null), (done) => onProgress?.(done, total));

  products.forEach((p, i) => addProductSlide(pptx, p, images[i], `${sourceLabel}  ·  ${date}  ·  ${i + 1} / ${total}`));

  await pptx.writeFile({ fileName });
  return { slides: total + 1, missingPhotos: products.filter((p, i) => p.images[0] && !images[i]).length };
}
