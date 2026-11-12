/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Local per-model token ledger (Settings → Models detail page).

   Tracks REAL token spend for LOCALLY-configured models only (your own
   provider API key) — Kryex-managed models are already tracked server-side
   (see Settings → Usage / usage.js) and are explicitly excluded here so the
   two numbers can never disagree or double-count. Purely local: it lives in
   localStorage on this machine, same as everything else about a BYO-key
   model's spend that Kryex Cloud has no visibility into.

   Sourced from the SAME real SSE events the live context bar and turn-meta
   already consume — never a second, invented number:
     - 'usage' events (input_tokens, fired once per LLM call — a multi-tool
       turn makes several calls, each billed for its own full prompt, so
       every event in a turn is summed, not just the last)
     - the 'done' event's output_tokens (already the real, exact,
       whole-turn total the backend reports — same number turn-meta shows)

   Purely additive: stream.js calls into onUsageEvent/onTurnDone right next
   to where it already reads these same fields for its own purposes (see
   the 'usage' and 'done' cases in handleEvent) — this module never reads
   the SSE stream itself and never touches cv/cell state stream.js owns.

   No tool-vs-text token split is tracked — the backend doesn't report one,
   and estimating it from event sizes would be a fabricated number, not a
   real one. Input + output only, which is what's actually measurable.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const LS_KEY = 'kryexModelUsageLedger';

  function load() {
    try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch { return {}; }
  }
  function save(db) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(db)); } catch { /* storage full/unavailable — best effort only, never throws */ }
  }
  function today() { return new Date().toISOString().slice(0, 10); }

  // Adds ONLY the token deltas onto this model's running ledger (day
  // bucket + all-time), never touches `turns` — that's incremented
  // separately, exactly once per REAL completed exchange (see onTurnDone),
  // so an interrupted turn's tokens are still real and worth keeping, but
  // doesn't get counted as a whole "turn" the way the backend's own
  // usage_dashboard also declines to fabricate. Shared by both the
  // incremental per-call commit below and onTurnDone's own reconciling
  // commit, so there is exactly one place that writes to localStorage.
  function commitTokenDelta(modelId, deltaInput, deltaOutput) {
    const dIn = Math.round(deltaInput || 0), dOut = Math.round(deltaOutput || 0);
    if (!modelId || (dIn <= 0 && dOut <= 0)) return;
    const db = load();
    const rec = db[modelId] || { days: {}, allTime: { input: 0, output: 0, turns: 0 }, lastUsedTs: null };
    const d = rec.days[today()] || { input: 0, output: 0, turns: 0 };
    d.input += dIn; d.output += dOut;
    rec.days[today()] = d;
    rec.allTime.input += dIn; rec.allTime.output += dOut;
    rec.lastUsedTs = new Date().toISOString();
    db[modelId] = rec;
    save(db);
  }

  // Called once per real 'usage' SSE event — accumulates onto the CELL for
  // this turn (both input AND output; the event carries its own
  // output_tokens per LLM call, not just input) AND commits the NEW
  // portion since the last checkpoint immediately.
  //
  // Real gap this closes: the previous version only accumulated here and
  // committed to localStorage once, in onTurnDone — an interrupted turn
  // (Stop, crash, dev restarts the server) never reaches 'done' at all
  // (every abort/error exit in code_agent.py emits a bare {aborted:true}
  // 'done' with no model_id/output_tokens — onTurnDone's own `if
  // (!modelId) return` then silently does nothing), so every already-
  // completed LLM call's real, already-spent tokens for that turn were
  // lost — same class of bug already fixed backend-side for turn_meta/
  // usage_dashboard, just also present here in this separate local ledger.
  // Committing the DELTA (not the running total) after every event means
  // a later commit — another usage event, or onTurnDone's own reconciling
  // call — never double-counts what an earlier one already wrote.
  function onUsageEvent(cell, ev, modelId) {
    if (!cell) return;
    const inTok  = Number.isFinite(ev?.input_tokens)  ? Number(ev.input_tokens)  : 0;
    const outTok = Number.isFinite(ev?.output_tokens) ? Number(ev.output_tokens) : 0;
    if (inTok <= 0 && outTok <= 0) return;
    cell._ledgerInputTokens  = (cell._ledgerInputTokens  || 0) + inTok;
    cell._ledgerOutputTokens = (cell._ledgerOutputTokens || 0) + outTok;
    if (modelId) cell._ledgerModelId = modelId;
    const mid = cell._ledgerModelId;
    const committedIn  = cell._ledgerCommittedInput  || 0;
    const committedOut = cell._ledgerCommittedOutput || 0;
    commitTokenDelta(mid, cell._ledgerInputTokens - committedIn, cell._ledgerOutputTokens - committedOut);
    cell._ledgerCommittedInput  = cell._ledgerInputTokens;
    cell._ledgerCommittedOutput = cell._ledgerOutputTokens;
  }

  // Called once per real 'done' SSE event. Every completed LLM call's
  // tokens are already durable (see onUsageEvent above) — this reconciles
  // any remainder against the backend's own authoritative whole-turn
  // output_tokens (which folds in subagent/delegate_task spend the
  // per-call 'usage' events never carried), and is the ONE place `turns`
  // increments — a real, actually-finished exchange, not an estimate.
  function onTurnDone(cell, modelId, outputTokens) {
    if (!modelId) return;
    const finalInput  = Math.round(cell?._ledgerInputTokens || 0);
    const finalOutput = Math.round(Number(outputTokens) || (cell?._ledgerOutputTokens || 0));
    const committedIn  = cell?._ledgerCommittedInput  || 0;
    const committedOut = cell?._ledgerCommittedOutput || 0;
    commitTokenDelta(modelId, finalInput - committedIn, finalOutput - committedOut);
    if (finalInput > 0 || finalOutput > 0 || committedIn > 0 || committedOut > 0) {
      const db = load();
      const rec = db[modelId];
      if (rec) {
        rec.allTime.turns += 1;
        const d = rec.days[today()] || { input: 0, output: 0, turns: 0 };
        d.turns += 1;
        rec.days[today()] = d;
        save(db);
      }
    }
    if (cell) {
      cell._ledgerInputTokens = 0; cell._ledgerOutputTokens = 0;
      cell._ledgerCommittedInput = 0; cell._ledgerCommittedOutput = 0;
    }
  }

  // Reads back a model's ledger, summed over the trailing `days` days (plus
  // an always-available all-time total) — used by models.js's detail page.
  // Never mutates; safe to call as often as the UI wants. Returns null when
  // this model has never recorded a real turn.
  function summaryFor(modelId, days = 14) {
    const db = load();
    const rec = db[modelId];
    if (!rec) return null;
    // Real bug, caught while testing the new "Today" filter: cutoff kept
    // the CURRENT time-of-day attached, then got compared against day keys
    // anchored to midnight UTC — midnight is always earlier than "right
    // now", so the day exactly `days` back (today itself, for days=1) was
    // silently excluded every time regardless of the hour. Zeroing the
    // clock on cutoff makes it a real date-to-date comparison.
    const cutoff = new Date(); cutoff.setUTCDate(cutoff.getUTCDate() - (days - 1)); cutoff.setUTCHours(0, 0, 0, 0);
    let input = 0, output = 0, turns = 0;
    for (const [day, d] of Object.entries(rec.days || {})) {
      if (new Date(day + 'T00:00:00Z') < cutoff) continue;
      input += d.input || 0; output += d.output || 0; turns += d.turns || 0;
    }
    return { input, output, turns, lastUsedTs: rec.lastUsedTs, allTime: rec.allTime };
  }

  // One bar per calendar day over the trailing `days` days (zero-filled —
  // days with no real turns still appear, at 0, so the chart's x-axis
  // reads as continuous time rather than only "days something happened").
  // Used by models.js's detail-page chart. Never mutates.
  function dailySeriesFor(modelId, days = 14) {
    const db = load();
    const rec = db[modelId];
    const out = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now); d.setUTCDate(d.getUTCDate() - i);
      const key = d.toISOString().slice(0, 10);
      const row = rec?.days?.[key];
      out.push({ day: key, input: row?.input || 0, output: row?.output || 0 });
    }
    return out;
  }

  // ── Context composition (Messages/System tools/System prompt/MCP tools/
  //    Free space) — real numbers, same source as the live context-bar
  //    popover, but that popover fetches on demand rather than riding along
  //    on every SSE event. For LOCAL models only (gated by the caller —
  //    see stream.js's 'done' handler + models.js's __kryexIsLocalModel),
  //    this makes ONE extra call to that SAME endpoint right after the turn
  //    finishes, so the model's own detail page can show it too.
  //
  //    Deliberately stored as a single "as of your last turn" SNAPSHOT, not
  //    summed across days — context composition describes how full THAT
  //    conversation's window was at that moment, which doesn't accumulate
  //    meaningfully across turns or across unrelated conversations the way
  //    a real token cost does (the same reason the live popover only ever
  //    shows "right now", never a running total). ──
  // Real, live-observed bug: calling /code/memory/state the INSTANT 'done'
  // fires can race the backend's own post-turn bookkeeping — the request
  // that started this turn hasn't necessarily been folded into that
  // conversation's persisted state yet, so the response comes back with
  // every field genuinely zero (a "nothing recorded yet" snapshot, not a
  // real "this model uses 0 tokens" fact). Rather than save that and show
  // a misleading all-zero breakdown, wait a beat and try once more; if it's
  // STILL all-zero, skip saving entirely and keep whatever the last good
  // snapshot was — an honest "no fresher data yet" beats a fabricated 0.
  // Real bug, found via live console output: /code/memory/state's response
  // nests the category fields one level deeper, under `.breakdown` — the
  // top-level object is session/compression metadata (active_turn_count,
  // pinned_count, etc.), not the categories themselves. Confirmed against
  // a real response: system_tools_tokens/system_prompt_tokens/etc. all live
  // at body.breakdown.*, not body.* — every prior version of this file was
  // reading the wrong depth and so always saw "nothing there".
  async function fetchBreakdown(convId) {
    try {
      const { body } = await window.__rpc('POST', '/code/memory/state', { conv_id: convId });
      return { body: body?.breakdown || null, error: null };
    } catch (e) { return { body: null, error: e?.message || String(e) }; }
  }
  function breakdownIsEmpty(body) {
    if (!body) return true;
    return !(Number(body.messages_detail_tokens) || Number(body.system_tools_tokens)
      || Number(body.system_prompt_tokens) || Number(body.mcp_tools_tokens)
      || Number(body.free_space_tokens) || Number(body.model_window));
  }
  // Not persisted (in-memory only, per app session) — a real, live-visible
  // trail of what the LAST attempt for each model actually did, so a failure
  // shows up as "we tried and here's why it didn't land" instead of looking
  // identical to "never tried at all". See models.js's renderLatestBreakdown.
  const lastAttempt = {};
  // Plain-text logging, deliberately NOT passing live objects to console.log
  // — Chrome/Electron's devtools prints an object argument as an
  // interactive tree, which collapses to the literal word "Object" the
  // instant it's copy-pasted as text (exactly what happened last round).
  // JSON.stringify-ing everything first means what you copy IS the data.
  function log(msg, data) {
    try { console.log(`[model-ledger] ${msg}${data !== undefined ? ' ' + JSON.stringify(data) : ''}`); } catch {}
  }
  async function onTurnDoneBreakdown(convId, modelId) {
    if (!convId || !modelId) { log('skip: missing convId/modelId', { convId, modelId }); return; }
    if (!window.__rpc) { lastAttempt[modelId] = { status: 'no-rpc', ts: Date.now() }; log('skip: window.__rpc not available'); return; }
    log('attempt 1 starting', { convId, modelId });
    await new Promise(r => setTimeout(r, 600));   // let the backend settle before the first try
    let { body, error } = await fetchBreakdown(convId);
    log('attempt 1 result', { body, error });
    if (breakdownIsEmpty(body)) {
      log('attempt 1 empty — retrying once');
      await new Promise(r => setTimeout(r, 1200));
      ({ body, error } = await fetchBreakdown(convId));
      log('attempt 2 result', { body, error });
    }
    if (breakdownIsEmpty(body)) {
      lastAttempt[modelId] = { status: error ? 'error' : 'empty', detail: error || 'both attempts returned no real category tokens', ts: Date.now() };
      log('giving up — nothing real came back', lastAttempt[modelId]);
      return; // don't overwrite a good snapshot with zeros
    }
    const db = load();
    const rec = db[modelId];
    if (!rec) { log('skip save: no ledger record yet for', { modelId }); return; }
    // Deliberately NOT storing messages_detail_tokens/free_space_tokens —
    // both describe how full ONE conversation happened to be at one
    // moment, not anything stable about the model itself, so models.js's
    // detail page never shows them (see its renderLatestBreakdown).
    rec.lastBreakdown = {
      systemTools: Number(body.system_tools_tokens) || 0,
      systemPrompt: Number(body.system_prompt_tokens) || 0,
      mcpTools: Number(body.mcp_tools_tokens) || 0,
      modelWindow: Number(body.model_window) || 0,
      ts: new Date().toISOString(),
    };
    save(db);
    lastAttempt[modelId] = { status: 'ok', ts: Date.now() };
    log('saved real breakdown', { modelId, breakdown: rec.lastBreakdown });
  }
  function latestBreakdownFor(modelId) {
    return load()[modelId]?.lastBreakdown || null;
  }
  function lastAttemptFor(modelId) {
    return lastAttempt[modelId] || null;
  }

  window.__kryexModelUsageLedger = { onUsageEvent, onTurnDone, onTurnDoneBreakdown, summaryFor, dailySeriesFor, latestBreakdownFor, lastAttemptFor };
})();
