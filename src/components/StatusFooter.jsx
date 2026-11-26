import { num } from '../lib/format.js';

export default function StatusFooter({ totals, total }) {
  return (
    <footer className="status-bar">
      <span>
        Showing <strong>{num(totals.count)}</strong> of {num(total)} products
      </span>
      <span>
        Ready <strong>{num(totals.ready)}</strong>
      </span>
      <span>
        Other <strong>{num(totals.other)}</strong>
      </span>
      <span>
        Incoming <strong>{num(totals.incoming)}</strong>
      </span>
    </footer>
  );
}
