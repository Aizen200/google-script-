import { STOCK_MODES } from '../lib/filters.js';

export default function Toolbar({ query, onQuery, stockMode, onStockMode, onExport, exportCount }) {
  return (
    <div className="toolbar">
      <label className="search">
        <span className="search__icon" aria-hidden>⌕</span>
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search product, category, price or tag…"
          aria-label="Search products"
        />
      </label>

      <div className="segmented" role="group" aria-label="Stock status">
        {STOCK_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={stockMode === m.id ? 'is-active' : ''}
            aria-pressed={stockMode === m.id}
            onClick={() => onStockMode(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>

      <button type="button" className="btn btn--primary" onClick={onExport} disabled={!exportCount}>
        ⤓ Download Catalogue
        <span className="btn__meta">{exportCount}</span>
      </button>
    </div>
  );
}
