import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { loadDotEnv } from './server/env.js';

// Two portals, built as separate pages, plus the API from server/api.js:
//   /        → user portal  (index.html → src/main.jsx)
//   /admin/  → admin portal (admin/index.html → src/admin/main.jsx)
//   /api/*   → server/api.js (mounted into the dev server, so `npm run dev` is all you need)

const portalServer = () => {
  const mount = async (server) => {
    const { apiHandler } = await import('./server/api.js');
    server.middlewares.use((req, res, next) => {
      if (req.url === '/admin' || req.url?.startsWith('/admin?')) {
        res.statusCode = 301;
        res.setHeader('Location', req.url.replace('/admin', '/admin/'));
        res.end();
        return;
      }
      apiHandler(req, res, next);
    });
  };
  return { name: 'portal-server', configureServer: mount, configurePreviewServer: mount };
};

export default defineConfig(() => {
  // Make ADMIN_PASSWORD etc. from .env visible to the API (Vite only exposes VITE_* to the browser).
  // Re-read on every restart, so editing .env takes effect.
  loadDotEnv();
  return {
    plugins: [react(), portalServer()],
    build: {
      rollupOptions: {
        input: {
          main: resolve(__dirname, 'index.html'),
          admin: resolve(__dirname, 'admin/index.html'),
        },
      },
    },
  };
});
