import { useEffect, useMemo, useRef, useState } from 'react';
import { toVideo } from '../lib/media.js';
import { brandHue, initials, inr, num } from '../lib/format.js';

function Photo({ src, alt }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="media-fallback">
        <p>Photo couldn’t be loaded.</p>
        <p className="muted small">If it’s on Google Drive, share it as “Anyone with the link”.</p>
      </div>
    );
  }
  return (
    <a href={src} target="_blank" rel="noreferrer" title="Open full size" className="pdp__photo">
      <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />
    </a>
  );
}

function Video({ url, title }) {
  const v = toVideo(url);
  if (v.kind === 'file') return <video className="pdp__video" src={v.src} controls playsInline preload="metadata" />;
  if (v.kind === 'link') {
    return (
      <div className="media-fallback">
        <p>This video can’t be played here.</p>
        <a className="btn btn--sm" href={v.url} target="_blank" rel="noreferrer">
          Open video ↗
        </a>
      </div>
    );
  }
  return (
    <div className="pdp__video">
      <iframe
        src={v.src}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
        loading="lazy"
      />
    </div>
  );
}

function Tile({ label, value, sub, tone }) {
  return (
    <div className={`pdp-tile${tone ? ` pdp-tile--${tone}` : ''}`}>
      <span className="pdp-tile__label">{label}</span>
      <span className="pdp-tile__value">{value}</span>
      {sub && <span className="pdp-tile__sub">{sub}</span>}
    </div>
  );
}

function Collapsible({ title, meta, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`pdp-collapse${open ? ' is-open' : ''}`}>
      <button type="button" className="pdp-collapse__head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span>
          <strong>{title}</strong>
          {meta && <span className="muted"> {meta}</span>}
        </span>
        <span className="pdp-collapse__icon" aria-hidden>{open ? '−' : '+'}</span>
      </button>
      {open && <div className="pdp-collapse__body">{children}</div>}
    </section>
  );
}

function SimilarCard({ product: p, onOpen }) {
  const [failed, setFailed] = useState(false);
  return (
    <button type="button" className="similar-card" onClick={() => onOpen(p.id)}>
      <div className="similar-card__media">
        {p.imageUrl && !failed ? (
          <img src={p.imageUrl} alt="" loading="lazy" onError={() => setFailed(true)} />
        ) : (
          <div className="monogram" style={{ '--hue': brandHue(p.brand) }} aria-hidden>
            {initials(p.name, p.brand)}
          </div>
        )}
      </div>
      <strong className="similar-card__name">{p.name}</strong>
      <span className="similar-card__cat">{p.category}</span>
      <span className="similar-card__meta">
        {p.bulkPrice !== null ? `${inr(p.bulkPrice)}/pc` : 'Price on request'} · {num(p.readyStock)} ready
      </span>
    </button>
  );
}

/** Same category first, then same brand; in-stock items before out-of-stock ones. */
function findSimilar(p, all, limit = 8) {
  const score = (x) => (x.category === p.category ? 2 : 0) + (x.brand === p.brand ? 1 : 0);
  return all
    .filter((x) => x.id !== p.id && score(x) > 0)
    .sort((a, b) => score(b) - score(a) || b.totalStock - a.totalStock)
    .slice(0, limit);
}

/** Business WhatsApp number (+91 99205 61187), digits only with country code, as wa.me requires. */
const WHATSAPP_NUMBER = '919920561187';

