import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILE_ID_RE, FOLDER_RE, listViaScrape, listViaApi, fetchDocumentText } from './folder.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 8080;
// Optional: a team-wide default webhook set at deploy time. Never sent to the browser.
const DEFAULT_WEBHOOK = process.env.SLACK_WEBHOOK_URL || '';
const SLACK_HOOK_RE = /^https:\/\/hooks\.slack\.com\/(?:services|workflows|triggers)\/[A-Za-z0-9/_-]+$/;

app.disable('x-powered-by');
app.use(express.json({ limit: '300kb' }));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

app.get('/api/config', (_req, res) => res.json({ hasDefaultWebhook: Boolean(DEFAULT_WEBHOOK) }));
app.get('/healthz', (_req, res) => res.send('ok'));

// List files in a public Google Drive folder. No auth required when the folder is
// shared "Anyone with the link"; an optional free API key makes it more reliable.
app.get('/api/folder', async (req, res) => {
  const raw = String(req.query.url || '').trim();
  const key = String(req.query.key || '').trim();
  let m = raw.match(FOLDER_RE);
  const id = m ? m[1] : (FILE_ID_RE.test(raw) ? raw : null);
  if (!id) return res.status(400).json({ ok: false, error: 'That does not look like a Google Drive folder link.' });
  try {
    const files = key ? await listViaApi(id, key) : await listViaScrape(id);
    if (!files.length) return res.status(404).json({ ok: false, error: 'That folder looks empty, or it is not shared to "Anyone with the link".' });
    return res.json({ ok: true, files: files.slice(0, 60) });
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.message || 'Could not read the folder.', needsKey: !key });
  }
});

// Fetch one public file's text. Only Google file ids and known read paths are allowed.
app.post('/api/document', async (req, res) => {
  const { id, kind } = req.body || {};
  if (!FILE_ID_RE.test(String(id || ''))) return res.status(400).json({ ok: false, error: 'Bad file id.' });
  const k = ['doc', 'slides', 'sheet', 'text', ''].includes(kind) ? kind : '';
  try {
    const text = await fetchDocumentText(String(id), k);
    if (!text.trim()) return res.status(404).json({ ok: false, error: 'The document is empty.' });
    res.json({ ok: true, text });
  } catch (e) {
    res.status(502).json({ ok: false, error: e.message || 'Could not read the document.' });
  }
});

// Browsers can't post to Slack webhooks directly (CORS), so the server relays.
// Only Slack webhook URLs are accepted, so this can't be used to reach anything else.
app.post('/api/post', async (req, res) => {
  const { url, text, blocks } = req.body || {};
  const target = url ? String(url).trim() : DEFAULT_WEBHOOK;
  if (!target) return res.status(400).json({ ok: false, error: 'Add a Slack webhook URL.' });
  if (url && !SLACK_HOOK_RE.test(target)) return res.status(400).json({ ok: false, error: 'Only Slack incoming-webhook URLs are allowed.' });
  if (typeof text !== 'string' || !text.trim() || text.length > 40000) return res.status(400).json({ ok: false, error: 'Message is empty or too long.' });
  if (blocks !== undefined && (!Array.isArray(blocks) || blocks.length > 50)) return res.status(400).json({ ok: false, error: 'Invalid message blocks.' });

  try {
    const r = await fetch(target, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, blocks }),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    const body = (await r.text()).slice(0, 300);
    if (!r.ok) {
      const reason = { invalid_token: 'that webhook was revoked or is wrong', no_service: 'that webhook was removed in Slack', channel_not_found: 'the channel no longer exists', invalid_blocks: 'Slack rejected the message format' }[body] || body || 'unknown error';
      return res.status(502).json({ ok: false, error: `Slack said ${r.status}: ${reason}` });
    }
    console.log(`posted recap (${text.length} chars)`);
    res.json({ ok: true });
  } catch (err) {
    console.error('post failed:', err.message);
    res.status(502).json({ ok: false, error: 'Could not reach Slack. Try again.' });
  }
});

app.listen(PORT, () => console.log(`meeting-recap listening on ${PORT}`));
