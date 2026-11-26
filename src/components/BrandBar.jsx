const BADGE = {
  live: { label: 'LIVE', cls: '' },
  demo: { label: 'DEMO', cls: ' is-demo' },
  stale: { label: 'PAUSED', cls: ' is-idle' },
  offline: { label: 'OFFLINE', cls: ' is-idle' },
  loading: { label: 'SYNCING', cls: ' is-idle' },
};

export default function BrandBar({ brands, active, onSelect, liveState, sheetLabel, needsAttention, onOpenConnect }) {
  const badge = BADGE[liveState] ?? BADGE.loading;
  return (
    <header className="brandbar">
      <div className="brandbar__inner">
        <div className="brandbar__title">
          <span className="brandbar__logo" aria-hidden>▦</span>
          <div>
            <h1>LIVE QUANTITY SNAPSHOT</h1>
            <p>Multi-brand live stock dashboard sorted by quantity availability</p>
          </div>
        </div>
        <nav className="brandbar__brands" aria-label="Filter by brand">
          {brands.map((b) => (
            <button
              key={b.id}
              type="button"
              className={`brand-btn${active === b.id ? ' is-active' : ''}${b.count === 0 ? ' is-empty' : ''}`}
              aria-pressed={active === b.id}
              onClick={() => onSelect(b.id)}
              title={b.count === 0 ? `No ${b.label} products match the current filters` : undefined}
            >
              {b.label}
              <span className="brand-btn__count">{b.count}</span>
            </button>
          ))}
        </nav>
        <div className="brandbar__right">
          <button
            type="button"
            className={`sheet-btn${sheetLabel ? ' is-connected' : ''}${needsAttention ? ' needs-attention' : ''}`}
            onClick={onOpenConnect}
            title={sheetLabel ? `Connected sheet: ${sheetLabel}` : 'Connect your Google Sheet'}
          >
            <span aria-hidden>{needsAttention ? '⚠' : sheetLabel ? '📄' : '＋'}</span>
            <span className="sheet-btn__label">{sheetLabel ?? 'Connect Sheet'}</span>
          </button>
          <span className={`live-badge${badge.cls}`}>
            <span className="live-dot" aria-hidden />
            {badge.label}
          </span>
        </div>
      </div>
    </header>
  );
}
