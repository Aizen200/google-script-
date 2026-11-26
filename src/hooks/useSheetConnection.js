import { useCallback, useState } from 'react';

const STORAGE_KEY = 'lqs-sheet-connection-v1';

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return v?.spreadsheetId ? v : null;
  } catch {
    return null;
  }
}

/**
 * The user's attached spreadsheet, persisted in localStorage so returning
 * users reload it automatically (after signing in to Google).
 *
 * connection: { spreadsheetId, range, gid, title, tabTitle, connectedAt } | null
 *   range '' means "auto" — the tab from gid, else the first visible tab.
 */
export function useSheetConnection() {
  const [connection, setConnection] = useState(read);

  const save = useCallback((c) => {
    const value = {
      spreadsheetId: c.spreadsheetId,
      range: c.range ?? '',
      gid: c.gid ?? null,
      title: c.title ?? null,
      tabTitle: c.tabTitle ?? null,
      connectedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch {
      /* storage unavailable — connection lasts for this visit only */
    }
    setConnection(value);
  }, []);

  /** Keeps the cached title/tab in sync with what the last load found. */
  const updateLabels = useCallback((title, tabTitle) => {
    setConnection((c) => {
      if (!c || (c.title === title && c.tabTitle === tabTitle)) return c;
      const next = { ...c, title, tabTitle };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setConnection(null);
  }, []);

  return { connection, save, clear, updateLabels };
}