function whatsappLink(p) {
  const lines = [
    `*${p.name}* (${p.brand})`,
    `SKU: ${p.sku}`,
    p.bulkPrice !== null ? `Bulk price: ${inr(p.bulkPrice)} per piece + ${p.gstRate}% GST` : 'Bulk price: on request',
    `Ready stock: ${num(p.readyStock)} pcs`,
    window.location.href,
  ].filter(Boolean);
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export default function ProductDetail({ product: p, allProducts, onClose, onOpenProduct, onPrev, onNext, cartQty, onAdd, sheetRowUrl }) {
  const panel = useRef(null);
  const mediaRef = useRef(null);
  const [tab, setTab] = useState('image');
  const [qty, setQty] = useState(p?.moq ?? 1);

  // Reset when switching products.
  useEffect(() => {
    if (!p) return;
    setTab(p.images.length || !p.videos.length ? 'image' : 'video');
    setQty(p.moq);
    mediaRef.current?.scrollTo({ top: 0 });
    panel.current?.querySelector('.pdp__info')?.scrollTo({ top: 0 });
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!p) return undefined;
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && onPrev) onPrev();
      else if (e.key === 'ArrowRight' && onNext) onNext();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [p, onClose, onPrev, onNext]);

  const similar = useMemo(() => (p ? findSimilar(p, allProducts) : []), [p, allProducts]);

  if (!p) return null;

  const canAdd = p.totalStock > 0;
  const step = (d) => setQty((q) => Math.max(p.moq, Math.round((q + d) / p.moq) * p.moq));
  const hasVideos = p.videos.length > 0;

  return (
    <div className="modal is-open pdp" role="presentation">
      <div className="modal__scrim" onClick={onClose} />
      <div className="modal__panel pdp__panel" role="dialog" aria-modal="true" aria-label={p.name} tabIndex={-1} ref={panel}>
        <div className="pdp__corner">
          <a className="pdp__wa" href={whatsappLink(p)} target="_blank" rel="noreferrer" aria-label="Enquire on WhatsApp (+91 99205 61187)" title="Enquire on WhatsApp: +91 99205 61187">
            <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden>
              <path
                fill="currentColor"
                d="M16 3C9 3 3.3 8.6 3.3 15.6c0 2.5.7 4.9 2 6.9L3.2 29l6.7-2.1c1.9 1 4 1.6 6.1 1.6 7 0 12.7-5.7 12.7-12.7S23 3 16 3zm0 23.2c-2 0-3.9-.6-5.5-1.6l-.4-.2-4 1.2 1.3-3.9-.3-.4a10.4 10.4 0 1 1 8.9 4.9zm5.7-7.8c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1a8.5 8.5 0 0 1-4.2-3.7c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-1-2.3c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.2.2 2.1 3.2 5.1 4.5 1.9.8 2.6.9 3.6.7.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.3-.6-.4z"
              />
            </svg>
          </a>
          <button type="button" className="pdp__close" onClick={onClose} aria-label="Close product">
            ✕
          </button>
        </div>

        {/* ── Left: media ─────────────────────────────── */}
        <section className="pdp__media" aria-label="Photos and videos">
          <div className="pdp__tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'image'} className={tab === 'image' ? 'is-active' : ''} onClick={() => setTab('image')}>
              Image{p.images.length > 1 ? ` (${p.images.length})` : ''}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'video'}
              className={tab === 'video' ? 'is-active' : ''}
              onClick={() => setTab('video')}
            >
              Video{p.videos.length > 1 ? ` (${p.videos.length})` : ''}
            </button>
          </div>

          <div className="pdp__scroll" ref={mediaRef}>
            {tab === 'image' &&
              (p.images.length ? (
                p.images.map((src, i) => <Photo key={src + i} src={src} alt={`${p.name} photo ${i + 1}`} />)
              ) : (
                <div className="pdp__placeholder">
                  <div className="monogram monogram--xl" style={{ '--hue': brandHue(p.brand) }} aria-hidden>
                    {initials(p.name, p.brand)}
                  </div>
                  <p className="muted small">No photos yet — add an image link in the sheet’s “Image URL” column.</p>
                </div>
              ))}
            {tab === 'video' &&
              (hasVideos ? (
                p.videos.map((url, i) => <Video key={url + i} url={url} title={`${p.name} video ${i + 1}`} />)
              ) : (
                <div className="pdp__placeholder">
                  <div className="monogram monogram--xl" style={{ '--hue': brandHue(p.brand) }} aria-hidden>
                    ▶
                  </div>
                  <p className="muted small">
                    {p.hasVideo ? 'Video available on request.' : 'No video yet'} — add a YouTube, Vimeo, Google Drive or .mp4 link in
                    the sheet’s “Video URL” column.
                  </p>
                </div>
              ))}
          </div>
        </section>

        {/* ── Right: info ─────────────────────────────── */}
        <section className="pdp__info">
          <span className="pdp__brand-badge">{p.brand}</span>
          <h2 className="pdp__title">{p.name}</h2>
          <p className="pdp__cat">
            {p.category} <span className="mono">· {p.sku}</span>
          </p>

          <div className="pdp__tiles">
            <Tile
              label="Bulk Price / pc"
              tone="price"
              value={p.bulkPrice !== null ? inr(p.bulkPrice) : 'On request'}
              sub={
                p.bulkPrice !== null
                  ? `per piece + ${p.gstRate}% GST${p.corporatePrice !== null ? ` · Corporate ${inr(p.corporatePrice)}/pc` : ''}`
                  : p.corporatePrice !== null
                    ? `Corporate ${inr(p.corporatePrice)}/pc`
                    : null
              }
            />
            <Tile label="Ready Stock" value={num(p.readyStock)} tone="ready" />
            <Tile label="Other Stock" value={num(p.otherStock)} />
            <Tile label="Total Stock" value={num(p.totalStock)} sub="Ready + other" />
          </div>

          <div className="pdp__buy">
            <div className="qty" aria-label="Quantity">
              <button type="button" onClick={() => step(-p.moq)} aria-label="Decrease">−</button>
              <input
                type="number"
                min={p.moq}
                step={p.moq}
                value={qty}
                onChange={(e) => setQty(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                aria-label="Quantity in pieces"
              />
              <button type="button" onClick={() => step(p.moq)} aria-label="Increase">+</button>
            </div>
            <button type="button" className="btn btn--primary pdp__add" onClick={() => onAdd(p, Math.max(qty, 1))} disabled={!canAdd || qty <= 0}>
              {canAdd ? `Add ${num(qty)} pcs to cart` : 'Out of stock'}
            </button>
          </div>
          <p className="muted small pdp__buy-note">
            MOQ {num(p.moq)} pcs
            {p.bulkPrice !== null && ` · ${num(qty)} × ${inr(p.bulkPrice)} = ${inr(p.bulkPrice * qty)} + GST`}
            {cartQty > 0 && ` · ${num(cartQty)} pcs in cart`}
          </p>

          {p.breakdown.length > 0 && (
            <Collapsible title="Warehouse breakdown">
              <dl className="pdp__specs">
                {p.breakdown.map((e, i) => (
                    <div key={i}>
                      <dt>{e.label}</dt>
                      <dd>{num(e.qty)} pcs</dd>
                    </div>
                  ))}
              </dl>
            </Collapsible>
          )}

          {p.tags.length > 0 && (
            <ul className="pdp__tags">
              {p.tags.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}

          {p.description && (
            <div className="pdp__section">
              <h3>Description</h3>
              <p className="pdp__desc">{p.description}</p>
            </div>
          )}

          {p.specs.length > 0 && (
            <div className="pdp__section">
              <h3>Specifications</h3>
              <dl className="pdp__specs">
                {p.specs.map((s, i) => (
                  <div key={i}>
                    <dt>{s.label || '—'}</dt>
                    <dd>{s.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {sheetRowUrl && (
            <a className="link-btn small" href={sheetRowUrl} target="_blank" rel="noreferrer">
              Open this row in Google Sheets ↗
            </a>
          )}

          {similar.length > 0 && (
            <div className="pdp__section pdp__similar">
              <h3 className="pdp__similar-title">Similar Options For This Product</h3>
              <div className="similar-row">
                {similar.map((s) => (
                  <SimilarCard key={s.id} product={s} onOpen={onOpenProduct} />
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
