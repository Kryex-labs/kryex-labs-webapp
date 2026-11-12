/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Home dashboard (new-session empty state).

   Shown in place of the plain "Start a task" blurb the moment you open a
   fresh session, before you've typed anything. Top to bottom: a greeting
   with one line of real context, at-a-glance signals (approvals waiting,
   background jobs, current model/effort/limit), "Continue where you left
   off" (the two most important sessions, expandable to five), "Suggested
   next steps" (only with a real workspace signal) and the "Git & pull
   request" panel (POST /code/home/git, loaded separately), then the stats
   card — a GitHub-style activity heatmap, streaks, and a per-model token
   breakdown — in a collapsible "Your activity" section, expanded by
   default. The upper part comes from POST /code/home/summary (one local
   call, see http_server.py's _home_summary_payload). Own concept,
   own code, own copy: nothing here is any other product's assets or
   source, just a generic "stats + heatmap" dashboard shape you'll find in
   plenty of dev tools (GitHub, Wakatime, etc.).

   Deliberately LOCAL-first: sessions/messages/tokens/streaks/heatmap come
   from this machine's own conversation history (GET-ish POST
   /code/usage/dashboard, scoped to every model this app has ever talked
   to — Kryex-hosted or the user's own configured key). This is a
   different question than Settings → Usage (usage.js), which answers
   "how much of my Kryex gateway quota have I used" from Kryex Cloud.

   Wired from stream.js's showEmptyState() — see the comment there. Dual
   mode like every other panel: HAS_HOST → real /code/usage/dashboard via
   window.__rpc; PROTOTYPE → a simulated payload with the same shape.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const SERIES_VARS = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6'];
  const MAX_SERIES = 6;
  const MAX_MODEL_ROWS = 6;

  const fmt = (n) => (window.__kryexFmtTokens ? window.__kryexFmtTokens(n) : String(Math.round(Number(n) || 0)));
  const modelShort = (k) => String(k || 'unknown').replace(/^kryex\//, '');

  // A rough, purely-for-fun token comparison — not scientific, just a
  // relatable yardstick (same spirit as before: nobody should read this as
  // a real measurement). Rotates deterministically by day so it stays
  // fixed within a single day rather than changing on every render.
  //
  // Deliberately spread across categories instead of one flavor repeated —
  // real feedback was that an all-books pool, however many titles you add
  // to it, still just reads as "the book gimmick, but smaller." Mixing in
  // code culture, LLM-internal trivia, human cognition, and plain physical
  // units (seconds in a day) is what actually varies the FEEL day to day,
  // not just the noun. Every `tokens` figure is a rough word/line/count ×
  // ~1.3 tokens-per-word estimate where that conversion applies, or a
  // literal well-known count where it doesn't (GPT-2's vocab size, a
  // context window, seconds in a day) — precomputed once here rather than
  // re-deriving a words→tokens ratio per category at render time.
  const COMPARISONS = [
    // Books — the familiar one, kept as ONE flavor among many, not the
    // whole bit.
    { name: 'The Hobbit', tokens: 123_500 },
    { name: 'The Great Gatsby', tokens: 61_100 },
    { name: 'A Game of Thrones', tokens: 387_400 },
    // Code culture — the audience actually using this tool.
    { name: "jQuery's entire source code", tokens: 80_000 },
    { name: 'the Bitcoin whitepaper', tokens: 4_050 },
    { name: 'the HTTP/1.1 spec (RFC 2616)', tokens: 75_000 },
    // LLM/AI self-referential — a joke only this audience gets, and one
    // Claude's own book-themed version doesn't tell. Kept vendor-neutral
    // on purpose — no named competitor model here, since Kryex is
    // enterprise infra that has to stay usable alongside/for any model
    // provider, not a dig at one of them.
    { name: "a full 200k-token context window", tokens: 200_000 },
    { name: "a typical LLM's entire vocabulary", tokens: 50_257 },
    // Human cognition / linguistics.
    { name: 'the average adult English vocabulary', tokens: 45_500 },
    { name: 'the words an average person speaks in one day', tokens: 20_800 },
    // Plain physical units — grounds it in something nobody can dispute.
    { name: 'the number of seconds in a day', tokens: 86_400 },
    { name: 'the number of seconds in a week', tokens: 604_800 },
  ];
  function funFact(totalTokens) {
    if (!totalTokens) return '';
    const c = COMPARISONS[new Date().getDate() % COMPARISONS.length];
    const mult = totalTokens / c.tokens;
    if (mult < 1) return '';
    const n = mult >= 10 ? Math.round(mult) : Math.round(mult * 10) / 10;
    return `You've used ~${n}× more tokens than <i>${esc(c.name)}</i>.`;
  }

  /* Simulated /code/usage/dashboard — identical shape to the real bridge. */
  function simDashboard(days) {
    const span = days || 84;
    const models = ['sonnet-4.6', 'sonnet-5', 'opus-4.7', 'fable-5', 'opus-4.8', 'haiku-4.5'];
    const heatmap = [];
    const daily = [];
    const now = Date.now();
    for (let i = span - 1; i >= 0; i--) {
      const iso = new Date(now - i * 86400000).toISOString().slice(0, 10);
      const active = Math.sin(i * 0.31) + Math.sin(i * 0.07) > 0.6 && Math.random() > 0.35;
      let tokens = 0, turns = 0;
      if (active) {
        const m = models[Math.floor(Math.random() * models.length)];
        tokens = Math.round(2000 + Math.random() * 40000);
        turns = Math.max(1, Math.round(tokens / 3000));
        daily.push({ day: iso, model: m, tokens_in: Math.round(tokens * 0.15), tokens_out: Math.round(tokens * 0.85) });
      }
      heatmap.push({ date: iso, tokens, turns });
    }
    const byModel = new Map();
    for (const r of daily) {
      const e = byModel.get(r.model) || { tokens_in: 0, tokens_out: 0, turns: 0 };
      e.tokens_in += r.tokens_in; e.tokens_out += r.tokens_out; e.turns += 1;
      byModel.set(r.model, e);
    }
    return {
      ok: true, sessions: 15, messages: daily.length * 6,
      tokens_total: daily.reduce((s, r) => s + r.tokens_in + r.tokens_out, 0),
      active_days: heatmap.filter(h => h.tokens > 0).length,
      current_streak: 0, longest_streak: 2, peak_hour: 15,
      favorite_model: 'sonnet-4.6',
      // files_touched/commands_run mirror the real backend's honest
      // scoping — distinct edit_file/write_file paths and a real
      // run_command count, see usage_dashboard()'s own comments.
      files_touched: Math.round(daily.length * 0.8),
      commands_run: Math.round(daily.length * 1.3),
      heatmap,
      by_model: [...byModel.entries()].sort((a, b) => (b[1].tokens_in + b[1].tokens_out) - (a[1].tokens_in + a[1].tokens_out))
        .map(([model, v]) => (model === 'fable-5' ? { model, ...v, cost_usd: 3.4187 } : { model, ...v })),
      daily,
      // Demo of provider-billed spend (one own-key OpenRouter model); the
      // real backend sends null when nothing in the window reported a cost.
      spend: byModel.has('fable-5') ? { usd: 3.4187, source: 'openrouter', turns: 9, uncovered_turns: 20, has_uncovered: true } : null,
    };
  }

  /* ── Spend — only money the provider itself billed ─────────────────────
     usage_dashboard() sums OpenRouter's own usage.cost for calls made with
     the user's own key (code_agent.py _is_openrouter_direct); Kryex models
     and other providers never carry a figure. Nothing is estimated, so no
     reported cost means no line at all, never "$0.00". */
  function fmtUsd(v) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return '';
    if (v > 0 && v < 0.01) return '<$0.01';   // a reported 0 (free model) reads $0.00 — that IS what was billed
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function spendHtml(d) {
    const sp = d && d.spend;
    const amt = sp ? fmtUsd(sp.usd) : '';
    if (!amt) return '';
    return `<div class="home-spend">
        <span class="home-spend-k">Spent</span>
        <span class="home-spend-v num">${esc(amt)}</span>
        <span class="home-spend-src">· billed by OpenRouter</span>
        ${sp.has_uncovered ? '<span class="home-spend-note">Only OpenRouter reports exact cost</span>' : ''}
      </div>`;
  }

  /* ── Kryex covered — what the providers charged for this person's calls
     on Kryex's free models (POST /account/covered → kryex_account
     covered_summary, from Kryex Cloud's /v1/usage/summary). Null for anyone
     in an organization, absent on an older server, and nothing to show at
     zero: all of those render nothing. Kept apart from own-key "Spent" —
     the two are never added together. */
  const COVERED_TITLE = "What the model providers charged for your requests on Kryex's free models — OpenRouter per request, Anthropic from its daily bill. Nothing is estimated.";
  function coveredOk(c) {
    // Hidden below half a cent: "$0.00 covered" says nothing, even with priced calls.
    return !!c && typeof c.usd === 'number' && Number.isFinite(c.usd) && c.usd >= 0.005;
  }
  // The interface language (i18n.js); English keeps the dashboard's compact forms, other languages use Intl.
  const uiLang = () => window.__kryexI18n?.lang?.() || 'en-US';
  const isEn = () => /^en(-|$)/.test(uiLang());
  function relTime(sec) {
    try {
      const rtf = new Intl.RelativeTimeFormat(uiLang(), { numeric: 'auto', style: 'short' });
      if (sec < 3600) return rtf.format(-Math.max(1, Math.round(sec / 60)), 'minute');
      if (sec < 86400) return rtf.format(-Math.round(sec / 3600), 'hour');
      return rtf.format(-Math.round(sec / 86400), 'day');
    } catch { return ''; }
  }
  function fmtSince(iso) {
    const t = iso ? new Date(iso) : null;
    if (!t || Number.isNaN(t.getTime())) return '';
    const sameYear = t.getFullYear() === new Date().getFullYear();
    return t.toLocaleDateString(isEn() ? 'en-US' : uiLang(), sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
  }
  function coveredHtml(c) {
    if (!coveredOk(c)) return '';
    const amt = fmtUsd(c.usd);
    if (!amt) return '';
    const since = fmtSince(c.since);
    let sub = '';
    if (c.window === 'all') sub = since ? `Since ${since}` : '';
    else if (typeof c.all_time_usd === 'number' && fmtUsd(c.all_time_usd)) sub = `${fmtUsd(c.all_time_usd)}${since ? ` since ${since}` : ' all time'}`;
    const notes = [];
    if ((Number(c.pending_calls) || 0) > 0) notes.push("Today's Claude calls are added once Anthropic closes the day's bill");
    if ((Number(c.unreported_calls) || 0) > 0) notes.push("Some models' providers don't report cost");
    return `<div class="home-spend home-covered" title="${esc(COVERED_TITLE)}">
        <span class="home-spend-k">Kryex covered</span>
        <span class="home-spend-v num">${esc(amt)}</span>
        <span class="home-spend-src">of model costs for you</span>
        ${sub ? `<span class="home-covered-sub num">${esc(sub)}</span>` : ''}
        ${notes.map(n => `<span class="home-covered-note">${esc(n)}</span>`).join('')}
      </div>`;
  }
  // For test_cost_desktop.py (rendered under node with a stub DOM) — pure functions only.
  window.__kryexHomeCost = { fmtUsd, spendHtml, coveredHtml };

  // Demo only: a free-plan person's covered amount (the real one comes from Kryex Cloud).
  function simCovered(days) {
    return { usd: days === 7 ? 1.0412 : days === 30 ? 4.1235 : 9.8721, priced_calls: 120, pending_calls: 3,
      unreported_calls: 0, all_time_usd: 9.8721, since: '2026-10-21T15:00:00+00:00', window: days ? `${days}d` : 'all',
      by_model: { 'kryex/claude-sonnet-5-5': 3.2 }, by_local_model: { 'opus-4.8': 3.2 } };
  }
  async function apiCovered(days) {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/account/covered', { days }); return body?.covered || null; }
    return new Promise(r => setTimeout(() => r(simCovered(days)), 160));
  }

  async function apiDashboard(days) {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/code/usage/dashboard', { days }); return body; }
    return new Promise(r => setTimeout(() => r(simDashboard(days)), 120));
  }

  /* ── State ───────────────────────────────────────────────────────────── */
  // heatmapRows is intentionally separate from `data`/`days`: the All/30d/7d
  // filter changes only the metric tiles (sessions, tokens, streaks, ...)
  // and the model bar chart — the GitHub-style grid always shows the same
  // full history, fetched once per mount and never refetched on a filter
  // click.
  const home = { days: null, tab: 'overview', data: null, covered: null, heatmapRows: null, root: null, legendExpanded: false, summary: null, git: null, gitPath: '' };

  /* ── Greeting ─────────────────────────────────────────────────────────
     Time of day + first name, and one line of real context underneath
     (what's in progress, what's waiting on you). No streak pressure, no
     rotating jokes: the streak itself still shows in the stats card. */
  // The account chip says "Sign in" until the account has loaded (and when
  // signed out) -- that's a button label, never a name to greet.
  function greetingName() {
    const t = $('.account-chip .acc-name')?.textContent?.trim();
    if (!t || t === 'Sign in') return '';
    // First name only; an email-shaped label greets by its local part.
    const first = t.includes('@') ? t.split('@')[0] : t.split(/\s+/)[0];
    return first.charAt(0).toUpperCase() + first.slice(1);
  }
  function timeOfDay() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return 'Good morning';
    if (h >= 12 && h < 18) return 'Good afternoon';
    return 'Good evening';
  }
  function plainGreeting() {
    const n = greetingName();
    return n ? `${timeOfDay()}, ${n}` : timeOfDay();
  }

  // "2m ago" / "3h ago" / "Yesterday" / "Mar 4" — for card meta lines.
  function ago(ts) {
    if (!ts) return '';
    const s = Math.max(0, Date.now() / 1000 - ts);
    if (s < 60) return 'Just now';   // phrase-translated by i18n.js
    if (!isEn() && s < 7 * 86400) return relTime(s) || '';
    if (s < 3600) return `${Math.round(s / 60)}m ago`;
    if (s < 86400) return `${Math.round(s / 3600)}h ago`;
    if (s < 172800) return 'Yesterday';
    if (s < 7 * 86400) return `${Math.round(s / 86400)}d ago`;
    return new Date(ts * 1000).toLocaleDateString(isEn() ? undefined : uiLang(), { month: 'short', day: 'numeric' });
  }
  const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`;
  /* ── Heatmap ─────────────────────────────────────────────────────────── */
  function heatLevel(tokens, max) {
    if (!tokens) return 0;
    const pct = tokens / (max || 1);
    if (pct > 0.66) return 4;
    if (pct > 0.33) return 3;
    if (pct > 0.08) return 2;
    return 1;
  }
  // 9px cells / 2px gaps: 7 rows = 75px tall (was 13/3 = 109px — too dominant
  // on the home page). More weeks fill the same width instead.
  const HEAT_CELL = 9, HEAT_GAP = 2;
  // At most this many weeks — a compact block beside the fun fact, not a
  // strip across the whole card. Fewer when the space is narrower.
  const HEAT_MAX_WEEKS = 20;
  function heatColsFor(avail) {
    return Math.max(4, Math.min(HEAT_MAX_WEEKS, Math.floor((avail + HEAT_GAP) / (HEAT_CELL + HEAT_GAP))));
  }

  // Extends `rows` further into the past with empty (zero-activity) days so
  // there are always enough cells to fill however many columns the
  // measured width calls for — a light user's real 2-day history must not
  // cap how wide the grid can go.
  function padHeatRowsTo(rows, needed) {
    if (rows.length >= needed) return rows.slice(rows.length - needed);
    const first = new Date(rows[0].date + 'T00:00:00Z');
    const pre = [];
    for (let i = needed - rows.length; i >= 1; i--) {
      const d = new Date(first); d.setUTCDate(d.getUTCDate() - i);
      pre.push({ date: d.toISOString().slice(0, 10), tokens: 0, turns: 0 });
    }
    return [...pre, ...rows];
  }

  // Cell size is small and FIXED (HEAT_CELL) — the width is reconciled by
  // showing more weeks on a wide card, never by growing individual cells.
  // Must run AFTER the container has real layout (post-innerHTML, via
  // requestAnimationFrame from paint()) since it measures clientWidth.
  function renderHeatmap(container, rows) {
    if (!rows.length) {
      container.innerHTML = '<div class="home-empty-inline">No activity recorded yet — this fills in as you work.</div>';
      return;
    }
    // Measured off the row it sits in (.home-activity), not itself — the
    // grid's own width is just its content.
    const avail = container.parentElement?.clientWidth || container.clientWidth || 600;
    const cols = heatColsFor(avail);
    container.dataset.cols = String(cols);
    // Deliberately NOT calendar-week-aligned (column 0 isn't necessarily a
    // Sunday) — just the most recent cols*7 days, oldest first. Keeps the
    // padding/trim logic single-pass and bug-free; there are no weekday
    // labels on this grid to make misalignment visible anyway.
    const cells = padHeatRowsTo(rows, cols * 7);
    const max = Math.max(1, ...rows.map(r => r.tokens));
    // grid-auto-flow:column places DOM children column-by-column, so the
    // markup itself must be column-major (all 7 cells of week 0, then week
    // 1, ...).
    // `data-date`/`data-tokens`/`data-turns` feed the premium hover card
    // below (_showHeatTip) — this used to be a bare `title` attribute, the
    // one spot on this page still showing the browser's own bare OS
    // tooltip instead of the app's real design language.
    let grid = '';
    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < 7; row++) {
        const cell = cells[col * 7 + row];
        if (!cell || !cell.tokens) {
          const date = cell ? cell.date : '';
          grid += `<span class="home-heat-cell lvl-0" data-date="${esc(date)}"></span>`;
          continue;
        }
        const lvl = heatLevel(cell.tokens, max);
        grid += `<span class="home-heat-cell lvl-${lvl}" data-date="${esc(cell.date)}" data-tokens="${cell.tokens}" data-turns="${cell.turns}"></span>`;
      }
    }
    container.style.gridAutoColumns = `${HEAT_CELL}px`;
    container.style.gridTemplateRows = `repeat(7, ${HEAT_CELL}px)`;
    container.style.gap = `${HEAT_GAP}px`;   // kept in step with the column-count math above
    container.innerHTML = grid;
  }

  /* ── Heatmap hover — premium cursor-following card, replacing the bare
     OS tooltip a `title` attribute gave every cell before. Same shared-
     floating-element pattern as stream.js's retry tooltip and models.js's
     chart tooltip (.mm-picker-tip card, a single lazily-created element
     repositioned on every mousemove instead of rebuilt) — reused here
     verbatim rather than inventing a fourth tooltip design for the same
     card shape. */
  function _heatTipEl() {
    let el = $('#heat-tip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'heat-tip';
      el.className = 'mm-picker-tip';
      document.body.appendChild(el);
    }
    return el;
  }
  function _heatDateLabel(dateStr) {
    if (!dateStr) return '';
    const d = new Date(`${dateStr}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString(isEn() ? undefined : uiLang(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  }
  function _showHeatTip(cellEl, clientX, clientY) {
    const el = _heatTipEl();
    const dateLabel = _heatDateLabel(cellEl.dataset.date);
    const tokens = Number(cellEl.dataset.tokens || 0);
    const turns = Number(cellEl.dataset.turns || 0);
    el.innerHTML = tokens
      ? `<div class="mm-tip-name">${esc(dateLabel)}</div>
         <div class="mm-tip-row"><span>Tokens</span><b>${fmt(tokens)}</b></div>
         <div class="mm-tip-row"><span>Turns</span><b>${turns}</b></div>`
      : `<div class="mm-tip-name">${esc(dateLabel)}</div>
         <div class="mm-tip-row"><span>No activity</span></div>`;
    el.style.display = 'block';
    const tipW = el.offsetWidth || 160, tipH = el.offsetHeight || 60;
    const left = Math.min(clientX + 12, window.innerWidth - tipW - 8);
    const top = Math.max(8, clientY - tipH - 12);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }
  function _hideHeatTip() {
    const el = $('#heat-tip');
    if (el) el.style.display = 'none';
  }
  // Delegated at document level (registered once, not per paint) since
  // the heatmap grid is torn down and rebuilt fresh on every re-render —
  // `closest` re-evaluates against whatever's actually on screen right
  // now, so this never goes stale across a rebuild the way a listener
  // bound directly to the (destroyed) old cells would.
  document.addEventListener('mousemove', (e) => {
    const cell = e.target?.closest?.('.home-heat-cell');
    if (cell) { _showHeatTip(cell, e.clientX, e.clientY); return; }
    _hideHeatTip();
  });

  /* ── Overview tab ────────────────────────────────────────────────────── */
  // Kryex-specific terminology, not Claude Code's own usage-dashboard
  // vocabulary — same underlying data (see usage_dashboard() in
  // code_agent.py), reframed around what an AGENT did rather than generic
  // app-usage counters:
  //   Sessions -> Runs, Messages -> Interactions, Tokens -> Context used,
  //   Active days -> Days active, Current streak -> Active streak,
  //   Top model -> Go-to model. Peak hour is dropped entirely (not
  //   replaced). Longest streak is dropped too — Active streak alone is
  //   the one that matters day-to-day, freeing a slot for Files worked on.
  // Commands run / Files worked on are genuinely NEW cards, not relabels
  // — both real counts from usage_dashboard()'s tool-call scan (see its
  // own comments). An earlier "Tasks completed" card was replaced by
  // Commands run — no "did this turn finish its task" concept exists
  // anywhere in persisted history, and a task boundary isn't even
  // well-defined for a multi-step agent run, so that slot went to
  // something real and unambiguous instead.
  function overviewHtml(d) {
    const fact = funFact(d.tokens_total);
    // No per-tile range suffix (" · all time" / " · 7d") — the All/30d/7d
    // toggle right above these tiles already shows the active period, so
    // repeating it on every single tile read as visual noise once that
    // toggle existed to answer the same question.
    return `
      <div class="use-tiles home-tiles">
        <div class="use-tile"><div class="use-tile-k">Runs</div><div class="use-tile-v num">${fmt(d.sessions)}</div></div>
        <div class="use-tile"><div class="use-tile-k">Interactions</div><div class="use-tile-v num">${fmt(d.messages)}</div></div>
        <div class="use-tile"><div class="use-tile-k">Context used</div><div class="use-tile-v num">${fmt(d.tokens_total)}</div></div>
        <div class="use-tile"><div class="use-tile-k">Days active</div><div class="use-tile-v num">${fmt(d.active_days)}</div></div>
        <div class="use-tile"><div class="use-tile-k">Commands run</div><div class="use-tile-v num">${fmt(d.commands_run)}</div></div>
        <div class="use-tile"><div class="use-tile-k">Files worked on</div><div class="use-tile-v num">${fmt(d.files_touched)}</div></div>
        <div class="use-tile"><div class="use-tile-k">Active streak</div><div class="use-tile-v num">${fmt(Number(d.current_streak) || 0)}d</div></div>
        <div class="use-tile"><div class="use-tile-k">Go-to model</div><div class="use-tile-v use-tile-v-text" title="${esc(d.favorite_model ? modelShort(d.favorite_model) : '')}">${esc(d.favorite_model ? modelShort(d.favorite_model) : '—')}</div></div>
      </div>
      ${spendHtml(d)}
      ${coveredHtml(home.covered)}
      <div class="home-activity">
        <div class="home-heat" id="home-heat"></div>
        ${fact ? `<div class="home-fact">${fact}</div>` : ''}
      </div>`;
  }

  /* ── Models tab (stacked bar chart, ported style from usage.js) ─────── */
  function buildBarChart(daily, days) {
    const spanDays = days || Math.max(1, daily.length ? Math.round(
      (Date.now() - new Date(daily.reduce((min, r) => r.day < min ? r.day : min, daily[0].day) + 'T00:00:00Z').getTime()) / 86400000) + 1 : 1);
    const bucketDays = Math.max(1, Math.ceil(Math.min(spanDays, 182) / 12));
    const nBuckets = Math.max(1, Math.ceil(spanDays / bucketDays));
    const now = Date.now();
    const buckets = Array.from({ length: nBuckets }, (_, i) => {
      const end = now - (nBuckets - 1 - i) * bucketDays * 86400000;
      return { end, label: new Date(end).toLocaleDateString(isEn() ? undefined : uiLang(), { month: 'short', day: 'numeric' }), rows: {} };
    });
    const totalsByModel = new Map();
    for (const r of daily) totalsByModel.set(r.model, (totalsByModel.get(r.model) || 0) + r.tokens_in + r.tokens_out);
    const top = [...totalsByModel.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m).slice(0, MAX_SERIES);
    const hasOther = totalsByModel.size > MAX_SERIES;
    const seriesKeys = hasOther ? [...top, '__other__'] : top;
    const colorOf = (k) => k === '__other__' ? 'var(--text-4)' : `var(--${SERIES_VARS[top.indexOf(k) % SERIES_VARS.length].slice(2)})`;

    for (const r of daily) {
      const t = new Date(r.day + 'T00:00:00Z').getTime();
      const bi = Math.min(nBuckets - 1, Math.max(0, Math.floor((t - buckets[0].end + bucketDays * 86400000) / (bucketDays * 86400000))));
      const key = top.includes(r.model) ? r.model : '__other__';
      buckets[bi].rows[key] = (buckets[bi].rows[key] || 0) + r.tokens_in + r.tokens_out;
    }
    const maxStack = Math.max(1, ...buckets.map(b => seriesKeys.reduce((s, k) => s + (b.rows[k] || 0), 0)));
    return { buckets, seriesKeys, colorOf, maxStack, seriesLabel: (k) => k === '__other__' ? 'Other' : modelShort(k) };
  }

  function renderBarSvg(chart) {
    const { buckets, seriesKeys, colorOf, maxStack } = chart;
    const W = 640, H = 190, padL = 4, padR = 4, padT = 8, padB = 20;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const n = buckets.length;
    const bandW = plotW / n;
    const barW = Math.max(3, Math.min(28, bandW * 0.56));
    const y = (v) => padT + plotH - (v / maxStack) * plotH;

    let bars = '';
    buckets.forEach((b, i) => {
      const cx = padL + bandW * (i + 0.5);
      let base = 0;
      seriesKeys.forEach((k) => {
        const v = b.rows[k] || 0;
        if (!v) return;
        const y0 = y(base), y1 = y(base + v);
        bars += `<rect x="${cx - barW / 2}" y="${y1}" width="${barW}" height="${Math.max(1, y0 - y1)}" fill="${colorOf(k)}" rx="1.5" data-bucket="${i}"/>`;
        base += v;
      });
    });
    const labelIdx = n > 1 ? [0, Math.floor((n - 1) / 2), n - 1] : [0];
    let xlabels = '';
    labelIdx.forEach(i => {
      const cx = padL + bandW * (i + 0.5);
      xlabels += `<text x="${cx}" y="${H - 5}" font-size="9" fill="var(--text-4)" text-anchor="middle">${esc(buckets[i].label)}</text>`;
    });
    return `<svg class="use-chart-svg home-bar-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      ${bars}${xlabels}
      <line class="use-cross" x1="0" y1="${padT}" x2="0" y2="${H - padB}" stroke="var(--text-3)" stroke-width="1" opacity="0" style="transform:translateX(-9999px)"/>
      <rect class="use-hitbox" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent"/>
    </svg>`;
  }

  /* ── Bar chart hover — crosshair + tooltip, ported from usage.js's own
     (already smooth, already proven) implementation: rAF-throttled
     mousemove so it never outpaces the frame budget, one shared tip
     element repositioned/rewritten per bucket rather than rebuilt. This
     chart never had ANY hover wiring before — buildBarChart/renderBarSvg
     drew bars and nothing else, so there was nothing to see or interact
     with between bars at all. */
  function wireModelsBarHover(root, chart) {
    const svg = $('.use-chart-svg', root);
    const cross = $('.use-cross', root);
    const tip = $('.use-tip', root);
    const { buckets, seriesKeys, colorOf, seriesLabel } = chart;
    if (!svg || !cross || !tip || !buckets.length) return;
    const W = 640, padL = 4, padR = 4, plotW = W - padL - padR;
    const n = buckets.length;
    const bandW = plotW / n;
    const xAt = (i) => padL + bandW * (i + 0.5);

    // Tip position deliberately NOT tied to the bucket index (i) the way it
    // used to be (a fixed left:pct% per bucket, gliding on a CSS
    // transition) — that read as static/laggy since it only moved when you
    // crossed into a different bucket. It now tracks the real cursor
    // position every mousemove, same as the model detail page's chart
    // tooltip (models.js's _showChartTip) — only the movement mechanic
    // changed here, not the tip's own look.
    const wrap = svg.closest('.use-chart-wrap');
    function showAt(i, clientX, clientY) {
      const b = buckets[i];
      const px = xAt(i);
      cross.setAttribute('opacity', '1');
      cross.setAttribute('x1', px); cross.setAttribute('x2', px);
      cross.style.transform = 'none';
      const total = seriesKeys.reduce((s, k) => s + (b.rows[k] || 0), 0);
      const lines = seriesKeys.filter(k => b.rows[k]).sort((a, c) => (b.rows[c] || 0) - (b.rows[a] || 0)).map(k =>
        `<div class="use-tip-row"><span class="use-tip-dot" style="background:${colorOf(k)}"></span><span class="use-tip-label" title="${esc(seriesLabel(k))}">${esc(seriesLabel(k))}</span><b>${fmt(b.rows[k])}</b></div>`).join('');
      tip.innerHTML = `<div class="use-tip-date">${esc(b.label)} · <b>${fmt(total)}</b> tokens</div>${lines || '<div class="use-tip-row muted">No usage this day</div>'}`;
      tip.style.opacity = '1';
      const wrapRect = wrap.getBoundingClientRect();
      const tipW = tip.offsetWidth || 200, tipH = tip.offsetHeight || 60;
      let left = clientX - wrapRect.left + 14;
      if (left + tipW > wrapRect.width) left = clientX - wrapRect.left - tipW - 14;
      let top = clientY - wrapRect.top - tipH - 10;
      if (top < 0) top = clientY - wrapRect.top + 14;
      tip.style.left = `${Math.max(0, left)}px`;
      tip.style.top = `${top}px`;
      tip.style.transform = 'none';
    }
    function hide() { cross.setAttribute('opacity', '0'); tip.style.opacity = '0'; }

    let raf = null;
    svg.addEventListener('mousemove', (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = null;
        const rect = svg.getBoundingClientRect();
        const relX = ((e.clientX - rect.left) / rect.width) * W;
        const i = Math.round(Math.min(n - 1, Math.max(0, (relX - padL) / bandW - 0.5)));
        showAt(i, e.clientX, e.clientY);
      });
    });
    svg.addEventListener('mouseleave', hide);
  }

  function legendRowHtml(m, idx, withCost) {
    const color = SERIES_VARS[idx % SERIES_VARS.length];
    // Cost column only when some model in the window has a provider-billed
    // figure; a model without one gets an empty cell, never "$0.00". Own-key
    // spend and Kryex-covered amounts belong to different models by
    // construction and are styled apart (covered: accent + its own tooltip).
    const own = withCost ? fmtUsd(m.cost_usd) : '';
    const cov = withCost && !own ? fmtUsd(coveredFor(m.model)) : '';
    const cost = own || cov;
    return `
      <div class="home-legend-row">
        <span class="use-legend-dot" style="background:var(${idx < MAX_SERIES ? color : '--text-4'})"></span>
        <span class="home-legend-name" title="${esc(modelShort(m.model))}">${esc(modelShort(m.model))}</span>
        <span class="home-legend-stats num">${fmt(m.tokens_in)} in · ${fmt(m.tokens_out)} out</span>
        ${withCost ? `<span class="home-legend-cost num${cov ? ' is-covered' : ''}"${own ? ' title="Billed by OpenRouter"' : cov ? ' title="Covered by Kryex — what the provider charged for your requests"' : ''}>${esc(cost)}</span>` : ''}
        <span class="home-legend-pct num">${m.pct}%</span>
      </div>`;
  }

  function coveredFor(localId) {
    const c = home.covered;
    if (!coveredOk(c) || !c.by_local_model) return undefined;
    return c.by_local_model[localId];
  }

  function modelLegendHtml(byModel, expanded) {
    if (!byModel?.length) return `<div class="home-empty-inline">No model usage recorded yet.</div>`;
    const grand = byModel.reduce((s, m) => s + m.tokens_in + m.tokens_out, 0) || 1;
    const withPct = byModel.map(m => ({ ...m, pct: Math.round(((m.tokens_in + m.tokens_out) / grand) * 100) }));
    const shown = expanded ? withPct : withPct.slice(0, MAX_MODEL_ROWS);
    const extra = withPct.length - MAX_MODEL_ROWS;
    const withCost = byModel.some(m => fmtUsd(m.cost_usd) || fmtUsd(coveredFor(m.model)));
    return `<div id="home-legend-body"${withCost ? ' class="has-cost"' : ''}>${shown.map((m, i) => legendRowHtml(m, i, withCost)).join('')}</div>
      ${!expanded && extra > 0 ? `<button class="home-show-more" id="home-show-more">Show ${extra} more</button>` : ''}`;
  }

  function modelsHtml(d) {
    const chart = buildBarChart(d.daily || [], home.days);
    home._modelsChart = chart;   // stashed for paint() to wire hover against after this HTML lands
    return `
      <div class="use-chart-wrap home-bar-wrap">${renderBarSvg(chart)}<div class="use-tip"></div></div>
      ${spendHtml(d)}
      ${coveredHtml(home.covered)}
      <div class="home-legend">${modelLegendHtml(d.by_model, home.legendExpanded)}</div>`;
  }

  /* ── Home summary (everything above the stats card) ─────────────────────
     One local call, POST /code/home/summary (http_server.py's
     _home_summary_payload): recent sessions with a derived status and a
     preview of the agent's last message, what's waiting on the person,
     running background jobs, and starter tasks computed from the open
     workspace's git status. No model or network call anywhere in it. */
  const ACTIVITY_COLLAPSED_LS = 'kryexHomeActivityCollapsed';
  function activityCollapsed() { try { return localStorage.getItem(ACTIVITY_COLLAPSED_LS) === '1'; } catch { return false; } }
  function setActivityCollapsed(v) { try { localStorage.setItem(ACTIVITY_COLLAPSED_LS, v ? '1' : '0'); } catch { /* per-viewer convenience only */ } }

  // Prototype-only demo knobs (ignored under the real host):
  //   ?homeDemo=new          brand-new user
  //   ?homeDemo=noworkspace  no folder open
  //   ?homeDemo=nopr         branch pushed, no pull request yet
  //   ?homeDemo=nogh         GitHub CLI not installed (git only, offline-style)
  //   ?homeDemo=clean        clean tree on main: no signals, so no suggestions
  //   ?homeDemo=detached     detached HEAD
  //   ?homeDemo=plain        a folder that isn't a git repository
  const DEMO = (() => { try { return new URLSearchParams(location.search).get('homeDemo') || ''; } catch { return ''; } })();
  let simWorkspace = DEMO === 'noworkspace' || DEMO === 'new' ? '' : 'C:/repos/AtlasFive';

  /* Simulated POST /code/home/git — same shape as http_server.py's
     _home_git_payload. The suggestion prompts below mirror _hg_suggestions
     there (demo only; the real ones always come from the backend). */
  const simList = (items, limit) => {
    const q = items.map(x => `\`${x}\``);
    return q.length <= limit ? q.join(', ') : `${q.slice(0, limit).join(', ')} and ${q.length - limit} more`;
  };
  function simSuggestions(name, g, pr) {
    const out = [];
    if (!g || g.status !== 'ok') return out;
    const branch = g.branch || '';
    const where = branch ? `branch \`${branch}\`` : 'a detached HEAD';
    const base = g.base || {};
    const prOk = pr.status === 'ok' && pr.state === 'OPEN';
    const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    if (prOk && pr.checks?.failing) {
      const names = pr.checks.failing_names || [];
      out.push({ id: 'fix_checks', title: `Fix the failing checks on PR #${pr.number}`,
        detail: `${pr.checks.failing} failing: ${names.slice(0, 3).join(', ')}`,
        prompt: `Fix the failing CI checks on pull request #${pr.number} ("${pr.title}", ${where}). Failing: ${simList(names, 6)}.\n\n`
          + `1. Get the failure details for each failing check (\`gh pr checks ${pr.number}\`, then \`gh run view <run-id> --log-failed\`), or reproduce it locally with the same command CI runs.\n`
          + "2. Find the root cause of each failure. Don't skip, disable or loosen tests, and don't add retries to hide flakiness.\n"
          + "3. Make the smallest change that fixes it, following the repo's existing conventions.\n"
          + '4. Re-run the affected tests or build steps locally to confirm they pass.\n\n'
          + "Finish with a short report per check: the cause, the fix (file:line) and how you verified it. Don't commit or push; leave the changes for me to review." });
    }
    if (prOk && pr.unresolved_comments) {
      const count = s(pr.unresolved_comments, 'unresolved review comment');
      out.push({ id: 'address_review', title: `Address the review comments on PR #${pr.number}`,
        detail: count[0].toUpperCase() + count.slice(1),
        prompt: `Address the ${count} on pull request #${pr.number} ("${pr.title}", ${where}). Read the review threads first (\`gh pr view ${pr.number} --comments\`, and the inline comments in the review).\n\n`
          + "For each comment:\n- If the request is correct, make the change, keeping it minimal and in the repo's style.\n"
          + "- If you disagree or it needs a product decision, don't change the code; draft a short reply explaining why.\n"
          + '- Where the comment concerns behaviour, add or update a test.\n\n'
          + "Finish with a table: reviewer, file:line, the request, and what you did (fixed / reply drafted). Don't commit, push, resolve threads or post replies; leave that to me." });
    }
    const n = g.changed_files || 0;
    if (n) {
      const parts = [['staged', 'staged'], ['modified', 'unstaged'], ['untracked', 'untracked']].filter(([k]) => g[k]).map(([k, l]) => `${g[k]} ${l}`);
      out.push({ id: 'review', title: `Review my changes (${s(n, 'file')}${branch ? ` on ${branch}` : ''})`, detail: parts.join(', '),
        prompt: `Review my uncommitted changes on ${where} in ${name}: ${s(n, 'file')} (${parts.join(', ')}), including ${simList(g.files.map(f => f.path), 8)}. Cover staged, unstaged and untracked files (\`git status\`, \`git diff HEAD\`, and read new files directly).\n\n`
          + 'Check every change for:\n1. Correctness: logic errors, edge cases, error handling, null/empty and off-by-one cases.\n'
          + '2. Security: injection, secrets or credentials in code, unsafe input handling, auth or permission gaps.\n'
          + '3. Tests: whether the changed behaviour is covered; name the tests that are missing.\n'
          + '4. Breaking changes: public APIs, config, schemas, CLI flags or behaviour that callers rely on.\n\n'
          + "Report findings grouped by severity (Critical, High, Medium, Low), each with file:line, what is wrong and a concrete fix. End with a two-line summary of what the change does and whether it's ready to commit. Don't modify any files." });
    }
    const aheadBase = base.commits_ahead || 0;
    const ahead = aheadBase || g.ahead || 0;
    if (branch && !base.is_base_branch && ahead && pr.status !== 'ok' && pr.status !== 'pending') {
      const vs = base.ref || g.upstream || '';
      const rng = vs ? `${vs}..HEAD` : '@{upstream}..HEAD';
      out.push({ id: 'pr_description', title: `Write the PR description for ${branch}`,
        detail: `${s(ahead, 'commit')} ahead of ${vs || 'upstream'}${pr.status === 'none' ? ' · no pull request yet' : ''}`,
        prompt: `Write a pull request description for branch \`${branch}\`${vs ? ` into \`${base.name || vs}\`` : ''} (${s(ahead, 'commit')}). Read the commits (\`git log ${rng}\`) and the full diff (\`git diff ${rng.replace('..', '...')}\`) before writing.\n\n`
          + 'Use this Markdown structure:\n- Title: one line, imperative, under 72 characters.\n- Summary: what changed and why, in 2-4 sentences.\n'
          + '- Changes: bullets grouped by area, naming the key files.\n- Testing: how it was verified and what a reviewer should run.\n'
          + '- Risks and rollout: breaking changes, migrations, config or feature flags ("None" if none).\n\n'
          + "Base everything on the actual diff; don't invent ticket numbers or test results. Output only the description. Don't modify files, commit, push or open the pull request." });
    }
    const lines = (base.insertions || 0) + (base.deletions || 0);
    if (branch && aheadBase && ((base.files || 0) >= 15 || lines >= 400)) {
      out.push({ id: 'summarise', title: `Summarise what changed on ${branch}`,
        detail: `${base.files} files, +${base.insertions} / -${base.deletions} vs ${base.ref}`,
        prompt: `Summarise what changed on branch \`${branch}\` compared with \`${base.ref}\`: ${s(aheadBase, 'commit')}, ${base.files} files, +${base.insertions} / -${base.deletions} lines. Use \`git log ${base.ref}..HEAD\` and \`git diff ${base.ref}...HEAD --stat\`, then read the most significant changes (starting with ${simList(base.top_files || [], 5)}).\n\n`
          + "Write for a reviewer who hasn't seen this work:\n- Overview: the purpose of the change in 2-3 sentences.\n"
          + '- By area: what changed in each module or directory, and why.\n- Behaviour changes: anything users, APIs, config or stored data will notice.\n'
          + '- Risk hot-spots: the files that deserve the closest review, and why.\n- Follow-ups: loose ends, TODOs or missing tests you noticed.\n\n'
          + "Keep it under 400 words and cite files by path. Read-only: don't modify any files." });
    }
    return out;
  }
  let simPrFetched = false;
  function simGit(prMode) {
    const now = Math.floor(Date.now() / 1000);
    const blank = { ok: true, generated_at: now, repo_path: simWorkspace, none: false, is_repo: false, name: '', git: null, pr: null, suggestions: [], cached: { git: true, pr: true } };
    if (!simWorkspace) return { ...blank, none: true };
    const name = simWorkspace.split('/').pop();
    if (DEMO === 'plain') return { ...blank, name };
    const files = [
      { path: 'src/Ledger/FxGainLossCalculator.cs', status: 'M' }, { path: 'src/Ledger/SettlementRates.cs', status: 'M' },
      { path: 'tests/Ledger.Tests/FxGainLossTests.cs', status: 'M' }, { path: 'src/Ledger/Ledger.csproj', status: 'M' },
      { path: 'src/Ledger/IFxRateProvider.cs', status: 'A' }, { path: 'docs/fx-basis.md', status: '?' },
    ];
    let git = { status: 'ok', branch: 'feature/fx-basis', detached: false, initial: false, head_sha: '9c41e2b',
      upstream: 'origin/feature/fx-basis', ahead: 2, behind: 0, staged: 2, modified: 3, untracked: 1, conflicted: 0,
      changed_files: 6, files,
      last_commit: { sha: '9c41e2b', subject: 'Use the settlement-date FX rate for realised gain/loss', timestamp: now - 5400, author: 'Deepak' },
      stash_count: 1,
      base: { ref: 'origin/main', name: 'main', commits_ahead: 7, files: 23, insertions: 812, deletions: 164, is_base_branch: false,
        top_files: ['src/Ledger/FxGainLossCalculator.cs', 'src/Ledger/SettlementRates.cs', 'tests/Ledger.Tests/FxGainLossTests.cs', 'src/Atlas.Api/Startup.cs', 'src/Ledger/IFxRateProvider.cs'] } };
    let pr = { status: 'ok', number: 482, title: 'FX gain/loss: value realised amounts at the settlement-date rate',
      url: 'https://github.com/example/atlasfive/pull/482', state: 'OPEN', is_draft: false, review_decision: 'CHANGES_REQUESTED',
      mergeable: 'MERGEABLE', head: 'feature/fx-basis', base: 'main',
      checks: { total: 14, passing: 11, failing: 2, pending: 1, skipped: 0, failing_names: ['build (windows-latest)', 'unit-tests / Ledger'] },
      comments: 4, reviews: { approved: 1, changes_requested: 1, commented: 2 }, unresolved_comments: 3 };
    if (DEMO === 'nopr') { pr = { status: 'none', branch: git.branch }; git = { ...git, upstream: 'origin/feature/fx-basis', ahead: 0 }; }
    if (DEMO === 'nogh') pr = { status: 'missing', hint: 'Install GitHub CLI (gh) to see pull requests here.' };
    if (DEMO === 'clean') {
      git = { ...git, branch: 'main', upstream: 'origin/main', ahead: 0, behind: 3, staged: 0, modified: 0, untracked: 0, changed_files: 0, files: [], stash_count: 0,
        base: { ref: 'origin/main', name: 'main', commits_ahead: 0, files: 0, insertions: 0, deletions: 0, top_files: [], is_base_branch: true } };
      pr = { status: 'none', branch: 'main' };
    }
    if (DEMO === 'detached') {
      git = { ...git, branch: '', detached: true, upstream: '', ahead: 0, behind: 0, base: { ...git.base, commits_ahead: 0 } };
      pr = { status: 'detached', hint: 'Detached HEAD. Check out a branch to see its pull request.' };
    }
    // First "cached" ask: the PR lookup hasn't run yet, as on a cold start.
    const pending = prMode === 'cached' && !simPrFetched && pr.status === 'ok';
    if (prMode === 'fetch') simPrFetched = true;
    const prOut = pending ? { status: 'pending' } : pr;
    return { ...blank, name, is_repo: true, git, pr: prOut, suggestions: simSuggestions(name, git, prOut), cached: { git: true, pr: !pending } };
  }
  /* Simulated /code/home/summary — identical shape to the real route. Ids
     match sessions.js's seeded sidebar rows so clicking a card opens one. */
  function simSummary() {
    const now = Math.floor(Date.now() / 1000);
    const ws = simWorkspace
      ? { none: false, path: simWorkspace, name: 'AtlasFive', is_repo: true, branch: 'feature/fx-basis', changed_count: 6,
          changed: [], recent_file: 'src/Ledger/FxGainLossCalculator.cs', has_tests: true }
      : { none: true, path: '', name: '' };
    if (DEMO === 'new') {
      return { ok: true, generated_at: now, total_sessions: 0, counts: { needs_you: 0, running: 0, background_jobs: 0, held: 0 },
               sessions: [], background_jobs: [], workspace: ws, starters: [] };
    }
    const S = (id, title, ago_s, status, needs_you, detail, model, preview, repo = 'C:/repos/AtlasFive') => ({
      id, title, repo_path: repo, group_repo_path: repo, workspace: repo.split('/').pop(), model_id: model,
      timestamp: now - ago_s, message_count: 6, pinned: false, status, needs_you, status_detail: detail, preview });
    const sessions = [
      S('sess-bulk-upload', 'BulkUploadService.ApproveTask refactor', 1080, 'waiting_approval', true, 'Approve run command', 'kryex/sonnet-4.6',
        'Refactor is done and builds cleanly. I want to run the BulkUpload integration tests next, which needs your approval.'),
      S('sess-fx-gainloss', 'Fix FX Gain/Loss base amount calc', 120, 'running', false, 'Working', 'claude-opus-4-8',
        'Updating the two LedgerTests cases that encoded the old settlement-amount expectation.'),
      S('sess-retry-policy', 'Add retry policy to EventDispatcher', 7200, 'background', false, 'Background job running', 'kryex/sonnet-4.6',
        'Retry policy wired in with exponential backoff (3 attempts, 200ms base). The dev server is still running for you to try it.'),
      S('sess-ledger-tests', 'Unit tests for LedgerReconciler', 18000, 'finished', false, '', 'claude-opus-4-8',
        'Added 14 tests covering partial matches, FX rounding and duplicate postings. All 14 pass locally.'),
      S('sess-nullable', 'Nullable warnings sweep — Services/', 86400, 'failed', false, 'Rate limit reached for this model. Try again in a few minutes.', 'kryex/haiku-4.5',
        'Fixed 38 of 61 warnings in Services/Billing before the model hit its rate limit.'),
    ];
    return {
      ok: true, generated_at: now, total_sessions: 7,
      counts: { needs_you: 1, running: 1, background_jobs: 1, held: 0 },
      sessions,
      background_jobs: [{ job_id: 'bg-7f3a', conv_id: 'sess-retry-policy', command: 'dotnet watch run --project src/Atlas.Api', elapsed: 6900, title: 'Add retry policy to EventDispatcher' }],
      workspace: ws, starters: [],
      demo_limit: { pct_left: 82, reset: '9h' },
    };
  }
  function workspacePath() {
    if (HAS_HOST) return window.__kryexWorkspacePath || '';
    return simWorkspace;
  }
  async function apiSummary() {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/code/home/summary', { repo_path: workspacePath(), limit: CONT_MAX }); return body; }
    return new Promise(r => setTimeout(() => r(simSummary()), 60));
  }
  // pr: 'cached' never starts the GitHub CLI (returns a fresh cached PR or
  // {status:'pending'}); 'fetch' may run it (bounded by a short timeout).
  async function apiGit(path, prMode) {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/code/home/git', { repo_path: path, pr: prMode }); return body; }
    return new Promise(r => setTimeout(() => r(simGit(prMode)), prMode === 'fetch' ? 700 : 80));
  }

  const STATUS = {
    waiting_approval: { label: 'Needs you', cls: 'needs' },
    waiting_input:    { label: 'Needs you', cls: 'needs' },
    decision_ready:   { label: 'Needs you', cls: 'needs' },
    running:          { label: 'Running', cls: 'run' },
    background:       { label: 'Background job', cls: 'bg' },
    held:             { label: 'Awaiting admin', cls: 'held' },
    failed:           { label: 'Failed', cls: 'err' },
    stopped:          { label: 'Stopped', cls: 'stop' },
    finished:         { label: 'Finished', cls: 'ok' },
  };

  /* ── Current model / effort / remaining limit — read from what the app
     already has: the composer's model chip and usage.js's cached limits.
     Never fetches; the limit only shows once that data exists. */
  function modelSignal(sum) {
    const chip = $('#model-chip');
    const name = chip?.querySelector('.model-name')?.textContent?.trim() || '';
    const effEl = chip?.querySelector('.model-effort');
    const effLabel = effEl && !effEl.hidden ? effEl.textContent.trim() : '';
    // The chip shows a bare level ("High") or, for a thinking toggle, "On".
    const effort = !effLabel ? '' : /^(on|off)$/i.test(effLabel) ? `Thinking ${effLabel.toLowerCase()}` : `${effLabel} effort`;
    const info = window.__kryexActiveModelInfo?.() || null;
    let limit = null;
    const lim = window.__kryexUsageLimits?.();
    if (info?.managed && lim) {
      const row = (lim.models || []).find(m => m.key === info.model_id) || lim.pool;
      if (row && Number(row.limit)) {
        const used = Number(row.used) || 0, max = Number(row.limit);
        const pctLeft = used >= max ? 0 : 100 - Math.min(99, Math.ceil((used / max) * 100));
        limit = { pct_left: pctLeft };
      }
    } else if (!HAS_HOST && sum?.demo_limit) {
      limit = sum.demo_limit;
    }
    return { name, effort, limit };
  }

  function openSession(id) {
    const row = document.querySelector(`.sess-item-main[data-conv-id="${CSS.escape(id)}"]`);
    if (row) { row.click(); return; }
    const s = (home.summary?.sessions || []).find(x => x.id === id);
    window.__kryexSetActiveSession?.(id);
    const nameEl = $('.session-id .session-name');
    if (nameEl && s) nameEl.textContent = s.title || 'Untitled';
    window.dispatchEvent(new CustomEvent('kryex:session-selected', {
      detail: { convId: id, title: s?.title, repoPath: s?.repo_path },
    }));
  }

  // Fills the composer (never sends) and puts the caret at the end. A draft
  // the person already typed is kept: the starter goes after it.
  let lastStarterPrompt = '';
  function fillComposer(prompt) {
    const ta = $('#composer-input');
    if (!ta) return;
    const cur = ta.value;
    ta.value = (!cur.trim() || cur === lastStarterPrompt) ? prompt : `${cur.replace(/\s+$/, '')}\n\n${prompt}`;
    lastStarterPrompt = ta.value;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.focus();
    const end = ta.value.length;
    try { ta.setSelectionRange(end, end); } catch { /* not focusable yet */ }
  }

  function pickWorkspace() {
    if (HAS_HOST) {
      if (window.__kryexWorkspaceSwitchTo && window.kryex?.workspace?.pick) window.__kryexWorkspaceSwitchTo(window.kryex.workspace.pick());
      else $('#ws-badge')?.click();
      return;
    }
    simWorkspace = 'C:/repos/AtlasFive';
    loadSummary();
    loadGit();
  }

  // "See all in the sidebar": open the sidebar if it's collapsed, then put
  // the caret in its session filter.
  function revealSidebar() {
    const app = document.querySelector('.app');
    if (app?.classList.contains('sidebar-collapsed')) $('#toggle-sidebar')?.click();
    const scroll = $('.sidebar .session-scroll');
    if (scroll) scroll.scrollTop = 0;
    $('#session-filter')?.focus();
  }

  function contextLine(sum) {
    if (!sum.total_sessions) return "Let's get your first task going.";
    const c = sum.counts || {};
    const running = new Set((sum.sessions || []).filter(s => s.status === 'running').map(s => s.id));
    const bgConvs = new Set((sum.background_jobs || []).map(j => j.conv_id).filter(id => id && !running.has(id)));
    const inProgress = Math.max(c.running || 0, running.size) + bgConvs.size;
    const parts = [];
    if (inProgress) parts.push(`${plural(inProgress, 'session')} in progress`);
    if (c.needs_you) parts.push(`${c.needs_you} waiting for you`);
    if (c.held) parts.push(`${c.held} awaiting your admin`);
    if (parts.length) return parts.join(' · ');
    const last = (sum.sessions || [])[0];
    return last ? `Nothing is waiting on you. Last active ${ago(last.timestamp).toLowerCase()}.` : 'Nothing is waiting on you.';
  }

  function signalsHtml(sum) {
    const c = sum.counts || {};
    const firstNeeds = (sum.sessions || []).find(s => s.needs_you);
    const job = (sum.background_jobs || [])[0];
    const firstRun = (sum.sessions || []).find(s => s.status === 'running');
    const m = modelSignal(sum);
    const out = [];
    if (c.needs_you && firstNeeds) {
      out.push(`<button type="button" class="home-signal is-needs" data-open="${esc(firstNeeds.id)}" title="Open ${esc(firstNeeds.title)}">
        <span class="dot dot-attn"></span><span>${plural(c.needs_you, 'approval')} waiting</span></button>`);
    }
    if (job) {
      const n = sum.background_jobs.length;
      out.push(`<button type="button" class="home-signal" data-open="${esc(job.conv_id)}" title="${esc(job.command)}">
        <span class="dot dot-run"></span><span>${plural(n, 'background job')} running</span></button>`);
    } else if (firstRun) {
      out.push(`<button type="button" class="home-signal" data-open="${esc(firstRun.id)}" title="Open ${esc(firstRun.title)}">
        <span class="dot dot-run"></span><span>${plural(c.running || 1, 'session')} running</span></button>`);
    }
    if (m.name) {
      out.push(`<button type="button" class="home-signal" data-act="model" title="Change model">
        <span class="home-signal-model">${esc(modelShort(m.name))}</span>${m.effort ? `<span class="home-signal-sub">${esc(m.effort)}</span>` : ''}</button>`);
    }
    if (m.limit) {
      const tone = m.limit.pct_left <= 10 ? 'is-crit' : m.limit.pct_left <= 30 ? 'is-warn' : '';
      out.push(`<button type="button" class="home-signal ${tone}" data-act="limits" title="See your usage limits">
        <span class="home-meter"><i style="width:${Math.max(2, m.limit.pct_left)}%"></i></span><span>${m.limit.pct_left}% left</span></button>`);
    }
    return out.length ? `<div class="home-signals" role="group" aria-label="At a glance">${out.join('')}</div>` : '';
  }

  function sessionCardHtml(s) {
    const st = STATUS[s.status] || STATUS.finished;
    const meta = [s.workspace || 'No workspace', s.model_id ? modelShort(s.model_id) : ''].filter(Boolean);
    const detail = s.needs_you || s.status === 'failed' || s.status === 'held' ? s.status_detail : '';
    return `<button type="button" class="home-sess${s.needs_you ? ' is-needs' : ''}" data-open="${esc(s.id)}">
      <span class="home-sess-top">
        <span class="home-chip chip-${st.cls}">${st.cls === 'run' || st.cls === 'bg' ? '<span class="dot dot-run"></span>' : ''}${esc(st.label)}</span>
        <span class="home-sess-title">${esc(s.title || 'Untitled')}</span>
        <span class="home-sess-time num">${esc(ago(s.timestamp))}</span>
      </span>
      <span class="home-sess-meta">${meta.map(esc).join('<span class="home-sep">·</span>')}${detail ? `<span class="home-sep">·</span><span class="home-sess-detail">${esc(detail)}</span>` : ''}</span>
      ${s.preview ? `<span class="home-sess-preview">${esc(s.preview)}</span>` : ''}
    </button>`;
  }

  /* ── Continue where you left off ───────────────────────────────────────
     The backend ranks sessions (needs you → running / background job →
     most recent) and drops ones nobody ever wrote in. The top two show by
     default; "Show more" expands inline to CONT_MAX, remembered per viewer. */
  const CONT_DEFAULT = 2, CONT_MAX = 5;
  const CONT_EXPANDED_LS = 'kryexHomeContinueExpanded';
  function contExpanded() { try { return localStorage.getItem(CONT_EXPANDED_LS) === '1'; } catch { return false; } }
  function setContExpanded(v) { try { localStorage.setItem(CONT_EXPANDED_LS, v ? '1' : '0'); } catch { /* per-viewer convenience only */ } }

  function continueHtml(sum) {
    const all = (sum.sessions || []).slice(0, CONT_MAX);
    if (!all.length) return '';
    const expanded = contExpanded();
    const shown = expanded ? all : all.slice(0, CONT_DEFAULT);
    const extra = all.length - CONT_DEFAULT;
    return `<section class="home-sec" aria-labelledby="home-cont-h">
        <div class="home-sec-head">
          <h2 class="home-sec-title" id="home-cont-h">Continue where you left off</h2>
          <button type="button" class="home-link" data-act="sidebar">See all in the sidebar</button>
        </div>
        <div class="home-sess-list" id="home-sess-list">${shown.map(sessionCardHtml).join('')}</div>
        ${extra > 0 ? `<button type="button" class="home-show-more home-cont-more" data-act="toggle-more" aria-expanded="${expanded}" aria-controls="home-sess-list">
            ${expanded ? 'Show less' : `Show more (${extra})`}<svg class="ico ico-xs"><use href="#i-chevron-down"/></svg></button>` : ''}
      </section>`;
  }

  function topHtml(sum) {
    const hero = `<header class="home-hero">
        <h1 class="home-greeting">${esc(plainGreeting())}</h1>
        <p class="home-context">${esc(contextLine(sum))}</p>
      </header>`;
    if (!sum.total_sessions) {
      return `${hero}
        <section class="home-welcome">
          <div class="home-welcome-title">Welcome to Kryex Code</div>
          <p class="home-welcome-text">Describe what you want done in plain words. Kryex reads, edits and runs commands in your workspace, and asks before anything risky.</p>
        </section>`;
    }
    return `${hero}${signalsHtml(sum)}${continueHtml(sum)}`;
  }

  function topSkeletonHtml() {
    const row = '<div class="home-sess home-sess-skel"><div class="shimmer" style="width:55%;height:11px"></div><div class="shimmer" style="width:35%;height:9px;margin-top:8px"></div></div>';
    return `<header class="home-hero"><h1 class="home-greeting">${esc(plainGreeting())}</h1><p class="home-context">&nbsp;</p></header>
      <section class="home-sec"><div class="home-sess-list">${row.repeat(CONT_DEFAULT)}</div></section>`;
  }

  /* ── Workspace: suggested next steps + Git & pull request panel ────────
     From POST /code/home/git (http_server.py's _home_git_payload), fetched
     separately so the GitHub CLI never delays the rest of the page. Git
     shows as soon as it's read; the PR row has its own skeleton until the
     (cached, time-boxed) gh lookup returns. Suggestions exist only with a
     real signal — no workspace shows just the "Pick a workspace" nudge, a
     clean repo shows none at all. */
  const focusKeyOf = (b) => b.dataset.open || b.dataset.sugg || b.dataset.act || '';
  function suggestion(id) { return (home.git?.suggestions || []).find(s => s.id === id) || null; }

  function nudgeHtml() {
    return `<section class="home-sec"><div class="home-nudge">
        <svg class="ico ico-sm"><use href="#i-folder"/></svg>
        <span class="home-nudge-text">No workspace selected. Pick a project folder so tasks run against your code.</span>
        <button type="button" class="btn btn-outline btn-sm" data-act="pick-ws">Pick a workspace</button>
      </div></section>`;
  }

  function suggestionsHtml(gd) {
    const list = gd.suggestions || [];
    if (!list.length) return '';
    const g = gd.git || {};
    return `<section class="home-sec" aria-labelledby="home-sugg-h">
      <div class="home-sec-head">
        <h2 class="home-sec-title" id="home-sugg-h">Suggested next steps</h2>
        <span class="home-sec-sub"><svg class="ico ico-xs"><use href="#i-folder"/></svg>${esc(gd.name)}${g.branch ? ` <span class="home-sep">·</span> ${esc(g.branch)}` : ''}</span>
      </div>
      <div class="home-starters${list.length === 1 ? ' is-one' : ''}">
        ${list.map(t => `<button type="button" class="home-starter" data-sugg="${esc(t.id)}" title="Put this request in the message box">
          <span class="home-starter-title">${esc(t.title)}</span>
          ${t.detail ? `<span class="home-starter-detail">${esc(t.detail)}</span>` : ''}
        </button>`).join('')}
      </div>
    </section>`;
  }

  function trackingHtml(g) {
    if (g.detached) return '';   // the commit line right below already shows where HEAD is
    if (g.initial) return '<span class="home-git-track">No commits yet</span>';
    if (!g.upstream) return '<span class="home-git-track">Not published <span class="home-sep">·</span> no upstream</span>';
    const ab = [];
    if (g.ahead) ab.push(`<span class="home-git-ab" title="${esc(plural(g.ahead, 'commit'))} to push">↑${g.ahead}</span>`);
    if (g.behind) ab.push(`<span class="home-git-ab is-behind" title="${esc(plural(g.behind, 'commit'))} to pull">↓${g.behind}</span>`);
    return `<span class="home-git-track">${ab.length ? ab.join('') : '<span class="home-git-ok">Up to date</span>'}<span class="home-sep">·</span><span class="home-git-up" title="Upstream">${esc(g.upstream)}</span></span>`;
  }

  function countsHtml(g) {
    const c = [];
    const add = (n, label, cls = '') => { if (n) c.push(`<span class="home-git-count${cls}"><b class="num">${n}</b> ${esc(label)}</span>`); };
    add(g.modified, 'changed'); add(g.staged, 'staged'); add(g.untracked, 'untracked');
    add(g.conflicted, g.conflicted === 1 ? 'conflict' : 'conflicts', ' is-danger');
    add(g.stash_count, g.stash_count === 1 ? 'stash' : 'stashes');
    if (!g.changed_files) c.unshift('<span class="home-git-count is-clean"><svg class="ico ico-xs"><use href="#i-check"/></svg>Working tree clean</span>');
    return `<div class="home-git-counts">${c.join('')}</div>`;
  }

  function prStateChip(pr) {
    if (pr.state === 'MERGED') return '<span class="home-chip chip-bg">Merged</span>';
    if (pr.state === 'CLOSED') return '<span class="home-chip chip-stop">Closed</span>';
    return pr.is_draft ? '<span class="home-chip chip-stop">Draft</span>' : '<span class="home-chip chip-ok">Open</span>';
  }

  function prHtml(gd) {
    const pr = gd.pr || {};
    const g = gd.git || {};
    if (pr.status === 'pending') {
      return `<div class="home-git-pr" aria-busy="true"><div class="shimmer" style="width:62%;height:11px"></div><div class="shimmer" style="width:40%;height:9px;margin-top:8px"></div></div>`;
    }
    if (pr.status === 'none') {
      if (g.base?.is_base_branch) return '';   // on main itself: there's no PR to look for
      const can = !!suggestion('pr_description');
      return `<div class="home-git-pr home-git-pr-none">
          <svg class="ico ico-sm home-git-pr-ico"><use href="#i-pr"/></svg>
          <span class="home-git-muted">No pull request for <b>${esc(g.branch)}</b></span>
          ${can ? '<button type="button" class="home-link" data-sugg="pr_description">Write the PR description</button>' : ''}
        </div>`;
    }
    if (pr.status !== 'ok') {
      return pr.hint ? `<div class="home-git-pr home-git-hint"><svg class="ico ico-sm home-git-pr-ico"><use href="#i-pr"/></svg><span>${esc(pr.hint)}</span></div>` : '';
    }
    const ch = pr.checks || {};
    const checks = [];
    if (ch.failing) checks.push(`<span class="home-git-check is-fail"><svg class="ico ico-xs"><use href="#i-x"/></svg>${ch.failing} failing</span>`);
    if (ch.pending) checks.push(`<span class="home-git-check is-pend"><svg class="ico ico-xs"><use href="#i-clock"/></svg>${ch.pending} pending</span>`);
    if (ch.passing) checks.push(`<span class="home-git-check is-pass"><svg class="ico ico-xs"><use href="#i-check"/></svg>${ch.passing} passing</span>`);
    if (!ch.total) checks.push('<span class="home-git-muted">No checks</span>');
    const review = [];
    const rd = pr.review_decision;
    if (rd === 'APPROVED') review.push('<span class="home-git-rev is-ok">Approved</span>');
    else if (rd === 'CHANGES_REQUESTED') review.push('<span class="home-git-rev is-warn">Changes requested</span>');
    else if (rd === 'REVIEW_REQUIRED') review.push('<span class="home-git-rev">Review required</span>');
    if (pr.unresolved_comments) review.push(`<span class="home-git-rev is-warn">${esc(plural(pr.unresolved_comments, 'unresolved comment'))}</span>`);
    else if (pr.unresolved_comments == null && pr.comments) review.push(`<span class="home-git-rev">${esc(plural(pr.comments, 'comment'))}</span>`);
    if (pr.state === 'OPEN') {
      if (pr.mergeable === 'CONFLICTING') review.push('<span class="home-git-rev is-danger">Merge conflicts</span>');
      else if (pr.mergeable === 'MERGEABLE') review.push('<span class="home-git-rev">No conflicts</span>');
    }
    const title = `#${pr.number} ${pr.title || ''}`;
    return `<div class="home-git-pr">
        <div class="home-git-pr-top">
          <svg class="ico ico-sm home-git-pr-ico"><use href="#i-pr"/></svg>
          ${pr.url ? `<button type="button" class="home-git-prlink" data-act="open-pr" title="Open on GitHub: ${esc(title)}"><span class="home-git-prnum num">#${esc(pr.number)}</span><span class="home-git-prtitle">${esc(pr.title)}</span><svg class="ico ico-xs"><use href="#i-external"/></svg></button>`
                   : `<span class="home-git-prlink"><span class="home-git-prnum num">#${esc(pr.number)}</span><span class="home-git-prtitle">${esc(pr.title)}</span></span>`}
          ${prStateChip(pr)}
        </div>
        <div class="home-git-pr-row">${checks.join('')}${ch.failing_names?.length ? `<span class="home-git-failnames" title="${esc(ch.failing_names.join(', '))}">${esc(ch.failing_names.join(', '))}</span>` : ''}</div>
        ${review.length ? `<div class="home-git-pr-row">${review.join('<span class="home-sep">·</span>')}</div>` : ''}
      </div>`;
  }

  const PANEL_ACTIONS = [
    ['review', 'Review my changes', 'Nothing to review: the working tree is clean'],
    ['fix_checks', 'Fix failing checks', 'No failing checks on an open pull request'],
    ['address_review', 'Address review comments', 'No unresolved review comments'],
    ['pr_description', 'Write PR description', 'Needs a branch with commits and no open pull request'],
  ];
  function gitPanelHtml(gd) {
    const g = gd.git || {};
    const head = `<div class="home-sec-head">
        <h2 class="home-sec-title" id="home-git-h">Git &amp; pull request</h2>
        <span class="home-sec-sub"><svg class="ico ico-xs"><use href="#i-folder"/></svg>${esc(gd.name)}</span>
      </div>`;
    if (g.status !== 'ok') {
      return `<section class="home-sec" aria-labelledby="home-git-h">${head}
        <div class="home-git"><div class="home-git-hint"><svg class="ico ico-sm home-git-pr-ico"><use href="#i-alert"/></svg><span>${esc(g.hint || "Couldn't read this repository's git status.")}</span></div></div></section>`;
    }
    const lc = g.last_commit;
    const prPending = gd.pr?.status === 'pending';
    // Shown only when at least one applies (or the PR lookup may still
    // enable one); the rest stay visible but disabled, with the reason.
    const anyAction = PANEL_ACTIONS.some(([id]) => suggestion(id)) || prPending;
    const actions = PANEL_ACTIONS.map(([id, label, why]) => {
      const on = !!suggestion(id);
      const wait = !on && prPending && id !== 'review';
      return `<button type="button" class="btn btn-sm btn-outline" data-sugg="${id}"${on ? ' title="Put this request in the message box"' : ` disabled title="${esc(wait ? 'Checking the pull request…' : why)}"`}>${esc(label)}</button>`;
    }).join('');
    return `<section class="home-sec" aria-labelledby="home-git-h">${head}
      <div class="home-git">
        <div class="home-git-repo">
          <div class="home-git-line">
            <svg class="ico ico-sm home-git-branch-ico"><use href="#i-git-branch"/></svg>
            <span class="home-git-branch" title="${esc(g.branch || 'Detached HEAD')}">${esc(g.branch || 'Detached HEAD')}</span>
            ${trackingHtml(g)}
          </div>
          ${countsHtml(g)}
          ${lc ? `<div class="home-git-commit" title="${esc(lc.subject)}${lc.author ? ` (${esc(lc.author)})` : ''}">
              <code class="home-git-sha">${esc(lc.sha)}</code><span class="home-git-subject">${esc(lc.subject)}</span><span class="home-git-when num">${esc(ago(lc.timestamp))}</span>
            </div>` : ''}
        </div>
        ${prHtml(gd)}
        ${anyAction ? `<div class="home-git-actions" role="group" aria-label="Git actions">${actions}</div>` : ''}
      </div>
    </section>`;
  }

  function gitSkeletonHtml() {
    return `<section class="home-sec" aria-busy="true">
      <div class="home-sec-head"><h2 class="home-sec-title">Git &amp; pull request</h2></div>
      <div class="home-git">
        <div class="home-git-repo"><div class="shimmer" style="width:45%;height:11px"></div><div class="shimmer" style="width:30%;height:9px;margin-top:9px"></div><div class="shimmer" style="width:65%;height:9px;margin-top:9px"></div></div>
        <div class="home-git-pr"><div class="shimmer" style="width:58%;height:11px"></div></div>
      </div>
    </section>`;
  }

  function wsHtml() {
    if (!home.gitPath) return nudgeHtml();
    const gd = home.git;
    if (!gd) return gitSkeletonHtml();
    if (gd.none) return nudgeHtml();
    if (gd.ok === false || !gd.is_repo) return '';    // missing folder / plain folder: nothing to show
    return suggestionsHtml(gd) + gitPanelHtml(gd);
  }

  function paintWs() {
    const el = home.root && $('#home-ws', home.root);
    if (!el) return;
    const focusKey = document.activeElement && el.contains(document.activeElement) ? focusKeyOf(document.activeElement) : '';
    el.innerHTML = wsHtml();
    if (focusKey) [...el.querySelectorAll('button')].find(b => focusKeyOf(b) === focusKey)?.focus();
  }

  function paintTop() {
    const el = home.root && $('#home-top', home.root);
    if (!el || !home.summary) return;
    // Keep keyboard focus on the same card across a live refresh.
    const focusKey = document.activeElement && el.contains(document.activeElement) ? focusKeyOf(document.activeElement) : '';
    el.innerHTML = topHtml(home.summary);
    if (focusKey) [...el.querySelectorAll('button')].find(b => focusKeyOf(b) === focusKey)?.focus();
  }

  // One delegated listener per mount for each region — their contents are
  // rebuilt on every live refresh, their own nodes are not.
  function bindTop(el) {
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || !el.contains(b) || b.disabled) return;
      if (b.dataset.open) { openSession(b.dataset.open); return; }
      if (b.dataset.sugg) { const s = suggestion(b.dataset.sugg); if (s) fillComposer(s.prompt); return; }
      const act = b.dataset.act;
      if (act === 'pick-ws') pickWorkspace();
      else if (act === 'model') window.__kryexOpenModelPicker?.();
      else if (act === 'limits') window.__kryexOpenSettings?.('usage');
      else if (act === 'sidebar') revealSidebar();
      else if (act === 'toggle-more') { setContExpanded(!contExpanded()); paintTop(); }
      else if (act === 'open-pr') {
        const url = home.git?.pr?.url;
        if (url && /^https?:\/\//i.test(url)) (window.__kryexOpenExternal || ((u) => window.open(u, '_blank', 'noopener')))(url);
      }
    });
  }

  let gitGen = 0;
  async function loadGit() {
    const root = home.root;
    if (!root) return;
    const path = workspacePath();
    if (path !== home.gitPath) { home.gitPath = path; home.git = null; paintWs(); }
    if (!path) return;
    const my = ++gitGen;
    const live = () => my === gitGen && home.root === root && root.isConnected && home.gitPath === path;
    try {
      let gd = await apiGit(path, 'cached');
      if (!live()) return;
      if (!gd) throw new Error('no response');
      home.git = gd;
      paintWs();
      if (gd.ok !== false && gd.pr?.status === 'pending') {
        gd = await apiGit(path, 'fetch');
        if (!live() || !gd) return;
        home.git = gd;
        paintWs();
      }
    } catch (e) {
      if (!live()) return;
      if (!home.git) { home.git = { ok: false }; paintWs(); }   // quiet: the panel just stays away
    }
  }

  let sumGen = 0;
  async function loadSummary() {
    const root = home.root;
    if (!root) return;
    const my = ++sumGen;
    try {
      const sum = await apiSummary();
      if (my !== sumGen || home.root !== root || !root.isConnected) return;
      if (!sum || sum.ok === false) throw new Error(sum?.error || 'failed to load');
      home.summary = sum;
      paintTop();
    } catch (e) {
      if (my !== sumGen || home.root !== root) return;
      if (home.summary) return;   // keep the last good view on a transient failure
      const el = $('#home-top', root);
      if (el) el.innerHTML = `<header class="home-hero"><h1 class="home-greeting">${esc(plainGreeting())}</h1>
        <p class="home-context">Couldn't load your recent sessions — ${esc(e.message || e)}</p></header>`;
    }
  }

  // Live: sessions.js fires kryex:sessions-changed whenever the list reloads
  // or a session's status changes (running / needs approval / done); a
  // workspace switch reloads that list too. Debounced, and only while the
  // home screen is actually on screen. A slow local poll covers the rest
  // (a background job finishing on its own).
  let liveTimer = null;
  function scheduleLive(delay = 400) {
    if (!home.root?.isConnected) return;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { if (home.root?.isConnected && !document.hidden) { loadSummary(); loadGit(); } }, delay);
  }
  window.addEventListener('kryex:sessions-changed', () => scheduleLive());
  window.addEventListener('kryex:conv-activated', () => scheduleLive(150));
  // A language change repaints the dashboard so times and dates are rebuilt in the new language.
  window.addEventListener('kryex:locale-changed', () => scheduleLive(50));
  // The model pill mirrors the composer's model chip: repaint it the moment
  // the chip changes (admin model/effort push, local model edit, selected
  // model removed) instead of on the next summary reload.
  window.addEventListener('kryex:model-chip-changed', () => {
    if (home.root?.isConnected && home.summary) paintTop();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleLive(100); });
  // Git is cached ~15s server-side and the PR ~45s, so this never runs gh
  // more than about once a minute while the home screen is visible.
  setInterval(() => { if (home.root?.isConnected && !document.hidden) { loadSummary(); loadGit(); } }, 20000);

  /* ── Stats card (unchanged content: Overview/Models, All/30d/7d, the eight
     numbers, heatmap, token comparison) inside a collapsible "Your activity"
     section that defaults to expanded. ─────────────────────────────────── */
  function statsSectionHtml(inner) {
    const collapsed = activityCollapsed();
    return `<section class="home-sec home-activity-sec${collapsed ? ' is-collapsed' : ''}">
      <div class="home-sec-head">
        <button type="button" class="home-sec-toggle" id="home-activity-toggle" aria-expanded="${collapsed ? 'false' : 'true'}" aria-controls="home-stats-body">
          <svg class="ico ico-xs home-sec-chev"><use href="#i-chevron-right"/></svg>
          <span class="home-sec-title">Your activity</span>
        </button>
      </div>
      <div class="home-stats-body" id="home-stats-body"${collapsed ? ' hidden' : ''}>${inner}</div>
    </section>`;
  }

  function statsCardHtml(d) {
    return `<div class="home-card">
          <div class="home-card-head">
            <div class="seg-control home-tabs" role="tablist">
              <button class="seg-btn ${home.tab === 'overview' ? 'active' : ''}" data-tab="overview" role="tab" aria-selected="${home.tab === 'overview'}">Overview</button>
              <button class="seg-btn ${home.tab === 'models' ? 'active' : ''}" data-tab="models" role="tab" aria-selected="${home.tab === 'models'}">Models</button>
            </div>
            <div class="seg-control home-range" role="tablist">
              <button class="seg-btn ${home.days == null ? 'active' : ''}" data-days="" role="tab" aria-selected="${home.days == null}">All</button>
              <button class="seg-btn ${home.days === 30 ? 'active' : ''}" data-days="30" role="tab" aria-selected="${home.days === 30}">30d</button>
              <button class="seg-btn ${home.days === 7 ? 'active' : ''}" data-days="7" role="tab" aria-selected="${home.days === 7}">7d</button>
            </div>
          </div>
          ${home.tab === 'overview' ? overviewHtml(d) : modelsHtml(d)}
        </div>`;
  }

  function statsSkeletonHtml() {
    return `<div class="home-card">
        <div class="use-tiles home-tiles">${'<div class="use-tile"><div class="shimmer" style="width:60%;height:10px"></div><div class="shimmer" style="width:40%;height:16px;margin-top:7px"></div></div>'.repeat(8)}</div>
        <div class="home-activity"><div class="shimmer" style="width:218px;height:75px"></div></div>
      </div>`;
  }

  /* ── Render (stats card) ─────────────────────────────────────────────── */
  function paint() {
    const root = home.root;
    const body = root && $('#home-stats-body', root);
    if (!body || !home.data) return;
    const d = home.data;
    body.innerHTML = statsCardHtml(d);

    $$('.home-tabs .seg-btn', body).forEach(b => b.addEventListener('click', () => { home.tab = b.dataset.tab; paint(); }));
    $$('.home-range .seg-btn', body).forEach(b => b.addEventListener('click', () => {
      home.days = b.dataset.days ? Number(b.dataset.days) : null;
      home.covered = null;   // that figure was for the previous window
      load();
    }));
    $('#home-show-more', body)?.addEventListener('click', () => { home.legendExpanded = true; paint(); });
    if (home.tab === 'models' && home._modelsChart) wireModelsBarHover(body, home._modelsChart);

    // The heatmap sizes itself off the container's REAL rendered width, so
    // it has to run after this innerHTML assignment has actually laid out
    // — clientWidth is 0/stale otherwise. Always painted from
    // home.heatmapRows (fetched once per mount), never from `d` — the
    // All/30d/7d filter must never change the grid itself. Skipped while
    // the section is collapsed (no width to measure); expanding repaints.
    const heatEl = $('#home-heat', body);
    if (heatEl && !body.hidden) requestAnimationFrame(() => { if (home.root === root) renderHeatmap(heatEl, home.heatmapRows || []); });
    // Re-fit when the space changes (side panels opening/closing, window
    // resize) — otherwise the grid keeps its first width and gets cut off.
    // Only redraws when the number of weeks that fit actually changes.
    home._heatRO?.disconnect();
    home._heatRO = null;
    if (heatEl && heatEl.parentElement && 'ResizeObserver' in window) {
      const ro = new ResizeObserver(() => {
        if (home.root !== root || !heatEl.isConnected) { ro.disconnect(); return; }
        if (!heatEl.dataset.cols) return;   // first draw still pending
        if (String(heatColsFor(heatEl.parentElement.clientWidth)) !== heatEl.dataset.cols) {
          renderHeatmap(heatEl, home.heatmapRows || []);
        }
      });
      ro.observe(heatEl.parentElement);
      home._heatRO = ro;
    }
  }

  function skeletonHtml() {
    return `<div class="home-dash">
      <div class="home-top" id="home-top">${topSkeletonHtml()}</div>
      <div class="home-ws" id="home-ws">${workspacePath() ? gitSkeletonHtml() : nudgeHtml()}</div>
      ${statsSectionHtml(statsSkeletonHtml())}
    </div>`;
  }

  // Every mount/range-change bumps this; a fetch only gets to paint if it's
  // still the most recent one requested. Opening a second "New session"
  // before the first one's /code/usage/dashboard call has resolved must
  // not let that stale response land in (or silently skip) the newer
  // container — this is what made the dashboard seem to "not always show".
  let reqGen = 0;

  async function load() {
    const root = home.root;
    const myGen = ++reqGen;
    if (!root) return;
    try {
      // The heatmap is fetched once per mount (days=null → full history)
      // and reused across every filter click; only the metric-tile fetch
      // re-runs when All/30d/7d changes.
      const needHeatmap = home.heatmapRows === null;
      const [data, heatData] = await Promise.all([
        apiDashboard(home.days),
        needHeatmap ? apiDashboard(null) : Promise.resolve(null),
      ]);
      if (myGen !== reqGen || home.root !== root) return; // superseded — a newer session/range took over
      if (needHeatmap && heatData?.ok !== false) home.heatmapRows = heatData?.heatmap || [];
      home.data = data;
      if (home.data?.ok === false) throw new Error(home.data.error || 'failed to load');
      paint();
      loadCovered(myGen, root);
    } catch (e) {
      if (myGen !== reqGen || home.root !== root) return;
      const body = $('#home-stats-body', root);
      if (body) body.innerHTML = `<div class="home-card"><div class="home-empty-inline">Couldn't load your activity — ${esc(e.message || e)}</div></div>`;
    }
  }

  // From Kryex Cloud, so never in the way of the local stats: fetched after
  // they paint, and any failure (offline, signed out, older server) just
  // leaves the line out — no error, no placeholder.
  async function loadCovered(myGen, root) {
    let c = null;
    try { c = await apiCovered(home.days); } catch (_) { c = null; }
    if (myGen !== reqGen || home.root !== root) return;
    const next = coveredOk(c) ? c : null;
    if (JSON.stringify(next) === JSON.stringify(home.covered)) return;
    home.covered = next;
    paint();
  }

  window.__kryexRenderHomeDashboard = function (container) {
    home.root = container;
    home.tab = 'overview';
    home.legendExpanded = false;
    home.data = null;
    home.covered = null;
    home.heatmapRows = null;
    home.summary = null;
    home.git = null;
    home.gitPath = workspacePath();
    // Companion integration (companion.js): the hanging agent character
    // lives outside this container (fixed to the window, near the
    // titlebar icons) so this dashboard's own frequent innerHTML repaints
    // (tab clicks, range filter) never touch it — just tell it to show.
    // stream.js's activate() is what hides it again once the user leaves
    // this view. Optional-chained — a no-op if companion.js hasn't loaded.
    window.__kryexCompanion?.mountDashboard();
    // Paint a skeleton immediately, synchronously — never a blank box
    // while the RPC round-trips are in flight. Both loads run in parallel
    // and paint their own part; neither ever touches the composer.
    container.innerHTML = skeletonHtml();
    bindTop($('#home-top', container));
    bindTop($('#home-ws', container));
    $('#home-activity-toggle', container)?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const sec = btn.closest('.home-activity-sec');
      const body = $('#home-stats-body', container);
      const collapse = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', collapse ? 'false' : 'true');
      sec?.classList.toggle('is-collapsed', collapse);
      if (body) body.hidden = collapse;
      setActivityCollapsed(collapse);
      if (!collapse && home.data) paint();   // heatmap needs a real width again
    });
    loadSummary();
    loadGit();
    load();
  };

  // Prototype mode (plain browser, no host): stream.js doesn't run there, so
  // nothing would ever replace index.html's static boot skeleton. Mount the
  // home screen into it directly, against the simulated data above.
  if (!HAS_HOST) {
    const boot = () => {
      const el = document.querySelector('#stream > .empty-state.home-dash-mode');
      if (!el) return;
      el.removeAttribute('aria-hidden');
      window.__kryexRenderHomeDashboard(el);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})();
