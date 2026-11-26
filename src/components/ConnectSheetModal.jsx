import { useEffect, useRef, useState } from 'react';
import {
  fetchSpreadsheetMeta,
  loadSheetInventory,
  parseSpreadsheetInput,
  quoteSheetName,
  spreadsheetUrl,
} from '../services/googleSheets.js';
import { describeError, GoogleServiceError } from '../services/errors.js';
import { num } from '../lib/format.js';

const timeOf = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

function ErrorBox({ error, onAction, actionLabels = {} }) {
  if (!error) return null;
  const d = describeError(error);
  const label = actionLabels[d.action];
  return (
    <div className="alert alert--error" role="alert">
      <strong>{d.title}</strong>
      <p>{d.message}</p>
      {label && (
        <button type="button" className="btn btn--sm" onClick={() => onAction(d.action)}>
          {label}
        </button>
      )}
    </div>
  );
}

function MappingReport({ meta }) {
  if (!meta) return null;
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

export default function ConnectSheetModal({ open, onClose, auth, connection, onSave, onDisconnect, inventory }) {
  const [input, setInput] = useState('');
  const [tab, setTab] = useState('auto');
  const [customRange, setCustomRange] = useState('');
  const [sheetMeta, setSheetMeta] = useState({ status: 'idle', data: null, error: null });
  const [connect, setConnect] = useState({ status: 'idle', result: null, error: null });
  const panel = useRef(null);

  const parsed = parseSpreadsheetInput(input);
  const inputInvalid = input.trim() !== '' && !parsed;

  // Prefill from the saved connection whenever the modal opens.
  useEffect(() => {
    if (!open) return;
    setInput(connection ? spreadsheetUrl(connection.spreadsheetId, connection.gid) : '');
    const r = connection?.range ?? '';
    setCustomRange(r && !/^'.*'$/.test(r) ? r : '');
    setTab('auto');
    setConnect({ status: 'idle', result: null, error: null });
    auth.clearError();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Esc to close + focus.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  // Look up the spreadsheet title + tabs as soon as a valid ID is pasted.
  const spreadsheetId = parsed?.spreadsheetId;
  const gid = parsed?.gid;
  const { accessToken, expire } = auth;
  useEffect(() => {
    if (!open || !spreadsheetId || !accessToken) {
      setSheetMeta({ status: 'idle', data: null, error: null });
      return undefined;
    }
    const c = new AbortController();
    setSheetMeta((s) => ({ ...s, status: 'loading', error: null }));
    const t = setTimeout(async () => {
      try {
        const data = await fetchSpreadsheetMeta({ spreadsheetId, accessToken, signal: c.signal });
        setSheetMeta({ status: 'ready', data, error: null });
        const savedTab = connection?.spreadsheetId === spreadsheetId && connection.range?.match(/^'(.*)'$/)?.[1];
        const pick = savedTab
          ? data.tabs.find((x) => x.title === savedTab.replace(/''/g, "'"))
          : gid && data.tabs.find((x) => x.gid === gid);
        setTab(pick ? pick.gid : 'auto');
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (err.code === 'unauthorized') expire();
        setSheetMeta({ status: 'error', data: null, error: err });
      }
    }, 350);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [open, spreadsheetId, gid, accessToken, expire]); // eslint-disable-line react-hooks/exhaustive-deps

  const tabs = sheetMeta.data?.tabs ?? [];
  const selectedTab = tabs.find((t) => t.gid === tab);
  const autoTab = (gid && tabs.find((t) => t.gid === gid)) || tabs.find((t) => !t.hidden);

  const onConnect = async (e) => {
    e.preventDefault();
    if (!parsed) {
      setConnect({ status: 'error', result: null, error: new GoogleServiceError('invalid_input', 'Paste a Google Sheets URL or spreadsheet ID.') });
      return;
    }
    const range = customRange.trim() || (selectedTab ? quoteSheetName(selectedTab.title) : '');
    const useGid = !range ? parsed.gid : null;
    setConnect({ status: 'loading', result: null, error: null });
    try {
      const result = await loadSheetInventory({ spreadsheetId: parsed.spreadsheetId, range, gid: useGid, accessToken });
      onSave({
        spreadsheetId: parsed.spreadsheetId,
        range,
        gid: useGid,
        title: result.meta.spreadsheetTitle,
        tabTitle: result.meta.tabTitle,
      });
      setConnect({ status: 'done', result, error: null });
    } catch (err) {
      if (err.code === 'unauthorized') expire();
      setConnect({ status: 'error', result: null, error: err });
    }
  };

  const onErrorAction = (action) => {
    if (action === 'connect' || action === 'reconnect') auth.connect();
    else if (action === 'switch_account') auth.connect({ selectAccount: true });
    else if (action === 'retry') inventory.refresh();
    else if (action === 'change_sheet') document.getElementById('sheet-input')?.focus();
  };
  const errorActions = {
    connect: 'Try again',
    reconnect: 'Reconnect Google',
    switch_account: 'Switch Google account',
    change_sheet: 'Edit sheet details',
  };

  const result = connect.result;
  const brandsIn = (products) => new Set(products.map((p) => p.brand)).size;
  const readyIn = (products) => products.reduce((s, p) => s + p.readyStock, 0);
  const showCurrent = connection && inventory.source === 'sheet' && connect.status !== 'done';

  return (
    <div className={`modal${open ? ' is-open' : ''}`} aria-hidden={!open}>
      <div className="modal__scrim" onClick={onClose} />
      <div className="modal__panel" role="dialog" aria-modal="true" aria-labelledby="connect-title" tabIndex={-1} ref={panel}>
        <header className="modal__head">
          <div>
            <h2 id="connect-title">Connect Google Sheet</h2>
            <p className="muted small">Load your own products, stock and prices — read-only.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="modal__body">
          {/* ── Step 1: Google account ───────────────────────────── */}
          <section className="step">
            <h3><span className="step__n">1</span> Google account</h3>
            {!auth.configured ? (
              <div className="alert alert--warn">
                <strong>Google sign-in isn’t configured</strong>
                <p>
                  Add <code>VITE_GOOGLE_CLIENT_ID</code> to <code>.env</code> (see README) and restart <code>npm run dev</code>.
                  The demo dataset keeps working meanwhile.
                </p>
              </div>
            ) : auth.gisStatus === 'failed' ? (
              <ErrorBox error={auth.error} />
            ) : auth.isSignedIn ? (
              <div className="account">
                <span className="account__ok">✓ Google connected</span>
                <span className="muted small">Access valid until {timeOf(auth.token.expiresAt)}</span>
                <span className="account__actions">
                  <button type="button" className="link-btn" onClick={() => auth.connect({ selectAccount: true })} disabled={auth.busy}>
                    Switch account
                  </button>
                  <button type="button" className="link-btn link-btn--danger" onClick={auth.signOut}>
                    Sign out
                  </button>
                </span>
              </div>
            ) : (
              <div className="account">
                <button type="button" className="btn btn--google" onClick={() => auth.connect()} disabled={!auth.ready || auth.busy}>
                  <span className="g-logo" aria-hidden>G</span>
                  {auth.busy ? 'Waiting for Google…' : !auth.ready ? 'Loading Google…' : auth.expired ? 'Reconnect Google' : 'Sign in with Google'}
                </button>
                <span className="muted small">
                  {auth.expired ? 'Your session expired — sign in again to continue.' : 'Grants read-only access to your Google Sheets.'}
                </span>
              </div>
            )}
            {auth.isSignedIn || auth.gisStatus === 'failed' ? null : (
              <ErrorBox error={auth.error} onAction={onErrorAction} actionLabels={{ connect: 'Try again' }} />
            )}
          </section>

          {/* ── Step 2: Spreadsheet ──────────────────────────────── */}
          <form className={`step${auth.isSignedIn ? '' : ' is-disabled'}`} onSubmit={onConnect}>
            <h3><span className="step__n">2</span> Spreadsheet</h3>
            <label className="field">
              <span>Google Sheets URL or spreadsheet ID</span>
              <input
                id="sheet-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/…"
                disabled={!auth.isSignedIn}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={inputInvalid}
              />
              {inputInvalid && (
                <span className="warn small">
                  Not a Sheets link. “Publish to web” links (…/d/e/…) won’t work — use the normal edit URL.
                </span>
              )}
              {sheetMeta.status === 'loading' && <span className="muted small">Looking up spreadsheet…</span>}
              {sheetMeta.status === 'ready' && (
                <span className="ok small">📄 {sheetMeta.data.title} · {tabs.length} tab{tabs.length === 1 ? '' : 's'}</span>
              )}
            </label>
            {sheetMeta.status === 'error' && (
              <ErrorBox error={sheetMeta.error} onAction={onErrorAction} actionLabels={errorActions} />
            )}

            <div className="field-row">
              <label className="field">
                <span>Sheet tab</span>
                <select value={tab} onChange={(e) => setTab(e.target.value)} disabled={!tabs.length || !!customRange.trim()}>
                  <option value="auto">Auto{autoTab ? ` — ${autoTab.title}` : ' — first tab'}</option>
                  {tabs.map((t) => (
                    <option key={t.gid} value={t.gid}>
                      {t.title}
                      {t.hidden ? ' (hidden)' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Range (optional)</span>
                <input
                  value={customRange}
                  onChange={(e) => setCustomRange(e.target.value)}
                  placeholder="e.g. Inventory!A:Z"
                  disabled={!auth.isSignedIn}
                  spellCheck={false}
                />
              </label>
            </div>
            <p className="muted small">
              The header row is detected automatically (within the first 10 rows). A custom range overrides the tab.
            </p>

            <ErrorBox error={connect.error} onAction={onErrorAction} actionLabels={errorActions} />

            <button type="submit" className="btn btn--primary btn--block" disabled={!auth.isSignedIn || !parsed || connect.status === 'loading'}>
              {connect.status === 'loading' ? 'Reading sheet…' : connection ? 'Load this sheet' : 'Connect sheet'}
            </button>
          </form>

          {/* ── Result of a fresh connect ────────────────────────── */}
          {connect.status === 'done' && result && (
            <section className="step step--success">
              <h3>✓ Connected to “{result.meta.spreadsheetTitle}”</h3>
              <div className="stat-row">
                <div><strong>{num(result.products.length)}</strong><span>products</span></div>
                <div><strong>{num(brandsIn(result.products))}</strong><span>brands</span></div>
                <div><strong>{num(readyIn(result.products))}</strong><span>ready pcs</span></div>
              </div>
              <p className="muted small">Tab: {result.meta.tabTitle ?? result.meta.range}</p>
              <MappingReport meta={result.meta} />
              <button type="button" className="btn btn--primary btn--block" onClick={onClose}>
                View dashboard
              </button>
            </section>
          )}

          {/* ── Currently connected sheet ────────────────────────── */}
          {showCurrent && (
            <section className="step">
              <h3>Currently connected</h3>
              <p>
                <strong>📄 {inventory.meta?.spreadsheetTitle ?? connection.title}</strong>
                <span className="muted"> · {inventory.meta?.tabTitle ?? connection.tabTitle ?? 'first tab'}</span>
              </p>
              <p className="muted small">
                {num(inventory.products.length)} products ·{' '}
                {inventory.updatedAt ? `updated ${inventory.updatedAt.toLocaleTimeString('en-IN')}` : 'not loaded yet'} · refreshes every minute
              </p>
              <MappingReport meta={inventory.meta} />
              <div className="btn-row">
                <a
                  className="btn btn--sm"
                  href={spreadsheetUrl(connection.spreadsheetId, inventory.meta?.gid ?? connection.gid)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Google Sheets ↗
                </a>
                <button type="button" className="btn btn--sm" onClick={inventory.refresh} disabled={inventory.status === 'refreshing'}>
                  {inventory.status === 'refreshing' ? 'Refreshing…' : '↻ Refresh now'}
                </button>
              </div>
            </section>
          )}

          {connection && (
            <div className="disconnect">
              <span className="muted small">
                Saved sheet: <strong>{connection.title ?? connection.spreadsheetId}</strong>
              </span>
              <button type="button" className="link-btn link-btn--danger" onClick={onDisconnect}>
                Disconnect &amp; use demo data
              </button>
            </div>
          )}

          <details className="help">
            <summary>Which columns does the dashboard read?</summary>
            <p>
              Only <b>Product Name</b> (or <b>SKU</b>) is required. Recognised headers include: SKU / ID, Product Name / Name,
              Brand, Category / Type, Image URL, Video URL, Bulk Price, Corporate Price, GST % (defaults to 18), MOQ,
              Ready Stock or warehouse columns (Bhiwandi, Vasai, Aqua WH), Other Stock (or Other Stores, Ecom), Blocked
              Stock / Blocked / B2B Block / Ecom Block, Incoming Stock + Incoming Date, Components / SKD, Tags
              (comma-separated), and a free-text Warehouse Breakdown like <code>Bhiwandi: 1,200 | Vasai: 300</code>.
            </p>
            <p>
              Numbers like “30,652”, “₹350” or “Rs. 1,299” are fine. Blank, “N/A” or “-” prices show as “No Bulk Price”.
              Incoming can also be <code>6000@2026-12-28; 4000@2027-01-20</code>.
            </p>
          </details>

          <p className="privacy small muted">
            🔒 Read-only access (<code>spreadsheets.readonly</code>). Your sheet is read directly from Google in this browser — it
            isn’t sent to any other server. The access token lasts about an hour and is cleared when you close the tab.
          </p>
        </div>
      </div>
    </div>
  );
}
