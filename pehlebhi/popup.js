import { getJobs, addJob, updateJob, findByUrl, companyHistory, STATUSES, STATUS_LABEL, agoLabel, shortDate } from './store.js';
import { extractJob } from './inject.js';
import { JOB_ORIGINS, sourceName } from './sites.js';

const $ = (id) => document.getElementById(id);
// ?tab=<id> points the popup at a given tab (used by the screenshot and test scripts).
const forcedTab = Number(new URLSearchParams(location.search).get('tab')) || null;
let jd = '';
let pageUrl = '';
let jobs = [];

function fillStatus(sel, value) {
  for (const s of STATUSES) sel.add(new Option(s.label, s.id, false, s.id === value));
}

function showHistory() {
  const past = companyHistory(jobs, $('company').value);
  const box = $('history');
  box.hidden = !past.length;
  if (!past.length) return;
  box.innerHTML = '';
  const b = document.createElement('b');
  b.textContent = `You applied here ${past.length === 1 ? 'once' : past.length + ' times'} before`;
  box.appendChild(b);
  for (const j of past.slice(0, 3)) {
    const d = document.createElement('div');
    d.textContent = `${j.title}: ${STATUS_LABEL[j.status]}${j.appliedAt ? ', ' + shortDate(j.appliedAt) : ''}`;
    box.appendChild(d);
  }
}

async function init() {
  jobs = await getJobs();

  const [tab] = forcedTab ? [await chrome.tabs.get(forcedTab)] : await chrome.tabs.query({ active: true, currentWindow: true });
  pageUrl = tab && /^https?:/.test(tab.url || '') ? tab.url : '';

  const existing = pageUrl && findByUrl(jobs, pageUrl);
  if (existing) {
    $('savedBox').hidden = false;
    $('savedWhen').textContent = existing.appliedAt ? `You applied ${agoLabel(existing.appliedAt)}` : `Saved ${agoLabel(existing.created)}`;
    $('savedTitle').textContent = `${existing.title}${existing.company ? ' · ' + existing.company : ''}`;
    fillStatus($('savedStatus'), existing.status);
    $('savedStatus').onchange = async (e) => { await updateJob(existing.id, { status: e.target.value }); window.close(); };
    $('openSaved').onclick = () => chrome.tabs.create({ url: `board.html?job=${existing.id}` });
  } else {
    $('form').hidden = false;
    fillStatus($('status'), 'applied');
    let info = null;
    if (pageUrl) {
      try {
        const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractJob });
        info = r && r.result;
      } catch { /* page we cannot read; fill by hand */ }
    }
    if (info) {
      $('title').value = info.title;
      $('company').value = info.company;
      $('location').value = info.location;
      $('salary').value = info.salary;
      jd = info.jd || '';
    }
    $('keepJd').parentElement.hidden = !jd;
    showHistory();
    $('company').addEventListener('input', showHistory);
    $('title').focus();
    $('title').select();
  }

  const granted = await chrome.permissions.contains({ origins: JOB_ORIGINS });
  $('alerts').hidden = granted;
}

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('err').textContent = '';
  const r = await addJob({
    url: pageUrl,
    title: $('title').value,
    company: $('company').value,
    location: $('location').value,
    salary: $('salary').value,
    status: $('status').value,
    followUpDays: $('followUp').value,
    referral: $('referral').value,
    notes: $('notes').value,
    jd: $('keepJd').checked ? jd : '',
    source: sourceName(pageUrl),
  });
  if (!r.ok) { $('err').textContent = r.error; return; }
  $('saveBtn').textContent = 'Saved ✓';
  $('saveBtn').disabled = true;
  setTimeout(() => window.close(), 700);
});

$('openBoard').onclick = () => chrome.tabs.create({ url: 'board.html' });
$('alerts').onclick = async () => {
  const ok = await chrome.permissions.request({ origins: JOB_ORIGINS });
  if (ok) $('alerts').hidden = true;
};

init();
