import {
  getJobs, putJobs, addJob, updateJob, deleteJob, STATUSES, STATUS_LABEL, isGhosting, followUpDue,
  stats, toCsv, daysAgo, shortDate,
} from './store.js';
import { JOB_ORIGINS } from './sites.js';
import { CONFIG } from './config.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let jobs = [];
let editing = null;

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 1600);
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function matches(j, q) {
  if (!q) return true;
  return [j.title, j.company, j.location, j.notes, j.referral, j.source].join(' ').toLowerCase().includes(q);
}

function renderStats() {
  const s = stats(jobs);
  const items = [
    [s.sent, 'applications sent'],
    [s.thisWeek, 'this week'],
    [`${s.responseRate}%`, 'heard back'],
    [s.interviews, 'reached interview'],
    [s.ghosts, `no reply in ${CONFIG.ghostDays}+ days`],
    [s.followUps, 'follow-ups due'],
  ];
  const box = $('stats');
  box.innerHTML = '';
  for (const [n, l] of items) {
    const d = el('div', 'stat');
    d.append(el('div', 'n', String(n)), el('div', 'l', l));
    box.appendChild(d);
  }
}

function renderNudges() {
  const box = $('nudges');
  box.innerHTML = '';
  const ghosts = jobs.filter((j) => isGhosting(j));
  const due = jobs.filter((j) => followUpDue(j));
  if (due.length) {
    const n = el('div', 'nudge follow');
    n.append(el('b', '', `${due.length} follow-up${due.length === 1 ? '' : 's'} due:`), el('span', '', due.slice(0, 4).map((j) => j.company || j.title).join(', ')));
    const b = el('button', 'btn', 'Show them');
    b.onclick = () => { $('search').value = ''; highlight(due.map((j) => j.id)); };
    n.append(el('span', 'spacer'), b);
    box.appendChild(n);
  }
  if (ghosts.length) {
    const n = el('div', 'nudge');
    n.append(el('b', '', `${ghosts.length} application${ghosts.length === 1 ? '' : 's'} with no reply for ${CONFIG.ghostDays}+ days.`),
      el('span', 'muted', 'Send one follow-up, or move them to "No reply" to keep the board honest.'));
    const b = el('button', 'btn', 'Move all to No reply');
    b.onclick = async () => {
      for (const j of ghosts) await updateJob(j.id, { status: 'ghosted' });
      toast(`Moved ${ghosts.length}`);
    };
    n.append(el('span', 'spacer'), b);
    box.appendChild(n);
  }
}

function highlight(ids) {
  for (const c of document.querySelectorAll('.job')) c.style.outline = ids.includes(c.dataset.id) ? '2px solid var(--accent)' : '';
  const first = document.querySelector(`.job[data-id="${ids[0]}"]`);
  if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
}

function card(j) {
  const c = el('div', 'job');
  c.draggable = true;
  c.tabIndex = 0;
  c.dataset.id = j.id;
  c.append(el('div', 't', j.title), el('div', 'c', [j.company, j.location].filter(Boolean).join(' · ')));
  const m = el('div', 'm');
  if (j.appliedAt) m.append(el('span', 'tag', `${daysAgo(j.appliedAt)}d`));
  if (j.source) m.append(el('span', 'tag', j.source));
  if (j.referral) m.append(el('span', 'tag ref', 'referral'));
  if (followUpDue(j)) m.append(el('span', 'tag due', 'follow up'));
  else if (j.followUp && j.followUp > Date.now() && !['offer', 'rejected', 'ghosted'].includes(j.status)) m.append(el('span', 'tag', `follow up ${shortDate(j.followUp)}`));
  if (isGhosting(j)) m.append(el('span', 'tag warn', `no reply ${daysAgo(j.statusAt)}d`));
  c.append(m);
  c.onclick = () => openDetail(j.id);
  c.onkeydown = (e) => { if (e.key === 'Enter') openDetail(j.id); };
  c.ondragstart = (e) => { e.dataTransfer.setData('text/plain', j.id); c.classList.add('dragging'); };
  c.ondragend = () => c.classList.remove('dragging');
  return c;
}

function renderBoard() {
  const q = $('search').value.trim().toLowerCase();
  const board = $('board');
  board.innerHTML = '';
  for (const s of STATUSES) {
    const col = el('section', 'col');
    col.dataset.status = s.id;
    const list = jobs.filter((j) => j.status === s.id && matches(j, q))
      .sort((a, b) => (b.statusAt || b.created) - (a.statusAt || a.created));
    const h = el('h3');
    h.append(el('span', '', s.label), el('span', '', String(list.length)));
    col.append(h);
    for (const j of list) col.append(card(j));
    col.ondragover = (e) => { e.preventDefault(); col.classList.add('over'); };
    col.ondragleave = () => col.classList.remove('over');
    col.ondrop = async (e) => {
      e.preventDefault();
      col.classList.remove('over');
      const id = e.dataTransfer.getData('text/plain');
      const job = jobs.find((x) => x.id === id);
      if (job && job.status !== s.id) await updateJob(id, { status: s.id });
    };
    board.append(col);
  }
}

