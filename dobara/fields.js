// Profile fields Dobara knows, the form wording that maps to each, and the
// order they are tried in. Patterns are strings because they travel to the
// content script by message (RegExp does not survive JSON).
//
// A pattern is tested against each piece of text describing a form field
// (its label, placeholder, aria-label, name and id), after normalising:
// lower case, camelCase split, punctuation to spaces.

export const SECTIONS = [
  {
    title: 'About you',
    fields: [
      { key: 'firstName', label: 'First name', match: '\\bfirst ?name\\b|\\bgiven ?name\\b|\\bfname\\b|\\bforename\\b' },
      { key: 'middleName', label: 'Middle name', match: '\\bmiddle ?name\\b' },
      { key: 'lastName', label: 'Last name', match: '\\blast ?name\\b|\\bsurname\\b|\\bfamily ?name\\b|\\blname\\b' },
      { key: 'fullName', label: 'Full name', match: '^(full |your |legal |candidate |applicant |candidate s )?name$|\\bfull ?name\\b|\\byour name\\b|\\bname as per\\b' },
      { key: 'email', label: 'Email', type: 'email', match: '\\be ?mail\\b' },
      { key: 'countryCode', label: 'Phone country code', placeholder: '+91', match: '\\bcountry ?code\\b|\\bdial(ing)? code\\b|\\bisd\\b|\\bphone code\\b' },
      { key: 'phone', label: 'Phone', type: 'tel', placeholder: '9876543210', match: '\\bphone\\b|\\bmobile\\b|\\bcontact (no|number)\\b|\\bwhats ?app\\b|\\btelephone\\b|\\bcell\\b' },
      { key: 'gender', label: 'Gender', match: '^gender$|\\bgender\\b' },
      { key: 'dob', label: 'Date of birth', type: 'date', match: '\\bdate of birth\\b|\\bdob\\b|\\bbirth ?date\\b' },
    ],
  },
  {
    title: 'Where you are',
    fields: [
      { key: 'address', label: 'Address', match: '\\baddress( line)?( 1)?$|\\bstreet\\b|\\bcurrent address\\b' },
      { key: 'city', label: 'City', match: '\\bcity\\b|\\bcurrent location\\b|^location$|\\btown\\b' },
      { key: 'state', label: 'State', match: '^state$|\\bstate\\b(?! of)|\\bprovince\\b|\\bregion\\b' },
      { key: 'country', label: 'Country', placeholder: 'India', match: '^country$|\\bcountry\\b(?! code)|\\bnationality\\b' },
      { key: 'pincode', label: 'PIN code', match: '\\bpin ?code\\b|\\bzip\\b|\\bpostal\\b|\\bpost code\\b' },
      { key: 'preferredLocations', label: 'Preferred locations', placeholder: 'Bengaluru, Hyderabad, Remote', match: '\\bpreferred (job )?locations?\\b|\\blocation preference\\b' },
      { key: 'relocate', label: 'Willing to relocate?', placeholder: 'Yes', match: '\\brelocat' },
    ],
  },
  {
    title: 'Links',
    fields: [
      { key: 'linkedin', label: 'LinkedIn URL', type: 'url', match: '\\blinked ?in\\b' },
      { key: 'github', label: 'GitHub URL', type: 'url', match: '\\bgit ?hub\\b' },
      { key: 'leetcode', label: 'LeetCode / coding profile', type: 'url', match: '\\bleet ?code\\b|\\bcode ?chef\\b|\\bcodeforces\\b|\\bhacker ?rank\\b|\\bcoding profile\\b' },
      { key: 'portfolio', label: 'Portfolio / website', type: 'url', match: '\\bportfolio\\b|\\bwebsite\\b|\\bpersonal (site|page|url)\\b|\\bblog\\b' },
    ],
  },
  {
    title: 'Work',
    fields: [
      { key: 'currentTitle', label: 'Current job title', match: '\\bcurrent (job )?(title|designation|role|position)\\b|\\bjob title\\b|^designation$' },
      { key: 'currentCompany', label: 'Current company', match: '\\bcurrent (company|employer|organi[sz]ation)\\b|\\bcompany name\\b|^employer$|\\bpresent employer\\b|^company$' },
      { key: 'totalExperience', label: 'Total experience (years)', placeholder: '2', match: '\\btotal (work |relevant )?experience\\b|\\byears? of (work |relevant |professional )?experience\\b|\\bexperience in years\\b|\\bhow many years\\b|^experience$' },
      { key: 'expectedCTC', label: 'Expected CTC', placeholder: '12 LPA', match: '\\bexpected (ctc|salary|compensation|package|pay)\\b|\\bdesired (salary|compensation|pay)\\b|\\bsalary expectation|\\bexpected annual' },
      { key: 'currentCTC', label: 'Current CTC', placeholder: '8 LPA', match: '\\bcurrent (ctc|salary|compensation|package|pay)\\b|\\bpresent (ctc|salary)\\b|^ctc$|\\bannual ctc\\b' },
      { key: 'noticePeriod', label: 'Notice period', placeholder: '30 days', match: '\\bnotice period\\b|\\bearliest (start|joining)\\b|\\bhow soon can you (join|start)\\b|\\bavailab(le|ility) to (join|start)\\b|\\bjoining (time|date)\\b' },
      { key: 'skills', label: 'Key skills', placeholder: 'Python, React, SQL', match: '\\bkey skills\\b|^skills$|\\bskill ?set\\b|\\btechnical skills\\b' },
    ],
  },
  {
    title: 'Education',
    fields: [
      { key: 'college', label: 'College / university', match: '\\bcollege\\b|\\buniversity\\b|\\binstitut(e|ion)\\b|^school$' },
      { key: 'degree', label: 'Degree', placeholder: 'B.Tech', match: '^degree$|\\bdegree\\b|\\bqualification\\b|\\beducation level\\b' },
      { key: 'branch', label: 'Branch / major', placeholder: 'Computer Science', match: '\\bbranch\\b|\\bmajor\\b|\\bspeciali[sz]ation\\b|\\bstream\\b|\\bdiscipline\\b|\\bfield of study\\b' },
      { key: 'graduationYear', label: 'Graduation year', placeholder: '2027', match: '\\bgraduation (year|date)\\b|\\byear of (passing|graduation|completion)\\b|\\bpassing (out )?year\\b|^batch$|\\bpass ?out\\b' },
      { key: 'cgpa', label: 'CGPA / percentage', placeholder: '8.4', match: '\\bc?gpa\\b|\\bcpi\\b|\\bpercentage\\b|\\baggregate\\b' },
    ],
  },
  {
    title: 'Longer answers',
    fields: [
      { key: 'summary', label: 'Short bio (2-3 lines)', type: 'textarea', textareaOnly: true, match: '\\babout (yourself|you)\\b|\\bsummary\\b|\\bintroduce yourself\\b|\\bprofile summary\\b|\\bbio\\b' },
      { key: 'coverLetter', label: 'Cover letter', type: 'textarea', textareaOnly: true, match: '\\bcover letter\\b|\\bwhy (do you want|are you interested|should we hire|this role|us)\\b|\\bmessage to (the )?hiring\\b|\\badditional information\\b' },
    ],
  },
];

