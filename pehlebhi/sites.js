// Recognises job pages on the sites people in India apply through, so a job
// saved once is recognised again from any link to it.

// Sites where PehleBhi can show "already applied" (optional permission).
export const JOB_ORIGINS = [
  'https://www.linkedin.com/*',
  'https://www.naukri.com/*',
  'https://in.indeed.com/*',
  'https://www.indeed.com/*',
  'https://internshala.com/*',
  'https://wellfound.com/*',
  'https://www.foundit.in/*',
  'https://www.instahyre.com/*',
  'https://unstop.com/*',
  'https://cutshort.io/*',
  'https://www.glassdoor.co.in/*',
  'https://boards.greenhouse.io/*',
  'https://job-boards.greenhouse.io/*',
  'https://jobs.lever.co/*',
  'https://*.myworkdayjobs.com/*',
];

// A stable id for a job page, or null when the URL is not a recognised job page.
export function jobKey(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  const h = u.hostname.replace(/^www\./, '');
  const p = u.pathname;
  const q = (k) => u.searchParams.get(k);
  let m;
  const gh = q('gh_jid');
  if (gh) return `gh:${gh}`;
  if (h.endsWith('linkedin.com')) {
    m = p.match(/\/jobs\/view\/(?:[^/]*-)?(\d{6,})/);
    if (m) return `li:${m[1]}`;
    return q('currentJobId') ? `li:${q('currentJobId')}` : null;
  }
  if (h.endsWith('naukri.com')) {
    m = p.match(/job-listings-.*-(\d{9,})\/?$/);
    return m ? `nk:${m[1]}` : null;
  }
  if (/(^|\.)indeed\./.test(h)) {
    const jk = q('jk') || q('vjk');
    return jk ? `ind:${jk}` : null;
  }
  if (h === 'internshala.com') {
    m = p.match(/\/(internship|job)\/detail\/([^/?#]+)/);
    return m ? `is:${m[2]}` : null;
  }
  if (h.endsWith('greenhouse.io')) {
    m = p.match(/\/([^/]+)\/jobs\/(\d+)/);
    return m ? `gh:${m[2]}` : null;
  }
  if (h === 'jobs.lever.co') {
    m = p.match(/^\/([^/]+)\/([0-9a-f-]{36})/);
    return m ? `lv:${m[2]}` : null;
  }
  if (h.endsWith('myworkdayjobs.com')) {
    m = p.match(/\/job\/(?:.*\/)?[^/]*_([A-Za-z]*-?\d[\w-]*)\/?(?:apply.*)?$/);
    return m ? `wd:${h.split('.')[0]}:${m[1]}` : null;
  }
  if (h === 'wellfound.com') {
    m = p.match(/\/jobs\/(\d+)/);
    return m ? `wf:${m[1]}` : null;
  }
  if (h === 'foundit.in') {
    m = p.match(/-(\d{6,})\/?$/);
    return m ? `fi:${m[1]}` : null;
  }
  if (h === 'instahyre.com') {
    m = p.match(/\/job-(\d+)/);
    return m ? `ih:${m[1]}` : null;
  }
  if (h === 'unstop.com') {
    m = p.match(/^\/(jobs|internships|o)\/.*-(\d{5,})\/?$/);
    return m ? `us:${m[2]}` : null;
  }
  if (h === 'cutshort.io') {
    m = p.match(/^\/job\/([^/?#]+)/);
    return m ? `cs:${m[1]}` : null;
  }
  if (h.startsWith('glassdoor.')) {
    const jl = q('jl');
    m = p.match(/JV_[^.]*?(\d{8,})\.htm/);
    return jl ? `gd:${jl}` : m ? `gd:${m[1]}` : null;
  }
  return null;
}

// jobKey when known, otherwise the address without its query string.
export function urlKey(raw) {
  const k = jobKey(raw);
  if (k) return k;
  try {
    const u = new URL(raw);
    return `url:${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

export function sourceName(raw) {
  try {
    const h = new URL(raw).hostname.replace(/^www\./, '');
    const names = {
      'linkedin.com': 'LinkedIn', 'naukri.com': 'Naukri', 'in.indeed.com': 'Indeed', 'indeed.com': 'Indeed',
      'internshala.com': 'Internshala', 'wellfound.com': 'Wellfound', 'foundit.in': 'foundit', 'instahyre.com': 'Instahyre',
      'unstop.com': 'Unstop', 'cutshort.io': 'Cutshort', 'glassdoor.co.in': 'Glassdoor', 'boards.greenhouse.io': 'Greenhouse',
      'job-boards.greenhouse.io': 'Greenhouse', 'jobs.lever.co': 'Lever',
    };
    if (names[h]) return names[h];
    if (h.endsWith('myworkdayjobs.com')) return 'Workday';
    return h;
  } catch {
    return '';
  }
}

export function companyKey(name) {
  return String(name || '').toLowerCase()
    .replace(/\b(private|pvt|limited|ltd|inc|llc|llp|corp|corporation|co|plc|gmbh)\b\.?/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
