// End-to-end test: loads all three extensions into Chrome for Testing, runs
// them against the pages in tools/testsite, checks the results and saves
// store screenshots to <ext>/store/.
//
//   bash tools/pack.sh && node tools/e2e.cjs
//
// Test copies of the extensions get localhost permissions so no click is needed
// to grant activeTab; the shipped code is otherwise unchanged.
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const assert = require('assert/strict');

const PW = process.env.PLAYWRIGHT_CORE || path.join(os.homedir(), 'Desktop/fraudshield-ai/frontend/node_modules/playwright-core');
const { chromium } = require(PW);
const CHROME = process.env.CHROME_BIN || path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');

const ROOT = path.resolve(__dirname, '..');
const SITE = path.join(__dirname, 'testsite');
const PORT = 8765;
const BASE = `http://localhost:${PORT}`;
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'ext-e2e-'));
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
const ok = (name) => { passed++; console.log('  ok', name); };

function testCopy(name, patch) {
  const dst = path.join(TMP, name);
  fs.cpSync(path.join(ROOT, name), dst, { recursive: true });
  const mf = path.join(dst, 'manifest.json');
  const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
  m.host_permissions = [...(m.host_permissions || []), `${BASE}/*`];
  patch && patch(m, dst);
  fs.writeFileSync(mf, JSON.stringify(m, null, 2));
  return dst;
}

