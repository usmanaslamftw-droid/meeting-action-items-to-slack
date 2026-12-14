# Business Requirements Document — Meeting Action Items → Slack

## 1. Problem
Meeting outcomes live in transcripts and shared documents. Action items and owners get lost, so follow-ups slip and decisions are forgotten.

## 2. Goal
Turn a meeting transcript or a public Google Drive folder into a short list of action items with owners and due dates — reviewed by a human — then post it to Slack.

## 3. Users
- **Primary:** anyone who attends or leads meetings and wants follow-ups tracked.
- **Secondary:** team members who receive the Slack summary.

## 4. Value
- Saves manual note-taking and chasing after meetings.
- Keeps action items visible in the team's normal channel (Slack).
- No per-use cost, no training, no accounts — works with the tools the team already uses.

## 5. Success metrics
- Action items reach Slack in under a minute.
- A person reviews every item before anything is posted.
- The tool works with the user's own Drive folder and real transcript formats.

## 6. Constraints
- No AI models or API keys — rules-based extraction, zero per-meeting cost.
- No accounts, no database, nothing stored server-side.
- Transcripts and documents stay client-side; only the reviewed summary goes to Slack.

## 7. Out of scope
- Slack bot / posting without review — human review is mandatory.
- PDF/audio/video transcription.
- Scheduling or recurring runs.
- Editing documents or writing back to Drive.

## 8. Risks
| Risk | Mitigation |
|---|---|
| Extraction misses items | Human review step catches misses |
| Private folder access | Folder must be public (or a free Drive API key provided) |
| Slack webhook misconfigured | Webhook saved in the browser, test message step |
