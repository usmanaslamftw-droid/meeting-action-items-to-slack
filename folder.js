// Google Drive public-folder helpers: list files and fetch text, no auth required.

const FILE_ID_RE = /^[A-Za-z0-9_-]{10,160}$/;
const FOLDER_RE = /drive\.google\.com\/(?:drive\/)?(?:u\/\d+\/)?folders\/([A-Za-z0-9_-]+)/;

export { FILE_ID_RE, FOLDER_RE };

export async function fetchBytes(url, maxBytes = 2_000_000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, redirect: 'follow' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > maxBytes) throw new Error('too large');
    return { ct: r.headers.get('content-type') || '', buf };
  } finally { clearTimeout(t); }
}

function decodeEntities(s) {
  return String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
}

export function kindFromHint(hint) {
  const h = String(hint).toLowerCase();
  if (h.includes('google doc') || h.includes('word')) return 'doc';
  if (h.includes('google slide') || h.includes('presentation')) return 'slides';
  if (h.includes('sheet') || h.includes('spreadsheet') || h.includes('csv')) return 'sheet';
  if (h.includes('text') || h.includes('markdown') || h.includes('rtf')) return 'text';
  return '';
}
export function kindFromMime(m) {
  if (m === 'application/vnd.google-apps.document') return 'doc';
  if (m === 'application/vnd.google-apps.presentation') return 'slides';
  if (m === 'application/vnd.google-apps.spreadsheet') return 'sheet';
  if (/^(text\/plain|text\/markdown|text\/csv|application\/rtf|application\/json)/.test(m)) return 'text';
  if (m === 'application/pdf') return 'pdf';
  return '';
}

// The public "embedded folder view" page is plain HTML (used by sites embedding
// Drive folders). Main folder page as fallback. Both are parseable without a key.
export function parseFolderHtml(html) {
  const out = [];
  const re = /<a([^>]*)href="(?:https:\/\/drive\.google\.com\/)?(?:file\/d\/([A-Za-z0-9_-]+)\/view|open\?id=([A-Za-z0-9_-]+))[^"]*"([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const id = m[2] || m[3];
    const attrs = (m[1] || '') + (m[4] || '');
    const inner = m[5];
    const aria = attrs.match(/aria-label="([^"]+)"/i) || inner.match(/aria-label="([^"]+)"/i);
    const title = inner.match(/title="([^"]+)"/i);
    const name = (aria && aria[1]) || (title && title[1]) || '';
    if (!name) continue;
    const info = inner.match(/class="flip-entry-info"[^>]*>([^<]{0,80})</i);
    out.push({ id, name: decodeEntities(name).trim(), hint: info ? decodeEntities(info[1]).trim() : '' });
  }
  const seen = new Set();
  return out.filter(f => !seen.has(f.id) && seen.add(f.id));
}

export async function listViaScrape(id) {
  const urls = [
    `https://drive.google.com/embeddedfolderview?id=${id}#list`,
    `https://drive.google.com/drive/folders/${id}`,
  ];
  let lastErr = null;
  for (const url of urls) {
    try {
      const { buf } = await fetchBytes(url, 4_000_000);
      const files = parseFolderHtml(buf.toString('utf8'));
      if (files.length) return files.map(f => ({ id: f.id, name: f.name, kind: kindFromHint(f.hint) }));
      lastErr = new Error('folder has no visible files');
    } catch (e) {
      lastErr = e.message === 'HTTP 404'
        ? new Error('This folder is not public or does not exist. In Google Drive, share it to “Anyone with the link” and try again.')
        : e;
    }
  }
  throw lastErr || new Error('Could not read the folder.');
}

export async function listViaApi(id, key) {
  const q = encodeURIComponent(`'${id}' in parents and trashed=false`);
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=100&fields=files(id,name,mimeType)&key=${encodeURIComponent(key)}`;
  const { buf } = await fetchBytes(url, 500_000);
  let j;
  try { j = JSON.parse(buf.toString('utf8')); } catch { throw new Error('Google returned something unreadable.'); }
  if (j.error) throw new Error((j.error.message || 'Google API rejected the key.').slice(0, 200));
  return (j.files || []).map(f => ({ id: f.id, name: String(f.name || ''), kind: kindFromMime(f.mimeType || '') }));
}

const DOC_EXPORT = id => `https://docs.google.com/document/d/${id}/export?format=txt`;
const SLIDES_EXPORT = id => `https://docs.google.com/presentation/d/${id}/export?format=txt`;
const SHEET_EXPORT = id => `https://docs.google.com/spreadsheets/d/${id}/export?format=csv`;
const UC_DOWNLOAD = id => `https://drive.google.com/uc?export=download&id=${id}`;

function isReadableText(ct) {
  return /^text\/(?!html)/.test(ct) || /^application\/(json|xml|csv)/.test(ct);
}

export async function fetchDocumentText(id, kind) {
  const attempts = [];
  if (kind === 'doc' || kind === '') attempts.push({ u: DOC_EXPORT(id) });
  if (kind === 'slides' || kind === '') attempts.push({ u: SLIDES_EXPORT(id) });
  if (kind === 'sheet' || kind === '') attempts.push({ u: SHEET_EXPORT(id) });
  if (kind === 'text' || kind === '') attempts.push({ u: UC_DOWNLOAD(id) });
  let lastErr = null;
  for (const a of attempts) {
    try {
      const { ct, buf } = await fetchBytes(a.u, 700_000);
      if (!isReadableText(ct)) { lastErr = new Error('not text'); continue; }
      return buf.toString('utf8').slice(0, 250_000);
    } catch (e) { lastErr = e; }
  }
  if (lastErr && lastErr.message === 'private') throw new Error('This document is not shared to “Anyone with the link”.');
  throw new Error('Could not read this file (only Docs, Slides, .txt and .md are supported).');
}
