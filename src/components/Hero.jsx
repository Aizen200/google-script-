import { num } from '../lib/format.js';

export default function Hero({
  brandNames,
  activeBrand,
  onSelectBrand,
  totals,
  updatedAt,
  status,
  onRefresh,
  liveState,
  sourceLabel,
}) {
  const badgeText = { live: 'LIVE', demo: 'DEMO', stale: 'PAUSED', offline: 'OFFLINE' }[liveState] ?? 'SYNCING';
  return (
    <section className="hero">
      <div className="hero__copy">
        <span className="eyebrow">B2B PRODUCT PORTAL</span>
        <h2>Explore what’s ready to sell.</h2>
        <p>
          Live stock across every warehouse, ranked by what you can dispatch today. Filter by quantity,
          budget or brand and build a bulk order in minutes.
        </p>
        <div className="hero__pills">
          {brandNames.length === 0 && <span className="muted">No brands yet</span>}
          {brandNames.map((b) => (
            <button
              key={b}
              type="button"
              className={`pill${activeBrand === b ? ' is-active' : ''}`}
              onClick={() => onSelectBrand(activeBrand === b ? 'all' : b)}
            >
              {b}
            </button>
          ))}
        </div>
        <span className={`hero__live${liveState === 'live' ? '' : ' is-muted'}`}>
          <span className="live-dot" aria-hidden /> LIVE INVENTORY
          <span className="hero__source">· {sourceLabel}</span>
        </span>
      </div>

      <aside className="kpi-card" aria-live="polite">
        <div className="kpi-card__head">
          <span>LIVE INVENTORY</span>
          <span className={`live-badge live-badge--dark${liveState === 'live' ? '' : ' is-idle'}`}>
            <span className="live-dot" aria-hidden /> {badgeText}
          </span>
        </div>
        <dl className="kpi-card__grid">
          <div>
            <dt>Products</dt>
            <dd>{num(totals.count)}</dd>
          </div>
          <div>
            <dt>Ready Stock (pcs)</dt>
            <dd>{num(totals.ready)}</dd>
          </div>
          <div>
            <dt>Incoming (pcs)</dt>
            <dd>{num(totals.incoming)}</dd>
          </div>
        </dl>
        <div className="kpi-card__sub">
          <span>
            Other stock <strong>{num(totals.other)}</strong>
          </span>
          <span>
            Blocked <strong>{num(totals.blocked)}</strong>
          </span>
          <span>
            Brands <strong>{activeBrand === 'all' ? brandNames.length : 1}</strong>
          </span>
        </div>
        <div className="kpi-card__foot">
          <span>
            {status === 'loading'
              ? 'Loading inventory…'
              : updatedAt
                ? `Updated ${updatedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                : '—'}
          </span>
          <button type="button" className="link-btn" onClick={onRefresh} disabled={status === 'refreshing' || status === 'loading'}>
            {status === 'refreshing' ? 'Refreshing…' : '↻ Refresh'}
          </button>
        </div>
      </aside>
    </section>
  );
}
