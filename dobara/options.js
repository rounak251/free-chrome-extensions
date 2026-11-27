import { SECTIONS } from './fields.js';
import { getData, saveData, addToBank, newId } from './store.js';

const $ = (id) => document.getElementById(id);
let data;

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 1400);
}

function current() {
  return data.profiles.find((p) => p.id === data.activeProfileId);
}

function renderChips() {
  const box = $('chips');
  box.innerHTML = '';
  for (const p of data.profiles) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (p.id === data.activeProfileId ? ' on' : '');
    b.textContent = p.name;
    b.onclick = async () => { data.activeProfileId = p.id; await saveData({ activeProfileId: p.id }); renderProfile(); };
    box.appendChild(b);
  }
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'chip';
  add.textContent = '+ Add profile';
  add.onclick = async () => {
    const name = prompt('Name this profile (for example "Data roles")', `Profile ${data.profiles.length + 1}`);
    if (!name) return;
    const p = { id: newId(), name: name.slice(0, 40), fields: { ...current().fields } };
    data.profiles.push(p);
    data.activeProfileId = p.id;
    await saveData({ profiles: data.profiles, activeProfileId: p.id });
    renderProfile();
  };
  box.appendChild(add);
  $('deleteProfile').hidden = data.profiles.length < 2;
  $('profileHint').textContent = data.profiles.length < 2 ? ' Tip: keep separate profiles for different roles.' : '';
}

function renderProfile() {
  renderChips();
  const form = $('profileForm');
  form.innerHTML = '';
  const fields = current().fields || {};
  for (const s of SECTIONS) {
    const h = document.createElement('h3');
    h.textContent = s.title;
    form.appendChild(h);
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (const f of s.fields) {
      const wrap = document.createElement('div');
      if (f.type === 'textarea') wrap.className = 'wide';
      const id = 'f_' + f.key;
      const input = f.type === 'textarea' ? document.createElement('textarea') : document.createElement('input');
      if (f.type !== 'textarea') input.type = f.type === 'date' ? 'text' : (f.type || 'text');
      if (f.type === 'date') input.placeholder = 'dd/mm/yyyy';
      input.id = id;
      input.name = f.key;
      if (f.placeholder) input.placeholder = f.placeholder;
      input.value = fields[f.key] || '';
      if (f.type === 'textarea') input.rows = f.key === 'coverLetter' ? 6 : 3;
      const label = document.createElement('label');
      label.htmlFor = id;
      label.textContent = f.label;
      wrap.append(label, input);
      grid.appendChild(wrap);
    }
    form.appendChild(grid);
  }
}

let saveTimer = 0;
$('profileForm').addEventListener('input', (e) => {
  const p = current();
  p.fields = { ...p.fields, [e.target.name]: e.target.value };
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => { await saveData({ profiles: data.profiles }); toast('Saved'); }, 400);
});

$('renameProfile').onclick = async () => {
  const name = prompt('New name for this profile', current().name);
  if (!name) return;
  current().name = name.slice(0, 40);
  await saveData({ profiles: data.profiles });
  renderChips();
};

$('deleteProfile').onclick = async () => {
  if (data.profiles.length < 2) return;
  if (!confirm(`Delete the profile "${current().name}"?`)) return;
  data.profiles = data.profiles.filter((p) => p.id !== data.activeProfileId);
  data.activeProfileId = data.profiles[0].id;
  await saveData({ profiles: data.profiles, activeProfileId: data.activeProfileId });
  renderProfile();
};

function renderBank() {
  $('bankCount').textContent = `${data.bank.length} saved`;
  const q = $('bankSearch').value.toLowerCase();
  const list = $('bankList');
  list.innerHTML = '';
  const items = data.bank.filter((b) => !q || b.q.toLowerCase().includes(q) || b.value.toLowerCase().includes(q))
    .sort((a, b) => (b.updated || b.added) - (a.updated || a.added));
  for (const b of items) {
    const row = document.createElement('div');
    row.className = 'bank-row';
    row.innerHTML = '<input type="text" aria-label="Question"><textarea aria-label="Answer" rows="1"></textarea><button class="icon" title="Delete" aria-label="Delete">✕</button>';
    const [qi, ai, del] = row.children;
    qi.value = b.q;
    ai.value = b.value;
    const save = async () => { b.q = qi.value.trim() || b.q; b.value = ai.value; b.updated = Date.now(); await saveData({ bank: data.bank }); toast('Saved'); };
    qi.onchange = save;
    ai.onchange = save;
    del.onclick = async () => { data.bank = data.bank.filter((x) => x.id !== b.id); await saveData({ bank: data.bank }); renderBank(); };
    list.appendChild(row);
  }
}

$('bankSearch').oninput = renderBank;
$('addAnswer').onclick = async () => {
  $('bankErr').textContent = '';
  const r = await addToBank([{ q: $('newQ').value, value: $('newA').value }]);
  if (!r.saved) { $('bankErr').textContent = 'Type a question and an answer.'; return; }
  data.bank = r.bank;
  $('newQ').value = '';
  $('newA').value = '';
  renderBank();
  toast('Added');
};

$('exportBtn').onclick = async () => {
  const d = await getData();
  const blob = new Blob([JSON.stringify({ app: 'dobara', version: 1, profiles: d.profiles, bank: d.bank }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dobara-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};

$('importFile').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const j = JSON.parse(await file.text());
    if (j.app !== 'dobara' || !Array.isArray(j.profiles)) throw new Error('not a Dobara backup');
    await saveData({ profiles: j.profiles, activeProfileId: j.profiles[0].id, bank: j.bank || [] });
    await load();
    toast('Backup restored');
  } catch (ex) {
    alert('Could not restore: ' + ex.message);
  }
  e.target.value = '';
};

$('wipe').onclick = async () => {
  if (!confirm('Delete your profile and every saved answer from this browser?')) return;
  await chrome.storage.local.remove(['profiles', 'activeProfileId', 'bank']);
  await load();
  toast('Deleted');
};

async function load() {
  data = await getData();
  renderProfile();
  renderBank();
}

load();