function serve() {
  const types = { '.html': 'text/html', '.webm': 'video/webm' };
  return http.createServer((req, res) => {
    const file = path.join(SITE, decodeURIComponent(new URL(req.url, BASE).pathname));
    if (!file.startsWith(SITE) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    const stat = fs.statSync(file);
    const range = req.headers.range && req.headers.range.match(/bytes=(\d+)-(\d*)/);
    const type = types[path.extname(file)] || 'application/octet-stream';
    if (range) {
      const start = Number(range[1]);
      const end = range[2] ? Number(range[2]) : stat.size - 1;
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  }).listen(PORT);
}

async function main() {
  const server = serve();
  const dobara = testCopy('dobara');
  const clipcards = testCopy('clipcards', (m, dst) => {
    m.content_scripts[0].matches.push(`${BASE}/*`);
    const sp = path.join(dst, 'sidepanel.js');
    fs.writeFileSync(sp, fs.readFileSync(sp, 'utf8').replace(
      "const YT = /^https:\\/\\/(www\\.|m\\.)?youtube\\.com\\//;",
      "const YT = /^(https:\\/\\/(www\\.|m\\.)?youtube\\.com\\/|http:\\/\\/localhost:8765\\/)/;"));
  });
  const pehlebhi = testCopy('pehlebhi');
  const exts = [dobara, clipcards, pehlebhi];

  const ctx = await chromium.launchPersistentContext(path.join(TMP, 'profile'), {
    executablePath: CHROME,
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${exts.join(',')}`, `--load-extension=${exts.join(',')}`, '--autoplay-policy=no-user-gesture-required'],
  });
  const errors = [];
  ctx.on('weberror', (e) => errors.push(String(e.error())));

  // Find each extension's service worker by its manifest name.
  const sws = {};
  for (let i = 0; i < 40 && Object.keys(sws).length < 3; i++) {
    for (const w of ctx.serviceWorkers()) {
      const name = await w.evaluate(() => chrome.runtime.getManifest().short_name).catch(() => null);
      if (name) sws[name] = w;
    }
    if (Object.keys(sws).length < 3) await sleep(250);
  }
  assert.equal(Object.keys(sws).length, 3, 'all three service workers started');
  const idOf = (name) => new URL(sws[name].url()).host;
  const tabIdOf = (name, url) => sws[name].evaluate(async (u) => (await chrome.tabs.query({})).find((t) => (t.url || '').startsWith(u)).id, url);
  ok('three extensions loaded');
  // Close the welcome/options tabs opened on install.
  await sleep(500);
  for (const p of ctx.pages()) if (p.url().startsWith('chrome-extension://')) await p.close();

  // ======================= Dobara =======================
  console.log('Dobara');
  const D = sws.Dobara;
  await D.evaluate(() => chrome.storage.local.set({
    profiles: [{ id: 'main', name: 'Main', fields: {
      firstName: 'Asha', lastName: 'Rao', email: 'asha.rao@example.com', phone: '9876543210', countryCode: '+91',
      linkedin: 'https://www.linkedin.com/in/asha-rao-example', currentCTC: '8 LPA', expectedCTC: '12 LPA',
      noticePeriod: '30 days', relocate: 'Yes', college: 'Example Institute of Technology', graduationYear: '2027', cgpa: '8.4',
      coverLetter: 'I build backend services and want to work on systems at Acme scale.',
    } }],
  }));
  const form = await ctx.newPage();
  await form.goto(`${BASE}/form.html`);
  const formTab = await tabIdOf('Dobara', `${BASE}/form.html`);
  const r1 = await D.evaluate((id) => self.fillTab(id), formTab);
  const val = (sel) => form.$eval(sel, (e) => e.value);
  assert.equal(await val('#fn'), 'Asha');
  assert.equal(await val('#ln'), 'Rao');
  assert.equal(await val('#em'), 'asha.rao@example.com');
  assert.equal(await val('#cc'), '+91');
  assert.equal(await val('#ph'), '9876543210');
  assert.equal(await val('#cur'), '8', 'number field gets the number only');
  assert.equal(await val('#exp'), '12 LPA');
  assert.equal(await val('#np'), '30 days');
  assert.equal(await form.$eval('#r1', (e) => e.checked), true, 'relocate radio');
  assert.match(await val('#why'), /Acme scale/);
  assert.equal(await val('#pw'), '', 'password never filled');
  assert.equal(await val('#heard'), '', 'unknown question left empty');
  assert.equal(await form.evaluate(() => document.body.dataset.submitted || ''), '', 'never submits');
  assert.equal(r1.filled, 11);
  ok(`fills ${r1.filled} fields, skips password and unknown question, no submit`);
  assert.equal(await D.evaluate((id) => chrome.action.getBadgeText({ tabId: id }), formTab), '11');

  // Autopilot: step 2 fields appear after "Next".
  await form.click('#next');
  await form.waitForSelector('#col');
  await sleep(1200);
  assert.equal(await val('#col'), 'Example Institute of Technology');
  assert.equal(await val('#gy'), '2027');
  assert.equal(await val('#gpa'), '8.4');
  ok('autopilot fills the next step of a multi-step form');

  // Learning: type an answer to the unknown question; Dobara offers to remember it.
  await form.fill('#heard', 'A LinkedIn post by the hiring manager');
  await form.press('#heard', 'Tab');
  await form.waitForSelector('#dobara-toast-host >> text=Remember', { timeout: 4000 });
  await form.screenshot({ path: path.join(SHOTS, 'dobara-form.png') });
  await form.click('#dobara-toast-host >> button[data-a=yes]');
  await sleep(500);
  const bank = await D.evaluate(async () => (await chrome.storage.local.get('bank')).bank);
  assert.equal(bank.length, 1);
  assert.equal(bank[0].q, 'How did you hear about this role?');
  ok('remembers a typed answer after the person clicks Remember');

  await form.reload();
  const r2 = await D.evaluate((id) => self.fillTab(id), formTab);
  assert.equal(await val('#heard'), 'A LinkedIn post by the hiring manager');
  assert.equal(r2.fromBank, 1);
  ok('fills the remembered answer on the next visit');

  // Screenshots: popup and options.
  await form.reload();
  await form.screenshot({ path: path.join(SHOTS, 'dobara-form-empty.png') });
  const pop = await ctx.newPage();
  await pop.setViewportSize({ width: 300, height: 330 });
  await pop.goto(`chrome-extension://${idOf('Dobara')}/popup.html?tab=${formTab}`);
  await pop.click('#fill');
  await pop.waitForSelector('#result .num');
  await pop.screenshot({ path: path.join(SHOTS, 'dobara-popup.png') });
  await pop.close();
  const opt = await ctx.newPage();
  await opt.goto(`chrome-extension://${idOf('Dobara')}/options.html`);
  await opt.waitForSelector('#f_firstName');
  assert.equal(await opt.$eval('#f_firstName', (e) => e.value), 'Asha');
  await opt.screenshot({ path: path.join(ROOT, 'dobara/store/screenshot-2-profile.png') });
  // No cap on saved answers (1 saved already).
  const many = await opt.evaluate(async () => {
    const items = Array.from({ length: 40 }, (_, i) => ({ q: `Question number ${i} about something`, value: 'x' }));
    return (await import('./store.js')).addToBank(items);
  });
  assert.equal(many.bank.length, 41);
  ok('saves any number of answers (no limit)');
  // A second profile, which used to be a paid feature.
  await opt.evaluate(() => { window.prompt = () => 'Data roles'; });
  await opt.click('#chips .chip:last-child');
  await opt.waitForSelector('#chips .chip.on >> text=Data roles');
  assert.equal(await opt.$eval('#f_firstName', (e) => e.value), 'Asha', 'new profile starts as a copy');
  assert.equal(await opt.$$eval('#pro, #plan', (l) => l.length), 0, 'no paid-plan UI');
  ok('options page loads the profile; extra profiles work; no paid-plan UI');
  await opt.close();

  // ======================= ClipCards =======================
  console.log('ClipCards');
  const C = sws.ClipCards;
  const watch = await ctx.newPage();
  await watch.goto(`${BASE}/watch.html?v=TESTVIDEO01`);
  await watch.waitForFunction(() => document.querySelector('video').readyState >= 2);
  await watch.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 47; });
  await sleep(300);
  const watchTab = await tabIdOf('ClipCards', `${BASE}/watch.html`);
  await C.evaluate((id) => chrome.tabs.sendMessage(id, { type: 'cc-quick-note' }), watchTab);
  await watch.waitForSelector('.clipcards-quick textarea');
  await watch.fill('.clipcards-quick textarea', 'Dijkstra fails with negative edge weights: a settled node can still get shorter.');
  await watch.fill('.clipcards-quick input', 'Why does Dijkstra fail with negative edges?');
  await watch.screenshot({ path: path.join(SHOTS, 'clip-quick.png') });
  await watch.press('.clipcards-quick input', 'Enter');
  await watch.waitForSelector('.clipcards-quick', { state: 'detached' });
  let vids = await C.evaluate(async () => (await chrome.storage.local.get('videos')).videos);
  const v1 = vids.TESTVIDEO01;
  assert.equal(v1.title, "GATE CS: Dijkstra's Algorithm, Full Lecture");
  assert.equal(v1.channel, 'Exam Prep Academy');
  assert.equal(v1.notes[0].t, 47);
  assert.ok(v1.notes[0].card, 'note with a question becomes a card');
  ok('quick note (Alt+Shift+N box) saves time, title, channel and a flashcard');

  // More notes for the screenshots.
  await C.evaluate(async () => {
    const { videos } = await chrome.storage.local.get('videos');
    const add = (t, text, q) => videos.TESTVIDEO01.notes.push({ id: 'n' + t, t, text, q, created: Date.now(), ...(q ? { card: { box: 1, due: Date.now() + 864e5 * 2, reviews: 1 } } : {}) });
    add(12, 'Greedy: always settle the closest unsettled vertex.', '');
    add(95, 'With a binary heap: O((V + E) log V).', 'Time complexity of Dijkstra with a binary heap?');
    add(130, 'Use Bellman-Ford when edges can be negative; it also detects negative cycles.', '');
    videos.TESTVIDEO01.notes.sort((a, b) => a.t - b.t);
    videos.OTHERVID002 = { id: 'OTHERVID002', title: 'Normalisation: 1NF to BCNF in One Shot', channel: 'DBMS Simplified', updated: Date.now() - 864e5, notes: [
      { id: 'a', t: 300, text: 'BCNF: every determinant is a candidate key.', q: 'What is the BCNF condition?', card: { box: 2, due: Date.now() - 1000, reviews: 2 } },
      { id: 'b', t: 610, text: '3NF allows X -> A when A is prime.', q: '', created: Date.now() } ] };
    await chrome.storage.local.set({ videos });
  });

  await watch.evaluate(() => { document.querySelector('video').currentTime = 47; });
  await sleep(300);
  await watch.screenshot({ path: path.join(SHOTS, 'clip-watch.png') });
  const panel = await ctx.newPage();
  await panel.setViewportSize({ width: 380, height: 800 });
  await panel.goto(`chrome-extension://${idOf('ClipCards')}/sidepanel.html?tab=${watchTab}`);
  await panel.waitForSelector('#notes li .ts');
  assert.equal(await panel.$$eval('#notes li', (l) => l.length), 4);
  await panel.screenshot({ path: path.join(SHOTS, 'clip-panel-notes.png') });
  // Clicking a timestamp seeks the video.
  await panel.click('#notes li:nth-child(3) .ts');
  await sleep(400);
  const tNow = await watch.evaluate(() => document.querySelector('video').currentTime);
  assert.ok(tNow >= 95 && tNow < 97, `seek to 95, got ${tNow}`);
  ok('side panel lists notes; clicking a time seeks the video');

  // Revise: two cards due (the new one and the BCNF one).
  await panel.click('[data-view=revise]');
  await panel.waitForSelector('#reviseCard:not([hidden])');
  const firstQ = await panel.$eval('#cardQ', (e) => e.textContent);
  assert.ok(['Why does Dijkstra fail with negative edges?', 'What is the BCNF condition?'].includes(firstQ));
  // Make sure the Dijkstra card is the one on screen, then play its clip.
  if (firstQ !== 'Why does Dijkstra fail with negative edges?') {
    await panel.click('#showAns');
    await panel.click('[data-g=good]');
  }
  assert.equal(await panel.$eval('#cardQ', (e) => e.textContent), 'Why does Dijkstra fail with negative edges?');
  await watch.evaluate(() => { document.querySelector('video').currentTime = 5; });
  await panel.click('#playClip');
  await sleep(600);
  const clipStart = await watch.evaluate(() => document.querySelector('video').currentTime);
  assert.ok(clipStart >= 35 && clipStart < 37.5, `clip starts 12 s before the note (35), got ${clipStart}`);
  await panel.click('#showAns');
  assert.equal(await panel.$eval('#showAns', (b) => getComputedStyle(b).display), 'none', 'Show answer hides');
  await panel.screenshot({ path: path.join(SHOTS, 'clip-panel-revise.png') });
  ok('revise shows the card and "Play the clip" jumps to 12 s before the note');
  await watch.waitForFunction(() => document.querySelector('video').paused, null, { timeout: 30000 });
  const stopAt = await watch.evaluate(() => document.querySelector('video').currentTime);
  assert.ok(stopAt >= 55 && stopAt < 56.5, `clip stops 8 s after the note (55), got ${stopAt}`);
  ok(`clip pauses itself at ${stopAt.toFixed(1)} s`);
  await panel.click('[data-g=good]');
  vids = await C.evaluate(async () => (await chrome.storage.local.get('videos')).videos);
  const graded = vids.TESTVIDEO01.notes.find((n) => n.t === 47).card;
  assert.equal(graded.box, 1);
  assert.ok(graded.due > Date.now() + 864e5 - 60000);
  ok('grading "Good" schedules the card for tomorrow');
  await panel.click('[data-view=library]');
  await panel.waitForSelector('.video');
  await panel.screenshot({ path: path.join(SHOTS, 'clip-panel-library.png') });
  const [anki] = await Promise.all([panel.waitForEvent('download'), panel.click('#dlAnki')]);
  const ankiText = fs.readFileSync(await anki.path(), 'utf8');
  assert.equal(ankiText.trim().split('\n').length, 3, 'three cards exported');
  assert.match(ankiText, /Why does Dijkstra fail with negative edges\?/);
  const [md] = await Promise.all([panel.waitForEvent('download'), panel.click('#dlMd')]);
  assert.match(fs.readFileSync(await md.path(), 'utf8'), /## Normalisation: 1NF to BCNF/);
  ok('library lists videos; Anki and Markdown export download');

  // ======================= PehleBhi =======================
  console.log('PehleBhi');
  const J = sws.PehleBhi;
  const job = await ctx.newPage();
  await job.goto(`${BASE}/job.html`);
  const jobTab = await tabIdOf('PehleBhi', `${BASE}/job.html`);
  // Two old applications at the same company, made earlier.
  await J.evaluate(async () => {
    const day = 864e5, now = Date.now();
    const mk = (id, title, company, status, ago, extra = {}) => ({ id, key: 'manual:' + id, url: '', title, company, location: 'Bengaluru', salary: '', source: 'Naukri', notes: '', referral: '', jd: '',
      status, statusAt: now - ago * day, history: [{ status: 'applied', at: now - ago * day }, ...(status !== 'applied' ? [{ status, at: now - (ago - 5) * day }] : [])], appliedAt: now - ago * day, followUp: null, created: now - ago * day, updated: now, ...extra });
    await chrome.storage.local.set({ jobs: [
      mk('a1', 'SDE Intern', 'Flipkart Internet Private Limited', 'rejected', 80),
      mk('a2', 'Backend Engineer', 'Razorpay', 'interview', 12, { referral: 'Priya (college senior)' }),
      mk('a3', 'Software Engineer', 'Zepto', 'applied', 26),
      mk('a4', 'SDE 1', 'Swiggy', 'applied', 3, { followUp: now - 3600e3, source: 'LinkedIn' }),
      mk('a5', 'Graduate Engineer Trainee', 'Infosys', 'test', 6, { source: 'Unstop' }),
      mk('a6', 'Associate Engineer', 'Cred', 'wishlist', 1, { appliedAt: null, history: [{ status: 'wishlist', at: now - day }] }),
      mk('a7', 'Software Developer', 'Groww', 'offer', 40, { salary: '18 LPA' }),
      mk('a8', 'Frontend Engineer', 'PhonePe', 'applied', 9, { source: 'Internshala' }),
    ] });
  });

  const src = fs.readFileSync(path.join(ROOT, 'pehlebhi/inject.js'), 'utf8');
  const extractSrc = src.slice(src.indexOf('export function extractJob'), src.indexOf('// A small notice')).replace('export ', '');
  const info = await job.evaluate(`(${extractSrc.trim().replace(/^function extractJob/, 'function')})()`);
  assert.equal(info.title, 'Software Engineer I');
  assert.equal(info.company, 'Flipkart Internet Pvt Ltd');
  assert.equal(info.location, 'Bengaluru, Karnataka');
  assert.equal(info.salary, '18–24 LPA');
  assert.match(info.jd, /500 million/);
  ok('reads title, company, location, salary and description from JSON-LD');

  const jp = await ctx.newPage();
  await jp.setViewportSize({ width: 340, height: 600 });
  await jp.goto(`chrome-extension://${idOf('PehleBhi')}/popup.html?tab=${jobTab}`);
  await jp.waitForSelector('#history:not([hidden])');
  assert.match(await jp.$eval('#history', (e) => e.textContent), /applied here once before.*SDE Intern: Rejected/);
  assert.equal(await jp.$eval('#title', (e) => e.value), 'Software Engineer I');
  assert.ok(await jp.evaluate(() => document.documentElement.scrollHeight <= 600), 'popup fits in 600 px');
  await jp.screenshot({ path: path.join(SHOTS, 'jt-popup.png') });
  ok('popup pre-fills the job and warns: applied to this company before');
  await jp.click('#saveBtn');
  await sleep(500);
  const jobs = await J.evaluate(async () => (await chrome.storage.local.get('jobs')).jobs);
  const saved = jobs.find((j) => j.title === 'Software Engineer I');
  assert.ok(saved && saved.status === 'applied' && saved.followUp > Date.now() + 6 * 864e5 && saved.jd.includes('500 million'));
  ok('saves the job with status, 7-day follow-up and a copy of the description');

  await job.screenshot({ path: path.join(SHOTS, 'jt-job.png') });
  await job.reload();
  await job.waitForSelector('#pehlebhi-banner', { state: 'attached', timeout: 5000 });
  const bannerText = await job.$eval('#pehlebhi-banner', (h) => h.shadowRoot.textContent);
  assert.match(bannerText, /You already applied today/);
  assert.equal(await J.evaluate((id) => chrome.action.getBadgeText({ tabId: id }), jobTab), '✓');
  await job.screenshot({ path: path.join(SHOTS, 'jt-banner.png') });
  ok('re-opening the job shows "You already applied" and a ✓ badge');

  await J.evaluate(async () => {
    const { jobs } = await chrome.storage.local.get('jobs');
    for (const j of jobs) if (j.source === 'localhost') j.source = 'Naukri';
    await chrome.storage.local.set({ jobs });
  });
  const board = await ctx.newPage();
  await board.goto(`chrome-extension://${idOf('PehleBhi')}/board.html`);
  await board.waitForSelector('.job');
  assert.equal(await board.$$eval('.job', (l) => l.length), 9);
  assert.equal(await board.$eval('#welcome', (e) => getComputedStyle(e).display), 'none', 'welcome hidden without ?welcome');
  assert.match(await board.$eval('#nudges', (e) => e.textContent), /1 follow-up due.*Swiggy.*1 application with no reply/s);
  await board.screenshot({ path: path.join(ROOT, 'pehlebhi/store/screenshot-1-board.png') });
  // Drag Zepto from Applied to No reply.
  await board.dragAndDrop('.job[data-id=a3]', '.col[data-status=ghosted]');
  await sleep(300);
  assert.equal((await J.evaluate(async () => (await chrome.storage.local.get('jobs')).jobs)).find((j) => j.id === 'a3').status, 'ghosted');
  ok('board shows stats and nudges; drag and drop changes status');
  const [csv] = await Promise.all([board.waitForEvent('download'), board.click('#csvBtn')]);
  const csvText = fs.readFileSync(await csv.path(), 'utf8');
  assert.equal(csvText.trim().split('\n').length, 10, 'header + 9 jobs');
  assert.match(csvText, /"Software Engineer I","Flipkart Internet Pvt Ltd"/);
  ok('CSV export downloads every job');

  // Follow-up reminders: run the alarm handler.
  await J.evaluate(() => self.remind());
  const reminded = (await J.evaluate(async () => (await chrome.storage.local.get('jobs')).jobs)).find((j) => j.id === 'a4').reminded;
  assert.equal(reminded, true);
  ok('follow-up reminder fires once for the due job');

  // ======================= store screenshots =======================
  fs.copyFileSync(path.join(SHOTS, 'dobara-form.png'), path.join(ROOT, 'dobara/store/screenshot-1-fill.png'));
  for (const [name, img] of [['clip-quick', 'clipcards/store/screenshot-1-quick-note.png'], ['jt-banner', 'pehlebhi/store/screenshot-2-already-applied.png']]) {
    fs.copyFileSync(path.join(SHOTS, name + '.png'), path.join(ROOT, img));
  }
  fs.writeFileSync(path.join(TMP, 'panels.json'), JSON.stringify({
    dir: TMP, root: ROOT,
  }));
  console.log('\nscreens in', TMP);

  assert.deepEqual(errors, [], 'no page errors');
  ok('no uncaught page errors');
  await ctx.close();
  server.close();
  console.log(`\n${passed} checks passed`);
}

main().catch((e) => { console.error('\nFAILED:', e); process.exit(1); });
