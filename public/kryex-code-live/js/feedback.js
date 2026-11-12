/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — "Tell us what's up": report a bug, share an idea, ask for help.  (window.__kryexReport)

   Opened from account menu → Get help, or Ctrl+Shift+F from anywhere.

   The design goal is that reporting is easy enough that people actually do it:
     • the screenshot is taken FIRST — before the dialog covers the problem — so "the thing that just went wrong" is
       already attached; Retake waits 3 seconds so you can go and show us something else;
     • you type one or two sentences; everything else is optional and pre-filled;
     • nothing is hidden: each attachment is visible, the log excerpt can be previewed exactly as it would be sent, and
       every part can be switched off. Nothing leaves the machine until Send;
     • a failed send never loses what was typed, and offers "save it as a file" as a way out.

   The window screenshot, log excerpt and system info come from the main process (window.kryex.feedback, see
   app/src/feedback.js); the sending is done by the Python backend (POST /account/feedback → Kryex Cloud).
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const HOST = typeof window.kryex !== 'undefined' && !!window.kryex.feedback;
  const MAX_IMAGES = 4;
  const MAX_TEXT = 5000;
  const KINDS = [
    { id: 'bug',       icon: 'i-bug',        label: 'Something broke',   ph: "What happened, and what did you expect instead? Steps help: what you clicked, what you saw." },
    { id: 'idea',      icon: 'i-bulb',       label: 'I have an idea',    ph: "What would make Kryex better for you? Rough is fine." },
    { id: 'confusing', icon: 'i-help',       label: 'This confused me',  ph: "What were you trying to do, and where did it stop making sense?" },
    { id: 'support',   icon: 'i-lifebuoy',   label: 'I need help',       ph: "What are you trying to get done? Tell us and we'll help you get there." },
  ];

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

  let draft = { kind: 'bug', text: '' };   // survives closing the dialog by accident (and a failed send)
  let S = null;                             // the open dialog's state; null when closed
  let overlay = null;

  /* ── images ─────────────────────────────────────────────────────────── */
  function dataUrlBytes(u) { const i = String(u).indexOf(','); return i < 0 ? 0 : Math.floor((u.length - i - 1) * 3 / 4); }

  // Anything the user attaches is re-encoded as a ≤1600px JPEG unless it is already small: keeps reports light and
  // strips odd formats. (The cloud accepts PNG / JPEG / WebP only.)
  function fileToImage(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) return reject(new Error('Only PNG, JPEG or WebP images'));
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('Could not read that image'));
      fr.onload = () => {
        const src = String(fr.result);
        if (file.size <= 300 * 1024) return resolve({ name: file.name || 'image', dataUrl: src });
        const img = new Image();
        img.onerror = () => reject(new Error('Could not read that image'));
        img.onload = () => {
          const k = Math.min(1, 1400 / img.naturalWidth);
          const c = document.createElement('canvas');
          c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve({ name: (file.name || 'image').replace(/\.\w+$/, '') + '.jpg', dataUrl: c.toDataURL('image/jpeg', 0.82) });
        };
        img.src = src;
      };
      fr.readAsDataURL(file);
    });
  }

  /* ── dialog ─────────────────────────────────────────────────────────── */
  function shell() {
    const el = document.createElement('div');
    el.className = 'rp-overlay';
    el.innerHTML = `
      <div class="rp-modal" role="dialog" aria-modal="true" aria-labelledby="rp-title">
        <div class="rp-head">
          <div>
            <h2 id="rp-title">Tell us what's up</h2>
            <p>Bugs, ideas, questions — a real person reads every one.</p>
          </div>
          <button class="rp-x" type="button" aria-label="Close"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
        </div>
        <div class="rp-body">
          <div class="rp-kinds" role="radiogroup" aria-label="What is this about?">
            ${KINDS.map((k) => `<button type="button" class="rp-kind" role="radio" data-kind="${k.id}"><svg class="ico ico-sm rp-kind-ico" aria-hidden="true"><use href="#${k.icon}"/></svg>${esc(k.label)}</button>`).join('')}
          </div>
          <textarea class="rp-text" rows="5" maxlength="${MAX_TEXT}" spellcheck="true" aria-label="Describe it"></textarea>
          <div class="rp-count"><span class="rp-hint">Paste or drop a screenshot right here, too.</span><span class="rp-n"></span></div>
          <div class="rp-attach"></div>
          <div class="rp-info"></div>
          <div class="rp-preview" hidden><pre></pre></div>
          <div class="rp-error" role="alert" hidden></div>
        </div>
        <div class="rp-foot">
          <span class="rp-keys">Ctrl+Enter to send</span>
          <span class="rp-foot-btns">
            <button class="btn rp-cancel" type="button">Cancel</button>
            <button class="btn btn-primary rp-send" type="button"><span class="btn-label">Send</span></button>
          </span>
        </div>
        <div class="rp-done" hidden></div>
        <input class="rp-file" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden>
      </div>`;
    return el;
  }

  const q = (sel) => overlay.querySelector(sel);

  function imageCount() { return (S.shot ? 1 : 0) + S.extra.length; }

  function paintKinds() {
    overlay.querySelectorAll('.rp-kind').forEach((b) => {
      const on = b.dataset.kind === S.kind;
      b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    q('.rp-text').placeholder = KINDS.find((k) => k.id === S.kind).ph;
  }

  function paintAttach() {
    const box = q('.rp-attach');
    const thumbs = [];
    // Opt-in (2026-11-06): the screen is captured before the dialog opens (the only moment it shows what they were
    // looking at), but it is only OFFERED -- nothing is attached until the person chooses to.
    if (!S.shot && S.shotOffer) {
      thumbs.push(`<div class="rp-thumb rp-shot rp-offer"><img src="${S.shotOffer}" alt="Screenshot of your screen (not attached)"><div class="rp-thumb-cap">Your screen, just now · not attached</div>
        <div class="rp-thumb-act"><button type="button" data-act="use-shot">Attach this screenshot</button></div></div>`);
    }
    if (S.shot) {
      thumbs.push(`<div class="rp-thumb rp-shot"><img src="${S.shot}" alt="Screenshot of your screen"><div class="rp-thumb-cap">Your screen, just now</div>
        <div class="rp-thumb-act"><button type="button" data-act="retake">Retake in 3s</button><button type="button" data-act="rm-shot" aria-label="Remove screenshot">✕</button></div></div>`);
    }
    S.extra.forEach((im, i) => thumbs.push(`<div class="rp-thumb"><img src="${im.dataUrl}" alt="${esc(im.name)}"><div class="rp-thumb-cap">${esc(im.name)}</div>
        <div class="rp-thumb-act"><button type="button" data-act="rm-extra" data-i="${i}" aria-label="Remove image">✕</button></div></div>`));
    const canAdd = imageCount() < MAX_IMAGES;
    box.innerHTML = thumbs.join('') +
      (canAdd ? `<button type="button" class="rp-add" data-act="add"><span>＋</span>${!S.shot && !S.shotOffer && HOST ? 'Add a screenshot' : 'Add image'}</button>` : '');
    box.classList.toggle('empty', thumbs.length === 0);
  }

  function paintInfo() {
    const box = q('.rp-info');
    const L = S.logs;
    const logsLine = L === null ? 'Looking for recent logs…'
      : L.ok && L.bytes ? `${kb(L.bytes)} from your last few sessions. Passwords, keys, e-mails and your user name are removed first.`
      : 'No logs found on this machine.';
    box.innerHTML = `
      <label class="rp-row"><input type="checkbox" data-inc="diag" ${S.incDiag ? 'checked' : ''}>
        <span><b>System info</b><small>Kryex version, your OS, and which model you were using. No chat content.</small></span></label>
      <label class="rp-row"><input type="checkbox" data-inc="logs" ${S.incLogs && S.logs?.ok && S.logs.bytes ? 'checked' : ''} ${S.logs?.ok && S.logs.bytes ? '' : 'disabled'}>
        <span><b>Recent logs</b><small>${esc(logsLine)}
          ${S.logs?.ok && S.logs.bytes ? '<a href="#" data-act="preview">Preview exactly what would be sent</a> · ' : ''}${HOST ? '<a href="#" data-act="open-logs">Open logs folder</a>' : ''}</small></span></label>
      <div class="rp-privacy">Nothing is attached unless you choose it, and nothing leaves your computer until you press Send.</div>`;
  }

  function paintPreview() {
    const pv = q('.rp-preview');
    pv.hidden = !S.showPreview;
    if (S.showPreview) {
      const lines = (S.logs?.text || '').split('\n');
      const tail = lines.slice(-250);
      q('.rp-preview pre').textContent = (lines.length > tail.length ? `… (${lines.length - tail.length} earlier lines are in the report too)\n` : '') + tail.join('\n');
      pv.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  function paintError() {
    const e = q('.rp-error');
    if (!S.error) { e.hidden = true; e.innerHTML = ''; return; }
    const acts = [];
    if (S.code === 'signed_out') acts.push('<button type="button" class="btn rp-mini" data-act="signin">Sign in</button>');
    if (S.code !== 'invalid' && S.code !== 'limit') acts.push('<button type="button" class="btn rp-mini" data-act="save-file">Save it as a file instead</button>');
    e.innerHTML = `<div>${esc(S.error)}</div>${acts.length ? `<div class="rp-error-acts">${acts.join('')}</div>` : ''}`;
    e.hidden = false;
    e.scrollIntoView({ block: 'nearest', behavior: 'smooth' });      // it sits below the fold on a short window
  }

  function paintSend() {
    const b = q('.rp-send');
    const ok = q('.rp-text').value.trim().length >= 3;
    b.disabled = !ok || S.sending;
    b.classList.toggle('is-loading', !!S.sending);
    b.querySelector('.btn-label').textContent = S.sending ? 'Sending…' : (S.error && S.code === 'offline' ? 'Try again' : 'Send');
    q('.rp-cancel').disabled = !!S.sending;
  }

  function paintCount() {
    const n = q('.rp-text').value.length;
    q('.rp-n').textContent = n > MAX_TEXT - 500 ? `${n} / ${MAX_TEXT}` : '';
  }

  function paintAll() { paintKinds(); paintAttach(); paintInfo(); paintPreview(); paintError(); paintSend(); paintCount(); }

  /* ── actions ────────────────────────────────────────────────────────── */
  async function capture() {
    if (!HOST) return null;
    try { const r = await window.kryex.feedback.capture(); return r && r.ok ? r.dataUrl : null; } catch { return null; }
  }

  async function retake() {
    if (!S || S.sending) return;
    const box = document.createElement('div');
    box.className = 'rp-countdown';
    document.body.appendChild(box);
    overlay.classList.add('rp-away');
    try {
      for (let n = 3; n > 0; n--) { box.textContent = `Capturing in ${n}…  go show us the problem`; await wait(1000); }
      box.remove();                    // it must not appear in the picture
      await wait(80);
      const shot = await capture();
      if (shot && S) { S.shot = shot; S.error = ''; S.code = ''; }
    } finally {
      box.remove();
      overlay && overlay.classList.remove('rp-away');
      if (S) { paintAttach(); paintError(); q('.rp-text').focus(); }
    }
  }

  async function addFiles(files) {
    for (const f of files) {
      if (imageCount() >= MAX_IMAGES) { S.error = `That's the most we can take (${MAX_IMAGES} images).`; S.code = 'invalid'; break; }
      try { S.extra.push(await fileToImage(f)); S.error = ''; S.code = ''; }
      catch (e) { S.error = e.message || 'Could not attach that.'; S.code = 'invalid'; }
    }
    paintAttach(); paintError();
  }

  function activeModel() {
    try { return window.__kryexActiveModelInfo ? window.__kryexActiveModelInfo() : null; } catch { return null; }
  }

  // A lone surrogate (half an emoji, e.g. from a cut-off paste) cannot be encoded as UTF-8 and would fail the send.
  const wf = (s) => (typeof s === 'string' && typeof s.toWellFormed === 'function' ? s.toWellFormed() : s);

  function buildPayload() {
    const text = wf(q('.rp-text').value.trim());
    const images = [];
    if (S.shot) images.push({ role: 'screenshot', name: 'screenshot.jpg', data: S.shot });
    S.extra.forEach((im, i) => images.push({ role: 'image', name: im.name || `image-${i + 1}`, data: im.dataUrl }));
    const si = S.sysinfo || {};
    const ctx = { source: S.source, theme: document.documentElement.getAttribute('data-theme') || '' };
    if (S.incDiag) {
      const m = activeModel();
      Object.assign(ctx, { locale: si.locale || '', electron: si.electron || '' });
      if (m) Object.assign(ctx, { model: m.label || m.model_id || '', provider: m.provider || '', model_kind: m.managed ? 'kryex' : 'own key' });
    }
    Object.keys(ctx).forEach((k) => { ctx[k] = wf(ctx[k]); });
    return { kind: S.kind, message: text, images, context: ctx,
             app_version: wf(si.app_version || ''), platform: wf(si.platform || (navigator.platform || '')),
             logs_text: S.incLogs && S.logs?.ok ? wf(S.logs.text) : '',
             ...(S.ratingId ? { rating_id: S.ratingId } : {}) };
  }

  async function send() {
    if (!S || S.sending) return;
    const text = q('.rp-text').value.trim();
    if (text.length < 3) return;
    draft = { kind: S.kind, text };
    S.sending = true; S.error = ''; S.code = ''; paintError(); paintSend();
    let res;
    try {
      if (HOST || typeof window.kryex !== 'undefined') {
        const { body } = await window.__rpc('POST', '/account/feedback', buildPayload());
        res = body || { ok: false, code: 'error', error: 'No answer from the app. Try again.' };
      } else {
        await wait(700); res = { ok: true, queued: true };            // browser prototype: no backend to talk to
      }
    } catch (e) {
      res = { ok: false, code: 'offline', error: "Couldn't reach the app's backend. Try again in a moment." };
    }
    if (!S) return;
    S.sending = false;
    if (res.ok) { draft = { kind: 'bug', text: '' }; S.sent = true; done(res.ref, !!res.queued); return; }
    S.error = res.error || 'Sending failed. Try again.'; S.code = res.code || 'error';
    paintError(); paintSend();
  }

  function done(ref, queued) {
    const d = q('.rp-done');
    q('.rp-body').hidden = true; q('.rp-foot').hidden = true; q('.rp-head').hidden = true;
    d.hidden = false;
    d.innerHTML = `
      <div class="rp-done-mark">✓</div>
      <h2>${queued ? 'Thank you. We\'ve got it.' : 'Thank you. That\'s with us now.'}</h2>
      <p>${queued ? 'It\'s on its way to us in the background, so you can carry on. If your connection is slow it keeps trying until it gets through.'
        : `A real person will read it${ref ? ` (reference <b>${esc(ref)}</b>)` : ''}.`} If it needs a reply, we'll write to the e-mail on your account.
        You can follow it, and read our replies, in Settings › My reports.</p>
      <div class="rp-done-actions">
        <button class="btn btn-outline rp-track" type="button">See my reports</button>
        <button class="btn btn-primary rp-close" type="button">Done</button>
      </div>`;
    d.querySelector('.rp-track').addEventListener('click', () => { close(); window.__kryexOpenSettings?.('reports'); });
    d.querySelector('.rp-close').addEventListener('click', close);
    d.querySelector('.rp-close').focus();
  }

  async function saveFile() {
    try {
      const p = buildPayload();
      const blob = JSON.stringify({ saved_at: new Date().toISOString(), report: p }, null, 1);
      const url = 'data:application/json;base64,' + btoa(unescape(encodeURIComponent(blob)));
      if (window.kryex?.attach?.saveAs) {
        const r = await window.kryex.attach.saveAs('kryex-report.json', url);
        if (r && r.ok) { S.error = 'Saved. You can e-mail that file to deepak@kryexlabs.com whenever you like.'; S.code = 'invalid'; paintError(); }
      } else {
        const a = document.createElement('a'); a.href = url; a.download = 'kryex-report.json'; document.body.appendChild(a); a.click(); a.remove();
      }
    } catch { S.error = 'Could not save the file.'; S.code = 'invalid'; paintError(); }
  }

  /* ── open / close ───────────────────────────────────────────────────── */
  function close() {
    if (!overlay) return;
    if (S && !S.sending && !S.sent) { const t = overlay.querySelector('.rp-text'); if (t) draft = { kind: S.kind, text: t.value }; }
    document.removeEventListener('keydown', onKey, true);
    overlay.remove(); overlay = null; S = null;
  }

  function onKey(e) {
    if (!overlay) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!S.sending) close(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); send(); return; }
    if (e.key === 'Tab') {                                     // keep focus inside the dialog
      const f = [...overlay.querySelectorAll('button, textarea, input, a[href]')].filter((n) => !n.disabled && !n.hidden && n.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }

  async function open(opts = {}) {
    if (overlay) { overlay.querySelector('.rp-text')?.focus(); return; }
    document.querySelectorAll('.popover.open').forEach((p) => p.classList.remove('open'));
    // Screenshot BEFORE the dialog exists, so it shows the screen the user was actually looking at. A short pause lets a
    // closing menu finish fading so it is not in the picture.
    let shot = null;
    if (HOST && opts.shot !== false) { await wait(160); shot = await capture(); }
    if (overlay) return;                                        // opened twice while capturing
    // Screenshot, system info and logs are all opt-in: offered, never attached by default.
    S = { kind: opts.kind || draft.kind || 'bug', shot: null, shotOffer: shot, extra: [], incDiag: false, incLogs: false, logs: HOST ? null : { ok: false },
          sysinfo: null, showPreview: false, sending: false, error: '', code: '', source: opts.source || 'menu',
          ratingId: opts.ratingId || null };   // opened from "tell us more" under a session rating: linked to it
    overlay = shell();
    document.body.appendChild(overlay);
    const ta = q('.rp-text');
    ta.value = opts.prefill || draft.text || '';
    paintAll();

    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay && !S.sending && !ta.value.trim()) close(); });
    q('.rp-x').addEventListener('click', () => { if (!S.sending) close(); });
    q('.rp-cancel').addEventListener('click', close);
    q('.rp-send').addEventListener('click', send);
    ta.addEventListener('input', () => { paintSend(); paintCount(); });
    overlay.addEventListener('click', (e) => {
      const kind = e.target.closest('.rp-kind');
      if (kind) { S.kind = kind.dataset.kind; paintKinds(); return; }
      const a = e.target.closest('[data-act]');
      if (!a) return;
      const act = a.dataset.act;
      if (act === 'preview' || act === 'open-logs' || act === 'save-file' || act === 'signin' || act === 'add') e.preventDefault();
      if (act === 'retake') retake();
      else if (act === 'rm-shot') { S.shotOffer = S.shotOffer || S.shot; S.shot = null; paintAttach(); }
      else if (act === 'use-shot') { if (S.shotOffer && imageCount() < MAX_IMAGES) { S.shot = S.shotOffer; paintAttach(); } }
      else if (act === 'rm-extra') { S.extra.splice(Number(a.dataset.i), 1); paintAttach(); }
      else if (act === 'add') q('.rp-file').click();
      else if (act === 'preview') { S.showPreview = !S.showPreview; paintPreview(); }
      else if (act === 'open-logs') { try { window.kryex.feedback.openLogs(); } catch { /* not in the desktop shell */ } }
      else if (act === 'save-file') saveFile();
      else if (act === 'signin') { close(); try { window.__kryexOpenSettings && window.__kryexOpenSettings('account'); } catch { } }
    });
    overlay.addEventListener('change', (e) => {
      const inc = e.target.closest('[data-inc]');
      if (inc) { if (inc.dataset.inc === 'diag') S.incDiag = inc.checked; else S.incLogs = inc.checked; }
    });
    q('.rp-file').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
    overlay.addEventListener('paste', (e) => {
      const files = [...(e.clipboardData?.items || [])].filter((i) => i.kind === 'file' && i.type.startsWith('image/')).map((i) => i.getAsFile()).filter(Boolean);
      if (files.length) { e.preventDefault(); addFiles(files); }
    });
    overlay.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); overlay.classList.add('rp-drop'); } });
    overlay.addEventListener('dragleave', (e) => { if (e.target === overlay) overlay.classList.remove('rp-drop'); });
    overlay.addEventListener('drop', (e) => {
      overlay.classList.remove('rp-drop');
      const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (files.length) { e.preventDefault(); addFiles(files); }
    });
    document.addEventListener('keydown', onKey, true);
    ta.focus();

    if (HOST) {
      window.kryex.feedback.sysinfo().then((si) => { if (S) S.sysinfo = si; }).catch(() => {});
      window.kryex.feedback.logs().then((l) => { if (S) { S.logs = l || { ok: false }; paintInfo(); } }).catch(() => { if (S) { S.logs = { ok: false }; paintInfo(); } });
    } else { paintInfo(); }
  }

  /* Ctrl+Shift+F from anywhere in the app. */
  const onShortcut = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      if (overlay) close(); else open({ source: 'shortcut' });
    }
  };
  document.addEventListener('keydown', onShortcut);

  /* Account menu: "Get help" opens this dialog. */
  const helpBtn = document.getElementById('menu-help');
  const onHelp = (e) => { e.stopPropagation(); open({ source: 'menu' }); };
  helpBtn?.addEventListener('click', onHelp);
  /* The bug button beside the profile chip in the sidebar footer. */
  const reportBtn = document.getElementById('account-report');
  const onReport = (e) => { e.stopPropagation(); if (overlay) close(); else open({ source: 'sidebar' }); };
  reportBtn?.addEventListener('click', onReport);

  // Loading this file a second time (a hot reload, a test) replaces the first copy instead of stacking listeners.
  if (window.__kryexReport && window.__kryexReport.destroy) window.__kryexReport.destroy();
  window.__kryexReport = {
    open, close, isOpen: () => !!overlay,
    destroy: () => { close(); document.removeEventListener('keydown', onShortcut); helpBtn?.removeEventListener('click', onHelp); reportBtn?.removeEventListener('click', onReport); },
  };
})();
