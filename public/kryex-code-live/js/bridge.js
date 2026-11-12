/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Host RPC bridge (renderer side).

   Port of the VS extension's stdio shim (panel.js:1-248). Same protocol:

     out : {command:'rpc', id, method, path, body}
     in  : {id, type:'response'|'stream_start'|'chunk'|'stream_end'|'error', ...}

   Exposes:
     window.__rpc(method, path, body)         → Promise<{status, body}>
     window.__rpcStream(method, path, body,
                        onChunk, onDone)      → streaming variant (SSE bytes)

   Gracefully no-ops in a plain browser (prototype mode) — the mocked UI
   stays fully browsable without Electron.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  const pending = new Map();   // id → {resolve, reject, onChunk, onDone, streaming, timer}
  let seq = 0;

  /* ── Pre-ready queue ────────────────────────────────────────────────────
     The Python backend takes a while to boot (imports). Until it does,
     main.js's backend.send() has no live process and DROPS the frame on the
     floor — and rpc() used to hand back a Promise that then never settled,
     because nothing ever arrives to resolve it. Any caller doing
     `await window.__rpc(...)` during that window hung FOREVER.

     Reproduced live: opening the Browser pane right after launch and
     entering a URL did nothing at all — the domain-policy check awaited a
     promise that was never going to settle, so navigate() was simply never
     reached. Entering the URL a second time (by which point the backend had
     finished booting) worked, which is what made it look like "the first
     Enter only changes the UI, the second one actually loads".

     So: hold frames until the backend says it's ready, then flush them in
     order. Plus a hard timeout below, so a frame can never again wait on a
     response that is never coming. */
  let backendReady = false;
  const preReadyQueue = [];
  const RPC_TIMEOUT_MS = 60_000;   // generous: only a backstop against a permanently lost frame, not a latency budget

  function postFrame(envelope) {
    if (!backendReady) { preReadyQueue.push(envelope); return; }
    window.kryex.postToHost(envelope);
  }

  function flushPreReadyQueue() {
    if (!preReadyQueue.length) return;
    hostLog('info', `bridge: backend ready — flushing ${preReadyQueue.length} queued RPC frame(s)`);
    while (preReadyQueue.length) window.kryex.postToHost(preReadyQueue.shift());
  }

  /** Settle-once cleanup shared by every terminal frame type. */
  function settle(id) {
    const p = pending.get(id);
    if (p?.timer) clearTimeout(p.timer);
    pending.delete(id);
    return p;
  }

  const hostLog = (level, msg) => {
    if (HAS_HOST) window.kryex.log(level, msg);
    else console.log(`[bridge:${level}]`, msg);
  };

  // atob() decodes base64 into a Latin-1 BYTE string, not UTF-8 text — every
  // multi-byte UTF-8 character (box-drawing tree glyphs, curly quotes, em
  // dashes, non-ASCII names) comes out as mojibake unless we re-decode the
  // raw bytes as UTF-8 explicitly.
  const utf8Decoder = new TextDecoder('utf-8');
  function b64ToUtf8(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return utf8Decoder.decode(bytes);
  }

  /* ── Inbound frames ─────────────────────────────────────────────────── */
  function onFrame(line) {
    let msg;
    try { msg = JSON.parse(line); } catch { hostLog('warn', `unparseable frame (${line.length}B)`); return; }

    /* Host lifecycle events (not backend frames) */
    if (msg.type === 'host_event' && msg.event === 'system-resume') {
      // Woke from sleep / screen unlocked (main.js powerMonitor). Not a
      // backend status change -- must not fall through to setBackendStatus.
      window.dispatchEvent(new CustomEvent('kryex:system-resume', { detail: { reason: msg.reason || '' } }));
      return;
    }
    if (msg.type === 'host_event' && msg.event === 'deep-link') {
      window.dispatchEvent(new CustomEvent('kryex:deep-link', { detail: { route: msg.route || '' } }));
      return;
    }
    if (msg.type === 'host_event') {
      setBackendStatus(msg.event === 'backend-ready' ? 'ready'
                     : msg.event === 'backend-down'  ? 'down' : 'starting', msg.reason);
      if (msg.event === 'backend-ready') {
        backendReady = true;
        flushPreReadyQueue();   // release anything typed/clicked before the backend finished booting
        healthCheck();
        window.dispatchEvent(new CustomEvent('kryex:backend-ready'));
      } else if (msg.event === 'backend-down') {
        // Frames sent from here on would be dropped by main.js; queue them
        // for the auto-restart instead of letting them hang.
        backendReady = false;
        // The Python process is gone — any turn still "running" right now
        // has nothing left to answer it and will otherwise sit stuck on
        // "Thinking…" forever (main.js auto-restarts the process, but that
        // restart can't resume the dead request). Let stream.js fail those
        // turns immediately instead of leaving them hung.
        window.dispatchEvent(new CustomEvent('kryex:backend-down', { detail: { reason: msg.reason } }));
      }
      return;
    }

    // Unsolicited: how stored keys are protected (macOS Keychain banner).
    if (msg.type === 'secrets_status') {
      window.dispatchEvent(new CustomEvent('kryex:secrets-status', { detail: msg }));
      return;
    }

    const p = msg.id != null ? pending.get(msg.id) : null;
    if (!p) return;                                   // stale/unknown id

    // The backend is demonstrably answering this id, so the "lost frame"
    // timeout has done its job — cancel it. Streaming responses in
    // particular can legitimately run far longer than the timeout once
    // they've started, so this must clear on the FIRST frame, not only on
    // a terminal one.
    if (p.timer) { clearTimeout(p.timer); p.timer = null; }

    switch (msg.type) {
      case 'response':
        settle(msg.id);
        // Raw socket errors never reach a page: see net-status.js.
        p.resolve({ status: msg.status ?? 200, body: window.__kryexCleanBody ? window.__kryexCleanBody(msg.body) : msg.body });
        break;
      case 'stream_start':
        p.streaming = true;
        break;
      case 'chunk':
        if (p.onChunk && msg.data_b64) {
          try { p.onChunk(b64ToUtf8(msg.data_b64)); }
          catch (e) { hostLog('error', `chunk decode failed: ${e.message}`); }
        }
        break;
      case 'stream_end':
        settle(msg.id);
        p.onDone?.(msg.status ?? 200);
        p.resolve({ status: msg.status ?? 200, streamed: true });
        break;
      case 'error':
        settle(msg.id);
        p.reject(new Error((window.__kryexFriendlyError || ((x) => x))(msg.error || `backend error (status ${msg.status})`)));
        break;
    }
  }

  /* ── Outbound API ───────────────────────────────────────────────────── */
  /** Shared send path for both rpc() and rpcStream(). Queues while the
   *  backend is still booting (see the pre-ready queue comment above) and
   *  arms a timeout so a frame that is never answered rejects loudly
   *  instead of leaving the caller awaiting forever. */
  function send(method, path, body, extra) {
    if (!HAS_HOST) return Promise.reject(new Error('no host (prototype mode)'));
    return new Promise((resolve, reject) => {
      const id = `req-${++seq}-${Date.now().toString(36)}`;
      const entry = { resolve, reject, ...extra };
      entry.timer = setTimeout(() => {
        settle(id);
        reject(new Error(`backend did not respond to ${method} ${path} within ${RPC_TIMEOUT_MS / 1000}s`));
      }, RPC_TIMEOUT_MS);
      pending.set(id, entry);
      postFrame(JSON.stringify({ command: 'rpc', id, method, path, body }));
    });
  }

  function rpc(method, path, body) {
    return send(method, path, body, {});
  }

  function rpcStream(method, path, body, onChunk, onDone) {
    return send(method, path, body, { onChunk, onDone });
  }

  window.__rpc = rpc;
  window.__rpcStream = rpcStream;
  window.__hostCommand = (obj) => { if (HAS_HOST) window.kryex.postToHost(JSON.stringify(obj)); };

  /* ── Backend health — a single unlabeled dot (bottom-left), tooltip only.
     No status text anywhere: nothing for the user to read unless it's red. */
  function setBackendStatus(state, detail) {
    const dot = document.getElementById('backend-dot');
    const label = { starting: 'Backend starting…', ready: 'Backend connected', down: 'Backend disconnected' }[state] || state;
    if (dot) {
      dot.className = 'backend-dot' + (state !== 'ready' ? ` ${state}` : '');
      dot.title = label + (detail ? ` (${detail})` : '');
    }
    if (detail) hostLog('warn', `backend status: ${state} — ${detail}`);
  }

  async function healthCheck() {
    try {
      const r = await rpc('GET', '/health', null);
      hostLog('info', `health: ${JSON.stringify(r.body).slice(0, 200)}`);
      setBackendStatus('ready');
    } catch (e) {
      hostLog('warn', `health check failed: ${e.message}`);
    }
  }

  /* ── Window chrome (frameless) ──────────────────────────────────────── */
  function wireWindowControls() {
    if (!HAS_HOST) return;
    // Mac gets the OS's own traffic lights (see main.js's titleBarStyle) —
    // our custom min/max/close cluster would just be a second, foreign-
    // looking set of controls next to them. shell.css hides `.win-controls`
    // and pads `.tb-row-1` for the traffic lights via this same class.
    if (window.kryex.platform === 'darwin') {
      document.documentElement.classList.add('platform-mac');
      return;
    }
    document.getElementById('win-min')?.addEventListener('click', () => window.kryex.window.minimize());
    document.getElementById('win-max')?.addEventListener('click', () => window.kryex.window.maximize());
    document.getElementById('win-close')?.addEventListener('click', () => window.kryex.window.close());
  }

  /* ── Keyboard-shortcut labels (Mac: ⌘, not Ctrl) ──────────────────────
     The actual shortcut HANDLING already accepts either modifier everywhere
     (grep the app for `e.ctrlKey || e.metaKey` — every keydown listener
     already does this), so shortcuts already WORK on Mac. This is only
     about what the UI prints: a `<kbd>Ctrl</kbd>` label is simply wrong on
     a Mac, the same way our old Windows-style window-control cluster was.
     window.__kryexModKey() is exposed so any file can ask for the right
     label instead of hardcoding "Ctrl" in a new template. This pass only
     relabels what's static in index.html at boot (search pill, New
     session, the command palette's fixed items) — a few other files build
     their own "Ctrl+…" hint text at runtime (feedback.js, stream.js,
     attachments.js, terminal.js, fileviewer.js) and still say "Ctrl" on
     Mac; left alone here since each needs its own look rather than a blind
     find-and-replace. */
  function modKey() { return window.kryex.platform === 'darwin' ? '⌘' : 'Ctrl'; }
  window.__kryexModKey = modKey;

  function relabelStaticModifierKeys() {
    if (window.kryex.platform !== 'darwin') return;
    document.querySelectorAll('kbd').forEach((el) => {
      if (el.textContent === 'Ctrl') el.textContent = '⌘';
    });
  }

  /* ── Boot ───────────────────────────────────────────────────────────── */
  if (HAS_HOST) {
    window.kryex.onHostMessage(onFrame);
    document.addEventListener('DOMContentLoaded', () => {
      setBackendStatus('starting');
      wireWindowControls();
      relabelStaticModifierKeys();
      hostLog('info', 'bridge: renderer booted, host RPC active');
    });
  }
})();
