/* Kryex Code — website live demo host.

   The page around this script is the REAL Kryex Code renderer (prototype/ from kryex-code-main). In the
   desktop app, Electron's preload provides window.kryex and the Python backend answers every request.
   Here this file provides window.kryex and answers from a recording of a real session (demo.json, made
   by kryex-dev-tools/site-demo: the real backend, a scripted model, the demo repo C:\code\ledger-api).

   - Requests are answered with what the backend answered at the same point of the recording.
   - /code/chat streams the recorded events with their original timing.
   - Timestamps move to "now", the recorded conversation id becomes this page's own.
   - Storage is in memory only: nothing is written to kryexlabs.com's localStorage.
   - ?autoplay=1 types the two recorded prompts itself; ?theme=light|dark picks the theme. */
(() => {
  'use strict';

  /* ── Private storage (before any app script reads it) ───────────────── */
  function memoryStorage(seed) {
    const m = new Map(Object.entries(seed || {}));
    return {
      get length() { return m.size; },
      key: (i) => [...m.keys()][i] ?? null,
      getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
      setItem: (k, v) => { m.set(String(k), String(v)); },
      removeItem: (k) => { m.delete(String(k)); },
      clear: () => m.clear(),
    };
  }
  const params = new URLSearchParams(location.search);
  const theme = params.get('theme') === 'light' ? 'light' : 'dark';
  const speed = Math.min(Math.max(Number(params.get('speed')) || 1, 0.25), 10);   // ?speed=4 for checking a build quickly
  Object.defineProperty(window, 'localStorage', { value: memoryStorage({ kryexTheme: theme, kryexPermMode: 'auto' }) });
  Object.defineProperty(window, 'sessionStorage', { value: memoryStorage() });

  const WORKSPACE = 'C:\\code\\ledger-api';
  const listeners = [];
  const early = [];
  const emit = (obj) => {
    const line = JSON.stringify(obj);
    if (!listeners.length) { early.push(line); return; }
    listeners.forEach((cb) => { try { cb(line); } catch (e) { console.error(e); } });
  };

  /* ── The recording ──────────────────────────────────────────────────── */
  const trace = [];                 // what the app asked for (window.__kryexDemo.trace) -- for debugging the replay
  let demo = null;
  const ready = fetch('demo.json', { cache: 'force-cache' }).then((r) => r.json()).then((d) => { demo = d; });
  const loadedAt = Date.now() / 1000;
  const toLive = new Map();   // recorded conversation id -> this page's id (set when a recorded chat replays)
  const toRec = new Map();    // and back, for looking answers up by the recorded id
  let lastLiveConv = '';
  let clock = 0;            // position in the recording that requests are answered from
  let chatIndex = 0;
  let activeChat = null;    // { started, startClock }

  const shift = () => (loadedAt - (demo.wall0 + demo.startClock));
  function retime(value) {
    // Epoch seconds / milliseconds from the recording day move by the same amount as the clock.
    if (typeof value === 'number') {
      if (value > 1.7e9 && value < 2.1e9) return value + shift();
      if (value > 1.7e12 && value < 2.1e12) return value + shift() * 1000;
      return value;
    }
    if (Array.isArray(value)) return value.map(retime);
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) out[k] = retime(v);
      return out;
    }
    return value;
  }
  const swapConv = (s) => { for (const [rec, live] of toLive) s = s.split(rec).join(live); return s; };

  // Same as build_site_demo.py _key(): path + the body's keys sorted, with the RECORDED conversation id.
  function keyOf(path, body) {
    const b = body && typeof body === 'object' ? { ...body } : {};
    if (typeof b.conv_id === 'string' && toRec.has(b.conv_id)) b.conv_id = toRec.get(b.conv_id);
    return path + '|' + JSON.stringify(Object.keys(b).sort().reduce((o, k) => { o[k] = b[k]; return o; }, {}));
  }
  function currentClock() {
    if (activeChat) return activeChat.startClock + (performance.now() - activeChat.started) / 1000 * speed;
    return clock;
  }
  function recorded(path, body) {
    const t = currentClock();
    const pick = (list) => {
      if (!list || !list.length) return undefined;
      let best = list[0];
      for (const r of list) if (r.t <= t) best = r;
      return best;
    };
    const hit = pick(demo.byKey[keyOf(path, body)]) || pick(demo.byPath[path]);
    return hit ? hit : null;
  }

  function respond(id, status, body) {
    const text = swapConv(JSON.stringify(retime(body)));
    emit({ id, type: 'response', status, body: JSON.parse(text) });
  }

  function b64(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function retimeChunk(text) {
    // SSE text: retime each data: {json} line, swap the conversation id.
    return swapConv(text.split('\n').map((l) => {
      if (!l.startsWith('data: {')) return l;
      try { return 'data: ' + JSON.stringify(retime(JSON.parse(l.slice(6)))); } catch { return l; }
    }).join('\n'));
  }

  function streamChat(id, chat) {
    emit({ id, type: 'stream_start', status: 200 });
    activeChat = { started: performance.now(), startClock: chat.t0 };
    let i = 0;
    const next = () => {
      if (i >= chat.frames.length) {
        emit({ id, type: 'stream_end', status: 200 });
        clock = chat.t0 + chat.duration;
        activeChat = null;
        window.dispatchEvent(new CustomEvent('kryex-demo:chat-done', { detail: { index: chatIndex - 1 } }));
        return;
      }
      const f = chat.frames[i++];
      // Director: an artifact gets the dock to itself (the terminal has done its job by then).
      if (f.text.includes('"type": "artifact_start"')) {
        try { if (window.__kryexPaneVisible?.('terminal')) window.__kryexTogglePane('terminal'); } catch (_) {}
        // ...and room: the dock widened to about half the window, like dragging its edge
        setTimeout(() => {
          const dock = document.getElementById('dock');
          if (!dock) return;
          const w = Math.round(Math.min(window.innerWidth * 0.5, 720));
          if (dock.offsetWidth < w) { dock.style.setProperty('--dock-w', w + 'px'); dock.style.width = w + 'px'; }
        }, 200);
      }
      emit({ id, type: 'chunk', data_b64: b64(retimeChunk(f.text)) });
      const gap = i < chat.frames.length ? chat.frames[i].dt - f.dt : 0;
      setTimeout(next, Math.min(Math.max(gap, 0), 2.5) * 1000 / speed);
    };
    setTimeout(next, chat.frames.length ? Math.min(chat.frames[0].dt, 1.5) * 1000 : 0);
  }

  function fallbackChat(id) {
    // A prompt beyond the recorded ones: say so plainly, in the app's own reply format.
    const conv = lastLiveConv || 'demo';
    const sid = 'demo-session';
    const ev = (o) => `data: ${JSON.stringify({ ...o, conv_id: conv, session_id: sid, trigger: 'user' })}\n\n`;
    emit({ id, type: 'stream_start', status: 200 });
    const text = 'This is a recorded session of the real Kryex Code app, so it can only replay what was recorded. '
      + 'Download Kryex Code to run your own tasks — Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5 are included free.';
    const parts = [ev({ type: 'session' }), ev({ type: 'text_chunk', text }),
      ev({ type: 'done', aborted: false, model_id: 'kryex-claude-sonnet-5-5', msg_id: 'demo' + Date.now(), retries: [], output_tokens: 48, bubble: '' })];
    parts.forEach((p, n) => setTimeout(() => emit({ id, type: 'chunk', data_b64: b64(p) }), 400 + n * 300));
    setTimeout(() => emit({ id, type: 'stream_end', status: 200 }), 400 + parts.length * 300 + 100);
  }

  function handle(frame) {
    let msg;
    try { msg = JSON.parse(frame); } catch { return; }
    if (msg.command !== 'rpc') return;
    const { id, method, path, body } = msg;
    trace.push({ at: Math.round(performance.now()), path });
    ready.then(() => {
      if (path === '/code/chat') {
        const chat = demo.chats[chatIndex++];
        if (chat && body?.conv_id) {
          toLive.set(chat.conv, body.conv_id);
          toRec.set(body.conv_id, chat.conv);
          lastLiveConv = body.conv_id;
        }
        if (chat) streamChat(id, chat); else fallbackChat(id);
        return;
      }
      if (path === '/code/artifact/read') {       // by artifact id, whichever session made it
        const art = demo.artifacts.find((a) => a.body.id === body?.artifact_id);
        setTimeout(() => (art ? respond(id, 200, art.body) : respond(id, 404, { error: 'not found' })), 40);
        return;
      }
      const hit = recorded(path, body);
      const delay = hit ? Math.min(hit.latency ?? 0.05, 0.6) * 1000 : 30;
      setTimeout(() => {
        if (hit) respond(id, hit.status ?? 200, hit.body);
        else respond(id, 200, { ok: true });
      }, delay);
    });
  }

  /* ── window.kryex: what Electron's preload provides ─────────────────── */
  const ok = (v) => Promise.resolve(v);
  const noop = () => {};
  let onboarding = { workspaceChoiceMade: true, workspaceChoice: 'folder', lastWorkspace: WORKSPACE };
  window.kryex = {
    platform: 'win32',
    host: 'desktop',
    postToHost: (json) => handle(json),
    onHostMessage: (cb) => { listeners.push(cb); early.splice(0).forEach((d) => cb(d)); },
    window: { minimize: noop, maximize: noop, close: noop },
    log: noop,
    workspace: { get: () => ok(WORKSPACE), pick: () => ok(WORKSPACE), reveal: () => ok(''), set: (p) => ok(p || WORKSPACE) },
    onboarding: { get: () => ok(onboarding), set: (patch) => { onboarding = { ...onboarding, ...(patch || {}) }; return ok(onboarding); } },
    file: { listEditors: () => ok([]), openIn: () => ok(false), revealInExplorer: () => ok(false) },
    attach: { pickFiles: () => ok([]), pickFolder: () => ok(null), readImage: () => ok(null), saveAs: () => ok(null) },
    browser: {
      cdp: () => ok(null), settings: () => ok({}), setCookieMode: () => ok(true), clearData: () => ok(true),
      siteData: () => ok({}), clearSite: () => ok(true), extensions: () => ok([]), addExtension: () => ok(null),
      removeExtension: () => ok(true), installFromStore: () => ok(null), setLanguage: () => ok(true),
      zoomFactor: () => ok(1), saveImage: () => ok(null),
    },
    artifact: { export: () => ok(null) },
    feedback: { capture: () => ok(null), logs: () => ok(''), sysinfo: () => ok({}), openLogs: () => ok(false) },
    term: {
      available: () => ok(false), cwd: () => ok(WORKSPACE), create: () => ok(null), write: noop, resize: noop,
      kill: () => ok(true), list: () => ok([]), onData: noop, onExit: noop,
      listShells: () => ok([]), getDefaultShell: () => ok(''), setDefaultShell: () => ok(true),
    },
    notify: noop,
    update: {
      state: () => ok({ status: 'idle' }), check: () => ok(null), download: () => ok(null), install: () => ok(null),
      seenUpdated: () => ok(null), dismiss: () => ok(null), open: () => ok(null), onStatus: noop,
    },
    micAccess: () => ok(false),
    onNotificationClicked: noop,
    app: {
      info: () => ok({ name: 'Kryex Code', version: '1.0.0', platform: 'win32', arch: 'x64' }),
      zoom: noop, edit: noop, find: noop, onFound: noop, showLogs: noop, copyInstallId: noop, diagnostic: () => ok(null),
      netLog: () => ok(null), clearCacheRestart: noop, resetAppData: () => ok(null), setNativeMenu: noop, onMenuAction: noop,
    },
  };

  // Like Electron's main process: backend-ready only once the page has loaded, so every module that
  // waits for it (sessions, account, models, home) is already listening.
  const pageLoaded = new Promise((res) => (document.readyState === 'complete' ? res() : window.addEventListener('load', res, { once: true })));
  Promise.all([ready, pageLoaded]).then(() => {
    clock = demo.startClock;
    setTimeout(() => emit({ type: 'host_event', event: 'backend-ready' }), 50);
  });

  /* ── Autoplay: type the recorded prompts like a person would ────────── */
  function typeAndSend(text) {
    const box = document.getElementById('composer-input');
    if (!box) return;
    box.focus({ preventScroll: true });
    let n = 0;
    const step = () => {
      box.value = text.slice(0, ++n);
      box.dispatchEvent(new Event('input', { bubbles: true }));
      if (n < text.length) setTimeout(step, 18 + Math.random() * 30);
      else setTimeout(() => box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })), 500);
    };
    step();
  }
  window.__kryexDemo = {
    trace,
    play: () => ready.then(() => {
      const chat = demo.chats[chatIndex];
      if (!chat || chatIndex >= (Number(params.get('scenes')) || Infinity)) return;   // ?scenes=1 stops after the first
      if (chat.newSession) {                       // like the person did: New session, then type
        document.getElementById('new-session-btn')?.click();
        setTimeout(() => typeAndSend(chat.task), 1400 / speed);
      } else {
        typeAndSend(chat.task);
      }
    }),
    theme: (t) => window.__kryexSetTheme?.(t === 'light' ? 'light' : 'dark'),
  };
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.kind !== 'kryex-demo') return;
    if (e.data.action === 'theme') window.__kryexDemo.theme(e.data.value);
    if (e.data.action === 'play') window.__kryexDemo.play();
  });
  if (params.get('autoplay') === '1') {
    window.addEventListener('kryex-demo:chat-done', () => setTimeout(window.__kryexDemo.play, 3500 / speed));
    ready.then(() => setTimeout(window.__kryexDemo.play, 2600));
  }
})();
