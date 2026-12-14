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
  if (h.includes('vnd.google-apps.document') || h.includes('google doc') || h.includes('document')) return 'doc';
  if (h.includes('vnd.google-apps.presentation') || h.includes('presentation') || h.includes('slide')) return 'slides';
  if (h.includes('vnd.google-apps.spreadsheet') || h.includes('sheet') || h.includes('spreadsheet')) return 'sheet';
  if (h.includes('text') || h.includes('markdown') || h.includes('rtf') || h.includes('csv')) return 'text';
  if (h.includes('pdf')) return 'pdf';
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
  const marker = '<div class="flip-entry"';
  let idx = 0;
  while ((idx = html.indexOf(marker, idx)) !== -1) {
    const next = html.indexOf(marker, idx + marker.length);
    const chunk = html.slice(idx, next === -1 ? html.length : next);
    idx = next === -1 ? html.length : next;
    const idm = chunk.match(/id="entry-([A-Za-z0-9_-]+)"/);
    if (!idm) continue;
    const title = chunk.match(/<div class="flip-entry-title">([^<]*)<\/div>/);
    if (!title || !title[1].trim()) continue;
    const mime = chunk.match(/drive-thirdparty\.googleusercontent\.com\/16\/type\/([^"]+)/);
    const alt = chunk.match(/<img src="https:\/\/lh3\.googleusercontent\.com[^>]*alt="([^"]*)"/);
    out.push({
      id: idm[1],
      name: decodeEntities(title[1].trim()),
      hint: (mime && mime[1]) || (alt && alt[1]) || '',
    });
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
      if (files.length) return files.map(f => ({ id: f.id, name: f.name, kind: kindFromHint(f.hint) || (/\.(txt|md|vtt|srt|csv)$/i.test(f.name) ? 'text' : '') }));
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

function isReadableText(ct, head) {
  // Text content types are fine unless it is an HTML page.
  if (/^text\/(?!html)/.test(ct)) return true;
  if (/^application\/(json|xml|csv)/.test(ct)) return true;
  // Google serves plain uploads (txt, md, code) as octet-stream; accept them
  // unless the body is really an HTML page (or a virus-scan warning page).
  if (ct === 'application/octet-stream') return !/^<!doctype html|^<html|^\s*<img/i.test(String(head || ''));
  return false;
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
      const head = buf.toString('utf8').slice(0, 400);
      if (!isReadableText(ct, head)) { lastErr = new Error('not text'); continue; }
      return buf.toString('utf8').slice(0, 250_000);
    } catch (e) { lastErr = e; }
  }
  if (lastErr && lastErr.message === 'private') throw new Error('This document is not shared to “Anyone with the link”.');
  throw new Error('Could not read this file (only Docs, Slides, .txt and .md are supported).');
}
