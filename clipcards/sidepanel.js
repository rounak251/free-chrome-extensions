import {
  getVideos, addNote, updateNote, deleteNote, deleteVideo, dueCards, nextDue, schedule, waitLabel,
  grade, fmtTime, videoUrl, countCards, toMarkdown, toAnkiCsv,
} from './store.js';
import { CONFIG } from './config.js';

const $ = (id) => document.getElementById(id);
const YT = /^https:\/\/(www\.|m\.)?youtube\.com\//;

let videos = {};
let page = null;        // state of the YouTube tab: {videoId, title, time, ...}
let capturedAt = null;  // time captured when the person starts a note
let view = 'notes';
let queue = [];
let current = null;

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 1600);
}

// ?tab=<id> points the panel at a given tab (used by the screenshot and test scripts).
const forcedTab = Number(new URLSearchParams(location.search).get('tab')) || null;

async function activeTab() {
  if (forcedTab) return chrome.tabs.get(forcedTab).catch(() => null);
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

async function ask(tabId, msg) {
  try { return await chrome.tabs.sendMessage(tabId, msg); } catch { return null; }
}

// ---------- page polling ----------
async function poll() {
  const tab = await activeTab();
  let s = null;
  if (tab && YT.test(tab.url || '')) s = await ask(tab.id, { type: 'cc-state' });
  const changed = (s && s.videoId) !== (page && page.videoId);
  page = s && s.videoId ? { ...s, tabId: tab.id } : null;
  if (changed) { capturedAt = null; renderNotes(); }
  else if (page && capturedAt == null) $('atLabel').textContent = `at ${fmtTime(page.time)}`;
}

// ---------- notes view ----------
function renderNotes() {
  $('noVideo').hidden = !!page;
  $('hasVideo').hidden = !page;
  if (!page) return;
  const v = videos[page.videoId];
  $('vidTitle').textContent = page.title || (v && v.title) || '';
  $('atLabel').textContent = capturedAt != null ? `at ${fmtTime(capturedAt)} (time held while you type)` : `at ${fmtTime(page.time)}`;
  const ol = $('notes');
  ol.innerHTML = '';
  if (!v || !v.notes.length) {
    ol.innerHTML = '<li class="muted small" style="display:block">No notes on this video yet.</li>';
    return;
  }
  for (const n of v.notes) ol.appendChild(noteRow(v, n));
}

function noteRow(v, n) {
  const li = document.createElement('li');
  li.innerHTML = `<button class="ts" title="Jump here"></button>
    <div><div class="note-text"></div></div>
    <div class="note-actions"><button class="icon" data-a="edit" title="Edit" aria-label="Edit">✎</button><button class="icon" data-a="del" title="Delete" aria-label="Delete">✕</button></div>`;
  li.querySelector('.ts').textContent = fmtTime(n.t);
  li.querySelector('.note-text').textContent = n.text;
  if (n.q) {
    const q = document.createElement('div');
    q.className = 'note-q';
    q.innerHTML = '<b></b> ';
    q.querySelector('b').textContent = n.card ? 'Card:' : 'Question:';
    q.append(n.q);
    li.children[1].appendChild(q);
  }
  li.querySelector('.ts').onclick = () => page && ask(page.tabId, { type: 'cc-seek', t: n.t, play: true });
  li.querySelector('[data-a=del]').onclick = async () => { await deleteNote(v.id, n.id); };
  li.querySelector('[data-a=edit]').onclick = () => {
    li.className = 'editing';
    li.innerHTML = '<textarea rows="3"></textarea><input type="text" placeholder="Revision question (optional)"><div class="row"><span class="spacer"></span><button class="btn" data-a="cancel">Cancel</button><button class="btn primary" data-a="save">Save</button></div>';
    const [ta, qi] = li.querySelectorAll('textarea, input');
    ta.value = n.text;
    qi.value = n.q || '';
    ta.focus();
    li.querySelector('[data-a=cancel]').onclick = renderNotes;
    li.querySelector('[data-a=save]').onclick = async () => {
      const r = await updateNote(v.id, n.id, { text: ta.value.trim(), q: qi.value });
      if (r.warning) toast(r.warning);
    };
  };
  return li;
}

$('noteText').addEventListener('input', () => {
  if (capturedAt == null && page) {
    capturedAt = page.time;
    $('atLabel').textContent = `at ${fmtTime(capturedAt)} (time held while you type)`;
  }
});

$('addForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('addErr').textContent = '';
  if (!page) return;
  const t = capturedAt != null ? capturedAt : page.time;
  const r = await addNote({ videoId: page.videoId, title: page.title, channel: page.channel, t, text: $('noteText').value, q: $('noteQ').value });
  if (!r.ok) { $('addErr').textContent = r.error; return; }
  $('noteText').value = '';
  $('noteQ').value = '';
  capturedAt = null;
  toast(r.warning || (r.note.card ? 'Note and flashcard saved' : 'Note saved'));
});

