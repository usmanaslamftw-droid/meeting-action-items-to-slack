# Product Requirements Document — Meeting Action Items → Slack

## 1. Summary
A lean web tool: paste a transcript or paste a public Google Drive folder link → review extracted action items per document → post a Slack message per document.

## 2. User flow
1. **Add source** — paste a transcript, or paste a public Drive folder link.
2. **Pick documents** (folder mode) — select which files to read; Docs/Slides/Sheets/txt/md are readable, PDFs and images are listed but skipped.
3. **Review** — extracted items are grouped by document, each with text, owner, and due date; edit, add, or remove items.
4. **Post** — one Slack message per document via the webhook URL stored in the browser.

## 3. Functional requirements

| # | Requirement |
|---|---|
| F1 | Extract action items from pasted text (txt, markdown, .vtt) |
| F2 | List files in a public Google Drive folder |
| F3 | Read text from Docs, Slides, Sheets, txt, md; skip PDFs/images |
| F4 | Group extracted items per document with owner + due date where found |
| F5 | Manual review: edit, add, remove items before posting |
| F6 | Post one Slack message per document (title = document name) |
| F7 | Store webhook URL and last folder link in browser localStorage only |
| F8 | Show clear errors (e.g. folder not public, webhook invalid) |

## 4. Non-functional requirements
- **Cost:** free to run — no API keys, no per-meeting charge.
- **Privacy:** transcripts never leave the browser; only the reviewed summary is sent to Slack.
- **Portability:** runs as a single Node server; also serves a sample transcript.
- **Reliability:** 10s Slack timeout, message size and block-count caps.

## 5. Acceptance criteria
- [ ] Paste transcript → items extracted with owners/due dates
- [ ] Folder mode: 26-file real Drive folder lists and reads readable files
- [ ] Items can be edited/removed before posting
- [ ] Posting succeeds with a valid webhook; invalid webhook shows a clear error
- [ ] Works on a phone-sized screen with no overflow
