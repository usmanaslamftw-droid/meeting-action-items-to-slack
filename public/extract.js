// Rule-based action item extraction. Runs in the browser (and in Node for tests).
// No model, no API key: predictable, free, and the human review step catches misses.

const DAYS = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun';
const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december';

const DUE_RE = new RegExp(
  '\\b(?:by|before|until|no later than|due|on)\\s+(' +
    '(?:the\\s+)?end of (?:the\\s+)?(?:day|week|month|sprint|quarter)' +
    '|eod|eow|cob|tomorrow|tonight|today|next week|this week' +
    '|(?:next|this)\\s+(?:' + DAYS + ')' +
    '|(?:' + DAYS + ')(?:\\s+morning|\\s+afternoon|\\s+eod)?' +
    '|(?:' + MONTHS + ')\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?' +
    '|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:' + MONTHS + ')' +
    '|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?' +
  ')\\b',
  'i'
);
const LOOSE_DUE_RE = new RegExp(
  '\\b(tomorrow|end of (?:the\\s+)?(?:day|week)|eod|eow|next week|(?:next|this)\\s+(?:' + DAYS + ')' +
  '|(?:' + MONTHS + ')\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:' + MONTHS + '))\\b',
  'i'
);

// Explicit markers people use in notes: "Action item: ...", "TODO: ...", "AI - ..."
const EXPLICIT_RE = /^\s*(?:[-*•]\s*)?(?:action items?|action|todo|to-do|ai|next steps?|follow[- ]?ups?)\s*[:\-–]\s*(.+)$/i;

