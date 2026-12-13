# Design: Meeting Action Items → Slack

## Why it exists

After a meeting, someone has to reread the notes, pull out who promised what, and write a Slack recap. It takes 10–20 minutes, and items get missed. This tool does the first draft in seconds. A person checks it, then posts it.

The brief said "keep it lean", so the tool does one job:

| Left out | Why |
|---|---|
| AI model | Costs money per meeting, needs an API key, sends transcripts to a third party |
| Accounts, database | One reviewer posts to one channel; nothing needs saving |
| Slack bot | An incoming webhook is enough to post a message |
| Scheduling, folder watching | A person starts each run |

Running cost is close to zero: one small Node server, no paid APIs.

## How it runs

1. **Input.** Paste a transcript, or paste a public Google Drive folder link and tick the documents to read.
2. **Review.** The tool lists each action item with an owner, a due date, the sentence it came from, and a confidence tag (high, medium, low). The reviewer can edit, untick, delete or add items. A preview shows exactly what Slack will get.
3. **Post.** One click sends the recap to a Slack channel. A Drive folder sends one message per document.

Example from the built-in sample:

> Maya: Daniel, can you chase legal and get sign-off by Wednesday?
> Daniel: Sure, will do.

becomes `• Daniel Ortiz — Chase legal and get sign-off (due Wednesday)`.

## Technical details

```
Browser: input → extract.js (rules) → review → preview
   │
Server (Node + Express):
   /api/folder    list a public Drive folder
   /api/document  read one Drive file as text
   /api/post      forward the message to a Slack webhook
```

**Extraction** (`public/extract.js`, runs in the browser). Each line is split into speaker and text; it understands `Name: text`, timestamps, Zoom exports and WebVTT. Each sentence is then checked against five patterns:

| Pattern | Example | Owner |
|---|---|---|
| Promise | "I'll send the deck" | Speaker |
| Request | "Daniel, can you…" | Person named, or whoever replies "sure" |
| Assignment | "Sam will…", "Action item: Maya to…" | Person named |
| Team need | "We need to…" | Unassigned, tagged low |
| Deadline | "by Friday", "next week", "Jan 20" | Fills the due field |

Duplicate items are merged. Items that refer to "it" or "them" drop to medium, so the reviewer fixes the wording.

**Drive folders** (`folder.js`). The server reads Google's public embedded folder page, so no login is needed if the folder is shared to "Anyone with the link". Docs, Slides and Sheets are downloaded through Google's export links; `.txt` and `.md` files through the direct download link. PDFs and images are skipped. A free Drive API key can be added as a fallback.

**Slack posting.** Browsers can't call Slack webhooks directly, so the server forwards the message. It only accepts `https://hooks.slack.com/...` URLs, caps size and block count, and times out after 10 seconds. A default channel can be set with the `SLACK_WEBHOOK_URL` setting.

**Storage.** The server stores nothing. The browser remembers the webhook URL, last folder link and optional API key in local storage.

## Testing and limits

- Tested in a headless browser: paste, Drive folder, editing, posting (to a fake Slack endpoint), and phone-sized screens. No console errors.
- A real public Drive folder lists and reads correctly.
- Not yet tested: a post to a real Slack workspace.
- The rules are tuned for English meeting language. They miss indirect phrasing such as "it would be great if someone…", which is why review comes before posting.