// Fields tried first win, so specific wording comes before general wording.
export const PRIORITY = [
  'email', 'countryCode', 'phone', 'linkedin', 'github', 'leetcode', 'portfolio',
  'expectedCTC', 'currentCTC', 'noticePeriod', 'totalExperience', 'preferredLocations', 'relocate',
  'firstName', 'middleName', 'lastName', 'fullName', 'dob', 'gender',
  'currentTitle', 'currentCompany', 'graduationYear', 'cgpa', 'college', 'degree', 'branch', 'skills',
  'pincode', 'city', 'state', 'country', 'address', 'coverLetter', 'summary',
];

// HTML autocomplete tokens are the most reliable signal when a site sets them.
export const AUTOCOMPLETE = {
  'given-name': 'firstName',
  'additional-name': 'middleName',
  'family-name': 'lastName',
  name: 'fullName',
  email: 'email',
  tel: 'phone',
  'tel-national': 'phone',
  'tel-country-code': 'countryCode',
  'street-address': 'address',
  'address-line1': 'address',
  'address-level2': 'city',
  'address-level1': 'state',
  'country-name': 'country',
  'postal-code': 'pincode',
  organization: 'currentCompany',
  'organization-title': 'currentTitle',
  bday: 'dob',
  url: 'portfolio',
};

// Never filled and never learned.
export const SENSITIVE = '\\bpass(word|code)\\b|\\botp\\b|\\bone time\\b|\\bcaptcha\\b|\\bcv[vc]\\b|\\bcard (number|no)\\b|\\b(credit|debit) card\\b|\\baadh?aa?r\\b|\\bpan (card|number|no)\\b|^pan$|\\bssn\\b|\\bsocial security\\b|\\bbank account\\b|\\bifsc\\b|\\bupi\\b|\\bsecurity (question|answer)\\b|\\bverification code\\b|\\bsearch\\b|\\bcoupon\\b';

export function allFields() {
  return SECTIONS.flatMap((s) => s.fields);
}

export function rulesInOrder() {
  const byKey = Object.fromEntries(allFields().map((f) => [f.key, f]));
  return PRIORITY.map((k) => byKey[k]).filter(Boolean)
    .map((f) => ({ key: f.key, match: f.match, textareaOnly: !!f.textareaOnly }));
}

// Fills the gaps a person leaves: full name from first + last and back again.
export function deriveValues(fields) {
  const v = { ...fields };
  const trim = (s) => (s || '').trim();
  if (!trim(v.fullName) && (trim(v.firstName) || trim(v.lastName))) {
    v.fullName = [v.firstName, v.middleName, v.lastName].map(trim).filter(Boolean).join(' ');
  }
  if (trim(v.fullName) && !trim(v.firstName) && !trim(v.lastName)) {
    const parts = trim(v.fullName).split(/\s+/);
    v.firstName = parts[0];
    v.lastName = parts.length > 1 ? parts[parts.length - 1] : '';
  }
  if (!trim(v.countryCode) && trim(v.phone).startsWith('+91')) v.countryCode = '+91';
  for (const k of Object.keys(v)) if (!trim(v[k])) delete v[k];
  return v;
}
