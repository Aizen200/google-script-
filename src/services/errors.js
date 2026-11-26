/** Typed error for everything Google-related, so the UI can react by `code`. */
export class GoogleServiceError extends Error {
  constructor(code, message, { status, detail } = {}) {
    super(message);
    this.name = 'GoogleServiceError';
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

/**
 * action → what the primary recovery button should do:
 *   connect | reconnect | switch_account | change_sheet | retry | null
 * useErrorMessage → show the thrown message (it carries specifics) instead of the stock copy.
 */
const COPY = {
  unconfigured: {
    title: 'Google sign-in isn’t configured',
    message: 'Set VITE_GOOGLE_CLIENT_ID in your .env file and restart the dev server.',
    action: null,
  },
  gis_load_failed: {
    title: 'Couldn’t load Google sign-in',
    message: 'Check your connection or allow accounts.google.com in your content blocker, then reload.',
    action: null,
  },
  popup_closed: {
    title: 'Sign-in cancelled',
    message: 'The Google window was closed before access was granted.',
    action: 'connect',
  },
  popup_blocked: {
    title: 'Pop-up blocked',
    message: 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.',
    action: 'connect',
  },
  scope_denied: {
    title: 'Sheets access wasn’t granted',
    message: 'When Google asks, tick “See all your Google Sheets spreadsheets” so the dashboard can read your sheet.',
    action: 'connect',
  },
  auth_failed: {
    title: 'Google sign-in failed',
    message: 'Google returned an error during sign-in.',
    action: 'connect',
    useErrorMessage: true,
  },
  unauthorized: {
    title: 'Google session expired',
    message: 'Reconnect Google to keep your sheet live.',
    action: 'reconnect',
  },
  forbidden: {
    title: 'No access to this spreadsheet',
    message:
      'The signed-in Google account can’t open this sheet. Ask the owner to share it with you, or switch to an account that has access.',
    action: 'switch_account',
  },
  api_disabled: {
    title: 'Google Sheets API is disabled',
    message: 'Enable the Google Sheets API in the Google Cloud project that owns this OAuth client ID.',
    action: null,
  },
  not_found: {
    title: 'Spreadsheet not found',
    message: 'Check the URL or ID — the sheet may have been deleted, or the link is mistyped.',
    action: 'change_sheet',
  },
  bad_range: {
    title: 'Tab or range not found',
    message: 'The sheet tab or range doesn’t exist. Pick a tab from the list or fix the range.',
    action: 'change_sheet',
    useErrorMessage: true,
  },
  invalid_input: {
    title: 'That doesn’t look like a Google Sheet',
    message: 'Paste the full URL (docs.google.com/spreadsheets/d/…) or the spreadsheet ID.',
    action: null,
    useErrorMessage: true,
  },
  empty_sheet: {
    title: 'No product rows found',
    message: 'The sheet has no rows the dashboard can read.',
    action: 'change_sheet',
    useErrorMessage: true,
  },
  rate_limited: {
    title: 'Too many requests',
    message: 'Google is rate-limiting requests. Wait a minute, then retry.',
    action: 'retry',
  },
  network: {
    title: 'Network error',
    message: 'Couldn’t reach Google. Check your connection and retry.',
    action: 'retry',
  },
};

export function describeError(err) {
  const base = COPY[err?.code];
  if (!base) {
    return { code: err?.code, title: 'Something went wrong', message: err?.message || 'Unknown error.', action: 'retry' };
  }
  return {
    code: err.code,
    title: base.title,
    message: base.useErrorMessage && err.message ? err.message : base.message,
    action: base.action,
  };
}
