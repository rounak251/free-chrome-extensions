// PehleBhi data: a list of jobs in chrome.storage.local, nothing on a server.
import { CONFIG } from './config.js';
import { urlKey, sourceName, companyKey } from './sites.js';

export const DAY = 24 * 60 * 60 * 1000;

export const STATUSES = [
  { id: 'wishlist', label: 'Wishlist' },
  { id: 'applied', label: 'Applied' },
  { id: 'test', label: 'Test / OA' },
  { id: 'interview', label: 'Interview' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'ghosted', label: 'No reply' },
];
export const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.id, s.label]));

export function newId() {
  return Math.random().toString(36).slice(2, 10);
}

export async function getJobs() {
  const { jobs } = await chrome.storage.local.get('jobs');
  return Array.isArray(jobs) ? jobs : [];
}

export async function putJobs(jobs) {
  await chrome.storage.local.set({ jobs });
}

export function findByUrl(jobs, url) {
  const k = urlKey(url);
  return k ? jobs.find((j) => j.key === k) : undefined;
}

export function companyHistory(jobs, company, exceptId) {
  const c = companyKey(company);
  if (!c) return [];
  return jobs.filter((j) => j.id !== exceptId && companyKey(j.company) === c)
    .sort((a, b) => (b.appliedAt || b.created) - (a.appliedAt || a.created));
}

export function daysAgo(ts, now = Date.now()) {
  return Math.max(0, Math.floor((now - ts) / DAY));
}

export function agoLabel(ts) {
  const d = daysAgo(ts);
  return d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

export function shortDate(ts) {
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// Applied with no change for ghostDays: worth a follow-up or marking "No reply".
export function isGhosting(job, now = Date.now()) {
  return job.status === 'applied' && now - (job.statusAt || job.created) >= CONFIG.ghostDays * DAY;
}

export function followUpDue(job, now = Date.now()) {
  return !!job.followUp && job.followUp <= now && !['offer', 'rejected', 'ghosted'].includes(job.status);
}

export async function addJob(fields) {
  const jobs = await getJobs();
  const url = String(fields.url || '').trim();
  const key = url ? urlKey(url) : `manual:${newId()}`;
  if (url && jobs.some((j) => j.key === key)) return { ok: false, error: 'This job is already saved.' };
  const now = Date.now();
  const status = fields.status || 'applied';
  const job = {
    id: newId(),
    key,
    url,
    title: String(fields.title || '').trim() || 'Untitled role',
    company: String(fields.company || '').trim(),
    location: String(fields.location || '').trim(),
    salary: String(fields.salary || '').trim(),
    source: fields.source || sourceName(url),
    notes: String(fields.notes || '').trim(),
    referral: String(fields.referral || '').trim(),
    jd: String(fields.jd || '').slice(0, 8000),
    status,
    statusAt: now,
    history: [{ status, at: now }],
    appliedAt: status === 'wishlist' ? null : now,
    followUp: fields.followUpDays ? now + Number(fields.followUpDays) * DAY : null,
    created: now,
    updated: now,
  };
  jobs.push(job);
  await putJobs(jobs);
  return { ok: true, job };
}

export async function updateJob(id, patch) {
  const jobs = await getJobs();
  const job = jobs.find((j) => j.id === id);
  if (!job) return null;
  const now = Date.now();
  if (patch.status && patch.status !== job.status) {
    job.history = [...(job.history || []), { status: patch.status, at: now }];
    job.statusAt = now;
    if (!job.appliedAt && patch.status !== 'wishlist') job.appliedAt = now;
    // Moving forward clears a follow-up that was for the old stage.
    if (['offer', 'rejected', 'ghosted'].includes(patch.status)) job.followUp = null;
  }
  if ('followUp' in patch && !('reminded' in patch)) job.reminded = false;
  Object.assign(job, patch, { updated: now });
  await putJobs(jobs);
  return job;
}

export async function deleteJob(id) {
  await putJobs((await getJobs()).filter((j) => j.id !== id));
}

export function stats(jobs, now = Date.now()) {
  const sent = jobs.filter((j) => j.status !== 'wishlist');
  const heard = sent.filter((j) => ['test', 'interview', 'offer', 'rejected'].includes(j.status) || (j.history || []).some((h) => ['test', 'interview', 'offer'].includes(h.status)));
  const thisWeek = sent.filter((j) => j.appliedAt && now - j.appliedAt < 7 * DAY).length;
  const ghosts = sent.filter((j) => j.status === 'ghosted' || isGhosting(j, now)).length;
  return {
    total: jobs.length,
    sent: sent.length,
    thisWeek,
    responseRate: sent.length ? Math.round((heard.length / sent.length) * 100) : 0,
    interviews: sent.filter((j) => (j.history || []).some((h) => h.status === 'interview')).length,
    ghosts,
    followUps: jobs.filter((j) => followUpDue(j, now)).length,
  };
}

function csvCell(s) {
  return `"${String(s ?? '').replace(/"/g, '""')}"`;
}

export function toCsv(jobs) {
  const head = ['Title', 'Company', 'Location', 'Status', 'Applied on', 'Last change', 'Salary', 'Source', 'Referral', 'URL', 'Notes'];
  const d = (ts) => (ts ? new Date(ts).toISOString().slice(0, 10) : '');
  const rows = jobs.map((j) => [j.title, j.company, j.location, STATUS_LABEL[j.status] || j.status, d(j.appliedAt), d(j.statusAt), j.salary, j.source, j.referral, j.url, j.notes]);
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}
