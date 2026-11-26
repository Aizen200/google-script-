import { memo, useState } from 'react';
import { brandHue, initials, inr, num, shortDate } from '../lib/format.js';

function Media({ product }) {
  const [failed, setFailed] = useState(false);
  const hue = brandHue(product.brand);
  if (product.imageUrl && !failed) {
    return <img src={product.imageUrl} alt="" loading="lazy" onError={() => setFailed(true)} />;
  }
  return (
    <div className="monogram" style={{ '--hue': hue }} aria-hidden>
      {initials(product.name, product.brand)}
    </div>
  );
}

function StockCell({ label, value, sub, tone }) {
  return (
    <div className={`stock-cell${tone ? ` stock-cell--${tone}` : ''}`}>
      <span className="stock-cell__label">{label}</span>
      <span className="stock-cell__value">{num(value)}</span>
      {sub && <span className="stock-cell__sub">{sub}</span>}
    </div>
  );
}

function ProductCard({ product: p, selected, onToggleSelect, cartQty, onAdd }) {
  const canAdd = p.readyStock + p.incomingStock > 0;
  return (
    <article className={`card${selected ? ' is-selected' : ''}`}>
      <div className="card__top">
        <label className="select">
          <input type="checkbox" checked={selected} onChange={() => onToggleSelect(p.id)} />
          Select
        </label>
        <span className={`status status--${p.status.id}`}>{p.status.label}</span>
      </div>

      <div className="card__media">
        <Media product={p} />
        <span className="card__brand">{p.brand}</span>
        {p.videoUrl ? (
          <a className="card__video" href={p.videoUrl} target="_blank" rel="noreferrer" title="Watch product video">
            ▶ Video
          </a>
        ) : (
          p.hasVideo && <span className="card__video">▶ Video</span>
        )}
      </div>

      <div className="card__body">
        <h3 className="card__title" title={p.name}>{p.name}</h3>
        <p className="card__cat">
          {p.category} · <span className="mono">{p.sku}</span>
        </p>

        <div className="prices">
          <div>
            <span className="prices__label">Bulk Price</span>
            {p.bulkPrice !== null ? (
              <>
                <span className="prices__value">{inr(p.bulkPrice)}</span>
                <span className="prices__note">+ {p.gstRate}% GST</span>
              </>
            ) : (
              <span className="prices__na">Price on request</span>
            )}
          </div>
          <div>
            <span className="prices__label">Corporate Price</span>
            {p.corporatePrice !== null ? (
              <span className="prices__value prices__value--sm">{inr(p.corporatePrice)}</span>
            ) : (
              <span className="prices__na">Not available</span>
            )}
          </div>
        </div>

        <div className="stock-grid">
          <StockCell label="Ready Stock" value={p.readyStock} tone="ready" />
          <StockCell label="Other Stock" value={p.otherStock} />
          <StockCell label="Blocked Stock" value={p.blockedStock} tone={p.blockedStock ? 'blocked' : ''} />
          <StockCell
            label="Incoming Stock"
            value={p.incomingStock}
            tone={p.incomingStock ? 'incoming' : ''}
            sub={p.nextIncomingDate ? `ETA ${shortDate(p.nextIncomingDate)}` : null}
          />
          <StockCell label="Components" value={p.components} sub={p.components ? 'SKD' : null} />
        </div>

        <p className="formula">
          Total <strong>{num(p.totalStock)}</strong> = {num(p.readyStock)} ready + {num(p.otherStock)} other +{' '}
          {num(p.blockedStock)} blocked
        </p>

        {p.breakdown.length > 0 && (
          <details className="breakdown">
            <summary>Warehouse breakdown</summary>
            <dl>
              {p.breakdown.map((e, i) => (
                <div key={i} className={`is-${e.kind}`}>
                  <dt>{e.kind === 'incoming' && e.date ? `Incoming ${shortDate(e.date)}` : e.label}</dt>
                  <dd>{num(e.qty)}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}

        {p.tags.length > 0 && (
          <ul className="tags">
            {p.tags.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="card__foot">
        <button type="button" className="btn btn--primary btn--block" onClick={() => onAdd(p)} disabled={!canAdd}>
          {!canAdd ? 'Out of stock' : cartQty ? `Add ${num(p.moq)} more` : 'Add to Cart'}
        </button>
        <span className="card__moq">
          {cartQty ? `${num(cartQty)} pcs in cart` : `MOQ ${num(p.moq)} pcs`}
        </span>
      </div>
    </article>
  );
}

export default memo(ProductCard);
