import { useCallback, useEffect, useState } from 'react';
import BrandBar from './components/BrandBar.jsx';
import Hero from './components/Hero.jsx';
import Toolbar from './components/Toolbar.jsx';
import FilterBar from './components/FilterBar.jsx';
import ProductCard from './components/ProductCard.jsx';
import CartDrawer from './components/CartDrawer.jsx';
import StatusFooter from './components/StatusFooter.jsx';
import NoticeBanner from './components/NoticeBanner.jsx';
import ProductDetail from './components/ProductDetail.jsx';
import { useInventory } from './hooks/useInventory.js';
import { useInventoryFilters } from './hooks/useInventoryFilters.js';
import { useCart } from './hooks/useCart.js';
import { spreadsheetUrl } from './services/googleSheets.js';
import { useProductRoute } from './hooks/useProductRoute.js';
import { downloadCataloguePpt } from './lib/pptExport.js';
import { num } from './lib/format.js';

const slug = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

export default function App() {
  const inventory = useInventory();
  const f = useInventoryFilters(inventory.products);
  const sourceKey = inventory.source;
  const cart = useCart(inventory.products, sourceKey);

  const [selected, setSelected] = useState(() => new Set());
  const [cartOpen, setCartOpen] = useState(false);
  const [exportState, setExportState] = useState({ busy: false, done: 0, total: 0, message: null });
  const route = useProductRoute();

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

  // ── Derived source / status labels ────────────────────────────────
  const sheetTitle = 'Catalogue';
  const notConnected = inventory.error?.code === 'not_connected';
  const liveState =
    inventory.status === 'loading'
      ? 'loading'
      : inventory.source === 'sample'
        ? 'demo'
        : inventory.status === 'error'
          ? 'offline'
          : 'live';
  const sourceLabel = inventory.source === 'sheet' ? 'Live catalogue' : 'Demo data';

  // ── Notice: visitors only ever see a plain "couldn't refresh" message ─
  const time = (d) => d?.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const notice =
    inventory.error && !notConnected && inventory.products.length
      ? {
          tone: 'warn',
          message: `Couldn’t refresh stock just now. Showing figures from ${time(inventory.updatedAt) ?? 'the last update'}.`,
          actions: [{ label: 'Retry', onClick: inventory.refresh }],
        }
      : null;

  // ── Product page ──────────────────────────────────────────────────
  const openProduct = route.open;
  const detailProduct = route.productId ? inventory.products.find((p) => p.id === route.productId) ?? null : null;
  const detailIndex = detailProduct ? f.visible.findIndex((p) => p.id === detailProduct.id) : -1;
  const goTo = (offset) => {
    const next = f.visible[detailIndex + offset];
    return next ? () => route.replace(next.id) : null;
  };
  const sheetRowUrl =
    detailProduct?.sheetRow && inventory.meta?.spreadsheetId // never sent to visitors, so this stays null
      ?`${spreadsheetUrl(inventory.meta.spreadsheetId, inventory.meta.gid)}${inventory.meta.gid ? '&' : '#'}range=A${detailProduct.sheetRow}`
      : null;

  const selectedProducts = inventory.products.filter((p) => selected.has(p.id));
  const exportPpt = async (list, suffix = '') => {
    if (exportState.busy || !list.length) return;
    const base = inventory.source === 'sheet' ? slug(sheetTitle) || 'sheet' : 'demo';
    setExportState({ busy: true, done: 0, total: list.length, message: null });
    try {
      const res = await downloadCataloguePpt(list, {
        fileName: `catalogue-${base}${suffix}-${new Date().toISOString().slice(0, 10)}.pptx`,
        sourceLabel: inventory.source === 'sheet' ? sheetTitle : 'Demo catalogue',
        onProgress: (done, total) => setExportState((st) => ({ ...st, done, total })),
      });
      setExportState({
        busy: false,
        done: 0,
        total: 0,
        message: res.missingPhotos
          ? `Catalogue downloaded. ${res.missingPhotos} photo${res.missingPhotos > 1 ? 's' : ''} couldn’t be embedded (the image host blocks downloads) — those slides link to the photo instead.`
          : null,
      });
    } catch (err) {
      setExportState({ busy: false, done: 0, total: 0, message: `Couldn’t create the PowerPoint: ${err.message}` });
    }
  };

  return (
    <div className="app">
      <BrandBar
        brands={f.brands}
        active={f.filters.brand}
        onSelect={f.setBrand}
        liveState={liveState}
      />

      <main className="container">
        {notice && <NoticeBanner {...notice} />}
        {exportState.message && (
          <NoticeBanner
            tone="warn"
            message={exportState.message}
            onDismiss={() => setExportState((st) => ({ ...st, message: null }))}
          />
        )}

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
            onExport={() => exportPpt(f.visible)}
            exportCount={f.visible.length}
            exportLabel={exportState.busy ? `Preparing PPT… ${exportState.done}/${exportState.total}` : null}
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
                cart.addMany(selectedProducts.filter((p) => p.totalStock > 0));
                setSelected(new Set());
                setCartOpen(true);
              }}
            >
              Add selected to cart
            </button>
            <button type="button" className="btn btn--sm" onClick={() => exportPpt(selectedProducts, '-selected')} disabled={exportState.busy}>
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
            <h3>
              {inventory.products.length
                ? 'No products match these filters'
                : notConnected
                  ? 'The catalogue is being set up'
                  : 'Catalogue unavailable right now'}
            </h3>
            <p className="muted">
              {inventory.products.length
                ? 'Try a wider quantity tier, another budget, or clear the search.'
                : notConnected
                  ? 'Products will appear here soon. Please check back shortly.'
                  : 'We couldn’t load the stock list. Please try again in a minute.'}
            </p>
            {!inventory.products.length && !notConnected && (
              <button type="button" className="btn" onClick={inventory.refresh}>
                Try again
              </button>
            )}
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
                onOpen={openProduct}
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

      <ProductDetail
        product={detailProduct}
        onClose={route.close}
        onPrev={detailIndex > 0 ? goTo(-1) : null}
        onNext={detailIndex !== -1 && detailIndex < f.visible.length - 1 ? goTo(1) : null}
        allProducts={inventory.products}
        onOpenProduct={route.replace}
        cartQty={detailProduct ? cart.quantities[detailProduct.id] ?? 0 : 0}
        onAdd={cart.add}
        sheetRowUrl={sheetRowUrl}
      />
      <CartDrawer open={cartOpen} onClose={closeCart} cart={cart} />
      <StatusFooter totals={f.totals} total={inventory.products.length} />
    </div>
  );
}
