import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Two portals, built as separate pages:
//   /        → user portal  (index.html → src/main.jsx)
//   /admin/  → admin portal (admin/index.html → src/admin/main.jsx)
//
// The API lives in ../backend. In development, /api/* is forwarded to it
// (run the backend on port 3000, or set BACKEND_URL). In production the
// pages call VITE_API_URL directly (see src/services/dataEndpoint.js).

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000';

const adminSlash = () => {
  // Block body on purpose: a function returned from configureServer is treated as a post-hook by Vite.
  const redirect = (server) => {
    server.middlewares.use((req, res, next) => {
      if (req.url === '/admin' || req.url?.startsWith('/admin?')) {
        res.statusCode = 301;
        res.setHeader('Location', req.url.replace('/admin', '/admin/'));
        return res.end();
      }
      next();
    });
  };
  return { name: 'admin-trailing-slash', configureServer: redirect, configurePreviewServer: redirect };
};

export default defineConfig({
  plugins: [react(), adminSlash()],
  server: { proxy: { '/api': BACKEND_URL } },
  preview: { proxy: { '/api': BACKEND_URL } },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        admin: resolve(__dirname, 'admin/index.html'),
      },
    },
  },
});
