import { PRICE_BRACKETS, QUANTITY_TIERS, SORTS } from '../lib/filters.js';

function ChipRow({ label, options, value, onChange }) {
  return (
    <div className="chip-row">
      <span className="chip-row__label">{label}</span>
      <div className="chip-row__chips" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className={`chip${value === o.id ? ' is-active' : ''}`}
            aria-pressed={value === o.id}
            onClick={() => onChange(o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function FilterBar({ filters, setTier, setBracket, setSort, resultCount, isFiltered, onReset }) {
  return (
    <div className="filters">
      <ChipRow label="Quantity" options={QUANTITY_TIERS} value={filters.tier} onChange={setTier} />
      <ChipRow label="Bulk price" options={PRICE_BRACKETS} value={filters.bracket} onChange={setBracket} />
      <div className="filters__foot">
        <span className="muted">
          <strong>{resultCount}</strong> product{resultCount === 1 ? '' : 's'}
          {isFiltered && (
            <>
              {' · '}
              <button type="button" className="link-btn" onClick={onReset}>
                Clear filters
              </button>
            </>
          )}
        </span>
        <label className="sort">
          <span>Sort</span>
          <select value={filters.sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
