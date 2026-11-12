/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — The plan's live checklist, inside the conversation.

   When the agent keeps a plan (manage_todo), its steps appear in the turn as a card: finished steps ticked and
   dimmed, the running one with a spinner and its own clock, the rest waiting. stream.js owns WHERE the card sits:
   just above whatever is live at the end of the turn (the running tool group, live thinking, a permission or question
   card), with the turn's time · tokens line under all of it. So it scrolls with the conversation like everything
   else, finished command groups collect above it, and the newest running command sits below it. One card per
   conversation: when the turn ends with every step done it goes away (the Plan pane keeps the plan); with steps left
   it stays until the person answers, and the next reply carries it along (stream.js carryTodo).

   This file only draws the card: window.__kryexTodoCard.render(el, { items, note, live }).
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => { s = String(s || '').toLowerCase(); return s === 'completed' ? 'done' : s; };
  // Shown from 3 seconds on (like a running command's clock), so a step that just started doesn't flash "0s".
  const ago = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 3 ? '' : s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`; };
  let tick = null;

  function render(el, { items = [], note = '', live = false } = {}) {
    if (!el) return;
    const list = Array.isArray(items) ? items : [];
    const done = list.filter((i) => norm(i.status) === 'done').length;
    const allDone = list.length > 0 && done === list.length;
    const cur = list.find((i) => norm(i.status) === 'in_progress');
    // The running step's clock: from when it first showed as in_progress in this card.
    const since = el._since || (el._since = new Map());
    const now = Date.now();
    for (const it of list) {
      if (norm(it.status) === 'in_progress') { if (!since.has(it.text)) since.set(it.text, now); } else since.delete(it.text);
    }
    const headText = allDone ? `All ${list.length} steps done`
      : live ? (cur ? cur.text : 'Working on the plan')
      : `${list.length - done} of ${list.length} step${list.length === 1 ? '' : 's'} left`;
    const headIco = allDone ? '<svg class="ico ico-sm tc-ok"><use href="#i-check"/></svg>'
      : (live && cur) ? '<span class="tc-spin" aria-hidden="true"></span>'
      : '<svg class="ico ico-sm tc-ico"><use href="#i-list"/></svg>';
    const curSince = cur ? since.get(cur.text) : 0;
    el.classList.toggle('live', !!live);
    el.classList.toggle('all-done', allDone);
    if (el.dataset.userToggled !== '1') el.classList.toggle('folded', !live && allDone && list.length > 4);
    const folded = el.classList.contains('folded');
    el.innerHTML = `
      <button type="button" class="tc-head" aria-expanded="${!folded}">
        ${headIco}
        <span class="tc-title" role="status" aria-live="polite">${esc(headText)}</span>
        ${live && cur && curSince ? `<span class="tc-time" data-since="${curSince}">${ago(now - curSince)}</span>` : ''}
        <span class="tc-count">${done} of ${list.length}</span>
        <svg class="ico ico-xs tc-chev"><use href="#i-chevron-down"/></svg>
      </button>
      <ol class="tc-list">${list.map((it) => {
        const s = norm(it.status) || 'pending';
        const mark = s === 'done' ? '<svg class="ico ico-xs"><use href="#i-check"/></svg>'
          : s === 'in_progress' ? (live ? '<span class="tc-spin tc-spin-sm" aria-hidden="true"></span>' : '<span class="tc-dot"></span>')
          : '';
        return `<li class="tc-item tc-${esc(s)}"><span class="tc-mark">${mark}</span><span class="tc-text">${esc(it.text)}</span></li>`;
      }).join('')}</ol>
      ${note ? `<div class="tc-note">${esc(note)}</div>` : ''}
      <div class="tc-foot"><button type="button" class="tc-open">Open the full plan</button></div>`;
    el.querySelector('.tc-head').onclick = (e) => {
      e.stopPropagation();
      el.dataset.userToggled = '1';
      el.classList.toggle('folded');
      el.querySelector('.tc-head').setAttribute('aria-expanded', String(!el.classList.contains('folded')));
    };
    el.querySelector('.tc-open').onclick = (e) => { e.stopPropagation(); window.__kryexShowPane?.('plan'); window.__kryexRenderPlanPane?.(); };
    if (live && cur) startTick();
  }

  // One clock for every live card on the page (normally one), once a second, without redrawing the list.
  function startTick() {
    if (tick) return;
    tick = setInterval(() => {
      const els = document.querySelectorAll('.todo-card.live .tc-time');
      if (!els.length) { clearInterval(tick); tick = null; return; }
      els.forEach((t) => { t.textContent = ago(Date.now() - Number(t.dataset.since || Date.now())); });
    }, 1000);
  }

  window.__kryexTodoCard = { render };
})();
