# Meeting Action Items to Slack

A small web tool that turns a meeting transcript into a reviewed list of action items and posts it to a Slack channel.

- **Live app:** https://action-recap.apps.argus.hermessi.com/ (currently visible only to the owner)
- **Code:** this repository
- **Size:** about 1,000 lines of code in total, with one library (Express)

This document has three parts:

1. **The business side:** what problem the tool solves, who it is for, and why it was built this small.
2. **How it runs:** what a person does on screen, step by step, and what happens behind each click.
3. **Technical details:** how the parts are built, how extraction works, how it is kept safe, how it was tested, and what its limits are.

You can read Part 1 without any technical background.

---

## Part 1: The business side

### 1.1 The problem

The request that started this project:

> "We're wasting time manually pulling action items from meeting notes and sending Slack recaps. I want a simple tool that can take a transcript, identify action items and owners, let someone quickly review it, and post the final update into Slack. Keep it lean. Don't let this turn into a massive platform."

After most meetings, someone has to:

1. Read back through the transcript or notes.
2. Find each thing someone agreed to do.
3. Work out who owns it and whether there is a deadline.
4. Type it all into a Slack message in a readable format.
5. Post it to the right channel.

Doing this by hand is slow and easy to put off. When the recap goes out late, or never, people forget what they agreed to, tasks fall through, and the next meeting starts by asking "who was doing that again?"

### 1.2 Who uses it

| Person | What they get |
|---|---|
| **The person who writes the recap** (often a project manager, team lead or meeting organiser) | A draft list of action items in seconds, instead of re-reading the whole transcript. Their job shrinks to checking and correcting. |
| **Everyone who was in the meeting** | A clear, consistent recap in Slack: who does what, by when. |
| **People who missed the meeting** | The outcomes without having to read the full transcript. |

### 1.3 What it does, in one line

**Transcript in, a list of who does what by when, a quick human check, one Slack post out.**

### 1.4 How it saves time

The tool does the slow part (reading and pulling out tasks) and leaves the judgement to a person. Instead of writing a recap from scratch, the reviewer checks a pre-filled list: fixing an owner here, removing a false item there, then clicking Post.

How much time this saves depends on the team, so treat the following as an example rather than a measured result. If writing a recap by hand takes about 10 minutes and checking a pre-filled one takes about 2, a team with 10 recapped meetings a week saves roughly 80 minutes a week. Just as important, the recap goes out straight after the meeting, while people still remember it.

### 1.5 Why it was built small on purpose

The brief said "keep it lean", so every feature had to justify itself. The tool does one job and leaves everything else out.

| Left out | Why |
|---|---|
| **AI / language-model extraction** | An AI service costs money per use, needs an API key to manage, adds waiting time, and means sending meeting content to an outside company. Simple rules plus a human check cover the common cases. See section 3.3. |
| **User accounts and logins** | There is one reviewer and one destination channel. The Slack webhook link decides where the post goes, so accounts would add work without adding value. |
| **A database or history of past recaps** | Slack already keeps the history. Storing transcripts would also create a privacy responsibility. |
| **A full Slack bot** | A bot needs app approval, permissions and token management. An "incoming webhook" (a single link that posts into one channel) is the smallest way to post to Slack. |
| **Automatic watching of folders, or scheduling** | That would turn a tool into a service that runs in the background and needs monitoring. A person runs it when they need it. |
| **Audio transcription or PDF reading** | Meeting tools (Zoom, Meet, Teams, Otter) already produce text transcripts. Reading audio or PDFs would add heavy dependencies for little gain. |

### 1.6 Costs and running it

- **Running cost:** close to zero. It is one small server with no database and no paid APIs.
- **Per-meeting cost:** none. There is no AI service billed per use.
- **Maintenance:** there is little to maintain: one library, no stored data, and no user accounts to support.
- **The main risk:** reading public Google Drive folders relies on a Google web page that is not an official API, so Google could change it (see 3.6). The fallback is a free official Google API key. Pasting a transcript is not affected.

