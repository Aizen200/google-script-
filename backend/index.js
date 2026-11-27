/**
 * Backend for Live Quantity Snapshot: a small JSON API (see api.js).
 * The website itself lives in ../frontend and is hosted separately (Vercel).
 *
 *   npm start        production (Render)
 *   npm run dev      local, restarts when a file changes
 *
 * PORT defaults to 3000. Render sets it automatically.
 */
import { createServer } from 'node:http';

// Load backend/.env (real environment variables win) before api.js reads its settings.
const { loadDotEnv } = await import('./env.js');
loadDotEnv();
const { apiHandler } = await import('./api.js');

const PORT = Number(process.env.PORT) || 3000;

function notApi(req, res) {
  res.statusCode = (req.url || '/').split('?')[0] === '/' ? 200 : 404;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end('Live Quantity Snapshot API is running. Try /api/health. The website is hosted separately.\n');
}

createServer((req, res) => apiHandler(req, res, () => notApi(req, res))).listen(PORT, () => {
  console.log(`API running: http://localhost:${PORT}/api/health`);
  if (!process.env.ADMIN_PASSWORD) console.warn('⚠ ADMIN_PASSWORD is not set. The admin portal will refuse to sign in.');
  if (!process.env.ALLOWED_ORIGINS) console.warn('⚠ ALLOWED_ORIGINS is not set. Any website may call this API.');
});
