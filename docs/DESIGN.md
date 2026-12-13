# Meeting Action Items → Slack — Design Notes

*Single-purpose tool: transcript (or public Google Drive folder) → extract action items
and owners → human review → one recap post to Slack. Deliberately not a platform.*

## 1. Problem and constraint

> "We're wasting time manually pulling action items from meeting notes and sending
> Slack recaps. I want a simple tool that can take a transcript, identify action items
> and owners, let someone quickly review it, and post the final update into Slack.
> Keep it lean. Don't let this turn into a massive platform."

The measurable problem is **manual transcription of notes into a Slack recap** — copying
each commitment, its owner, and its deadline. The non-negotiable constraint is **lean**:
no user accounts, no database, no background jobs, no integration sprawl, nothing that
turns into a product to maintain.

## 2. Core design decision: rules, not a model

Extraction is a **deterministic rule-based pipeline** running in the browser. No LLM API,
no keys, no per-meeting cost, transcripts never leave the user's machine.

The human-review step exists precisely because rules are imperfect. The tool surfaces a
confidence tag per item (high / medium / low) so the reviewer knows *where* to look, and
every field is editable before anything is posted.

**Why this stays lean:** a hosted model would add cost, latency, an API key to manage, and
privacy questions about transcripts. Rules are free, fast, and auditable — and for a
bounded sentence pattern ("I'll X", "Sam will X", "can you X by Friday") they are good
enough, with the review step as the safety net.

## 3. Architecture

```
┌──────────────────────────── Browser ───────────────────────────┐
│  Step 1: Input                      extract.js (rules, client) │
│    ┌──────────────┐   ┌─────────────┐   ┌────────────────────┐ │
│    │ Paste text   │   │ Drive folder│──>│ list files + type  │ │
│    │ (txt, Zoom,  │   │ (public)    │   │ (doc/slides/sheet)│ │
│    │ Meet, VTT)   │   └──────┬──────┘   └────────┬───────────┘ │
│    └──────┬───────┘          │                  │              │
│           └─────────┬────────┘                  │              │
│                     ▼                          ▼               │
│           parseTranscript ──────────── fetch document text     │
│                     ▼                          │               │
│           extractActionItems                    │               │
│                     ▼                          ▼               │
│  Step 2: Review — edit owners/tasks/due, tick/un-tick, add     │
│                     ▼                                          │
│  Step 3: buildSlackMessage → live preview → post               │
└──────────────────────────┬─────────────────────────────────────┘
                           │ /api/post (server relay; webhook-URL only)
                           ▼
                     Slack webhook
```

Server (Node/Express, one dependency) does exactly three jobs:

| Endpoint | Job |
|---|---|
| `GET /api/folder` | List a **public** Drive folder: parse Google's public embedded-folder view; optional free Drive API key fallback |
| `POST /api/document` | Fetch one public file's text (Google Docs/Slides/Sheets/.txt/.md) — file-id only, fixed export URLs |
| `POST /api/post` | Relay to a Slack incoming webhook (URL allow-listed; default channel optional via env) |

Everything else runs in the browser. The server keeps no state.

## 4. Extraction rules (public/extract.js)

- **parseTranscript** — normalizes Zoom (`Name` + timestamp line), Meet/Teams exports
  (`[00:01] Name: text`), WebVTT (`<v Name>`), Otter/plain lines. Collects speakers.
- **Speaker commit** — `I'll…`, `I can take…`, `let me…`, `I'm on it…` → owner = speaker.
- **Request** — `Daniel, can you…`, `could you…`, `please…` → owner = addressee.
- **Third-party assignment** — `Sam will…`, `Sam to…`, `Priya owns…`.
- **Team need** — `we need to…`, `someone needs to…` → unassigned, flagged.
- **Reply resolution** — `Sure, will do`, `Yep, I can do that` immediately after a request
  → owner = the person who replied.
- **Deadlines** — `by Wednesday`, `next Friday`, `end of day`, `Jan 20`, `20th of January`,
  `12/05` (only phrases, never arbitrary numbers).
- **Confidence** — high when commitment/request/assignment is explicit and the object is
  concrete; medium when the object is a pronoun (`send them`) or implied; low for guesses
  that the reviewer must confirm.
- **Noise filter** — hedges and non-actions (`I think…`, `I mean…`, `let you know`).
- **Dedup** — same task + owner within a document collapses to one item.

## 5. Human review: the lean safety net

Every item shows its source sentence, owner dropdown (speakers only + free text), due
field, confidence badge, and an include checkbox. Add, edit, untick, delete. The Slack
preview re-renders live and is byte-for-byte what gets posted. Nothing is posted without
a click.

## 6. Google Drive folder source

- Paste a folder link shared to **Anyone with the link**; the server lists it without
  login (public embedded-folder HTML; Google API key optional and more reliable).
- Readable: Google Docs, Slides, Sheets (CSV), `.txt`, `.md`. Skipped: PDFs, binaries,
  subfolders.
- Each selected document runs the same extractor; review is grouped by document; posting
  sends **one Slack message per document**.

## 7. Slack output

Block Kit header (`Meeting recap: <title>`), context line (date · N action items),
optional note, then the item list:

```
• *Daniel Ortiz* — Chase legal and get sign-off  _(due Wednesday)_
• *Priya Nair* — Send them to Maya for review  _(due end of day)_
```

Long lists are chunked to Slack's 3000-char section cap.

## 8. What was left out (and why)

| Thing | Status | Reason |
|---|---|---|
| LLM/AI extraction | out | cost, latency, keys, privacy; rules + review cover the pattern |
| User accounts / auth | out | one reviewer, one channel; the webhook is the channel identity |
| Database / history | out | nothing server-side to store; repeat visits are stateless |
| Slack bot app | out | incoming webhooks are the smallest possible surface |
| Scheduling / watching folders | out | explicit request: tool, not platform |
| PDF/audio transcription | out | scope creep; transcript text is the agreed input |

## 9. Testing

- Unit: extractor fixtures (plain, Zoom, VTT, SRT), folder-HTML parser, dedupe, date
  stripping; `node` test script.
- End-to-end (headless Chromium): paste → extract → edit → post; folder → select → extract
  → grouped review → 2 messages posted; mobile 390px no overflow; zero console errors.
- Server probes: bad folder URLs, traversal attempts, non-Slack webhook URLs rejected,
  empty messages rejected, Slack-side errors surfaced verbatim.
- Live Google error paths verified against the deployment (private folder correctly
  reported); a real public-folder happy path and a real Slack workspace post remain the
  two unverified items without the user's real links.

## 10. Run / deploy

```bash
npm install
PORT=8080 node server.js            # open http://localhost:8080
# optional: SLACK_WEBHOOK_URL=... node server.js   # default team channel
```

The deployed instance runs on Node 24 (Alpine), 512 MB, from the same folder, entrypoint
`node server.js`.
