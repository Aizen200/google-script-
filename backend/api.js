/**
 * /api routes, shared by the production server (server/index.js) and the Vite
 * dev server (vite.config.js), so `npm run dev` works without a second process.
 *
 *   GET  /api/inventory          public: rows of the connected sheet tab
 *   POST /api/admin/login        { password }                → { config }
 *   POST /api/admin/preview      { password, spreadsheet }   → rows, without saving
 *   POST /api/admin/connect      { password, spreadsheet }   → rows + saves it as the live sheet
 *   POST /api/admin/disconnect   { password }
 *
 *   GET  /api/health             public: { ok: true }, for keep-alive pings
 *
 * Settings:
 *   ADMIN_PASSWORD   (required) admin portal password, from the environment / backend/.env
 *   DATA_DIR         (optional) folder for config.json, default backend/data
 *   ALLOWED_ORIGINS  (optional) frontend domains allowed to call the API (CORS), comma-separated
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { timingSafeEqual } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSheetLink, readSheet } from './sheet.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(HERE, process.env.DATA_DIR || 'data'); // relative paths are inside backend/
const CONFIG_FILE = join(DATA_DIR, 'config.json');
const CACHE_MS = 30_000; // visitors poll every minute; this keeps Google reads to ~2 a minute however many visit

// ── Config (which sheet is live) ─────────────────────────────────────

async function loadConfig() {
  try {
    const c = JSON.parse(await readFile(CONFIG_FILE, 'utf8'));
    return c?.spreadsheetId ? c : null;
  } catch {
    return null;
  }
}

async function saveConfig(config) {
  await mkdir(DATA_DIR, { recursive: true });
  const tmp = `${CONFIG_FILE}.tmp`;
  await writeFile(tmp, JSON.stringify(config, null, 2));
  await rename(tmp, CONFIG_FILE); // atomic swap, so a crash never leaves half a file
}

const publicConfig = (c) => (c ? { spreadsheetId: c.spreadsheetId, gid: c.gid, connectedAt: c.connectedAt } : null);

// ── Inventory cache ──────────────────────────────────────────────────

let cache = null; // { key, at, body }
const keyOf = (c) => `${c.spreadsheetId}|${c.gid}`;

async function inventory() {
  const config = await loadConfig();
  if (!config) return { ok: false, code: 'not_connected', message: 'No sheet is connected yet.' };
  if (cache && cache.key === keyOf(config) && Date.now() - cache.at < CACHE_MS) return cache.body;
  const { values, readAt } = await readSheet(config);
  // Visitors get the rows only. The sheet ID stays on the server.
  const body = { ok: true, values, readAt };
  cache = { key: keyOf(config), at: Date.now(), body };
  return body;
}

// ── Admin password, with lockout after repeated wrong attempts ───────

const lockout = { fails: 0, until: 0 };

function checkPassword(password) {
  const expected = process.env.ADMIN_PASSWORD || '';
  if (!expected) return { ok: false, code: 'admin_not_set', message: 'Set ADMIN_PASSWORD in the server’s environment (.env) and restart it.' };
  if (Date.now() < lockout.until) return { ok: false, code: 'locked', message: 'Too many wrong passwords. Try again in 15 minutes.' };
  const a = Buffer.from(String(password ?? ''));
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    lockout.fails += 1;
    if (lockout.fails >= 10) {
      lockout.until = Date.now() + 15 * 60_000;
      lockout.fails = 0;
    }
    return { ok: false, code: 'bad_password', message: 'Wrong admin password.' };
  }
  lockout.fails = 0;
  return null;
}

async function admin(action, body) {
  const denied = checkPassword(body.password);
  if (denied) return denied;

  switch (action) {
    case 'login':
      return { ok: true, config: publicConfig(await loadConfig()) };
    case 'preview': {
      const link = parseSheetLink(body.spreadsheet);
      return { ok: true, ...(await readSheet(link)), spreadsheetId: link.spreadsheetId, gid: link.gid };
    }
    case 'connect': {
      const link = parseSheetLink(body.spreadsheet);
      const data = await readSheet(link); // fails before saving if the sheet can't be read
      const config = { ...link, connectedAt: new Date().toISOString() };
      await saveConfig(config);
      cache = null;
      return { ok: true, ...data, spreadsheetId: link.spreadsheetId, gid: link.gid, config: publicConfig(config) };
    }
    case 'disconnect':
      await saveConfig({});
      cache = null;
      return { ok: true, config: null };
    default:
      return null;
  }
}

// ── HTTP glue ────────────────────────────────────────────────────────

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 100_000) throw Object.assign(new Error('Request too large.'), { code: 'bad_request' });
  }
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw Object.assign(new Error('Request body is not valid JSON.'), { code: 'bad_request' });
  }
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/**
 * CORS, so a frontend on another domain (e.g. Vercel) can call this API.
 * ALLOWED_ORIGINS: comma-separated list such as
 *   https://your-site.vercel.app,https://catalogue.example.com
 * Unset = any origin (fine for local use; set it in production).
 * No cookies are used (the admin password travels in the request body),
 * so credentials are never allowed.
 */
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

function applyCors(req, res) {
  const origin = req.headers.origin;
  if (!origin) return;
  if (!ALLOWED_ORIGINS.length) res.setHeader('Access-Control-Allow-Origin', '*');
  else if (ALLOWED_ORIGINS.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  else return;
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
}

/** Connect-style middleware: handles /api/*, passes everything else to next(). */
export async function apiHandler(req, res, next) {
  const path = (req.url || '').split('?')[0];
  if (!path.startsWith('/api/')) return next?.();
  applyCors(req, res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  try {
    // Cheap "are you awake?" check for uptime pings. Never reads the sheet.
    if (req.method === 'GET' && path === '/api/health') return send(res, 200, { ok: true });
    if (req.method === 'GET' && path === '/api/inventory') {
      const body = await inventory();
      return send(res, body.ok || body.code === 'not_connected' ? 200 : 500, body);
    }
    const m = path.match(/^\/api\/admin\/([a-z]+)$/);
    if (req.method === 'POST' && m) {
      const body = await admin(m[1], await readJson(req));
      if (body) return send(res, body.ok ? 200 : body.code === 'bad_password' || body.code === 'locked' ? 401 : 400, body);
    }
    return send(res, 404, { ok: false, code: 'not_found', message: 'Unknown API route.' });
  } catch (err) {
    const status = err.code === 'bad_request' || err.code === 'invalid_input' ? 400 : 502;
    return send(res, status, { ok: false, code: err.code || 'server_error', message: err.message || 'Server error.' });
  }
}
