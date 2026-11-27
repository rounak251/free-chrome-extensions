// Dobara service worker: runs a fill when the popup, the shortcut or the
// right-click menu asks, and saves answers the page offers to remember.
import { rulesInOrder, deriveValues, AUTOCOMPLETE, SENSITIVE } from './fields.js';
import { getData, addToBank } from './store.js';

const BLOCKED = /^(chrome|edge|about|chrome-extension|devtools|view-source):|^https:\/\/chromewebstore\.google\.com|^https:\/\/chrome\.google\.com\/webstore/;

async function ensureContent(tabId) {
  try {
    const r = await chrome.tabs.sendMessage(tabId, { type: 'dobara-ping' });
    if (r && r.ok) return;
  } catch { /* not injected yet */ }
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
}

export async function fillTab(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (!tab.url || BLOCKED.test(tab.url)) {
    return { error: 'Chrome does not let extensions fill this page.' };
  }
  const d = await getData();
  const profile = d.profiles.find((p) => p.id === d.activeProfileId);
  const values = deriveValues(profile.fields || {});
  if (!Object.keys(values).length && !d.bank.length) {
    return { error: 'Your profile is empty. Add your details first.', needsSetup: true };
  }
  try {
    await ensureContent(tabId);
  } catch (e) {
    return { error: 'This page cannot be filled (it may be a PDF or a protected page).' };
  }
  const result = await chrome.tabs.sendMessage(tabId, {
    type: 'dobara-fill',
    values,
    bank: d.bank,
    rules: rulesInOrder(),
    autocomplete: AUTOCOMPLETE,
    sensitive: SENSITIVE,
    autopilot: d.settings.autopilot,
  });
  await setBadge(tabId, result.filled);
  return result;
}

const badgeCounts = new Map();
async function setBadge(tabId, n, add = false) {
  const total = (add ? badgeCounts.get(tabId) || 0 : 0) + (n || 0);
  badgeCounts.set(tabId, total);
  await chrome.action.setBadgeBackgroundColor({ tabId, color: '#16a34a' });
  await chrome.action.setBadgeText({ tabId, text: total ? String(total) : '' });
}

chrome.tabs.onRemoved.addListener((tabId) => badgeCounts.delete(tabId));

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (msg.type === 'dobara-fill-tab') {
    fillTab(msg.tabId).then(send, (e) => send({ error: String(e.message || e) }));
    return true;
  }
  if (msg.type === 'dobara-learn') {
    addToBank(msg.items || []).then(({ saved, bank }) => {
      const message = saved === 1 ? 'Saved. Dobara will fill it next time.' : `Saved ${saved} answers. Dobara will fill them next time.`;
      send({ saved, message, bank });
    }, (e) => send({ message: String(e.message || e) }));
    return true;
  }
  if (msg.type === 'dobara-autofilled' && sender.tab) {
    setBadge(sender.tab.id, msg.n, true);
  }
});

chrome.commands.onCommand.addListener((cmd, tab) => {
  if (cmd === 'fill-page' && tab) fillTab(tab.id);
});

chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.create({ id: 'dobara-fill', title: 'Fill this form with Dobara', contexts: ['editable', 'page'] });
  if (details.reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'dobara-fill' && tab) fillTab(tab.id);
});

// Lets the test harness call the same code path as the popup.
self.fillTab = fillTab;
