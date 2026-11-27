// ClipCards content script on YouTube: reports the current video and time to
// the side panel, seeks and plays clips for revision, and shows the quick-note
// box (Alt+Shift+N) over the player.

(() => {
  if (window.__clipcards) return;
  window.__clipcards = true;

  let clipEnd = null;
  let wasPlaying = false;

  function video() {
    return document.querySelector('#movie_player video') || document.querySelector('video.html5-main-video') || document.querySelector('video');
  }

  function videoId() {
    const u = new URL(location.href);
    const v = u.searchParams.get('v');
    if (v) return v;
    const m = u.pathname.match(/^\/(shorts|live)\/([\w-]{6,})/);
    return m ? m[2] : null;
  }

  function title() {
    const h = document.querySelector('ytd-watch-metadata h1, h1.ytd-watch-metadata, #title h1');
    const t = (h && h.innerText.trim()) || document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/, '');
    return t.slice(0, 200);
  }

  function channel() {
    const c = document.querySelector('ytd-watch-metadata #channel-name a, #owner #channel-name a, ytd-channel-name a');
    return c ? c.innerText.trim().slice(0, 100) : '';
  }

  function state() {
    const v = video();
    return {
      videoId: videoId(),
      title: title(),
      channel: channel(),
      time: v ? v.currentTime : 0,
      duration: v ? v.duration || 0 : 0,
      paused: v ? v.paused : true,
    };
  }

  function playClip(start, end) {
    const v = video();
    if (!v) return false;
    v.currentTime = Math.max(0, start);
    clipEnd = end;
    v.play().catch(() => {});
    return true;
  }

  function onTimeUpdate(e) {
    if (clipEnd != null && e.target.currentTime >= clipEnd) {
      e.target.pause();
      clipEnd = null;
    }
  }
  document.addEventListener('timeupdate', onTimeUpdate, true);
  // A manual seek or pause cancels the clip stop.
  document.addEventListener('seeking', (e) => { if (clipEnd != null && Math.abs(e.target.currentTime - clipEnd) > 120) clipEnd = null; }, true);

  async function runPendingClip() {
    const { pendingClip } = await chrome.storage.local.get('pendingClip');
    if (!pendingClip || pendingClip.videoId !== videoId() || Date.now() - pendingClip.at > 60000) return;
    await chrome.storage.local.remove('pendingClip');
    // The player needs a moment after navigation before seeking sticks.
    let tries = 0;
    const tick = () => {
      const v = video();
      if (v && v.readyState >= 1) playClip(pendingClip.start, pendingClip.end);
      else if (tries++ < 40) setTimeout(tick, 250);
    };
    tick();
  }

  // ---------- quick note box ----------
  let box = null;
  function closeBox(resume) {
    if (!box) return;
    box.remove();
    box = null;
    const v = video();
    if (resume && wasPlaying && v) v.play().catch(() => {});
  }

  function openBox() {
    const s = state();
    if (!s.videoId) return;
    const v = video();
    wasPlaying = v && !v.paused;
    if (v) v.pause();
    if (box) { box.querySelector('textarea').focus(); return; }

    box = document.createElement('div');
    box.className = 'clipcards-quick';
    box.innerHTML = `
      <style>
        .clipcards-quick{all:initial;position:fixed;left:50%;bottom:72px;transform:translateX(-50%);z-index:2147483647;
          width:min(560px,92vw);background:#111827;color:#f9fafb;border-radius:12px;padding:12px 14px;
          box-shadow:0 12px 40px rgba(0,0,0,.45);font:14px/1.4 system-ui,-apple-system,Segoe UI,sans-serif}
        .clipcards-quick *{box-sizing:border-box;font:inherit;color:inherit}
        .clipcards-quick .cq-h{display:flex;justify-content:space-between;font-size:12px;color:#a5b4fc;margin-bottom:6px;font-weight:600}
        .clipcards-quick textarea,.clipcards-quick input{width:100%;background:#1f2937;border:1px solid #374151;border-radius:8px;padding:8px 10px;color:#f9fafb;outline:none}
        .clipcards-quick textarea{min-height:56px;resize:vertical;display:block}
        .clipcards-quick input{margin-top:6px}
        .clipcards-quick textarea:focus,.clipcards-quick input:focus{border-color:#818cf8}
        .clipcards-quick .cq-f{display:flex;justify-content:space-between;margin-top:8px;font-size:12px;color:#9ca3af;align-items:center}
        .clipcards-quick .cq-m{color:#fca5a5}
        .clipcards-quick button{background:#6366f1;border:0;border-radius:6px;padding:5px 12px;font-weight:600;cursor:pointer;color:#fff}
      </style>
      <div class="cq-h"><span>ClipCards · note at <span class="cq-t"></span></span><span>Esc to cancel</span></div>
      <textarea placeholder="What did you just learn?"></textarea>
      <input type="text" placeholder="Optional: a question to revise this later (makes a flashcard)">
      <div class="cq-f"><span class="cq-m"></span><span>Ctrl+Enter or <button type="button">Save</button></span></div>`;
    box.querySelector('.cq-t').textContent = fmt(s.time);
    document.documentElement.appendChild(box);
    const ta = box.querySelector('textarea');
    const qi = box.querySelector('input');
    const save = async () => {
      const r = await chrome.runtime.sendMessage({ type: 'cc-add-note', videoId: s.videoId, title: s.title, channel: s.channel, t: s.time, text: ta.value, q: qi.value });
      if (r && r.ok) {
        if (r.warning) { box.querySelector('.cq-m').textContent = r.warning; setTimeout(() => closeBox(true), 2200); }
        else closeBox(true);
      } else {
        box.querySelector('.cq-m').textContent = (r && r.error) || 'Could not save.';
      }
    };
    box.querySelector('button').onclick = save;
    // Keep YouTube's own shortcuts (k, j, f, space...) from firing while typing.
    for (const type of ['keydown', 'keyup', 'keypress']) {
      box.addEventListener(type, (e) => {
        e.stopPropagation();
        if (type !== 'keydown') return;
        if (e.key === 'Escape') closeBox(true);
        else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (e.target === qi))) { e.preventDefault(); save(); }
      });
    }
    ta.focus();
  }

  function fmt(sec) {
    sec = Math.floor(sec || 0);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }

  chrome.runtime.onMessage.addListener((msg, _s, send) => {
    if (msg.type === 'cc-state') { send(state()); return; }
    if (msg.type === 'cc-seek') {
      const v = video();
      if (v) { v.currentTime = msg.t; if (msg.play) v.play().catch(() => {}); }
      send({ ok: !!v });
      return;
    }
    if (msg.type === 'cc-play-clip') { send({ ok: playClip(msg.start, msg.end) }); return; }
    if (msg.type === 'cc-quick-note') { openBox(); send({ ok: true }); }
  });

  function onNavigate() {
    closeBox(false);
    clipEnd = null;
    chrome.runtime.sendMessage({ type: 'cc-video-changed', videoId: videoId() }).catch(() => {});
    runPendingClip();
  }
  document.addEventListener('yt-navigate-finish', onNavigate);
  window.addEventListener('popstate', () => setTimeout(onNavigate, 300));
  runPendingClip();
})();
