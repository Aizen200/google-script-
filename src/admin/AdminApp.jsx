import { useCallback, useEffect, useState } from 'react';
import { adminConnect, adminDisconnect, adminLogin, adminPreview } from './adminApi.js';
import { describeError } from '../services/errors.js';
import { spreadsheetUrl } from '../services/googleSheets.js';
import { useInventory } from '../hooks/useInventory.js';
import { num } from '../lib/format.js';

/**
 * Admin portal (/admin/). A separate page from the user portal: the owner
 * signs in with ADMIN_PASSWORD (set on the server) and chooses which Google
 * Sheet the user portal shows. The password is kept for this browser tab only
 * and the server checks it on every action.
 */

const SESSION_KEY = 'lqs-admin-session';
const USER_PORTAL = import.meta.env.BASE_URL || '/';

const session = {
  get: () => {
    try {
      return sessionStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  },
  set: (pw) => {
    try {
      sessionStorage.setItem(SESSION_KEY, pw);
    } catch {
      /* storage unavailable: session lasts until reload */
    }
  },
  clear: () => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  },
};

function ErrorBox({ error }) {
  if (!error) return null;
  const d = describeError(error);
  return (
    <div className="alert alert--error" role="alert">
      <strong>{d.title}</strong>
      {d.message && <p>{d.message}</p>}
    </div>
  );
}

function MappingReport({ meta }) {
  if (!meta?.mapped) return null;
  return (
    <div className="mapping">
      <p className="mapping__head">
        Header row {meta.headerRow} · {meta.mapped.length} column{meta.mapped.length === 1 ? '' : 's'} recognised
        {meta.skippedRows ? ` · ${meta.skippedRows} row${meta.skippedRows === 1 ? '' : 's'} skipped (no name/SKU or totals)` : ''}
      </p>
      <ul className="mapping__chips">
        {meta.mapped.map((m) => (
          <li key={m.field} title={`Sheet column “${m.header}”`}>
            {m.header}
            {m.header.toLowerCase() !== m.label.toLowerCase() && <span> → {m.label}</span>}
          </li>
        ))}
      </ul>
      {meta.ignored.length > 0 && <p className="muted small">Ignored: {meta.ignored.join(', ')}</p>}
      {meta.warnings.map((w) => (
        <p key={w} className="note small">⚠ {w}</p>
      ))}
    </div>
  );
}

function Stats({ products }) {
  const brands = new Set(products.map((p) => p.brand)).size;
  const ready = products.reduce((s, p) => s + p.readyStock, 0);
  return (
    <div className="stat-row">
      <div><strong>{num(products.length)}</strong><span>products</span></div>
      <div><strong>{num(brands)}</strong><span>brands</span></div>
      <div><strong>{num(ready)}</strong><span>ready pcs</span></div>
    </div>
  );
}

// ── Login screen ─────────────────────────────────────────────────────

function LoginScreen({ onSignedIn }) {
  const [pw, setPw] = useState('');
  const [state, setState] = useState({ busy: false, error: null });

  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, error: null });
    try {
      const res = await adminLogin(pw);
      onSignedIn(pw, res.config);
    } catch (err) {
      setState({ busy: false, error: err });
    }
  };

  return (
    <div className="admin-login">
      <form className="admin-login__card" onSubmit={submit}>
        <span className="brandbar__logo" aria-hidden>▦</span>
        <h1>Admin Portal</h1>
        <p className="muted">Live Quantity Snapshot</p>

        <label className="field">
          <span>Admin password</span>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" autoFocus />
        </label>
        <ErrorBox error={state.error} />
        <button type="submit" className="btn btn--primary btn--block" disabled={!pw || state.busy}>
          {state.busy ? 'Checking…' : 'Sign in'}
        </button>
        <a className="link-btn admin-login__back" href={USER_PORTAL}>
          ← Back to the catalogue
        </a>
      </form>
    </div>
  );
}

// ── Signed-in console ────────────────────────────────────────────────

