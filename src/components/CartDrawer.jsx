import { useEffect, useRef, useState } from 'react';
import { submitOrder } from '../data/orderService.js';
import { brandHue, initials, inr, num } from '../lib/format.js';

function CartLine({ line, onQty, onRemove }) {
  const { product: p, qty } = line;
  const overReady = qty > p.readyStock;
  const overAll = qty > p.readyStock + p.incomingStock;
  return (
    <li className="cart-line">
      <div className="monogram monogram--sm" style={{ '--hue': brandHue(p.brand) }} aria-hidden>
        {initials(p.name, p.brand)}
      </div>
      <div className="cart-line__info">
        <strong>{p.name}</strong>
        <span className="muted">
          {p.brand} · {p.bulkPrice !== null ? `${inr(p.bulkPrice)} + ${p.gstRate}% GST` : 'Price on request'}
        </span>
        {overAll ? (
          <span className="warn">Exceeds ready + incoming stock ({num(p.readyStock + p.incomingStock)} pcs)</span>
        ) : overReady ? (
          <span className="note">{num(qty - p.readyStock)} pcs will ship from incoming stock</span>
        ) : null}
      </div>
      <div className="qty">
        <button type="button" aria-label="Decrease" onClick={() => onQty(p.id, qty - p.moq)}>−</button>
        <input
          type="number"
          min="0"
          step={p.moq}
          value={qty}
          onChange={(e) => onQty(p.id, Number(e.target.value))}
          aria-label={`Quantity for ${p.name}`}
        />
        <button type="button" aria-label="Increase" onClick={() => onQty(p.id, qty + p.moq)}>+</button>
      </div>
      <div className="cart-line__total">
        {p.bulkPrice !== null ? inr(p.bulkPrice * qty) : '—'}
        <button type="button" className="link-btn link-btn--danger" onClick={() => onRemove(p.id)}>
          Remove
        </button>
      </div>
    </li>
  );
}

export default function CartDrawer({ open, onClose, cart }) {
  const { lines, totals } = cart;
  const [form, setForm] = useState({ company: '', contact: '', notes: '' });
  const [submit, setSubmit] = useState({ state: 'idle', result: null, error: null });
  const panel = useRef(null);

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

  // Reopening after a successful order starts fresh.
  useEffect(() => {
    if (open) setSubmit((s) => (s.state === 'done' ? { state: 'idle', result: null, error: null } : s));
  }, [open]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmit({ state: 'sending', result: null, error: null });
    try {
      const result = await submitOrder({
        customer: form,
        lines: lines.map(({ product, qty }) => ({
          sku: product.sku,
          name: product.name,
          qty,
          unitPrice: product.bulkPrice,
          gstRate: product.gstRate,
        })),
        totals,
      });
      setSubmit({ state: 'done', result: { ...result, totals }, error: null });
      cart.clear();
    } catch (err) {
      setSubmit({ state: 'error', result: null, error: err.message });
    }
  };

  return (
    <div className={`drawer${open ? ' is-open' : ''}`} aria-hidden={!open}>
      <div className="drawer__scrim" onClick={onClose} />
      <aside className="drawer__panel" role="dialog" aria-modal="true" aria-label="Cart" tabIndex={-1} ref={panel}>
        <header className="drawer__head">
          <h2>Bulk order cart</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close cart">✕</button>
        </header>

        {submit.state === 'done' ? (
          <div className="drawer__done">
            <div className="done-icon">✓</div>
            <h3>Order submitted</h3>
            <p>
              Reference <strong className="mono">{submit.result.orderId}</strong>
            </p>
            <p className="muted">
              {num(submit.result.totals.pieces)} pcs · {inr(submit.result.totals.grandTotal)} incl. GST. This is a sample
              order — nothing was sent.
            </p>
            <button type="button" className="btn btn--primary" onClick={onClose}>
              Continue browsing
            </button>
          </div>
        ) : lines.length === 0 ? (
          <div className="drawer__empty">
            <p>Your cart is empty.</p>
            <p className="muted">Use “Add to Cart” on a product or select several and add them together.</p>
          </div>
        ) : (
          <form className="drawer__body" onSubmit={onSubmit}>
            <ul className="cart-lines">
              {lines.map((l) => (
                <CartLine key={l.product.id} line={l} onQty={cart.setQty} onRemove={cart.remove} />
              ))}
            </ul>

            <div className="summary">
              <div>
                <span>Subtotal ({num(totals.pieces)} pcs)</span>
                <span>{inr(totals.subtotal)}</span>
              </div>
              {Object.entries(totals.gstByRate).map(([rate, amt]) => (
                <div key={rate} className="muted">
                  <span>GST @ {rate}%</span>
                  <span>{inr(amt)}</span>
                </div>
              ))}
              <div className="summary__total">
                <span>Total</span>
                <span>{inr(totals.grandTotal)}</span>
              </div>
              {totals.unpriced > 0 && (
                <p className="note">
                  {totals.unpriced} item{totals.unpriced > 1 ? 's have' : ' has'} no bulk price and will be quoted
                  separately.
                </p>
              )}
            </div>

            <fieldset className="order-form">
              <legend>Order details</legend>
              <input
                required
                placeholder="Company name"
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
              />
              <input
                required
                placeholder="Contact email or phone"
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
              />
              <textarea
                rows={2}
                placeholder="Notes (branding, delivery address, deadline…)"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </fieldset>

            {submit.state === 'error' && <p className="warn">{submit.error}</p>}

            <div className="drawer__actions">
              <button type="button" className="btn" onClick={cart.clear}>
                Clear cart
              </button>
              <button type="submit" className="btn btn--primary" disabled={submit.state === 'sending'}>
                {submit.state === 'sending' ? 'Submitting…' : 'Submit sample order'}
              </button>
            </div>
          </form>
        )}
      </aside>
    </div>
  );
}
