// ClipCards service worker: opens the side panel from the toolbar icon,
// handles the quick-note shortcut and saves notes from the page.
import { addNote, getVideos, dueCards } from './store.js';

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

const YT = /^https:\/\/(www\.|m\.)?youtube\.com\//;

async function ensureContent(tabId) {
  try {
    const r = await chrome.tabs.sendMessage(tabId, { type: 'cc-state' });
    if (r) return true;
  } catch { /* not injected */ }
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    return true;
  } catch {
    return false;
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  // Tabs open before install have no content script yet.
  const tabs = await chrome.tabs.query({ url: ['https://www.youtube.com/*', 'https://m.youtube.com/*'] });
  for (const t of tabs) ensureContent(t.id);
  refreshBadge();
});

chrome.commands.onCommand.addListener(async (cmd, tab) => {
  if (cmd !== 'quick-note' || !tab || !YT.test(tab.url || '')) return;
  if (await ensureContent(tab.id)) chrome.tabs.sendMessage(tab.id, { type: 'cc-quick-note' }).catch(() => {});
});

chrome.runtime.onMessage.addListener((msg, _sender, send) => {
  if (msg.type === 'cc-add-note') {
    addNote(msg).then(send, (e) => send({ ok: false, error: String(e.message || e) }));
    return true;
  }
});

// Toolbar badge shows how many flashcards are due.
async function refreshBadge() {
  const n = dueCards(await getVideos()).length;
  await chrome.action.setBadgeBackgroundColor({ color: '#4f46e5' });
  await chrome.action.setBadgeText({ text: n ? String(n > 99 ? '99+' : n) : '' });
}
chrome.storage.onChanged.addListener((ch) => { if (ch.videos) refreshBadge(); });
chrome.alarms.create('cc-badge', { periodInMinutes: 30 });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'cc-badge') refreshBadge(); });
chrome.runtime.onStartup.addListener(refreshBadge);

self.ensureContent = ensureContent;
