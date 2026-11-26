/** Inline status banner: tone = info | warn | error. */
export default function NoticeBanner({ tone = 'info', title, message, actions = [], onDismiss }) {
  return (
    <div className={`notice notice--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <div className="notice__text">
        {title && <strong>{title}</strong>}
        {message && <span>{message}</span>}
      </div>
      <div className="notice__actions">
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            className={`btn btn--sm${a.primary ? ' btn--primary' : ''}`}
            onClick={a.onClick}
            disabled={a.disabled}
          >
            {a.label}
          </button>
        ))}
        {onDismiss && (
          <button type="button" className="icon-btn icon-btn--sm" onClick={onDismiss} aria-label="Dismiss">
            ✕
          </button>
        )}
      </div>
    </div>
  );
}