// First-person commitments -> owner is the speaker.
const SELF_RE = /\b(?:i'll|i will|i'm going to|i am going to|i can take|i'll take|i'll go ahead and|let me|i'll make sure to|i need to|i'm on it|i've got|i got)\b\s*(.*)$/i;

// Requests: "can you / could you / would you / please ..."
const ASK_RE = /\b(?:can you|could you|would you|will you|can you please|could you please|please)\b\s*(.*)$/i;

// Third-party assignment: "Priya will ...", "Priya to ...", "Priya is going to ...", "Priya owns ..."
const THIRD_RE = /\b([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s+(?:will|to|is going to|is gonna|can|should|owns|is taking|will take|takes)\s+(.+)$/;

// Team-level needs -> unassigned.
const TEAM_RE = /\b(?:we need to|we should|we have to|we must|someone needs to|somebody needs to|someone should|we'll need to|need someone to)\b\s*(.*)$/i;

const ACCEPT_RE = /^\s*(?:sure|yes|yep|yeah|ok|okay|will do|on it|got it|i can do that|i'll do it|i can|no problem|sounds good|absolutely|of course)\b/i;

// Things that look like commitments but are not tasks.
const NOISE_RE = /^(?:think|guess|mean|say|agree|be honest|be quick|start|hand it over|jump in|share my screen|just add|repeat|check in|see|let you|try to remember)\b/i;
const NOT_A_NAME = new Set(['I', 'We', 'You', 'They', 'He', 'She', 'It', 'That', 'This', 'There', 'Someone', 'Everyone', 'Nobody', 'Who', 'What', 'Then', 'So', 'And', 'But', 'Also', 'Next', 'Okay', 'Ok', 'Great', 'Yes', 'Sure', 'Today', 'Tomorrow']);

export function parseTranscript(raw) {
  const text = String(raw || '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const utterances = [];
  let pendingSpeaker = null;

  for (let line of lines) {
    line = line.trim();
    if (!line || line === 'WEBVTT' || /^\d+$/.test(line)) continue;
    // Markdown headings are section labels, not speech.
    if (/^#{1,6}\s/.test(line)) { pendingSpeaker = null; utterances.push({ speaker: null, text: '', heading: true }); continue; }
    line = line.replace(/^[-*•]\s+(?=(?:action items?|todo|to-do|next steps?|follow[- ]?ups?)\s*[:\-–])/i, '');
    // VTT / SRT timing lines
    if (/^\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}\s*-->/.test(line)) continue;
    // Zoom export style: "Priya Shah  00:04:12" on its own line, text on the next
    const zoom = line.match(/^([A-Z][\w.'-]*(?:\s[A-Z][\w.'-]*){0,3})\s{1,}\(?\d{1,2}:\d{2}(?::\d{2})?\)?$/);
    if (zoom) { pendingSpeaker = zoom[1]; continue; }

    // strip leading timestamps like [00:01:23] or 00:01:23 -
    line = line.replace(/^\[?\(?\d{1,2}:\d{2}(?::\d{2})?\)?\]?\s*[-–]?\s*/, '');

    let speaker = null;
    let body = line;
    const vtt = line.match(/^<v\s+([^>]+)>(.*?)(?:<\/v>)?$/i);
    const colon = line.match(/^([A-Z][\w.'-]*(?:\s[A-Z][\w.'-]*){0,3})\s*:\s+(.+)$/);
    if (vtt) { speaker = vtt[1].trim(); body = vtt[2]; }
    else if (colon && !/^(action items?|todo|to-do|ai|next steps?|follow[- ]?ups?|note|notes|agenda|decision|decisions)$/i.test(colon[1])) { speaker = colon[1].trim(); body = colon[2]; }
    else if (pendingSpeaker) { speaker = pendingSpeaker; }
    pendingSpeaker = null;

    const prev = utterances[utterances.length - 1];
    if (!speaker && prev && !prev.heading && !EXPLICIT_RE.test(body)) { prev.text += ' ' + body; continue; }
    utterances.push({ speaker, text: body.trim() });
  }
  return utterances;
}

function splitSentences(text) {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z@"'])/)
    .map(s => s.trim())
    .filter(Boolean);
}

function findDue(s) {
  const m = s.match(DUE_RE) || s.match(LOOSE_DUE_RE);
  if (!m) return '';
  const d = m[1].replace(/^the\s+/i, '');
  return d.replace(/^eod$/i, 'EOD').replace(/^eow$/i, 'end of week').replace(/^cob$/i, 'COB');
}

function cleanTask(t, due) {
  let s = t;
  if (due) {
    // Only strip a deadline phrase ("by Friday"); dates that describe the task itself stay.
    const esc = due.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp('\\s*,?\\s*\\b(?:by|before|until|no later than|due)\\s+(?:the\\s+)?' + esc + '\\b', 'i'), '');
    if (/^(?:eod|end of day|tomorrow|today|tonight)$/i.test(due)) s = s.replace(new RegExp('\\s*,?\\s*\\b' + esc + '\\b', 'i'), '');
  }
  s = s
    .replace(/^(?:also|and|then|so|just|definitely|probably|actually|quickly|go ahead and|make sure to|make sure we|try to|please)\s+/i, '')
    .replace(/^(?:also|and|then|just|go ahead and)\s+/i, '')
    .replace(/\b(?:for us|for everyone)\b/gi, '')
    .replace(/\s*,?\s*(?:please|if that works|if you can|if possible|okay|ok|right|thanks|for me)\s*[?.!]*$/i, '')
    .replace(/\s*[?.!,;:]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function normalize(s) {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

function similar(a, b) {
  const A = new Set(normalize(a).split(' ').filter(w => w.length > 2));
  const B = new Set(normalize(b).split(' ').filter(w => w.length > 2));
  if (!A.size || !B.size) return false;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size) >= 0.75;
}

function addressedName(sentence, speakers) {
  // "Priya, can you ..." or "@Priya can you ..." or "... can you, Priya?"
  const lead = sentence.match(/^@?([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s*[,:]?\s+(?:can|could|would|will|please)\b/);
  if (lead && !NOT_A_NAME.has(lead[1])) return lead[1];
  const at = sentence.match(/@([A-Za-z][\w.-]+)/);
  if (at) return at[1];
  const tail = sentence.match(/,\s*([A-Z][a-z]+)\s*[?.!]?$/);
  if (tail && !NOT_A_NAME.has(tail[1])) return tail[1];
  // match a known speaker's first name anywhere before the request verb
  for (const sp of speakers) {
    const first = sp.split(' ')[0];
    if (new RegExp('\\b' + first + '\\b[^.?!]*\\b(?:can|could|would|please)\\b').test(sentence)) return sp;
  }
  return '';
}

function canonicalOwner(name, speakers) {
  if (!name) return '';
  const n = name.toLowerCase();
  const hit = speakers.find(sp => sp.toLowerCase() === n || sp.split(' ')[0].toLowerCase() === n);
  return hit || name;
}

export function extractActionItems(raw) {
  const utterances = parseTranscript(raw);
  const speakers = [...new Set(utterances.map(u => u.speaker).filter(Boolean))];
  const items = [];

  const push = (task, owner, sentence, confidence) => {
    const due = findDue(sentence);
    const clean = cleanTask(task, due);
    if (!clean || clean.split(' ').length < 2 || NOISE_RE.test(clean)) return null;
    const dup = items.find(i => similar(i.task, clean));
    if (dup) {
      if (!dup.owner && owner) { dup.owner = owner; if (dup.confidence === 'low') dup.confidence = 'medium'; }
      if (!dup.due && due) dup.due = due;
      return dup;
    }
    // A short reply like "I'll get them by Wednesday" answers the request just before it:
    // add the due date to that item instead of creating a vague duplicate.
    const last = items[items.length - 1];
    if (last && owner && last.owner === owner && /^\S+(?:\s+\S+)?\s+(?:it|them|that|this|those|these)$/i.test(clean)) {
      if (!last.due && due) last.due = due;
      return last;
    }
    // Pronouns ("send them", "fix it") usually need a human to fill in the object.
    if (confidence === 'high' && /\b(?:it|them|that|this|those|these)\b/i.test(clean)) confidence = 'medium';
    const item = { id: 'ai' + (items.length + 1), task: clean, owner: owner || '', due, confidence, source: sentence.trim(), include: true };
    items.push(item);
    return item;
  };

  utterances.forEach((u, idx) => {
    const sentences = splitSentences(u.text);
    sentences.forEach(sentence => {
      let m;
      if ((m = sentence.match(EXPLICIT_RE))) {
        const body = m[1];
        // "Action item: Priya to send the deck" / "Action item - Sam: fix login"
        const own = body.match(/^([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s*(?:[:\-–]|to|will)\s+(.+)$/);
        if (own && !NOT_A_NAME.has(own[1])) push(own[2], canonicalOwner(own[1], speakers), sentence, 'high');
        else push(body, '', sentence, 'high');
        return;
      }
      if ((m = sentence.match(ASK_RE)) && !/^(?:i|we)\b/i.test(sentence)) {
        let owner = canonicalOwner(addressedName(sentence, speakers), speakers);
        // look at the next turn: "Sure, will do" from someone else confirms the owner
        const next = utterances[idx + 1];
        if (next && next.speaker && next.speaker !== u.speaker && ACCEPT_RE.test(next.text)) {
          if (!owner) owner = next.speaker;
        }
        // speaker asked a 2-person room with no name -> the other person
        if (!owner && speakers.length === 2 && u.speaker) owner = speakers.find(s => s !== u.speaker) || '';
        push(m[1], owner, sentence, owner ? 'high' : 'medium');
        return;
      }
      if ((m = sentence.match(SELF_RE))) {
        if (/\?\s*$/.test(sentence)) return; // "should I ...?" is not a commitment
        if (/\b(?:i'll|i will) (?:be|have|say|think|admit|let you know if|get back to you on that later)\b/i.test(sentence) && !/\bsend|share|draft|update|book|schedule|fix|write|review|prepare|follow\b/i.test(sentence)) return;
        push(m[1], u.speaker || '', sentence, u.speaker ? 'high' : 'medium');
        return;
      }
      if ((m = sentence.match(THIRD_RE)) && !NOT_A_NAME.has(m[1].split(' ')[0]) && !/\?\s*$/.test(sentence)) {
        const name = m[1];
        const known = speakers.some(sp => sp.toLowerCase() === name.toLowerCase() || sp.split(' ')[0] === name.split(' ')[0]);
        if (known || /\b(?:will|to)\s+(?:send|share|draft|update|book|schedule|fix|write|review|prepare|follow|set up|create|call|email|reach out|look into|check|finalize|confirm)\b/i.test(sentence)) {
          push(m[2], canonicalOwner(name, speakers), sentence, known ? 'high' : 'medium');
          return;
        }
      }
      if ((m = sentence.match(TEAM_RE)) && !/\?\s*$/.test(sentence)) {
        push(m[1], '', sentence, 'low');
      }
    });
  });

  return { speakers, items };
}

// Slack message: Block Kit for the webhook, plus a plain mrkdwn fallback.
export function buildSlackMessage({ title, date, notes, items }) {
  const list = items.filter(i => i.include !== false && i.task.trim());
  const heading = 'Meeting recap' + (title ? ': ' + title : '');
  const line = i => {
    const owner = i.owner ? (/^<@[UW][A-Z0-9]+>$/.test(i.owner) ? i.owner : '*' + i.owner + '*') : '_Unassigned_';
    return '• ' + owner + ' — ' + i.task + (i.due ? '  _(due ' + i.due + ')_' : '');
  };
  const body = list.length ? list.map(line).join('\n') : '_No action items._';
  const meta = [date, list.length + ' action item' + (list.length === 1 ? '' : 's')].filter(Boolean).join('  ·  ');

  const blocks = [
    { type: 'header', text: { type: 'plain_text', text: heading.slice(0, 150), emoji: true } },
    { type: 'context', elements: [{ type: 'mrkdwn', text: meta }] },
  ];
  if (notes && notes.trim()) blocks.push({ type: 'section', text: { type: 'mrkdwn', text: notes.trim().slice(0, 2900) } });
  // Slack caps a section at 3000 chars; chunk long lists.
  let chunk = '*Action items*';
  for (const l of body.split('\n')) {
    if ((chunk + '\n' + l).length > 2900) { blocks.push({ type: 'section', text: { type: 'mrkdwn', text: chunk } }); chunk = l; }
    else chunk = chunk + '\n' + l;
  }
  blocks.push({ type: 'section', text: { type: 'mrkdwn', text: chunk } });

  const text = '*' + heading + '*\n' + meta + '\n' + (notes && notes.trim() ? notes.trim() + '\n' : '') + '\n*Action items*\n' + body;
  return { text, blocks };
}
