/**
 * Reads a Google Sheet tab as rows, using the sheet's CSV export.
 * No Google Cloud project, API key or sign-in is needed. The sheet only has to
 * be shared as "Anyone with the link → Viewer". The sheet link is stored on
 * this server and never sent to visitors' browsers.
 */

export class SheetError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** Accepts a full Sheets URL or a bare ID. Returns { spreadsheetId, gid } or throws. */
export function parseSheetLink(input) {
  const s = String(input ?? '').trim();
  const m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (m && m[1] !== 'e') return { spreadsheetId: m[1], gid: s.match(/[#&?]gid=(\d+)/)?.[1] ?? '0' };
  if (/^[a-zA-Z0-9_-]{25,}$/.test(s)) return { spreadsheetId: s, gid: '0' };
  if (m?.[1] === 'e') {
    throw new SheetError('invalid_input', 'That’s a “Publish to web” link. Use the normal link from the browser’s address bar instead.');
  }
  throw new SheetError('invalid_input', 'Paste the Google Sheet’s link (docs.google.com/spreadsheets/d/…).');
}

/** RFC 4180 CSV → array of rows (handles quotes, escaped quotes and newlines inside cells). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export async function readSheet({ spreadsheetId, gid }) {
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/export?format=csv&gid=${encodeURIComponent(gid)}`;
  let res;
  try {
    res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new SheetError('network', 'Couldn’t reach Google Sheets from the server.');
  }
  const type = res.headers.get('content-type') || '';
  // A private sheet redirects to Google's sign-in page (HTML) instead of returning CSV.
  if (res.status === 401 || res.status === 403 || type.includes('text/html')) {
    throw new SheetError(
      'not_shared',
      'The sheet isn’t shared. In Google Sheets click Share → General access → “Anyone with the link” → Viewer, then try again.',
    );
  }
  if (res.status === 404) throw new SheetError('not_found', 'Spreadsheet not found. Check the link.');
  if (res.status === 400) throw new SheetError('tab_not_found', 'That tab wasn’t found. Open the tab you want and copy the link again.');
  if (!res.ok) throw new SheetError('sheet_error', `Google Sheets returned an error (HTTP ${res.status}).`);
  return { values: parseCsv(await res.text()), readAt: new Date().toISOString() };
}
