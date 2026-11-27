// Functions run inside the job page with chrome.scripting.executeScript({ func }).
// Each one must be self-contained: Chrome copies only the function's source.

// Reads the job's title, company, location, salary and description.
export function extractJob() {
  const out = { title: '', company: '', location: '', salary: '', jd: '', url: location.href };
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const htmlToText = (h) => { const d = document.createElement('div'); d.innerHTML = h; return (d.innerText || d.textContent || '').trim(); };

  // 1. JSON-LD JobPosting: most job sites publish it for search engines.
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    let data;
    try { data = JSON.parse(s.textContent); } catch { continue; }
    const items = [].concat(data).flatMap((d) => (d && d['@graph'] ? d['@graph'] : [d]));
    const jp = items.find((x) => x && [].concat(x['@type']).includes('JobPosting'));
    if (!jp) continue;
    out.title = clean(jp.title);
    const org = jp.hiringOrganization;
    out.company = clean(typeof org === 'string' ? org : org && org.name);
    const loc = [].concat(jp.jobLocation || [])[0];
    const a = loc && loc.address;
    out.location = clean(typeof a === 'string' ? a : a && [a.addressLocality, a.addressRegion].filter(Boolean).join(', '));
    if (jp.jobLocationType === 'TELECOMMUTE') out.location = out.location ? `${out.location} (remote)` : 'Remote';
    const bs = jp.baseSalary;
    const v = bs && bs.value;
    if (v) {
      const nums = typeof v === 'object' ? [v.minValue, v.maxValue, v.value].filter((x) => x != null && x !== '').map(Number) : [Number(v)];
      const unit = String((typeof v === 'object' && v.unitText) || '').toUpperCase();
      if (bs.currency === 'INR' && (unit === 'YEAR' || !unit) && nums.length && nums.every((x) => x >= 100000)) {
        // Indian salaries read as lakhs per annum: 1800000-2400000 -> 18–24 LPA
        const lakh = (x) => String(Math.round((x / 100000) * 10) / 10);
        out.salary = `${[...new Set(nums.slice(0, 2).map(lakh))].join('–')} LPA`;
      } else if (nums.length) {
        const range = typeof v === 'object' ? [v.minValue, v.maxValue].filter((x) => x != null).join('–') || v.value : v;
        out.salary = `${bs.currency ? bs.currency + ' ' : ''}${range}${unit ? ' / ' + unit.toLowerCase() : ''}`;
      }
    }
    if (jp.description) out.jd = htmlToText(jp.description);
    break;
  }

  // 2. The visible page, for sites (and logged-in views) without JSON-LD.
  const pick = (sels) => {
    for (const sel of sels) {
      const e = document.querySelector(sel);
      const t = e && clean((e.innerText || e.textContent || '').split('\n')[0]);
      if (t) return t;
    }
    return '';
  };
  if (!out.title) {
    out.title = pick([
      '.job-details-jobs-unified-top-card__job-title', '.jobs-unified-top-card__job-title', '.top-card-layout__title',
      '[class*="jd-header-title"]', '.jobsearch-JobInfoHeader-title', '[data-testid="jobsearch-JobInfoHeader-title"]',
      '.profile_on_detail_page .profile', '.posting-headline h2', '[data-automation-id="jobPostingHeader"]',
      '.app-title', '.job__title h1', 'h1',
    ]);
  }
  if (!out.company) {
    out.company = pick([
      '.job-details-jobs-unified-top-card__company-name', '.jobs-unified-top-card__company-name', '.topcard__org-name-link',
      '[class*="jd-header-comp-name"] a', '[data-testid="inlineHeader-companyName"]', '[data-company-name="true"]',
      '.company_and_premium .link_display_like_text', '.company-name', '.company__name',
    ]);
  }
  if (!out.location) {
    out.location = pick([
      '.job-details-jobs-unified-top-card__primary-description-container .tvm__text', '.topcard__flavor--bullet',
      '[class*="jhc__location"]', '[data-testid="inlineHeader-companyLocation"]', '#location_names', '.location', '.posting-categories .location',
    ]);
  }

  // 3. Company from the address for hosted job boards.
  const host = location.hostname;
  const seg = location.pathname.split('/').filter(Boolean)[0] || '';
  const titleCase = (s) => s.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  if (!out.company) {
    if (/greenhouse\.io$/.test(host) || host === 'jobs.lever.co') out.company = titleCase(seg);
    else if (/myworkdayjobs\.com$/.test(host)) out.company = titleCase(host.split('.')[0]);
  }

  // 4. Last resort: the tab title, "Role | Company | Site" or "Role - Company".
  const og = document.querySelector('meta[property="og:title"]');
  const tt = clean((og && og.content) || document.title);
  if (!out.title || !out.company) {
    const parts = tt.split(/\s+[|–—-]\s+/).map(clean).filter(Boolean);
    if (!out.title && parts[0]) out.title = parts[0];
    if (!out.company && parts.length > 2) out.company = parts[1];
    if (!out.company) {
      const at = tt.match(/\bat\s+([^|–—-]+)/i);
      if (at) out.company = clean(at[1]);
    }
  }

  if (!out.jd) {
    const sel = String(getSelection && getSelection()).trim();
    const box = document.querySelector('.jobs-description__content, .description__text, [class*="job-desc"], #jobDescriptionText, .job-description, [data-automation-id="jobPostingDescription"], #content .section-wrapper, article, main');
    out.jd = sel.length > 80 ? sel : box ? clean(box.innerText).slice(0, 8000) : '';
  }
  out.title = out.title.slice(0, 200);
  out.company = out.company.slice(0, 120);
  out.location = out.location.slice(0, 120);
  return out;
}

// A small notice in the corner of the job page.
export function showBanner(headline, detail, color) {
  const id = 'pehlebhi-banner';
  const old = document.getElementById(id);
  if (old) old.remove();
  const host = document.createElement('div');
  host.id = id;
  host.style.cssText = 'position:fixed;top:72px;right:16px;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    .b{font:13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;background:#0b1f1d;color:#ecfdf5;border-left:4px solid ${color};
      border-radius:10px;padding:10px 34px 10px 12px;box-shadow:0 10px 30px rgba(0,0,0,.35);max-width:330px;position:relative}
    b{display:block;font-size:14px;margin-bottom:2px}
    .d{color:#a7f3d0;font-size:12px;white-space:pre-line}
    .x{position:absolute;top:6px;right:8px;background:none;border:0;color:#a7f3d0;font-size:16px;cursor:pointer}
    .tag{font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:#5eead4;font-weight:700}
  </style><div class="b" role="status"><div class="tag">PehleBhi</div><b></b><div class="d"></div><button class="x" aria-label="Close">×</button></div>`;
  root.querySelector('b').textContent = headline;
  root.querySelector('.d').textContent = detail || '';
  root.querySelector('.x').onclick = () => host.remove();
  document.documentElement.appendChild(host);
  setTimeout(() => host.isConnected && host.remove(), 12000);
}