### 1.7 Privacy, in plain terms

- **Pasted transcripts** are read entirely inside the user's own browser. They are never sent to the server.
- **Drive documents** are fetched by the server from Google, passed to the browser, and not kept anywhere.
- **Nothing is stored on the server.** There is no database and there are no log files of content.
- **The Slack webhook link, the folder link and the optional Google key** are remembered only in the user's own browser, so they don't have to be pasted again next time.

### 1.8 Ideas for later (not built)

These are possible next steps if the team finds the tool useful. None of them is built yet, which keeps the current version small.

- Turn owner names into real Slack mentions (@name), so owners get notified.
- Several saved destination channels, chosen from a list.
- An optional AI step that rewrites tasks more cleanly, used only if the team accepts the cost and privacy trade-off.
- Reading Word (.docx) files from Drive.

---

## Part 2: How it runs

### 2.1 The three steps on screen

The page shows three numbered steps at the top: **1 Get a transcript → 2 Review → 3 Post to Slack**.

#### Step 1: Get a transcript (two ways)

**Option A: Paste a transcript**

1. Optionally type a meeting name (for example "Q1 launch sync") and check the date (today's date is filled in).
2. Paste the transcript into the big text box. Supported formats:
   - Plain notes: `Maya: I'll send the deck by Friday`
   - Timestamped exports: `[00:01:10] Maya Chen: ...` (Google Meet, Teams, Otter)
   - Zoom style, where the name and time are on one line and the text on the next
   - Video caption files (WebVTT), which use `<v Maya Chen>` speaker tags
   - Lines marked as action items: `Action item: Maya to book the retro`
3. Click **Find action items**. Clicking **Try a sample** fills in a demo meeting.

**Option B: Google Drive folder**

1. In Google Drive, share the folder as **"Anyone with the link"**.
2. Paste the folder link and click **Fetch folder**.
3. The app lists the files in the folder, each with a type label (Doc, Slides, Sheet, Text, PDF, File). Readable types are ticked by default. PDFs, images and other files are unticked because the app cannot read them.
4. Change the ticks if needed, then click **Extract action items**. The app reads each ticked document one after another and shows progress ("Reading 2 of 5: ...").
5. If a file can't be read, it is skipped and named in a message, and the rest carry on.

If Google refuses to list a folder, a **"Folder not showing files?"** section opens. There you can paste a free Google Drive API key, and the app will try again through Google's official API.

#### Step 2: Review

The review screen is the core of the tool. Each action item is one row with:

- **A tick box:** untick to leave the item out of the post without deleting it.
- **The task text:** editable.
- **The transcript line it came from**, shown underneath, so the reviewer can check it without scrolling the transcript.
- **The owner:** a drop-down of the people who spoke in the meeting, plus "Unassigned".
- **A confidence tag:**
  - **High:** a clear commitment or request ("I'll send the deck").
  - **Medium:** worth a second look, for example when the task says "send *them*" and the reviewer should name what "them" is.
  - **Low:** a guess, such as "we need to..." with no owner. Confirm it or drop it.
- **The due date:** editable free text, for example "Friday".
- **A × button** to delete the item.

Below the list, **+ Add an item** adds one by hand. A summary line shows how many items will be posted and how many still have no owner.

For a Drive folder, the items are grouped under each document's name.

On the right, a **Slack preview** shows exactly what will be posted and updates as you type. There is also an optional **note** box for one line of context, such as a decision that was made.

#### Step 3: Post to Slack

1. Paste a Slack **incoming webhook URL**. To get one, add the "Incoming Webhooks" app in Slack and pick a channel; Slack then gives you a link starting with `https://hooks.slack.com/...`. The browser remembers it for next time.
   - If the app was set up with a default team channel, you can leave this empty.
2. Click **Post to Slack**.
3. The result is one message for a pasted transcript, or **one message per document** for a folder. The status line confirms what was sent, for example "Posted. 2 messages (4 action items) sent to Slack." If something fails partway, it says how many were posted before it stopped, so nothing is posted twice by accident when you retry.

### 2.2 Worked example

The built-in sample transcript (shortened):

```
[00:01:10] Maya Chen: Daniel, can you chase legal and get sign-off by Wednesday?
[00:01:15] Daniel Ortiz: Sure, will do.
[00:02:02] Priya Nair: The onboarding emails are drafted. I'll send them to Maya for review by end of day.
[00:02:30] Maya Chen: Great. We need to update the help center articles before launch.
[00:03:10] Sam Lee: I can take that. I'll update the help center articles by next Friday.
[00:03:45] Maya Chen: Also, could you set up the launch dashboard in Looker?
[00:03:50] Priya Nair: Yep, I can do that.
[00:04:20] Daniel Ortiz: I think the beta feedback was mostly positive.
[00:04:55] Maya Chen: Sam will schedule the customer webinar for the 20th of January.
Action item: Maya to book the retro for after launch.
[00:05:30] Maya Chen: Thanks everyone, I'll see you Monday.
```

What the tool finds:

| Owner | Task | Due | Why |
|---|---|---|---|
| Daniel Ortiz | Chase legal and get sign-off | Wednesday | Maya asked Daniel by name ("Daniel, can you...") |
| Priya Nair | Send them to Maya for review | end of day | Priya said "I'll..." (tagged **medium** because "them" is vague) |
| Sam Lee | Update the help center articles before launch | next Friday | Maya said "we need to..."; Sam then took it on, so the two were merged and Sam became the owner |
| Priya Nair | Set up the launch dashboard in Looker | | Maya asked without a name; Priya answered "Yep, I can do that" |
| Sam Lee | Schedule the customer webinar for the 20th of January | 20th of January | "Sam will..." |
| Maya Chen | Book the retro for after launch | | An explicit "Action item:" line |

What it correctly ignores: "I think the beta feedback was mostly positive" (an opinion) and "I'll see you Monday" (not a task).

The Slack message that gets posted:

```
Meeting recap: Q1 launch sync
Dec 11, 2026  ·  6 action items

Action items
• Daniel Ortiz — Chase legal and get sign-off  (due Wednesday)
• Priya Nair — Send them to Maya for review  (due end of day)
• Sam Lee — Update the help center articles before launch  (due next Friday)
• Priya Nair — Set up the launch dashboard in Looker
• Sam Lee — Schedule the customer webinar for the 20th of January  (due 20th of January)
• Maya Chen — Book the retro for after launch
```

In Slack, owner names appear in bold and due dates in italics. A reviewer would probably change "Send them" to "Send the onboarding emails" before posting, which is exactly what the medium tag is for.

### 2.3 What happens behind each click

| Click | What happens |
|---|---|
| **Find action items** (paste) | The browser runs the extraction rules on the text. No network request is made. |
| **Fetch folder** | The browser asks the server to list the folder. The server fetches Google's public folder page, reads the file names and types out of it, and sends back the list. |
| **Extract action items** (folder) | For each ticked file, the browser asks the server for its text. The server downloads the text from Google, and the browser runs the extraction rules on it. |
| **Typing in the review screen** | Everything updates in the browser, including the Slack preview. No network request is made. |
| **Post to Slack** | The browser sends the finished message to the server, and the server forwards it to the Slack webhook. This hop is needed because browsers are not allowed to post to Slack webhook links directly. |

### 2.4 Running it yourself

You need Node.js 18 or newer (the deployed copy uses Node 24).

```bash
npm install
PORT=8080 node server.js
# then open http://localhost:8080
```

Optional setting:

| Environment variable | Effect |
|---|---|
| `PORT` | The port to listen on (default 8080). |
| `SLACK_WEBHOOK_URL` | A default team channel. Reviewers can then post without pasting a link. The link stays on the server and is never sent to the browser. The browser is only told that a default channel exists. |

### 2.5 Where the live copy runs

The live copy runs on Argus, the company's internal app hosting. It runs on Node 24 with 512 MB of memory, using the same folder as this repository and the start command `node server.js`. Only the owner can open it at the moment; it can be shared with others from Argus. The app sleeps when nobody is using it, so the first visit after a quiet period takes a few seconds to wake it up.

---

## Part 3: Technical details

### 3.1 Architecture

```
┌──────────────────────── Browser (public/) ─────────────────────────┐
│                                                                    │
│  index.html  ── the page: 3 steps, review table, Slack preview     │
│  extract.js  ── the extraction rules + Slack message builder       │
│                                                                    │
│  Paste ──► extractActionItems() ──► review ──► buildSlackMessage() │
│                       ▲                                │           │
└───────────────────────┼────────────────────────────────┼───────────┘
          document text │                                │ message
                        │                                ▼
┌──────────────────── Server (server.js + folder.js) ────────────────┐
│  GET  /api/folder    list a public Drive folder                    │
│  POST /api/document  fetch one file's text from Google             │
│  POST /api/post      forward a message to a Slack webhook          │
│  GET  /api/config    "is there a default channel?" (yes/no)        │
│  GET  /healthz       health check                                  │
└───────────┬─────────────────────────────────────────┬──────────────┘
            ▼                                         ▼
     Google Drive / Docs                        Slack webhook
```

**Key choice:** the extraction runs in the **browser**. The server never sees a pasted transcript and only fetches from Google and forwards to Slack. It keeps no state between requests.

### 3.2 Files

| File | Lines | What it does |
|---|---|---|
| `server.js` | ~80 | Express server: serves the page, plus the Drive and Slack endpoints, with input checks on each. |
| `folder.js` | ~130 | Google Drive helpers: list a public folder, work out file types, download document text. |
| `public/extract.js` | ~245 | Reads transcripts, finds action items, builds the Slack message. Plain JavaScript that runs in the browser and in Node. |
| `public/index.html` | ~535 | The whole user interface: layout, styles and page logic in one file, with no framework and no build step. |
| `public/sample.txt` | 13 | The demo transcript behind "Try a sample". |

There is no build step. The files in `public/` are served exactly as written.

### 3.3 How extraction works

Extraction is a set of **pattern-matching rules** (regular expressions) rather than an AI model. It runs in three stages.

**Stage 1: Read the transcript into "who said what".** `parseTranscript()` goes through the text line by line:

- It skips caption-file clutter such as `WEBVTT`, numbered cue lines and `00:01.000 --> 00:04.000` timing lines.
- It removes leading timestamps such as `[00:01:23]`.
- It finds the speaker from `Name: text`, from `<v Name>` tags, or from a Zoom-style "name and time" line with the text on the next line.
- A line with no speaker is treated as a continuation of the previous speaker's turn.
- Words like "Action item:", "Notes:" or "Agenda:" before a colon are not mistaken for speaker names.

The result is a list of turns, each with a speaker and their text, plus the list of everyone who spoke. That list fills the owner drop-down.

**Stage 2: Find tasks in each sentence.** Each turn is split into sentences, and each sentence is checked against these patterns in order. The first match wins.

| Pattern | Example | Owner becomes | Confidence |
|---|---|---|---|
| Explicit marker | "Action item: Maya to book the retro" | The named person, or nobody | High |
| Request | "Daniel, can you chase legal?" | The person addressed | High if named, medium if not |
| Self-commitment | "I'll send the deck" | The speaker | High |
| Assignment | "Sam will schedule the webinar" | The named person | High if they spoke in the meeting, else medium |
| Team need | "We need to update the FAQ" | Nobody | Low |

Extra rules handle the tricky cases:

- **"Sure, will do":** if a request names nobody and the next speaker replies with an agreement ("Sure", "Yep, I can do that", "On it"), that speaker becomes the owner.
- **Two-person meetings:** an unnamed request goes to the other person.
- **Questions are not commitments:** "Should I send it?" is ignored.
- **Noise filter:** phrases that look like commitments but are not tasks are dropped, such as "I'll be honest", "let me share my screen" and "I'll see you Monday".
- **Vague objects:** if a task contains "it", "them", "that" or "this", confidence drops from high to medium so the reviewer fills in what it refers to.

**Stage 3: Tidy up.**

- **Due dates:** recognised phrases include "by Wednesday", "next Friday", "end of day", "EOD", "tomorrow", "next week", "Jan 20", "20th of January" and "12/05". A deadline phrase such as "by Wednesday" is removed from the task text and moved to the due field. A date that is part of the task itself stays in the text: "Schedule the webinar for the 20th of January" keeps its date.
- **Cleaning:** filler words at the start ("also", "just", "go ahead and") and politeness at the end ("please", "if you can", "thanks") are removed, and the first letter is capitalised.
- **Merging duplicates:** if two items share at least 75% of their meaningful words, they are merged into one. The merged item keeps any owner or due date that either one had. In the sample, this is how "We need to update the help center articles" (no owner, low) and Sam's "I'll update the help center articles" became one item owned by Sam.

**Why rules and not AI?** Rules are free, fast and predictable: the same transcript always gives the same result, and you can point to the exact rule behind any item. Their weakness is phrasing they were not written for. That is why the review step shows confidence tags and the source line, and why nothing is posted without a person clicking Post.

### 3.4 Building the Slack message

`buildSlackMessage()` creates two versions of the same message:

1. **Block Kit blocks** (Slack's layout format): a header ("Meeting recap: ..."), a small grey line with the date and the number of items, the optional note, then the action-item list.
2. **Plain text** with the same content. Slack uses it for notifications and for older apps that can't show blocks.

Slack limits one text section to 3,000 characters, so long lists are split across several sections at about 2,900 characters each. For a Drive folder, one message is built per document, titled with the meeting name and document name.

### 3.5 Server endpoints and their safety checks

The server makes outgoing requests to the internet, so each endpoint only accepts tightly limited input. This stops anyone from using it to reach other websites.

**`POST /api/post`: forward to Slack**

- It only accepts links that match `https://hooks.slack.com/services/...`, `/workflows/...` or `/triggers/...`. Any other link is refused.
- It does not follow redirects, so a Slack link can't bounce the request somewhere else.
- It gives Slack 10 seconds to answer.
- The message is limited to 40,000 characters and 50 blocks.
- Slack's error codes become plain messages, for example `invalid_token` becomes "that webhook was revoked or is wrong".

**`GET /api/folder`: list a Drive folder**

- It only accepts a `drive.google.com/.../folders/<id>` link or a bare folder ID made of letters, digits, `-` and `_`.
- The server builds the Google address itself from the ID, so the user can't make it fetch an arbitrary address.
- It returns at most 60 files.

**`POST /api/document`: get one file's text**

- It only accepts a file ID of 10 to 160 letters, digits, `-` or `_`.
- It only uses fixed Google export addresses (see 3.6).
- Each download has a 15-second time limit and a 700 KB size limit, and the text is cut at 250,000 characters.

**Across the whole server:** request bodies are limited to 300 KB, and the `x-powered-by` header is turned off. The page escapes all text before showing it, so a transcript containing HTML or script tags is displayed as plain text and never run.

### 3.6 How Google Drive reading works

**Listing a folder.** Google has a public "embedded folder view" page (`drive.google.com/embeddedfolderview?id=...`) that websites use to show a folder's contents. It is plain HTML and needs no login for folders shared as "Anyone with the link". The server downloads that page and reads each file entry:

- **ID:** from `id="entry-<fileId>"`
- **Name:** from the `flip-entry-title` element
- **Type:** from the file-type icon address, which contains the file's MIME type (for example `application/vnd.google-apps.presentation` means Google Slides, and `application/pdf` means PDF)

The first version of this parser was written against an assumed page layout and found no files in a real folder. It was rewritten against Google's actual page and then confirmed on a real shared folder: 26 files were listed with their types.

If this page fails, and the user has supplied a Google API key, the server uses the official **Drive API v3** (`files.list`) instead. That route is the more reliable one.

**Reading a file.** Each file type uses Google's export address:

| Type | Address used | Format returned |
|---|---|---|
| Google Doc | `docs.google.com/document/d/<id>/export?format=txt` | Plain text |
| Google Slides | `docs.google.com/presentation/d/<id>/export?format=txt` | Plain text of all slides |
| Google Sheet | `docs.google.com/spreadsheets/d/<id>/export?format=csv` | CSV |
| Uploaded text file (.txt, .md) | `drive.google.com/uc?export=download&id=<id>` | The file itself |

One detail took real testing to find. Google sends uploaded text files with the generic type `application/octet-stream` ("some bytes") instead of `text/plain`. The server therefore also accepts that type, but checks the first few hundred characters and rejects anything that is really an HTML page, such as Google's "can't scan for viruses" warning page.

**Weak point:** the embedded folder view is not an official API, so Google could change it without notice. If listing breaks, the API-key route still works, and pasting a transcript is unaffected.

### 3.7 What the browser remembers

Saved in the browser's local storage, on that computer only:

| Key | What it holds |
|---|---|
| `meeting-recap-webhook` | The last Slack webhook link used |
| `meeting-recap-folder` | The last Drive folder link |
| `meeting-recap-drive-key` | The optional Google API key |

Transcripts and action items are not saved. Reloading the page starts fresh.

### 3.8 How it was tested

| What | How | Result |
|---|---|---|
| Extraction rules | Ran against the sample transcript, a caption-file (WebVTT) transcript and edge cases (pronouns, dates in tasks, questions, duplicates) | Expected items, owners and dates |
| Folder page parser | Tested on a copy of Google's page layout, then on a real shared folder | 26 of 26 files listed with correct types |
| Document reading | Real Google Slides file and real uploaded text files | Text read correctly; PDFs and images rejected cleanly |
| Full paste flow | Automated browser (headless Chromium): paste, extract, edit, post to a fake Slack server | Correct message received, no page errors |
| Full folder flow | Automated browser with Google responses simulated: list, select, extract, grouped review, post | Two messages posted (one per document), no page errors |
| Phone layout | Automated browser at 390 px wide | No sideways scrolling |
| Safety checks | Direct requests with non-Slack links, internal network addresses, bad IDs and empty messages | All refused with clear messages |
| Live deployment | Requests against the published app | Folder listing works from the live server |

**Not yet verified:** a post into a real Slack workspace, because no real webhook link has been used yet. Real Slack did reject a made-up webhook link with its normal error, which shows the request reaches Slack. Pasting a real link and clicking Post is the last check.

There is no automated test suite in the repository yet. The tests above were run during development. A small `node --test` file for the extraction rules would be the first thing to add.

### 3.9 Known limits

- **English only.** The rules look for English phrases.
- **Unusual phrasing gets missed.** "Ball's in your court, Sam" will not be found. The reviewer can add it with **+ Add an item**.
- **Owners are plain names, not Slack mentions,** so nobody gets a notification. The owner list only offers people who spoke in the meeting.
- **Due dates stay as written.** "Next Friday" is not turned into a calendar date.
- **Drive:** PDFs, Word files, images and subfolders are not read, folder listing stops at 60 files, and the folder must be shared as "Anyone with the link".
- **Large folders** are read one file at a time, so 20 documents take a little while.

---

## Glossary

| Term | Meaning |
|---|---|
| **Action item** | A task someone agreed to do in a meeting, ideally with an owner and a due date. |
| **Incoming webhook** | A secret Slack link that posts a message into one specific channel. Anyone with the link can post there, so keep it private. |
| **Block Kit** | Slack's format for laying out messages with headers, sections and small text. |
| **Regular expression (regex)** | A compact way to describe a text pattern, such as "the word *by* followed by a weekday". |
| **Public folder** | A Google Drive folder shared as "Anyone with the link", which can be viewed without signing in. |
| **MIME type** | A standard label for a file's format, such as `application/pdf` or `text/plain`. |
| **Express** | A small, widely used web-server library for Node.js. |
| **Headless browser** | A real web browser run by a script without a window, used for automated testing. |
