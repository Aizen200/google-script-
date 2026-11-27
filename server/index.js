/**
 * Production server. Serves the API, plus both portals when dist/ exists.
 * When the pages are hosted elsewhere (Vercel), deploy without building: it runs API-only.
 *   /          → user portal   (dist/index.html)
 *   /admin     → admin portal  (dist/admin/index.html)
 *   /api/*     → server/api.js
 *
 *   npm run build && npm start      (PORT defaults to 3000)
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

// Load .env (real environment variables win) before the API reads ADMIN_PASSWORD.
const { loadDotEnv } = await import('./env.js');
loadDotEnv();
const { apiHandler } = await import('./api.js');

const DIST = resolve('dist');
const PORT = Number(process.env.PORT) || 3000;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// Without dist/ (e.g. on Render when the pages are hosted on Vercel) this runs as an API-only server.
const HAS_PAGES = existsSync(join(DIST, 'index.html'));

function serveFile(res, file, cache) {
  res.statusCode = 200;
  res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
  res.setHeader('Cache-Control', cache ? 'public, max-age=31536000, immutable' : 'no-cache');
  createReadStream(file).pipe(res);
}

function serveStatic(req, res) {
  if (!HAS_PAGES) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end('Live Quantity Snapshot API is running. The website itself is hosted separately.\n');
  }
  let path;
  try {
    path = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    path = '/';
  }
  if (path === '/admin') {
    res.writeHead(301, { Location: '/admin/' });
    return res.end();
  }
  const file = normalize(join(DIST, path));
  if (!file.startsWith(DIST)) {
    res.statusCode = 400;
    return res.end();
  }
  if (existsSync(file) && statSync(file).isFile()) return serveFile(res, file, path.startsWith('/assets/'));
  // Unknown paths fall back to the matching portal's page.
  return serveFile(res, join(DIST, path.startsWith('/admin/') ? 'admin/index.html' : 'index.html'), false);
}

createServer((req, res) => apiHandler(req, res, () => serveStatic(req, res))).listen(PORT, () => {
  if (HAS_PAGES) {
    console.log(`User portal:  http://localhost:${PORT}/`);
    console.log(`Admin portal: http://localhost:${PORT}/admin`);
  } else {
    console.log(`API only (no dist/ folder): http://localhost:${PORT}/api/health`);
  }
  if (!process.env.ALLOWED_ORIGINS) console.warn('⚠ ALLOWED_ORIGINS is not set. Any website may call this API.');
  if (!process.env.ADMIN_PASSWORD) console.warn('⚠ ADMIN_PASSWORD is not set. The admin portal will refuse to sign in.');
});
