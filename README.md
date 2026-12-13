# Meeting Recap → Slack

Paste a meeting transcript, review the action items it finds, post the recap to Slack.

1. **Paste**: plain text, Zoom/Teams/Meet exports (`Name: text`, `[00:01] Name: text`, WebVTT `<v Name>`).
2. **Review**: each item shows owner, due date, a confidence badge, and the transcript line it came from. Edit, untick, remove, or add items.
3. **Post**: sends to a Slack incoming webhook. The preview matches what Slack will show.

## How extraction works
A rule-based extractor in `public/extract.js`, with no AI API, keys, or per-use cost. It looks for
commitments ("I'll…", "I can take that"), requests ("Daniel, can you…"), assignments
("Sam will…", "Action item: Maya to…") and deadlines ("by Wednesday", "next Friday", "Jan 20").
"Yes, I can do that" replies get the owner of the request they answer. Ambiguous items
are marked medium or low so the reviewer checks them.

## Run
    npm install
    PORT=8080 node server.js
Optional: `SLACK_WEBHOOK_URL` sets a default team channel so reviewers don't need to paste one.

## Deliberately left out
No accounts, no database, no stored transcripts, no integrations beyond one webhook.

## Google Drive folder step
A second source option: paste a link to a **public** Drive folder (shared to "Anyone with
the link"). The app lists the folder's files (no login needed), you tick which ones to use,
and each document goes through the same extraction and review. Posting sends **one Slack
message per document** (title = document name, or "Meeting — document name" when a meeting
title is set).

- Reads: Google Docs, Slides, Sheets (CSV), plain .txt/.md files — fetched directly from
  Google by the server (`/api/folder`, `/api/document`).
- Skips: PDFs and other binaries, subfolders.
- If a public folder can't be read (Google sometimes blocks the no-key HTML view), open the
  "Folder not showing files?" section and paste a free Drive API key; the app then lists via
  the Drive API v3 instead. The key is kept in your browser only.


## Docs
- [Design notes](docs/DESIGN.md) — problem framing, the "rules not a model" decision,
  architecture, extraction rules, what was deliberately left out, and testing.
