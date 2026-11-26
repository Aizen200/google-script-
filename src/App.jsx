import { useCallback, useEffect, useState } from 'react';
import BrandBar from './components/BrandBar.jsx';
import Hero from './components/Hero.jsx';
import Toolbar from './components/Toolbar.jsx';
import FilterBar from './components/FilterBar.jsx';
import ProductCard from './components/ProductCard.jsx';
import CartDrawer from './components/CartDrawer.jsx';
import StatusFooter from './components/StatusFooter.jsx';
import ConnectSheetModal from './components/ConnectSheetModal.jsx';
import NoticeBanner from './components/NoticeBanner.jsx';
import { useGoogleAuth } from './hooks/useGoogleAuth.js';
import { useSheetConnection } from './hooks/useSheetConnection.js';
import { useInventory } from './hooks/useInventory.js';
import { useInventoryFilters } from './hooks/useInventoryFilters.js';
import { useCart } from './hooks/useCart.js';
import { describeError } from './services/errors.js';
import { downloadCSV, productsToCSV } from './lib/csv.js';
import { num } from './lib/format.js';

const slug = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

export default function App() {
  const auth = useGoogleAuth();
  const sheet = useSheetConnection();
  const inventory = useInventory({
    connection: sheet.connection,
    accessToken: auth.accessToken,
    keepStale: auth.expired,
    onUnauthorized: auth.expire,
  });
  const f = useInventoryFilters(inventory.products);
  const sourceKey = inventory.source === 'sheet' ? `sheet:${inventory.key}` : 'sample';
  const cart = useCart(inventory.products, sourceKey);

  const [selected, setSelected] = useState(() => new Set());
  const [cartOpen, setCartOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [demoNoticeDismissed, setDemoNoticeDismissed] = useState(false);

  // Keep the saved connection's labels in sync with what the sheet actually reported.
  const { updateLabels } = sheet;
  useEffect(() => {
    if (inventory.source === 'sheet' && inventory.meta) {
      updateLabels(inventory.meta.spreadsheetTitle, inventory.meta.tabTitle);
    }
  }, [inventory.source, inventory.meta, updateLabels]);

  // Selection belongs to one data source.
  useEffect(() => setSelected(new Set()), [sourceKey]);

  const toggleSelect = useCallback(
    (id) =>
      setSelected((s) => {
        const next = new Set(s);
        next.has(id) ? next.delete(id) : next.add(id);
        return next;
      }),
    [],
  );
  const closeCart = useCallback(() => setCartOpen(false), []);
  const closeConnect = useCallback(() => setConnectOpen(false), []);
  const openConnect = () => setConnectOpen(true);

  const disconnectSheet = () => {
    sheet.clear();
    setConnectOpen(false);
  };

  // ── Derived source / status labels ────────────────────────────────
  const sheetTitle = sheet.connection?.title ?? (sheet.connection ? 'Google Sheet' : null);
  const liveState =
    inventory.status === 'loading'
      ? 'loading'
      : inventory.status === 'stale'
        ? 'stale'
        : inventory.source === 'sheet'
          ? inventory.status === 'error'
            ? 'offline'
            : 'live'
          : 'demo';
  const sourceLabel = inventory.source === 'sheet' ? sheetTitle : 'Demo data';
  const needsAttention = Boolean(sheet.connection) && (inventory.source !== 'sheet' || inventory.status === 'stale' || inventory.status === 'error');

  // ── Single most relevant notice ───────────────────────────────────
  const reconnect = () => auth.connect();
  let notice = null;
  if (!connectOpen && auth.error && auth.error.code !== 'gis_load_failed') {
    const d = describeError(auth.error);
    notice = {
      tone: 'error',
      title: d.title,
      message: d.message,
      actions: d.action ? [{ label: 'Try again', primary: true, onClick: reconnect, disabled: !auth.ready }] : [],
      onDismiss: auth.clearError,
    };
  } else if (sheet.connection && auth.expired) {
    notice = {
      tone: 'warn',
      title: 'Google session expired',
      message:
        inventory.source === 'sheet'
          ? `Showing “${sheetTitle}” as of ${inventory.updatedAt?.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) ?? 'last load'}. Reconnect to resume live updates.`
          : 'Reconnect to load your sheet.',
      actions: [{ label: auth.busy ? 'Waiting for Google…' : 'Reconnect Google', primary: true, onClick: reconnect, disabled: !auth.ready || auth.busy }],
    };
  } else if (inventory.error && inventory.error.code !== 'unauthorized') {
    const d = describeError(inventory.error);
    const actionMap = {
      retry: { label: 'Retry', onClick: inventory.refresh },
      change_sheet: { label: 'Change sheet', onClick: openConnect },
      switch_account: { label: 'Switch Google account', onClick: () => auth.connect({ selectAccount: true }) },
      reconnect: { label: 'Reconnect Google', onClick: reconnect },
    };
    const primary = actionMap[d.action];
    notice = {
      tone: 'error',
      title: d.title,
      message: `${d.message}${inventory.source === 'sample' ? ' Showing demo data meanwhile.' : ' Showing the last loaded data.'}`,
      actions: [
        ...(primary ? [{ ...primary, primary: true }] : []),
        ...(d.action !== 'change_sheet' ? [{ label: 'Sheet settings', onClick: openConnect }] : []),
      ],
    };
  } else if (sheet.connection && !auth.isSignedIn) {
    notice = auth.configured
      ? {
          tone: 'info',
          title: `Your sheet “${sheetTitle}” is saved.`,
          message: 'Sign in with Google to load it. Showing demo data until then.',
          actions: [
            { label: auth.busy ? 'Waiting for Google…' : 'Connect Google', primary: true, onClick: reconnect, disabled: !auth.ready || auth.busy },
            { label: 'Use demo data', onClick: sheet.clear },
          ],
        }
      : {
          tone: 'warn',
          title: 'Google sign-in isn’t configured',
          message: 'Set VITE_GOOGLE_CLIENT_ID to load your saved sheet. Showing demo data.',
          actions: [{ label: 'Use demo data', onClick: sheet.clear }],
        };
  } else if (!sheet.connection && inventory.source === 'sample' && !demoNoticeDismissed && inventory.status === 'ready') {
    notice = {
      tone: 'info',
      title: 'You’re viewing demo data.',
      message: 'Connect your Google Sheet to see your own products, stock and prices.',
      actions: [{ label: 'Connect Google Sheet', primary: true, onClick: openConnect }],
      onDismiss: () => setDemoNoticeDismissed(true),
    };
  }

  const selectedProducts = inventory.products.filter((p) => selected.has(p.id));
  const exportCSV = (list, suffix = '') => {
    const base = inventory.source === 'sheet' ? slug(sheetTitle) || 'sheet' : 'demo';
    downloadCSV(`live-quantity-snapshot-${base}${suffix}-${new Date().toISOString().slice(0, 10)}.csv`, productsToCSV(list));
  };

  return (
    <div className="app">
      <BrandBar
        brands={f.brands}
        active={f.filters.brand}
        onSelect={f.setBrand}
        liveState={liveState}
        sheetLabel={sheet.connection ? sheetTitle : null}
        needsAttention={needsAttention}
        onOpenConnect={openConnect}
      />

      <main className="container">
        {notice && <NoticeBanner {...notice} />}

        <Hero
          brandNames={f.brandNames}
          activeBrand={f.filters.brand}
          onSelectBrand={f.setBrand}
          totals={f.totals}
          updatedAt={inventory.updatedAt}
          status={inventory.status}
          onRefresh={inventory.refresh}
          liveState={liveState}
          sourceLabel={sourceLabel}
        />

        <section className="controls">
          <Toolbar
            query={f.filters.query}
            onQuery={f.setQuery}
            stockMode={f.filters.stockMode}
            onStockMode={f.setStockMode}
            onExport={() => exportCSV(f.visible)}
            exportCount={f.visible.length}
          />
          <FilterBar
            filters={f.filters}
            setTier={f.setTier}
            setBracket={f.setBracket}
            setSort={f.setSort}
            resultCount={f.visible.length}
            isFiltered={f.isFiltered}
            onReset={f.reset}
          />
        </section>

        {selected.size > 0 && (
          <div className="selection-bar" role="region" aria-label="Selection actions">
            <span>
              <strong>{selected.size}</strong> selected
            </span>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                cart.addMany(selectedProducts.filter((p) => p.readyStock + p.incomingStock > 0));
                setSelected(new Set());
                setCartOpen(true);
              }}
            >
              Add selected to cart
            </button>
            <button type="button" className="btn btn--sm" onClick={() => exportCSV(selectedProducts, '-selected')}>
              Export selected
            </button>
            <button type="button" className="link-btn" onClick={() => setSelected(new Set())}>
              Clear
            </button>
          </div>
        )}

        {inventory.status === 'loading' && !inventory.products.length ? (
          <div className="grid" aria-busy="true">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="card card--skeleton" />
            ))}
          </div>
        ) : f.visible.length === 0 ? (
          <div className="empty">
            <h3>{inventory.products.length ? 'No products match these filters' : 'No products to show'}</h3>
            <p className="muted">
              {inventory.products.length
                ? 'Try a wider quantity tier, another budget, or clear the search.'
                : 'The connected sheet has no product rows yet.'}
            </p>
            {inventory.products.length > 0 && (
              <button type="button" className="btn" onClick={f.reset}>
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className={`grid${inventory.status === 'refreshing' ? ' is-refreshing' : ''}`}>
            {f.visible.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                selected={selected.has(p.id)}
                onToggleSelect={toggleSelect}
                cartQty={cart.quantities[p.id] ?? 0}
                onAdd={cart.add}
              />
            ))}
          </div>
        )}
      </main>

      <button
        type="button"
        className={`cart-fab${cart.totals.lineCount ? ' has-items' : ''}`}
        onClick={() => setCartOpen(true)}
        aria-label={`Open cart, ${cart.totals.lineCount} items`}
      >
        <span aria-hidden>🛒</span> Cart
        <span className="cart-fab__count">{cart.totals.lineCount}</span>
        {cart.totals.pieces > 0 && <span className="cart-fab__pcs">{num(cart.totals.pieces)} pcs</span>}
      </button>

      <CartDrawer open={cartOpen} onClose={closeCart} cart={cart} />
      <ConnectSheetModal
        open={connectOpen}
        onClose={closeConnect}
        auth={auth}
        connection={sheet.connection}
        onSave={sheet.save}
        onDisconnect={disconnectSheet}
        inventory={inventory}
      />
      <StatusFooter totals={f.totals} total={inventory.products.length} />
    </div>
  );
}
