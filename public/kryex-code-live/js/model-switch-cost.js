/* Kryex Code — "Switch model?" when a switch costs more (2026-11-05).

   Each model has its own prompt cache. While the current model's cache is still alive, its next message re-reads
   the conversation at a tenth of the price; a different model has to read the whole conversation again at full
   price. So switching mid-conversation costs more -- but ONLY while that cache is alive. Once it has expired
   (about 5 minutes after the last message: Anthropic's default, and what Kryex's gateway uses for the
   conversation), staying and switching cost the same, and a warning would claim a cost that isn't there.

   Shown when ALL of these hold (otherwise the switch just happens, as before):
     - the conversation's last model call was on the CURRENT model less than CACHE_MS ago
     - the conversation is big enough for the re-read to matter (MIN_TOKENS)
     - the current model has a paid cache: not a local model (Ollama, LM Studio, a server on this computer)
     - the person hasn't ticked "Don't ask again"
   Only the person's own picks ask (the picker, the command palette). Switching away from a model whose limit is
   spent (the usage sheet) never asks: there is nothing cheaper to stay on. */
(() => {
  const CACHE_MS = 5 * 60 * 1000;
  const MIN_TOKENS = 20_000;
  const LS_OFF = 'kryex.modelSwitchCost.off';

  const t = (k, vars) => (window.__kryexI18n?.t ? window.__kryexI18n.t(k, vars) : k);
  const fmt = (n) => (window.__kryexFmtTokens ? window.__kryexFmtTokens(n) : String(Math.round(Number(n) || 0)));
  const off = () => { try { return localStorage.getItem(LS_OFF) === '1'; } catch { return false; } };

  function isLocal(m) {
    if (!m) return false;
    const p = String(m.provider || '').toLowerCase();
    if (p === 'ollama' || p === 'lmstudio') return true;
    try {
      const h = new URL(String(m.base_url || '')).hostname.toLowerCase();
      return h === 'localhost' || h === '::1' || h === '[::1]' || h === '0.0.0.0' || h.startsWith('127.') || h.endsWith('.localhost');
    } catch { return false; }
  }

  // What switching `fromId` -> `toId` in conversation `cv` would cost now, or null when it costs nothing extra.
  function check(cv, fromId, toId, models, now = Date.now()) {
    if (!cv || !fromId || !toId || fromId === toId || off()) return null;
    if (!cv._cacheAt || cv._cacheModel !== fromId) return null;
    const age = now - cv._cacheAt;
    if (age < 0 || age >= CACHE_MS) return null;
    const tokens = Number(cv._cacheTokens || cv.ctxUsed || 0);
    if (tokens < MIN_TOKENS) return null;
    const list = models || [];
    const from = list.find((m) => m.id === fromId);
    const to = list.find((m) => m.id === toId);
    if (!from || isLocal(from)) return null;
    return {
      from: from.label || fromId, to: (to && to.label) || toId, tokens,
      own: !from.kryex_managed,
      minutes: Math.max(1, Math.ceil((CACHE_MS - age) / 60000)),
    };
  }

  // Resolves true to switch, false to stay. Same safety as the other confirm dialogs: Esc / a click outside =
  // stay, Enter only presses the focused button, focus starts on the safe one (Cancel).
  function confirmSwitch(info) {
    return new Promise((resolve) => {
      const scrim = document.getElementById('model-switch-scrim');
      if (!scrim) { resolve(true); return; }
      const $ = (id) => document.getElementById(id);
      $('model-switch-title').textContent = t('ms.title');
      $('model-switch-body').textContent = t('ms.body', { from: info.from, to: info.to, tokens: fmt(info.tokens) });
      $('model-switch-cost').textContent = t(info.own ? 'ms.costOwn' : 'ms.costKryex');
      $('model-switch-wait').textContent = t('ms.wait', { minutes: info.minutes });
      $('model-switch-dont-label').textContent = t('ms.dontAsk');
      const yes = $('model-switch-confirm'), no = $('model-switch-cancel'), dont = $('model-switch-dont');
      yes.textContent = t('ms.switch');
      no.textContent = t('c.cancel');
      dont.checked = false;
      const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
        else if (e.key === 'Enter') { e.stopPropagation(); }
      };
      const onScrim = (e) => { if (e.target === scrim) finish(false); };
      const onYes = () => finish(true);
      const onNo = () => finish(false);
      function finish(val) {
        scrim.classList.remove('open');
        document.removeEventListener('keydown', onKey, true);
        scrim.removeEventListener('click', onScrim);
        yes.removeEventListener('click', onYes);
        no.removeEventListener('click', onNo);
        // "Don't ask again" counts only with the switch (ticking it and then cancelling changes nothing)
        if (val && dont.checked) { try { localStorage.setItem(LS_OFF, '1'); } catch {} }
        resolve(val);
      }
      document.addEventListener('keydown', onKey, true);
      scrim.addEventListener('click', onScrim);
      yes.addEventListener('click', onYes);
      no.addEventListener('click', onNo);
      scrim.classList.add('open');
      no.focus();
    });
  }

  // Remember the conversation's last model call (live usage events, and the saved history on load).
  function noteCall(cv, modelId, inputTokens, at = Date.now()) {
    if (!cv || !modelId) return;
    if (cv._cacheAt && at < cv._cacheAt) return;          // never older than what is already known
    cv._cacheAt = at;
    cv._cacheModel = modelId;
    if (inputTokens) cv._cacheTokens = Number(inputTokens) || 0;
  }

  window.__kryexModelSwitchCost = { check, confirm: confirmSwitch, noteCall, isLocal, CACHE_MS, MIN_TOKENS, LS_OFF,
    reset: () => { try { localStorage.removeItem(LS_OFF); } catch {} } };
})();
