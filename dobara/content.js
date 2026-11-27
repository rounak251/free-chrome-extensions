// Dobara content script. Injected only when the person asks for a fill (popup,
// shortcut or right-click), so it never runs on a page they did not choose.
// It fills empty fields, never submits, and offers to remember answers the
// person types into fields it could not fill.

(() => {
  if (typeof window.__dobaraCleanup === 'function') window.__dobaraCleanup();

  const OUTLINE = '#16a34a';
  const AUTOPILOT_MS = 15 * 60 * 1000;
  const STOP = new Set(['a', 'an', 'the', 'is', 'are', 'you', 'your', 'do', 'does', 'have', 'of', 'to', 'in', 'for', 'and', 'or', 'on', 'with', 'what', 'please', 'enter', 'select', 'this', 'our', 'we', 'us', 'be', 'if', 'any', 'at', 'as', 'by', 'it', 'can', 'will', 'would', 'how', 'which', 'required', 'optional']);

  const st = {
    values: {},
    rules: [],
    autocomplete: {},
    sensitive: null,
    bank: [],
    filled: new WeakMap(), // element -> value Dobara put there
    pending: new Map(),    // normalised question -> {q, value}
    observer: null,
    stopAt: 0,
    toastHost: null,
  };

  // ---------- text helpers ----------
  function norm(s) {
    return String(s || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .replace(/[_\-.\[\]():*?/\\'"|,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function tokens(s) {
    return new Set(norm(s).split(' ').filter((w) => w.length > 1 && !STOP.has(w)));
  }
  function similar(a, b) {
    const A = tokens(a), B = tokens(b);
    if (!A.size || !B.size) return 0;
    let both = 0;
    for (const w of A) if (B.has(w)) both++;
    if (both === 0) return 0;
    if (A.size === 1 && B.size === 1) return 1;
    if (both < 2) return 0;
    return (2 * both) / (A.size + B.size);
  }
  function textOf(n) {
    if (!n) return '';
    return String(n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  }

  // ---------- finding fields ----------
  const SKIP_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image', 'file', 'password', 'checkbox', 'range', 'color', 'search']);

  function collect(root, out) {
    root.querySelectorAll('input, textarea, select').forEach((e) => out.push(e));
    root.querySelectorAll('*').forEach((n) => { if (n.shadowRoot) collect(n.shadowRoot, out); });
    return out;
  }

  function visible(el) {
    if (el.type === 'radio') {
      const lab = el.labels && el.labels[0];
      return !!(el.getClientRects().length || (lab && lab.getClientRects().length));
    }
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }

  function usable(el) {
    if (el.disabled || el.readOnly) return false;
    if (el.tagName === 'INPUT' && SKIP_TYPES.has((el.type || 'text').toLowerCase())) return false;
    return visible(el);
  }

  function nearbyQuestion(el) {
    const fs = el.closest('fieldset');
    if (fs) {
      const lg = fs.querySelector('legend');
      if (lg && textOf(lg)) return textOf(lg);
    }
    const group = el.closest('[role=radiogroup], [role=group]');
    if (group) {
      const t = group.getAttribute('aria-label') || labelledBy(group);
      if (t) return t;
    }
    let node = el;
    for (let i = 0; i < 5 && node && node !== document.body; i++) {
      let sib = node.previousElementSibling;
      while (sib) {
        const t = textOf(sib);
        if (t && t.length <= 200 && !sib.querySelector('input, select, textarea')) return t;
        sib = sib.previousElementSibling;
      }
      node = node.parentElement;
    }
    return '';
  }

  function labelledBy(el) {
    const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
    const root = el.getRootNode();
    return ids.map((id) => textOf((root.getElementById && root.getElementById(id)) || document.getElementById(id))).filter(Boolean).join(' ');
  }

  // The question a person would read for this field.
  function questionFor(el) {
    if (el.type === 'radio') return nearbyQuestion(el);
    const own = [];
    if (el.labels) for (const l of el.labels) own.push(textOf(l));
    own.push(labelledBy(el));
    own.push(el.getAttribute('aria-label') || '');
    const q = own.map((s) => s.trim()).filter(Boolean).join(' ');
    return q || nearbyQuestion(el) || el.getAttribute('placeholder') || '';
  }

  // Every piece of text that describes the field, normalised.
  function partsFor(el) {
    const raw = [questionFor(el), el.getAttribute('placeholder'), el.getAttribute('aria-label'), el.name, el.id, el.getAttribute('data-automation-id')];
    if (el.type !== 'radio' && el.labels && el.labels.length) raw.unshift(...[...el.labels].map(textOf));
    return [...new Set(raw.map(norm).filter(Boolean))];
  }

  function isSensitive(el, parts) {
    const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
    if (ac.startsWith('cc-') || ac.includes('password') || ac === 'one-time-code') return true;
    return parts.some((p) => st.sensitive.test(p));
  }

  function profileKeyFor(el, parts) {
    const ac = (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/).pop();
    if (st.autocomplete[ac]) return st.autocomplete[ac];
    const t = (el.type || '').toLowerCase();
    if (t === 'email') return 'email';
    for (const r of st.rules) {
      if (r.textareaOnly && el.tagName !== 'TEXTAREA') continue;
      if (parts.some((p) => r.re.test(p))) return r.key;
    }
    if (t === 'tel') return 'phone';
    return null;
  }

  function bankAnswerFor(question) {
    if (!question) return null;
    let best = null, bestScore = 0;
    for (const item of st.bank) {
      const s = norm(item.q) === norm(question) ? 1.01 : similar(item.q, question);
      if (s > bestScore) { best = item; bestScore = s; }
    }
    return bestScore >= 0.75 ? best : null;
  }

  // ---------- writing values ----------
  function setValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  function optionScore(optText, value) {
    const a = norm(optText), b = norm(value);
    if (!a || !b) return 0;
    if (a === b) return 3;
    if (a.startsWith(b) || b.startsWith(a)) return 2;
    if (a.includes(b) || b.includes(a)) return 1.5;
    const na = a.match(/\d+(\.\d+)?/), nb = b.match(/\d+(\.\d+)?/);
    if (na && nb && na[0] === nb[0]) return 1.2;
    return similar(a, b) >= 0.5 ? 1 : 0;
  }

  function fillSelect(el, value) {
    let best = -1, bestScore = 0;
    [...el.options].forEach((o, i) => {
      if (o.disabled || (i === 0 && !o.value)) return;
      const s = Math.max(optionScore(o.textContent, value), optionScore(o.value, value));
      if (s > bestScore) { best = i; bestScore = s; }
    });
    if (best < 0) return false;
    setValue(el, el.options[best].value);
    return true;
  }

  function radioGroup(el) {
    const root = el.form || el.getRootNode();
    return el.name ? [...root.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)] : [el];
  }

  function fillRadio(el, value) {
    const group = radioGroup(el);
    if (group.some((r) => r.checked)) return null;
    let best = null, bestScore = 0;
    for (const r of group) {
      const label = (r.labels && r.labels[0] && textOf(r.labels[0])) || r.getAttribute('aria-label') || r.value;
      const s = optionScore(label, value);
      if (s > bestScore) { best = r; bestScore = s; }
    }
    if (!best) return null;
    best.click();
    return best;
  }

  function mark(el) {
    const target = el.type === 'radio' && el.labels && el.labels[0] ? el.labels[0] : el;
    const prev = target.style.outline;
    target.style.outline = `2px solid ${OUTLINE}`;
    target.style.outlineOffset = '1px';
    const clear = () => { target.style.outline = prev; target.style.outlineOffset = ''; };
    el.addEventListener('focus', clear, { once: true });
  }

  function adaptValue(el, value) {
    if (el.type === 'number') {
      const m = String(value).match(/-?\d+(\.\d+)?/);
      return m ? m[0] : null;
    }
    if (el.type === 'date') {
      const v = String(value).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
      const m = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/); // dd/mm/yyyy
      return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
    }
    if (el.maxLength > 0 && String(value).length > el.maxLength) return String(value).slice(0, el.maxLength);
    return String(value);
  }

  function fillAll() {
    const fields = collect(document, []).filter(usable);
    const doneGroups = new Set();
    let fromProfile = 0, fromBank = 0;
    for (const el of fields) {
      if (st.filled.has(el)) continue;
      if (el.type === 'radio') {
        if (doneGroups.has(el.name)) continue;
        doneGroups.add(el.name);
      } else if (el.tagName === 'SELECT') {
        if (el.selectedIndex > 0 && el.value) continue;
      } else if (el.value && el.value.trim()) {
        continue;
      }

      const parts = partsFor(el);
      if (isSensitive(el, parts)) continue;
      const key = profileKeyFor(el, parts);
      let value = key ? st.values[key] : undefined;
      let source = 'profile';
      if (!value) {
        const hit = bankAnswerFor(questionFor(el));
        if (hit) { value = hit.value; source = 'bank'; }
      }
      if (!value) continue;

      let ok = false;
      if (el.type === 'radio') {
        const chosen = fillRadio(el, value);
        if (chosen) { st.filled.set(chosen, value); mark(chosen); ok = true; }
      } else if (el.tagName === 'SELECT') {
        ok = fillSelect(el, value);
      } else {
        const v = adaptValue(el, value);
        if (v != null) { setValue(el, v); ok = true; }
      }
      if (ok && el.type !== 'radio') { st.filled.set(el, el.value); mark(el); }
      if (ok) source === 'bank' ? fromBank++ : fromProfile++;
    }
    return { filled: fromProfile + fromBank, fromProfile, fromBank, seen: fields.length };
  }

  // ---------- autopilot for multi-step forms ----------
  let debounce = 0;
  function startAutopilot() {
    st.stopAt = Date.now() + AUTOPILOT_MS;
    if (st.observer) return;
    st.observer = new MutationObserver(() => {
      if (Date.now() > st.stopAt) return stopAutopilot();
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        const r = fillAll();
        if (r.filled) chrome.runtime.sendMessage({ type: 'dobara-autofilled', n: r.filled }).catch(() => {});
      }, 500);
    });
    st.observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  function stopAutopilot() {
    if (st.observer) st.observer.disconnect();
    st.observer = null;
  }

  // ---------- learning ----------
  function currentAnswer(el) {
    if (el.tagName === 'SELECT') {
      const o = el.options[el.selectedIndex];
      return o && el.value ? textOf(o) || o.value : '';
    }
    if (el.type === 'radio') {
      const chosen = radioGroup(el).find((r) => r.checked);
      return chosen ? ((chosen.labels && chosen.labels[0] && textOf(chosen.labels[0])) || chosen.value) : '';
    }
    return (el.value || '').trim();
  }

  function onUserChange(e) {
    if (!e.isTrusted) return;
    const el = e.composedPath ? e.composedPath()[0] : e.target;
    if (!el || !el.tagName || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || !usable(el)) return;
    const parts = partsFor(el);
    if (isSensitive(el, parts)) return;
    const q = questionFor(el).trim();
    const value = currentAnswer(el);
    if (!q || q.length < 3 || !value || value.length > 3000) return;
    if (st.filled.get(el) === el.value && el.type !== 'radio') return; // still our value
    const key = profileKeyFor(el, parts);
    if (key && st.values[key] && norm(st.values[key]) === norm(value)) return;
    const known = bankAnswerFor(q);
    if (known && norm(known.value) === norm(value)) return;
    st.pending.set(norm(q), { q: q.slice(0, 300), value });
    showLearnToast();
  }

  let toastTimer = 0;
  function showLearnToast() {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(renderToast, 1200);
  }

  function toastRoot() {
    if (st.toastHost && st.toastHost.isConnected) return st.toastHost.shadowRoot;
    const host = document.createElement('div');
    host.id = 'dobara-toast-host';
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      .t{font:13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;background:#111827;color:#f9fafb;border-radius:10px;
        box-shadow:0 8px 30px rgba(0,0,0,.35);padding:12px 14px;width:320px}
      .h{font-weight:700;margin-bottom:6px;display:flex;gap:6px;align-items:center}
      .dot{width:8px;height:8px;border-radius:50%;background:#f97316;display:inline-block}
      ul{margin:4px 0 10px;padding:0;list-style:none;max-height:150px;overflow:auto}
      li{padding:3px 0;border-top:1px solid #374151;font-size:12px}
      li b{color:#d1d5db;font-weight:500;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      li span{color:#fdba74;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
      .r{display:flex;gap:8px;justify-content:flex-end}
      button{font:inherit;font-weight:600;border-radius:6px;border:1px solid #4b5563;background:#1f2937;color:#f9fafb;padding:5px 12px;cursor:pointer}
      button.p{background:#f97316;border-color:#f97316;color:#111827}
    </style><div class="t" role="status"></div>`;
    document.documentElement.appendChild(host);
    st.toastHost = host;
    return root;
  }

  function renderToast(message) {
    const box = toastRoot().querySelector('.t');
    if (message) {
      box.innerHTML = '<div class="h"><span class="dot"></span><span></span></div>';
      box.querySelector('.h span:last-child').textContent = message;
      setTimeout(() => st.toastHost && st.toastHost.remove(), 3500);
      return;
    }
    const items = [...st.pending.values()];
    if (!items.length) return;
    box.innerHTML = `<div class="h"><span class="dot"></span><span>Dobara: remember ${items.length === 1 ? 'this answer' : `these ${items.length} answers`} for next time?</span></div>
      <ul></ul><div class="r"><button data-a="no">Not now</button><button class="p" data-a="yes">Remember</button></div>`;
    const ul = box.querySelector('ul');
    for (const it of items) {
      const li = document.createElement('li');
      li.innerHTML = '<b></b><span></span>';
      li.querySelector('b').textContent = it.q;
      li.querySelector('span').textContent = it.value;
      ul.appendChild(li);
    }
    box.onclick = async (e) => {
      const a = e.target.dataset && e.target.dataset.a;
      if (!a) return;
      const list = [...st.pending.values()];
      st.pending.clear();
      if (a === 'no') { st.toastHost.remove(); return; }
      try {
        const r = await chrome.runtime.sendMessage({ type: 'dobara-learn', items: list });
        if (r && r.bank) st.bank = r.bank;
        renderToast(r && r.message ? r.message : 'Saved.');
      } catch {
        renderToast('Could not save. Reload the page and try again.');
      }
    };
  }

  // ---------- wiring ----------
  function onMessage(msg, _sender, send) {
    if (msg.type === 'dobara-ping') { send({ ok: true }); return; }
    if (msg.type === 'dobara-fill') {
      st.values = msg.values || {};
      st.bank = msg.bank || [];
      st.autocomplete = msg.autocomplete || {};
      st.sensitive = new RegExp(msg.sensitive, 'i');
      st.rules = (msg.rules || []).map((r) => ({ ...r, re: new RegExp(r.match, 'i') }));
      const r = fillAll();
      if (msg.autopilot) startAutopilot(); else stopAutopilot();
      send(r);
    }
  }

  chrome.runtime.onMessage.addListener(onMessage);
  document.addEventListener('change', onUserChange, true);

  window.__dobaraCleanup = () => {
    stopAutopilot();
    document.removeEventListener('change', onUserChange, true);
    try { chrome.runtime.onMessage.removeListener(onMessage); } catch {}
    if (st.toastHost) st.toastHost.remove();
  };
})();
