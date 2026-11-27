/**
 * Loads backend/.env into process.env (ADMIN_PASSWORD, ALLOWED_ORIGINS, PORT, DATA_DIR).
 * Real environment variables (set by the host, e.g. Render) always win.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DEFAULT_FILE = fileURLToPath(new URL('.env', import.meta.url));

export function loadDotEnv(file = DEFAULT_FILE) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
