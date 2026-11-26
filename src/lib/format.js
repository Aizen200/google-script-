const inrFmt = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const numFmt = new Intl.NumberFormat('en-IN');
const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export const inr = (v) => (v === null || v === undefined ? '—' : inrFmt.format(v));
export const num = (v) => numFmt.format(v ?? 0);
export const pcs = (v) => `${num(v)} pcs`;

export function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : dateFmt.format(d);
}

export function initials(name, brand) {
  const words = name
    .replace(new RegExp(`^${brand}\\s+`, 'i'), '')
    .replace(/[^A-Za-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !/^\d/.test(w));
  return (words.slice(0, 2).map((w) => w[0]).join('') || brand.slice(0, 2)).toUpperCase();
}

const BRAND_HUES = { XECH: 222, EO: 152, Aquaminder: 195, Timalfi: 28, Rico: 340 };
export function brandHue(brand) {
  if (brand in BRAND_HUES) return BRAND_HUES[brand];
  let h = 0;
  for (const c of brand) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}
