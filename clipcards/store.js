// ClipCards data: one object per video with its notes. A note with a
// question is also a flashcard. Everything stays in chrome.storage.local.

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
// Days until the next review for each box. Box 0 means "again soon".
export const INTERVALS = [0, 1, 3, 7, 16, 35, 80];

export function newId() {
  return Math.random().toString(36).slice(2, 10);
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return (h ? h + ':' : '') + mm + ':' + String(s).padStart(2, '0');
}

export function videoUrl(id, t) {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}${t ? `&t=${Math.floor(t)}s` : ''}`;
}

export async function getVideos() {
  const { videos } = await chrome.storage.local.get('videos');
  return videos || {};
}

async function putVideos(videos) {
  await chrome.storage.local.set({ videos });
}

export function countCards(videos) {
  let n = 0;
  for (const v of Object.values(videos)) for (const note of v.notes) if (note.card) n++;
  return n;
}

function newCard() {
  return { box: 0, due: Date.now(), reviews: 0 };
}

// Returns { ok, note, warning } or { ok: false, error }.
export async function addNote({ videoId, title, channel, t, text, q }) {
  text = String(text || '').trim();
  q = String(q || '').trim();
  if (!videoId) return { ok: false, error: 'Open a YouTube video first.' };
  if (!text && !q) return { ok: false, error: 'Type a note first.' };
  const videos = await getVideos();
  let v = videos[videoId];
  if (!v) {
    v = videos[videoId] = { id: videoId, title: title || 'YouTube video', channel: channel || '', created: Date.now(), notes: [] };
  }
  if (title) v.title = title;
  if (channel) v.channel = channel;
  const note = { id: newId(), t: Math.max(0, Math.floor(t || 0)), text, created: Date.now() };
  if (q) {
    note.q = q;
    note.card = newCard();
  }
  v.notes.push(note);
  v.notes.sort((a, b) => a.t - b.t);
  v.updated = Date.now();
  await putVideos(videos);
  return { ok: true, note };
}

export async function updateNote(videoId, noteId, patch) {
  const videos = await getVideos();
  const v = videos[videoId];
  const note = v && v.notes.find((n) => n.id === noteId);
  if (!note) return { ok: false };
  Object.assign(note, patch);
  if ('q' in patch) {
    note.q = String(note.q || '').trim();
    if (!note.q) delete note.card;
    else if (!note.card) note.card = newCard();
  }
  v.updated = Date.now();
  await putVideos(videos);
  return { ok: true };
}

export async function deleteNote(videoId, noteId) {
  const videos = await getVideos();
  const v = videos[videoId];
  if (!v) return;
  v.notes = v.notes.filter((n) => n.id !== noteId);
  if (!v.notes.length) delete videos[videoId];
  await putVideos(videos);
}

export async function deleteVideo(videoId) {
  const videos = await getVideos();
  delete videos[videoId];
  await putVideos(videos);
}

export function dueCards(videos, now = Date.now()) {
  const out = [];
  for (const v of Object.values(videos)) {
    for (const n of v.notes) if (n.card && n.card.due <= now) out.push({ video: v, note: n });
  }
  return out.sort((a, b) => a.note.card.due - b.note.card.due);
}

export function nextDue(videos) {
  let min = Infinity;
  for (const v of Object.values(videos)) for (const n of v.notes) if (n.card) min = Math.min(min, n.card.due);
  return min;
}

// What each grade would do to a card, used for button labels and for grading.
export function schedule(card, grade, now = Date.now()) {
  let box = card.box;
  let wait;
  if (grade === 'again') { box = 0; wait = 10 * MIN; }
  else if (grade === 'hard') { wait = box === 0 ? 60 * MIN : Math.max(1, Math.round(INTERVALS[box] / 2)) * DAY; }
  else if (grade === 'good') { box = Math.min(INTERVALS.length - 1, box + 1); wait = INTERVALS[box] * DAY; }
  else { box = Math.min(INTERVALS.length - 1, box + 2); wait = INTERVALS[box] * DAY; }
  return { box, due: now + wait, reviews: (card.reviews || 0) + 1, last: now };
}

export function waitLabel(ms) {
  if (ms < 60 * MIN) return `${Math.round(ms / MIN)} min`;
  if (ms < DAY) return `${Math.round(ms / (60 * MIN))} hr`;
  const d = Math.round(ms / DAY);
  if (d < 31) return `${d} day${d === 1 ? '' : 's'}`;
  return `${Math.round(d / 30)} mo`;
}

export async function grade(videoId, noteId, g) {
  const videos = await getVideos();
  const note = videos[videoId] && videos[videoId].notes.find((n) => n.id === noteId);
  if (!note || !note.card) return;
  note.card = schedule(note.card, g);
  await putVideos(videos);
}

export function toMarkdown(videos) {
  const parts = [];
  for (const v of Object.values(videos).sort((a, b) => (b.updated || 0) - (a.updated || 0))) {
    parts.push(`## ${v.title}\n${v.channel ? `*${v.channel}* · ` : ''}${videoUrl(v.id)}\n`);
    for (const n of v.notes) {
      parts.push(`- [${fmtTime(n.t)}](${videoUrl(v.id, n.t)}) ${n.text || ''}`.trimEnd());
      if (n.q) parts.push(`  - **Q:** ${n.q}`);
    }
    parts.push('');
  }
  return `# ClipCards notes\n\n${parts.join('\n')}`;
}

function csvCell(s) {
  return `"${String(s || '').replace(/"/g, '""')}"`;
}

// Front, back and tag, which Anki's "Import File" reads as a Basic note.
export function toAnkiCsv(videos) {
  const rows = [];
  for (const v of Object.values(videos)) {
    for (const n of v.notes) {
      if (!n.q) continue;
      const front = `${n.q}<br><small>${v.title} · ${fmtTime(n.t)}</small>`;
      const back = `${n.text || ''}<br><a href="${videoUrl(v.id, n.t)}">Watch this moment</a>`;
      rows.push([front, back, 'clipcards'].map(csvCell).join(','));
    }
  }
  return rows.join('\n');
}
