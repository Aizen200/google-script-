/** Typed error for the inventory service, so the UI can react by `code`. */
export class ServiceError extends Error {
  constructor(code, message, { status, detail } = {}) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

/** useErrorMessage → show the thrown message (it carries specifics) instead of the stock copy. */
const COPY = {
  server_unreachable: {
    title: 'Server not running',
    message:
      'The dashboard’s server didn’t answer. Locally, start it with “npm run dev”. Online, check that VITE_API_URL points at the backend and the backend is running.',
  },
  not_shared: { title: 'Sheet isn’t shared', message: '', useErrorMessage: true },
  not_found: { title: 'Spreadsheet not found', message: 'Check the link.', useErrorMessage: true },
  sheet_error: { title: 'Google Sheets error', message: '', useErrorMessage: true },
  not_connected: {
    title: 'No sheet connected',
    message: 'Connect a Google Sheet below to publish the catalogue.',
  },
  admin_not_set: { title: 'Admin password not set', message: '', useErrorMessage: true },
  bad_password: { title: 'Wrong password', message: 'That admin password isn’t right.' },
  locked: { title: 'Admin locked for 15 minutes', message: 'Too many wrong passwords were tried.' },
  no_access: { title: 'Can’t open that spreadsheet', message: '', useErrorMessage: true },
  tab_not_found: { title: 'Tab not found', message: '', useErrorMessage: true },
  invalid_input: { title: 'That doesn’t look like a Google Sheet link', message: '', useErrorMessage: true },
  empty_sheet: { title: 'No product rows found', message: 'The sheet has no rows the dashboard can read.', useErrorMessage: true },
  network: {
    title: 'Couldn’t reach the server',
    message: 'Check your connection and try again. If the server was asleep, it can take up to a minute to wake up.',
  },
};

export function describeError(err) {
  const base = COPY[err?.code];
  if (!base) return { code: err?.code, title: 'Something went wrong', message: err?.message || 'Unknown error.' };
  return { code: err.code, title: base.title, message: base.useErrorMessage && err.message ? err.message : base.message };
}