function render() {
  renderStats();
  renderNudges();
  renderBoard();
}

// ---------- detail dialog ----------
const dateInput = (ts) => (ts ? new Date(ts - new Date(ts).getTimezoneOffset() * 60000).toISOString().slice(0, 10) : '');

function openDetail(id) {
  const j = jobs.find((x) => x.id === id);
  if (!j) return;
  editing = j;
  $('dTitleH').textContent = j.title;
  $('dTitle').value = j.title;
  $('dCompany').value = j.company;
  $('dLocation').value = j.location;
  $('dSalary').value = j.salary;
  $('dStatus').innerHTML = '';
  for (const s of STATUSES) $('dStatus').add(new Option(s.label, s.id, false, s.id === j.status));
  $('dFollow').value = dateInput(j.followUp);
  $('dReferral').value = j.referral || '';
  $('dUrl').value = j.url || '';
  $('dNotes').value = j.notes || '';
  $('dOpen').hidden = !j.url;
  $('dOpen').href = j.url || '#';
  $('dHistory').textContent = (j.history || []).map((h) => `${STATUS_LABEL[h.status]} ${shortDate(h.at)}`).join('  →  ');
  $('dJdBox').hidden = !j.jd;
  $('dJd').textContent = j.jd || '';
  $('detail').showModal();
}

$('dSave').onclick = async () => {
  if (!editing) return;
  const follow = $('dFollow').value ? new Date($('dFollow').value + 'T09:00').getTime() : null;
  await updateJob(editing.id, {
    title: $('dTitle').value.trim() || editing.title,
    company: $('dCompany').value.trim(),
    location: $('dLocation').value.trim(),
    salary: $('dSalary').value.trim(),
    status: $('dStatus').value,
    followUp: follow,
    referral: $('dReferral').value.trim(),
    url: $('dUrl').value.trim(),
    notes: $('dNotes').value.trim(),
  });
  $('detail').close();
  toast('Saved');
};

$('dDelete').onclick = async () => {
  if (!editing || !confirm(`Delete "${editing.title}"?`)) return;
  await deleteJob(editing.id);
  $('detail').close();
};

$('addBtn').onclick = async () => {
  const r = await addJob({ title: 'New role', status: 'wishlist' });
  if (!r.ok) { toast(r.error); return; }
  jobs = await getJobs();
  openDetail(r.job.id);
  $('dTitle').select();
};

// ---------- export, settings, alerts ----------
$('csvBtn').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([toCsv(jobs)], { type: 'text/csv' }));
  a.download = `pehlebhi-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
};

async function refreshAlertsBtn() {
  const on = await chrome.permissions.contains({ origins: JOB_ORIGINS });
  $('alertsBtn').textContent = on ? 'Alerts are on. Turn off' : 'Turn on alerts';
  $('welcomeAlerts').hidden = on;
  return on;
}

$('alertsBtn').onclick = async () => {
  const on = await chrome.permissions.contains({ origins: JOB_ORIGINS });
  if (on) await chrome.permissions.remove({ origins: JOB_ORIGINS });
  else await chrome.permissions.request({ origins: JOB_ORIGINS });
  refreshAlertsBtn();
};
$('welcomeAlerts').onclick = async () => {
  if (await chrome.permissions.request({ origins: JOB_ORIGINS })) toast('Alerts on');
  refreshAlertsBtn();
};
$('welcomeClose').onclick = () => { $('welcome').hidden = true; };

function openPlan() {
  refreshAlertsBtn();
  $('planDlg').showModal();
}
$('planBtn').onclick = openPlan;
$('planClose').onclick = () => $('planDlg').close();

$('backupBtn').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'pehlebhi', version: 1, jobs }, null, 2)], { type: 'application/json' }));
  a.download = `pehlebhi-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
};
$('restoreFile').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (j.app !== 'pehlebhi' || !Array.isArray(j.jobs)) throw new Error('not a PehleBhi backup');
    const list = j.jobs;
    await putJobs(list);
    toast(`Restored ${list.length} jobs`);
  } catch (ex) {
    alert('Could not restore: ' + ex.message);
  }
  e.target.value = '';
};

$('search').oninput = renderBoard;

async function load() {
  jobs = await getJobs();
  render();
}

chrome.storage.onChanged.addListener((ch) => { if (ch.jobs) load(); });

(async () => {
  await load();
  if (params.get('welcome')) $('welcome').hidden = false;
  refreshAlertsBtn();
  if (params.get('job')) openDetail(params.get('job'));
  if (params.get('filter') === 'followup') highlight(jobs.filter((j) => followUpDue(j)).map((j) => j.id));
})();
