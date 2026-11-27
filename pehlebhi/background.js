// PehleBhi service worker: marks job pages you already saved, warns about
// companies you applied to before, and sends follow-up reminders.
import { getJobs, findByUrl, companyHistory, STATUS_LABEL, agoLabel, shortDate, followUpDue, updateJob } from './store.js';
import { jobKey } from './sites.js';
import { extractJob, showBanner } from './inject.js';

const COLORS = { wishlist: '#64748b', applied: '#0f766e', test: '#7c3aed', interview: '#2563eb', offer: '#16a34a', rejected: '#b91c1c', ghosted: '#a16207' };
const shown = new Map(); // tabId -> url already announced

async function canRead(url) {
  try {
    const u = new URL(url);
    return await chrome.permissions.contains({ origins: [`${u.origin}/*`] });
  } catch {
    return false;
  }
}

async function run(tabId, func, args = []) {
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
    return r && r.result;
  } catch {
    return null;
  }
}

export async function checkTab(tabId, url) {
  if (!url || !/^https?:/.test(url)) return;
  const jobs = await getJobs();
  const job = findByUrl(jobs, url);
  if (job) {
    const when = job.appliedAt ? `Applied ${agoLabel(job.appliedAt)}` : `Saved ${agoLabel(job.created)}`;
    await chrome.action.setBadgeBackgroundColor({ tabId, color: COLORS[job.status] || '#0f766e' });
    await chrome.action.setBadgeText({ tabId, text: '✓' });
    await chrome.action.setTitle({ tabId, title: `PehleBhi: ${when} · ${STATUS_LABEL[job.status]}` });
    if (shown.get(tabId) !== url && (await canRead(url))) {
      shown.set(tabId, url);
      await run(tabId, showBanner, [`You already ${job.appliedAt ? 'applied' : 'saved this job'} ${job.appliedAt ? agoLabel(job.appliedAt) : ''}`.trim(),
        `${job.title}${job.company ? ' · ' + job.company : ''}\nStatus: ${STATUS_LABEL[job.status]}`, COLORS[job.status] || '#0f766e']);
    }
    return { job };
  }
  await chrome.action.setBadgeText({ tabId, text: '' });
  await chrome.action.setTitle({ tabId, title: 'PehleBhi: save this job' });
  if (!jobKey(url) || shown.get(tabId) === url || !(await canRead(url))) return {};
  // A job page you have not saved: have you applied to this company before?
  await new Promise((r) => setTimeout(r, 1500)); // single-page sites render the job after the URL changes
  const info = await run(tabId, extractJob);
  if (!info || !info.company) return {};
  const past = companyHistory(jobs, info.company).filter((j) => j.status !== 'wishlist');
  if (!past.length) return { info };
  shown.set(tabId, url);
  const lines = past.slice(0, 3).map((j) => `${j.title}: ${STATUS_LABEL[j.status]}${j.appliedAt ? ', ' + shortDate(j.appliedAt) : ''}`);
  await run(tabId, showBanner, [`You applied to ${info.company} ${past.length === 1 ? 'once' : past.length + ' times'} before`, lines.join('\n'), '#a16207']);
  return { info, past };
}

chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.url || info.status === 'complete') checkTab(tabId, tab.url);
});
chrome.tabs.onRemoved.addListener((tabId) => shown.delete(tabId));
chrome.storage.onChanged.addListener(async (ch) => {
  if (!ch.jobs) return;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab) { shown.delete(tab.id); checkTab(tab.id, tab.url); }
});

// ---------- follow-up reminders ----------
async function remind() {
  const jobs = await getJobs();
  const due = jobs.filter((j) => followUpDue(j) && !j.reminded);
  if (!due.length) return;
  const names = due.slice(0, 3).map((j) => `${j.company || j.title}`).join(', ');
  chrome.notifications.create('jt-followups', {
    type: 'basic',
    iconUrl: 'icons/128.png',
    title: `${due.length} follow-up${due.length === 1 ? '' : 's'} due`,
    message: `${names}${due.length > 3 ? ' and more' : ''}. A short polite message often gets a reply.`,
    priority: 1,
  });
  for (const j of due) await updateJob(j.id, { reminded: true });
}

chrome.runtime.onInstalled.addListener((d) => {
  chrome.alarms.create('jt-remind', { periodInMinutes: 120 });
  if (d.reason === 'install') chrome.tabs.create({ url: 'board.html?welcome=1' });
});
chrome.runtime.onStartup.addListener(() => chrome.alarms.create('jt-remind', { periodInMinutes: 120 }));
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'jt-remind') remind(); });
chrome.notifications.onClicked.addListener(() => chrome.tabs.create({ url: 'board.html?filter=followup' }));

self.checkTab = checkTab;
self.remind = remind;