function Console({ password, initialConfig, onSignOut }) {
  const inventory = useInventory({ refreshMs: 0 });
  const [config, setConfig] = useState(initialConfig);
  const [link, setLink] = useState('');
  const [preview, setPreview] = useState({ busy: false, result: null, error: null });
  const [publish, setPublish] = useState({ busy: false, done: false, error: null });

  const resetPreview = () => setPreview({ busy: false, result: null, error: null });

  const runPreview = async () => {
    if (!link.trim()) return;
    setPublish({ busy: false, done: false, error: null });
    setPreview({ busy: true, result: null, error: null });
    try {
      setPreview({ busy: false, result: await adminPreview(password, link), error: null });
    } catch (err) {
      if (err.code === 'bad_password') return onSignOut();
      setPreview({ busy: false, result: null, error: err });
    }
  };

  const onPublish = async () => {
    setPublish({ busy: true, done: false, error: null });
    try {
      const res = await adminConnect(password, link);
      setConfig(res.config);
      setPublish({ busy: false, done: true, error: null });
      resetPreview();
      setLink('');
      inventory.refresh();
    } catch (err) {
      if (err.code === 'bad_password') return onSignOut();
      setPublish({ busy: false, done: false, error: err });
    }
  };

  const onDisconnect = async () => {
    if (!window.confirm('Disconnect the sheet? The user portal will show an empty catalogue until you connect another one.')) return;
    try {
      const res = await adminDisconnect(password);
      setConfig(res.config);
      setPublish({ busy: false, done: false, error: null });
      inventory.refresh();
    } catch (err) {
      setPublish({ busy: false, done: false, error: err });
    }
  };

  const liveProducts = inventory.source === 'sheet' ? inventory.products : [];
  const liveError = inventory.error && inventory.error.code !== 'not_connected' ? inventory.error : null;

  return (
    <div className="admin">
      <header className="admin__bar">
        <div className="brandbar__title">
          <span className="brandbar__logo" aria-hidden>▦</span>
          <div>
            <h1>ADMIN PORTAL</h1>
            <p>Live Quantity Snapshot · manage the catalogue sheet</p>
          </div>
        </div>
        <div className="admin__bar-actions">
          <a className="btn btn--sm" href={USER_PORTAL} target="_blank" rel="noreferrer">
            View user portal ↗
          </a>
          <button type="button" className="btn btn--sm" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </header>

      <main className="admin__grid">
        {/* ── What users see now ─────────────────────────── */}
        <section className="admin__card">
          <h2>Live on the user portal</h2>
          {config ? (
            <>
              <p>
                <strong>📄 Google Sheet</strong>
                <span className="muted"> · tab #{config.gid ?? '0'}</span>
              </p>
              {config.connectedAt && (
                <p className="muted small">Connected {new Date(config.connectedAt).toLocaleString('en-IN')}</p>
              )}
              {inventory.status === 'loading' ? (
                <p className="muted small">Reading sheet…</p>
              ) : (
                liveProducts.length > 0 && <Stats products={liveProducts} />
              )}
              <ErrorBox error={liveError} />
              <MappingReport meta={inventory.meta} />
              <div className="btn-row">
                <a className="btn btn--sm" href={spreadsheetUrl(config.spreadsheetId)} target="_blank" rel="noreferrer">
                  Open in Google Sheets ↗
                </a>
                <button type="button" className="btn btn--sm" onClick={inventory.refresh} disabled={inventory.status === 'refreshing'}>
                  {inventory.status === 'refreshing' ? 'Refreshing…' : '↻ Re-read sheet'}
                </button>
                <button type="button" className="link-btn link-btn--danger" onClick={onDisconnect}>
                  Disconnect
                </button>
              </div>
              <p className="muted small">Users see sheet edits within about a minute.</p>
            </>
          ) : (
            <p className="muted">No sheet connected. The user portal shows “The catalogue is being set up” until you connect one.</p>
          )}
          {publish.done && <p className="ok small">✓ Published. The user portal now shows this sheet.</p>}
        </section>

        {/* ── Connect / change ───────────────────────────── */}
        <section className="admin__card">
          <h2>{config ? 'Change sheet' : 'Connect a sheet'}</h2>
          <label className="field">
            <span>Google Sheet link</span>
            <input
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                resetPreview();
              }}
              placeholder="https://docs.google.com/spreadsheets/d/…/edit#gid=0"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <ol className="admin__steps muted small">
            <li>
              In Google Sheets, click <b>Share</b>, set <b>General access</b> to <b>Anyone with the link</b>, role <b>Viewer</b>.
            </li>
            <li>
              Open the <b>tab</b> with the products and copy the link from the browser’s address bar. It includes that tab.
            </li>
          </ol>

          <ErrorBox error={preview.error} />

          {preview.result && (
            <div className="admin__preview">
              <p>
                <strong>Preview</strong>
              </p>
              <Stats products={preview.result.products} />
              <MappingReport meta={preview.result.meta} />
            </div>
          )}

          <ErrorBox error={publish.error} />

          {preview.result ? (
            <button type="button" className="btn btn--primary btn--block" onClick={onPublish} disabled={publish.busy}>
              {publish.busy ? 'Publishing…' : 'Publish to user portal'}
            </button>
          ) : (
            <button type="button" className="btn btn--primary btn--block" onClick={runPreview} disabled={!link.trim() || preview.busy}>
              {preview.busy ? 'Reading sheet…' : 'Check sheet'}
            </button>
          )}

          <details className="help">
            <summary>Which columns does the dashboard read?</summary>
            <p>
              Only <b>Product Name</b> (or <b>SKU</b>) is required. Recognised headers include SKU, Product Name, Brand, Category,
              Image URL, Video URL, Bulk Price, Corporate Price, GST % (defaults to 18), MOQ, Ready Stock or warehouse columns
              (Bhiwandi, Vasai, Aqua WH), Other Stores, Ecom, Incoming Stock, Incoming Date and Tags.
            </p>
          </details>
        </section>
      </main>
    </div>
  );
}

// ── Root ─────────────────────────────────────────────────────────────

export default function AdminApp() {
  // { status: 'checking' | 'signed-out' | 'signed-in', password, config }
  const [auth, setAuth] = useState(() => ({ status: session.get() ? 'checking' : 'signed-out', password: session.get(), config: null }));

  // Re-validate a saved session (e.g. after a page reload).
  useEffect(() => {
    if (auth.status !== 'checking') return;
    adminLogin(auth.password)
      .then((res) => setAuth({ status: 'signed-in', password: auth.password, config: res.config }))
      .catch(() => {
        session.clear();
        setAuth({ status: 'signed-out', password: null, config: null });
      });
  }, [auth.status, auth.password]);

  const onSignedIn = useCallback((pw, config) => {
    session.set(pw);
    setAuth({ status: 'signed-in', password: pw, config });
  }, []);

  const onSignOut = useCallback(() => {
    session.clear();
    setAuth({ status: 'signed-out', password: null, config: null });
  }, []);

  if (auth.status === 'checking') return <div className="admin-login"><p className="muted">Checking session…</p></div>;
  if (auth.status === 'signed-out') return <LoginScreen onSignedIn={onSignedIn} />;
  return <Console password={auth.password} initialConfig={auth.config} onSignOut={onSignOut} />;
}
