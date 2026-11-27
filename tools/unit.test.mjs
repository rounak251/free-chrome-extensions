// Node unit tests for the pure parts: run with  node tools/unit.test.mjs
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const load = (p) => import(pathToFileURL(path.join(root, p)).href);
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

const sites = await load('pehlebhi/sites.js');
t('jobKey recognises job pages', () => {
  const cases = {
    'https://www.linkedin.com/jobs/view/4071234567/?refId=abc': 'li:4071234567',
    'https://www.linkedin.com/jobs/view/software-engineer-at-google-4071234567': 'li:4071234567',
    'https://www.linkedin.com/jobs/search/?currentJobId=4071234567&keywords=sde': 'li:4071234567',
    'https://www.naukri.com/job-listings-software-engineer-flipkart-bengaluru-0-to-2-years-201124012345': 'nk:201124012345',
    'https://in.indeed.com/viewjob?jk=9f8e7d6c5b4a3210&from=serp': 'ind:9f8e7d6c5b4a3210',
    'https://internshala.com/internship/detail/web-development-internship-in-delhi-at-acme1234567': 'is:web-development-internship-in-delhi-at-acme1234567',
    'https://boards.greenhouse.io/razorpay/jobs/5012345': 'gh:5012345',
    'https://razorpay.com/jobs/?gh_jid=5012345': 'gh:5012345',
    'https://jobs.lever.co/cred/3f2a1b4c-1234-4abc-9def-0123456789ab': 'lv:3f2a1b4c-1234-4abc-9def-0123456789ab',
    'https://jobs.lever.co/cred/3f2a1b4c-1234-4abc-9def-0123456789ab/apply': 'lv:3f2a1b4c-1234-4abc-9def-0123456789ab',
    'https://walmart.wd5.myworkdayjobs.com/en-US/WalmartExternal/job/Bangalore/Software-Engineer-III_R-1923456': 'wd:walmart:R-1923456',
    'https://wellfound.com/jobs/3012345-backend-engineer': 'wf:3012345',
    'https://unstop.com/jobs/software-engineer-acme-1234567': 'us:1234567',
    'https://www.linkedin.com/feed/': null,
    'https://www.naukri.com/software-engineer-jobs': null,
    'not a url': null,
  };
  for (const [url, want] of Object.entries(cases)) assert.equal(sites.jobKey(url), want, url);
  // The same LinkedIn job from search and from its own page is one job.
  assert.equal(sites.urlKey('https://www.linkedin.com/jobs/search/?currentJobId=42424242'), sites.urlKey('https://www.linkedin.com/jobs/view/42424242/'));
  assert.equal(sites.urlKey('https://careers.acme.com/roles/sde/?utm_source=x'), 'url:careers.acme.com/roles/sde');
});
t('companyKey ignores legal suffixes', () => {
  assert.equal(sites.companyKey('Flipkart Internet Pvt. Ltd.'), sites.companyKey('flipkart internet'));
  assert.equal(sites.companyKey('Razorpay Software Private Limited'), 'razorpay software');
  assert.notEqual(sites.companyKey('Google'), sites.companyKey('Google Cloud'));
});

const cc = await load('clipcards/store.js');
t('flashcard schedule', () => {
  const now = 1_000_000_000_000;
  const card = { box: 0, due: now, reviews: 0 };
  const good = cc.schedule(card, 'good', now);
  assert.equal(good.box, 1); assert.equal(good.due - now, 86400000);
  const easy = cc.schedule(good, 'easy', now);
  assert.equal(easy.box, 3); assert.equal(easy.due - now, 7 * 86400000);
  const again = cc.schedule(easy, 'again', now);
  assert.equal(again.box, 0); assert.equal(again.due - now, 600000);
  const top = cc.schedule({ box: 6, due: now }, 'easy', now);
  assert.equal(top.box, 6);
  assert.equal(cc.waitLabel(600000), '10 min');
  assert.equal(cc.schedule(card, 'hard', now).due - now, 3600000);
  assert.equal(cc.waitLabel(3600000), '1 hr');
  assert.equal(cc.fmtTime(3725), '1:02:05');
  assert.equal(cc.fmtTime(65), '1:05');
});
t('exports', () => {
  const videos = { abc: { id: 'abc', title: 'Lecture "1"', channel: 'Ch', notes: [{ id: 'n', t: 75, text: 'Relax edges', q: 'What does Dijkstra do?', card: { box: 0, due: 0 } }, { id: 'm', t: 5, text: 'intro' }] } };
  const md = cc.toMarkdown(videos);
  assert.match(md, /\[1:15\]\(https:\/\/www\.youtube\.com\/watch\?v=abc&t=75s\) Relax edges/);
  const csv = cc.toAnkiCsv(videos);
  assert.equal(csv.split('\n').length, 1);
  assert.match(csv, /Lecture ""1""/);
  assert.equal(cc.dueCards(videos, 1).length, 1);
});

const fields = await load('dobara/fields.js');
t('field rules', () => {
  const rules = fields.rulesInOrder().map((r) => ({ ...r, re: new RegExp(r.match, 'i') }));
  const keyFor = (label, textarea = false) => (rules.find((r) => (!r.textareaOnly || textarea) && r.re.test(label)) || {}).key || null;
  const cases = {
    'first name': 'firstName', 'last name': 'lastName', 'name': 'fullName', 'full name': 'fullName',
    'email address': 'email', 'mobile number': 'phone', 'country code': 'countryCode',
    'current ctc in lpa': 'currentCTC', 'expected ctc in lpa': 'expectedCTC', 'notice period': 'noticePeriod',
    'linkedin profile url': 'linkedin', 'github': 'github', 'year of passing': 'graduationYear', 'cgpa': 'cgpa',
    'college university': 'college', 'total experience in years': 'totalExperience', 'company name': 'currentCompany',
    'are you willing to relocate to bengaluru': 'relocate', 'pin code': 'pincode', 'current location': 'city',
    'how did you hear about this role': null, 'user name': null, 'company website': 'portfolio',
  };
  for (const [label, want] of Object.entries(cases)) assert.equal(keyFor(label), want, label);
  assert.equal(keyFor('why do you want to join acme', true), 'coverLetter');
  assert.equal(keyFor('why do you want to join acme', false), null);
  const sens = new RegExp(fields.SENSITIVE, 'i');
  for (const s of ['password', 'aadhaar number', 'pan number', 'enter otp', 'cvv', 'upi id']) assert.ok(sens.test(s), s);
  for (const s of ['first name', 'pin code', 'company']) assert.ok(!sens.test(s), s);
});
t('deriveValues', () => {
  assert.deepEqual(fields.deriveValues({ fullName: 'Asha Kumari Rao' }), { fullName: 'Asha Kumari Rao', firstName: 'Asha', lastName: 'Rao' });
  assert.equal(fields.deriveValues({ firstName: 'Asha', lastName: 'Rao' }).fullName, 'Asha Rao');
  assert.equal(fields.deriveValues({ phone: '+91 98765 43210' }).countryCode, '+91');
});
console.log(`\n${n} groups passed`);
