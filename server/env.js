/**
 * Loads .env into process.env for the server (ADMIN_PASSWORD, PORT, DATA_DIR).
 * Real environment variables (set by the host) always win. Values that came
 * from .env are re-applied on every call, so editing .env and restarting the
 * dev server picks up the change even inside the same Node process.
 */
import { existsSync, readFileSync } from 'node:fs';

const fromHost = (globalThis.__lqsHostEnvKeys ??= new Set(Object.keys(process.env)));

export function loadDotEnv(file = '.env') {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !fromHost.has(m[1])) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