$('noteText').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('addForm').requestSubmit();
});

// ---------- revise view ----------
function startRevise() {
  queue = dueCards(videos);
  showCard();
}

function showCard() {
  current = queue.shift() || null;
  $('reviseCard').hidden = !current;
  $('reviseEmpty').hidden = !!current;
  if (!current) {
    const total = countCards(videos);
    const next = nextDue(videos);
    $('reviseEmpty').innerHTML = total
      ? `<p><b>All caught up.</b></p><p class="muted">Next card is due in ${waitLabel(Math.max(0, next - Date.now()))}.</p>`
      : '<p><b>No flashcards yet.</b></p><p class="muted small">When you add a note, type a question under it. That note becomes a card, and revising it replays the moment in the video.</p>';
    return;
  }
  const { video, note } = current;
  $('cardSource').textContent = `${video.title} · ${fmtTime(note.t)}`;
  $('cardQ').textContent = note.q;
  $('cardA').textContent = note.text || '(no note text)';
  $('answer').hidden = true;
  $('showAns').hidden = false;
  for (const b of document.querySelectorAll('.grades .btn')) {
    const s = schedule(note.card, b.dataset.g);
    b.querySelector('small').textContent = waitLabel(s.due - Date.now());
  }
  $('leftCount').textContent = queue.length ? `${queue.length} more due` : 'Last card for now';
}

$('showAns').onclick = () => { $('answer').hidden = false; $('showAns').hidden = true; };

$('playClip').onclick = async () => {
  if (!current) return;
  const { video, note } = current;
  const start = Math.max(0, note.t - CONFIG.clipBefore);
  const end = note.t + CONFIG.clipAfter;
  const tab = await activeTab();
  if (tab && YT.test(tab.url || '')) {
    const s = await ask(tab.id, { type: 'cc-state' });
    if (s && s.videoId === video.id) { await ask(tab.id, { type: 'cc-play-clip', start, end }); return; }
    await chrome.storage.local.set({ pendingClip: { videoId: video.id, start, end, at: Date.now() } });
    await chrome.tabs.update(tab.id, { url: videoUrl(video.id, start) });
  } else {
    await chrome.storage.local.set({ pendingClip: { videoId: video.id, start, end, at: Date.now() } });
    await chrome.tabs.create({ url: videoUrl(video.id, start) });
  }
};

document.querySelector('.grades').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-g]');
  if (!b || !current) return;
  const g = b.dataset.g;
  const { video, note } = current;
  await grade(video.id, note.id, g);
  if (g === 'again') queue.push({ video, note: { ...note, card: schedule(note.card, 'again') } });
  showCard();
});

