/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Model suggestion for a new conversation's first message.

   While the person writes the FIRST message of a conversation, Kryex looks at the task (locally: no model call, nothing
   leaves the machine) and, when the chosen model is clearly a poor fit, offers a better-suited one above the composer:
     • images attached but the model can't see them      → a model that can
     • a big multi-step job on a light model             → a frontier (else strong) model
     • a quick question on a frontier model              → a light one (own key: same provider; Kryex: less usage)
   One click switches; sending without clicking keeps the current model. It is shown ONLY before the first send: the
   provider caches a conversation per model, so a switch later makes the whole conversation be read again at full price.

   Tiers come from the backend (/models/list → `tier`, app/backend/model_tier.py); vision from models.js's inputsFor.
   Exposed for tests: window.__kryexModelSuggest = { classifyTask, pickSuggestion, refresh }.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const OFF_KEY = 'kryex.modelSuggest.off';
  const RANK = { frontier: 3, strong: 2, light: 1, unknown: 0 };

  const HEAVY_STRONG = /\b(refactor\w*|re-?architect\w*|architecture|migrat(e|ion|ing)|rewrite|redesign|overhaul|from scratch|end[- ]to[- ]end|full[- ]stack|multi[- ]?file|security (audit|review)|race condition|deadlock|memory leak|root cause|performance (issue|problem|regression)|(whole|entire) (app|application|codebase|project|repo|repository|system|backend|frontend)|across (the |all )?(codebase|repo|files|services|modules|packages))\b/i;
  const HEAVY_BUILD = /\b(build|create|make|develop)\s+(me\s+)?(a|an|the|my)\s+(\w+\s+){0,2}(app|application|website|site|platform|saas|game|dashboard|api|backend|service|extension|plugin|cli|tool|system)\b/i;
  const HEAVY_IMPL = /\bimplement(ing)?\s+(a|an|the)?\s*(\w+\s+)?(feature|system|auth\w*|billing|payments?|sync|pipeline|engine|integration)\b/i;
  const MEDIUM = /\b(debug\w*|investigat\w*|why (does|is|are|do|did)|failing|fails|broken|crash\w*|optimi[sz]\w*|design|plan|tests? for|integrat\w*|implement\w*|feature|bug)\b/i;
  const LIGHT = /^(hi|hey|hello|thanks|thank you|explain|what('s| is| are| does| do)|how (do|does|to|can)|can you explain|define|rename|fix (a |the )?typo|format|translate|summari[sz]e|convert|regex|quick question|is there|where is|which)\b/i;

  /** {size: 'light'|'standard'|'heavy', images} for a task. Pure; no DOM. */
  function classifyTask(text, opts = {}) {
    const t = String(text || '').trim();
    const images = Number(opts.images) || 0;
    if (!t && !images) return { size: 'none', images };
    let score = 0;
    if (HEAVY_STRONG.test(t)) score += 2;
    if (HEAVY_BUILD.test(t) || HEAVY_IMPL.test(t)) score += 2;
    if (MEDIUM.test(t)) score += 1;
    if (t.length > 400) score += 1;
    if (t.length > 1200) score += 1;
    const listLines = t.split('\n').filter((l) => /^\s*([-*•]|\d+[.)])\s+\S/.test(l)).length;
    if (listLines >= 4) score += 1;
    const files = new Set((t.match(/[\w./\\-]+\.(py|js|ts|tsx|jsx|go|rs|java|kt|swift|rb|php|cs|cpp|c|h|sql|css|html|vue|svelte|dart)\b/gi) || []).map((s) => s.toLowerCase()));
    if (files.size >= 3) score += 1;
    if ((t.match(/,|\band\b/gi) || []).length >= 2) score += 1;   // several things at once ("auth, billing and an admin panel")
    if (score >= 3) return { size: 'heavy', images };
    if (score === 0 && t.length < 160 && (LIGHT.test(t) || /\?\s*$/.test(t)) && !/\n/.test(t)) return { size: 'light', images };
    return { size: 'standard', images };
  }

  const tierOf = (m) => (m && RANK[m.tier] !== undefined ? m.tier : 'unknown');
  const sees = (m) => (window.__kryexInputsFor ? window.__kryexInputsFor(m) : 'text') !== 'text';
  const labelOf = (m) => (m && (m.label || m.model_id || m.id)) || '';
  const family = (m) => String((m && m.provider) || '').replace(/^vertex-/, '');

  // The best of `cands` for someone currently on `cur`: same provider first (their key/account already works there),
  // then the bigger context window.
  function best(cands, cur) {
    return [...cands].sort((a, b) =>
      (family(b) === family(cur)) - (family(a) === family(cur))
      || (Number(b.context_window) || 0) - (Number(a.context_window) || 0))[0] || null;
  }

  /** The suggestion for this first message, or null. {id, label, kind: 'vision'|'up'|'down', text}. Pure. */
  function pickSuggestion({ task, images = 0, currentId, models }) {
    const usable = (models || []).filter((m) => m && m.id && m.enabled !== false);
    const cur = usable.find((m) => m.id === currentId);
    if (!cur) return null;
    const c = classifyTask(task, { images });
    if (c.size === 'none') return null;
    const others = usable.filter((m) => m.id !== cur.id);
    const make = (m, kind, text) => (m ? { id: m.id, label: labelOf(m), kind, text } : null);

    if (images > 0 && !sees(cur)) {
      const seeing = others.filter(sees);
      const want = c.size === 'heavy' ? ['frontier', 'strong', 'light', 'unknown'] : ['strong', 'frontier', 'light', 'unknown'];
      for (const tier of want) {
        const m = best(seeing.filter((x) => tierOf(x) === tier), cur);
        if (m) return make(m, 'vision', `${labelOf(cur)} can't see images — ${labelOf(m)} can.`);
      }
      return null;
    }
    const pool = images > 0 ? others.filter(sees) : others;
    if (c.size === 'heavy' && (tierOf(cur) === 'light' || tierOf(cur) === 'strong')) {
      const m = best(pool.filter((x) => tierOf(x) === 'frontier'), cur)
        || (tierOf(cur) === 'light' ? best(pool.filter((x) => tierOf(x) === 'strong'), cur) : null);
      if (m) return make(m, 'up', `This looks like a big, multi-step job — ${labelOf(m)} is better suited to it.`);
    }
    // A quick question on a frontier model: a light one answers it faster. On the person's own key it costs a
    // fraction (same provider, so the same key works); on a Kryex model it uses less of their Kryex usage.
    if (c.size === 'light' && tierOf(cur) === 'frontier') {
      const m = cur.kryex_managed
        ? best(pool.filter((x) => tierOf(x) === 'light' && x.kryex_managed), cur)
        : best(pool.filter((x) => tierOf(x) === 'light' && !x.kryex_managed && family(x) === family(cur)), cur);
      if (m) return make(m, 'down', cur.kryex_managed
        ? `Quick question — ${labelOf(m)} answers this faster and uses less of your Kryex usage.`
        : `Quick question — ${labelOf(m)} answers this faster, for a fraction of the cost.`);
    }
    return null;
  }

  /* ── UI ──────────────────────────────────────────────────────────────── */
  if (typeof document === 'undefined') { window.__kryexModelSuggest = { classifyTask, pickSuggestion }; return; }
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const dismissed = new Set();   // `${convId}|${kind}` the person already answered (Use or Keep)
  let timer = null;
  let shownFor = '';             // `${convId}|${suggestedId}` currently on screen

  const isOff = () => { try { return localStorage.getItem(OFF_KEY) === '1'; } catch (_) { return false; } };

  function el() {
    let n = $('#model-suggest');
    if (n) return n;
    const wrap = $('.composer-wrap'), composer = wrap && $('.composer', wrap);
    if (!composer) return null;
    n = document.createElement('div');
    n.id = 'model-suggest';
    n.className = 'model-suggest';
    n.setAttribute('role', 'status');
    n.hidden = true;
    wrap.insertBefore(n, composer);
    return n;
  }

  function hide() { const n = $('#model-suggest'); if (n) n.hidden = true; shownFor = ''; }

  function refresh() {
    const n = el();
    if (!n) return;
    const cv = window.__kryexActiveConv?.();
    // Before the first send only (an unclaimed conversation has never reached a model).
    if (!cv || cv.sidebarCreated || isOff()) return hide();
    const task = $('#composer-input')?.value || '';
    const images = (window.__kryexAttachments?.list(cv) || []).filter((a) => a.kind === 'image').length;
    const currentId = $('#model-chip')?.dataset.modelId || '';
    const s = pickSuggestion({ task, images, currentId, models: window.__kryexModels || [] });
    if (!s || dismissed.has(`${cv.convId}|${s.kind}`)) return hide();
    const key = `${cv.convId}|${s.id}|${s.kind}`;
    if (key === shownFor && !n.hidden) return;
    shownFor = key;
    const cur = (window.__kryexModels || []).find((m) => m.id === currentId);
    n.dataset.kind = s.kind;
    n.innerHTML = `
      <svg class="ico ico-sm ms-ico"><use href="#${s.kind === 'vision' ? 'i-eye' : 'i-spark'}"/></svg>
      <span class="ms-text">${esc(s.text)}</span>
      <span class="ms-actions">
        <button class="btn btn-outline btn-sm ms-use">Use ${esc(s.label)}</button>
        <button class="btn btn-ghost btn-sm ms-keep">Keep ${esc(labelOf(cur) || 'current')}</button>
        <button class="btn btn-icon btn-sm ms-off" data-tip="Stop suggesting models" data-tip-pos="top" data-tip-js="1" aria-label="Stop suggesting models"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
      </span>`;
    n.hidden = false;
    n.querySelector('.ms-use').addEventListener('click', async () => {
      dismissed.add(`${cv.convId}|${s.kind}`);
      hide();
      const ok = await window.__kryexSwitchModel?.(s.id);
      if (ok) window.__kryexToast?.(`Switched to ${s.label} for this conversation`, { level: 'info', duration: 2500 });
      $('#composer-input')?.focus();
    });
    n.querySelector('.ms-keep').addEventListener('click', () => { dismissed.add(`${cv.convId}|${s.kind}`); hide(); $('#composer-input')?.focus(); });
    n.querySelector('.ms-off').addEventListener('click', () => {
      try { localStorage.setItem(OFF_KEY, '1'); } catch (_) { /* per-device convenience only */ }
      hide();
      window.__kryexToast?.('Model suggestions are off. Turn them back on in Settings › Capabilities.', { level: 'info', duration: 4000 });
    });
  }

  const soon = (ms = 450) => { clearTimeout(timer); timer = setTimeout(refresh, ms); };
  document.addEventListener('input', (e) => {
    if (e.target?.id !== 'composer-input') return;
    // Clearing the composer starts a new message: answers given for the old text ("Keep") no longer apply.
    if (!e.target.value.trim()) {
      const cv = window.__kryexActiveConv?.();
      if (cv) [...dismissed].filter((k) => k.startsWith(cv.convId + '|')).forEach((k) => dismissed.delete(k));
    }
    soon();
  });
  // A send claims the conversation; hide right after it.
  document.addEventListener('keydown', (e) => { if (e.target?.id === 'composer-input' && e.key === 'Enter' && !e.shiftKey) setTimeout(refresh, 0); }, true);
  document.addEventListener('click', (e) => { if (e.target?.closest?.('#send-btn')) setTimeout(refresh, 0); }, true);
  window.addEventListener('kryex:attachments-changed', () => soon(150));
  window.addEventListener('kryex:model-chip-changed', () => soon(50));
  window.addEventListener('kryex:conv-activated', () => soon(50));

  window.__kryexModelSuggest = {
    classifyTask, pickSuggestion, refresh,
    isOn: () => !isOff(),
    setOn: (on) => { try { if (on) localStorage.removeItem(OFF_KEY); else localStorage.setItem(OFF_KEY, '1'); } catch (_) { /* ignore */ } soon(0); },
  };
})();
