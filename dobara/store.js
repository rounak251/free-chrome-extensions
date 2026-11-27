// Saved data for Dobara. Everything stays in chrome.storage.local on this computer.

export function newId() {
  return Math.random().toString(36).slice(2, 10);
}

export function normQ(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export async function getData() {
  const d = await chrome.storage.local.get(['profiles', 'activeProfileId', 'bank', 'settings']);
  const profiles = Array.isArray(d.profiles) && d.profiles.length ? d.profiles : [{ id: 'main', name: 'Main', fields: {} }];
  const activeProfileId = profiles.some((p) => p.id === d.activeProfileId) ? d.activeProfileId : profiles[0].id;
  return {
    profiles,
    activeProfileId,
    bank: Array.isArray(d.bank) ? d.bank : [],
    settings: { autopilot: true, ...(d.settings || {}) },
  };
}

export async function saveData(patch) {
  await chrome.storage.local.set(patch);
}

export async function activeProfile() {
  const d = await getData();
  return d.profiles.find((p) => p.id === d.activeProfileId);
}

// Adds or updates answers. Returns how many were saved.
export async function addToBank(items) {
  const { bank } = await getData();
  let saved = 0;
  for (const it of items) {
    const q = String(it.q || '').trim();
    const value = String(it.value || '').trim();
    if (!q || !value) continue;
    const same = bank.find((b) => normQ(b.q) === normQ(q));
    if (same) { same.value = value; same.updated = Date.now(); saved++; continue; }
    bank.push({ id: newId(), q, value, added: Date.now() });
    saved++;
  }
  await saveData({ bank });
  return { saved, bank };
}
