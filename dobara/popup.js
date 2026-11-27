import { getData, saveData } from './store.js';

const $ = (id) => document.getElementById(id);
// ?tab=<id> points the popup at a given tab (used by the screenshot and test scripts).
const forcedTab = Number(new URLSearchParams(location.search).get('tab')) || null;

async function init() {
  const d = await getData();
  $('autopilot').checked = d.settings.autopilot;
  if (d.profiles.length > 1) {
    $('profileRow').hidden = false;
    for (const p of d.profiles) $('profile').add(new Option(p.name, p.id, false, p.id === d.activeProfileId));
  }
  const filledCount = Object.values(d.profiles.find((p) => p.id === d.activeProfileId).fields || {}).filter((v) => String(v).trim()).length;
  if (!filledCount && !d.bank.length) {
    $('result').innerHTML = '';
    $('result').textContent = 'Add your details once and Dobara fills every form after that.';
    $('fill').textContent = 'Set up my profile';
    $('fill').onclick = () => chrome.runtime.openOptionsPage();
  } else {
    $('fill').onclick = fill;
  }
}

async function fill() {
  const [tab] = forcedTab ? [await chrome.tabs.get(forcedTab)] : await chrome.tabs.query({ active: true, currentWindow: true });
  $('fill').disabled = true;
  $('fill').textContent = 'Filling…';
  const r = await chrome.runtime.sendMessage({ type: 'dobara-fill-tab', tabId: tab.id });
  $('fill').disabled = false;
  $('fill').textContent = 'Fill again';
  const out = $('result');
  out.className = 'small';
  if (r.error) {
    out.textContent = r.error;
    out.classList.add('err');
    if (r.needsSetup) { $('fill').textContent = 'Set up my profile'; $('fill').onclick = () => chrome.runtime.openOptionsPage(); }
    return;
  }
  if (!r.filled) {
    out.textContent = r.seen
      ? 'Nothing to fill: the fields are already filled, or Dobara does not know these questions yet. Type your answers and Dobara will offer to remember them.'
      : 'No form fields found on this page. If the form is in a pop-up frame, open the frame in its own tab.';
    return;
  }
  out.innerHTML = '<span class="num"></span> <span></span>';
  out.querySelector('.num').textContent = r.filled;
  out.querySelector('span:last-child').textContent =
    `field${r.filled === 1 ? '' : 's'} filled${r.fromBank ? `, ${r.fromBank} from your saved answers` : ''}. Green outline = filled by Dobara. Check them, then submit.`;
}

$('autopilot').onchange = async (e) => {
  const d = await getData();
  await saveData({ settings: { ...d.settings, autopilot: e.target.checked } });
};
$('profile').onchange = (e) => saveData({ activeProfileId: e.target.value });
$('openOptions').onclick = () => chrome.runtime.openOptionsPage();

init();