document.addEventListener('keydown', (e) => {
  if (view !== 'revise' || !current || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (e.key === ' ' && !$('showAns').hidden) { e.preventDefault(); $('showAns').click(); }
  const map = { 1: 'again', 2: 'hard', 3: 'good', 4: 'easy' };
  if (map[e.key] && $('answer').hidden === false) document.querySelector(`[data-g=${map[e.key]}]`).click();
});

// ---------- library view ----------
function openVideo(id, t) {
  activeTab().then((tab) => {
    if (tab && YT.test(tab.url || '')) chrome.tabs.update(tab.id, { url: videoUrl(id, t) });
    else chrome.tabs.create({ url: videoUrl(id, t) });
  });
}

function renderLibrary() {
  const list = $('videoList');
  list.innerHTML = '';
  const all = Object.values(videos).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  if (!all.length) list.innerHTML = '<p class="muted">Your notes from every video will show up here.</p>';
  for (const v of all) {
    const row = document.createElement('div');
    row.className = 'video';
    const cards = v.notes.filter((n) => n.card).length;
    row.innerHTML = '<div><a></a><div class="muted small"></div></div><button class="icon" title="Delete all notes for this video" aria-label="Delete">✕</button>';
    row.querySelector('a').textContent = v.title;
    row.querySelector('a').onclick = () => openVideo(v.id);
    row.querySelector('.muted').textContent = `${v.channel ? v.channel + ' · ' : ''}${v.notes.length} note${v.notes.length === 1 ? '' : 's'} · ${cards} card${cards === 1 ? '' : 's'}`;
    row.querySelector('button').onclick = async () => { if (confirm(`Delete all notes for "${v.title}"?`)) await deleteVideo(v.id); };
    list.appendChild(row);
  }
  const used = all.filter((v) => v.notes.length).length;
  const cards = countCards(videos);
  $('usage').textContent = `${used} video${used === 1 ? '' : 's'}, ${cards} flashcard${cards === 1 ? '' : 's'}.`;
  renderSearch();
}

function renderSearch() {
  const q = $('search').value.trim().toLowerCase();
  const box = $('results');
  box.innerHTML = '';
  $('videoList').hidden = !!q;
  if (!q) return;
  let n = 0;
  for (const v of Object.values(videos)) {
    for (const note of v.notes) {
      const hay = `${note.text} ${note.q || ''}`.toLowerCase();
      if (!hay.includes(q) && !v.title.toLowerCase().includes(q)) continue;
      const d = document.createElement('div');
      d.className = 'hit';
      d.innerHTML = '<div class="small muted"></div><div></div>';
      d.children[0].textContent = `${v.title} · ${fmtTime(note.t)}`;
      d.children[1].textContent = note.text || note.q;
      d.onclick = () => openVideo(v.id, note.t);
      box.appendChild(d);
      if (++n >= 50) return;
    }
  }
  if (!n) box.innerHTML = '<p class="muted">No notes match.</p>';
}
$('search').oninput = renderSearch;

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('copyMd').onclick = async () => { await navigator.clipboard.writeText(toMarkdown(videos)); toast('Copied'); };
$('dlMd').onclick = () => download('clipcards-notes.md', toMarkdown(videos), 'text/markdown');
$('dlAnki').onclick = () => download('clipcards-anki.csv', toAnkiCsv(videos), 'text/csv');

// ---------- wiring ----------
function setView(v) {
  view = v;
  for (const b of document.querySelectorAll('nav [role=tab]')) b.setAttribute('aria-selected', String(b.dataset.view === v));
  for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== `view-${v}`;
  if (v === 'revise') startRevise();
  if (v === 'library') renderLibrary();
  if (v === 'notes') renderNotes();
}
document.querySelector('nav').onclick = (e) => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); };

async function reload() {
  videos = await getVideos();
  const due = dueCards(videos).length;
  $('dueCount').textContent = due ? String(due) : '';
  if (view === 'notes') renderNotes();
  if (view === 'library') renderLibrary();
}

chrome.storage.onChanged.addListener((ch) => { if (ch.videos) reload(); });
chrome.runtime.onMessage.addListener((msg) => { if (msg.type === 'cc-video-changed') poll(); });
chrome.tabs.onActivated.addListener(poll);
chrome.tabs.onUpdated.addListener((_id, info) => { if (info.status === 'complete' || info.url) poll(); });

(async () => {
  await reload();
  const want = new URLSearchParams(location.search).get('view');
  await poll();
  setView(want && ['notes', 'revise', 'library'].includes(want) ? want : 'notes');
  setInterval(poll, 1000);
})();
