# Meeting Action Items → Slack

Turn a meeting transcript into a reviewed Slack recap of who's doing what, and by when.

**Live app:** https://action-recap.apps.argus.hermessi.com/ (private)

## What it does

1. **Input**: paste a transcript, or a public Google Drive folder link.
2. **Review**: check the action items it found. Edit owners, tasks and due dates, or add and remove items.
3. **Post**: send the recap to a Slack channel through an incoming webhook.

It uses plain rules instead of an AI model, so there are no API keys or per-use costs. It has no accounts and no database.

## Run it

```bash
npm install
PORT=8080 node server.js     # open http://localhost:8080
```

Optional: set `SLACK_WEBHOOK_URL` to give every user a default channel.

To post, create an incoming webhook in Slack (Apps → Incoming Webhooks → choose a channel) and paste its URL into the app.

## Files

| File | Purpose |
|---|---|
| `public/extract.js` | Finds action items, owners and due dates |
| `public/index.html` | The three-step interface |
| `folder.js` | Lists and reads public Google Drive folders |
| `server.js` | Serves the app and forwards posts to Slack |

More detail: [docs/DESIGN.md](docs/DESIGN.md).
