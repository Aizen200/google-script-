/**
 * Turns photo / video links from a sheet into something the browser can show.
 *
 * Photos: any https image URL, or a Google Drive share link (the file must be
 *         shared as "Anyone with the link" for the image to load).
 * Videos: YouTube, Vimeo, Google Drive, or a direct .mp4 / .webm / .mov link.
 *         Anything else is shown as an "Open video" link.
 */

const isUrl = (v) => /^https?:\/\/\S+$/i.test(String(v ?? '').trim());

/** Splits a cell that may hold several links (comma, space, newline, ; or | separated). */
export function splitUrls(value) {
  return String(value ?? '')
    .split(/[\s,;|]+/)
    .map((s) => s.trim())
    .filter(isUrl);
}

function driveFileId(url) {
  return url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=|thumbnail\?(?:.*&)?id=)([a-zA-Z0-9_-]+)/)?.[1] ?? null;
}

/** Image URL the browser can render (Drive share links → Drive thumbnail endpoint). */
export function toImageUrl(value) {
  const s = String(value ?? '').trim();
  if (!isUrl(s)) return null;
  const id = driveFileId(s);
  return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w1600` : s;
}

/**
 * @returns {{ kind: 'youtube'|'vimeo'|'drive'|'file'|'link', url: string, src: string, thumb: string|null }}
 */
export function toVideo(value) {
  const url = String(value ?? '').trim();

  const yt = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (yt) {
    return {
      kind: 'youtube',
      url,
      src: `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0`,
      thumb: `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`,
    };
  }

  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) return { kind: 'vimeo', url, src: `https://player.vimeo.com/video/${vimeo[1]}`, thumb: null };

  const drive = driveFileId(url);
  if (drive) {
    return {
      kind: 'drive',
      url,
      src: `https://drive.google.com/file/d/${drive}/preview`,
      thumb: `https://drive.google.com/thumbnail?id=${drive}&sz=w400`,
    };
  }

  if (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url)) return { kind: 'file', url, src: url, thumb: null };

  return { kind: 'link', url, src: url, thumb: null };
}
