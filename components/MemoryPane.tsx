"use client";

import { useState } from "react";
import * as I from "./Icons";

/* Agent memory — the dock pane behind the titlebar's Brain icon, ported
   from the desktop app's compression-history panel (panels.js). The one
   live, editable thing is the working summary: what the agent carries
   forward in place of turns it has compressed out of context. Editing it
   is real state here too — Save changes what the demo "remembers", the
   same contract as /code/memory/edit_summary in the real app. */

const ROUNDS = [
  { turns: 6, pinned: 2, before: "58.2k", after: "24.1k", ago: "12m ago", latest: true },
  { turns: 4, pinned: 1, before: "41.7k", after: "19.8k", ago: "1h ago" },
];

const DEFAULT_SUMMARY =
  "Working in ledger-api. Governance model: every tool call is authorized server-side against the caller's live grant (NO ACCESS / READ / WRITE / ADMIN per connection) — a call beyond the grant is denied with a stated reason and logged, never run silently. Prior turns confirmed the billing-export scope fix and the Payments-domain architecture review; both are complete.";

export default function MemoryPane({ active }: { active: boolean }) {
  const [summary, setSummary] = useState(DEFAULT_SUMMARY);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(summary);
  const [openRound, setOpenRound] = useState<number | null>(null);

  const openEdit = () => {
    setDraft(summary);
    setEditing(true);
  };
  const save = () => {
    setSummary(draft);
    setEditing(false);
  };

  return (
    <div className="kx-pane kx-pane-memory">
      <div className="kx-pane-head">
        <span className="kx-pane-title"><I.Brain className="ico ico-sm" /> Agent memory</span>
        <span className="kx-spacer" />
      </div>
      <div className="kx-pane-body kx-mem-body">
        <div className="kx-sp-row">
          <div className="kx-sp-row-head">
            <span className="kx-sp-row-title">Current working summary</span>
            <span className="kx-sp-row-badge">{Math.round(summary.length / 4)} tokens</span>
          </div>
          <div className="kx-sp-row-preview">{summary}</div>
          <div className="kx-sp-row-actions">
            <button className="btn btn-outline btn-sm" onClick={openEdit} disabled={!active}>
              <I.Pencil className="ico ico-xs" /> Edit
            </button>
          </div>
        </div>

        <div className="kx-mem-rounds-label">Rounds · {ROUNDS.length}</div>
        {ROUNDS.map((r, n) => (
          <button className="kx-sp-row clickable" key={n} onClick={() => setOpenRound(n)} type="button">
            <div className="kx-sp-row-head">
              <span className="kx-sp-row-title">Round {ROUNDS.length - n}</span>
              {r.latest && <span className="kx-sp-row-badge">LATEST</span>}
              <span className="kx-sp-row-time">{r.ago}</span>
            </div>
            <div className="kx-sp-row-stats">
              <span><b>{r.turns}</b> turns compressed</span>
              <span><b>{r.pinned}</b> pinned kept</span>
              <span><b>{r.before}</b> → <b>{r.after}</b> tokens</span>
            </div>
          </button>
        ))}
      </div>

      {editing && (
        <div className="kx-sp-scrim" onMouseDown={(e) => e.target === e.currentTarget && setEditing(false)}>
          <div className="kx-sp-card">
            <h3>Edit compressed summary</h3>
            <p>
              This is the working summary the agent uses in place of the turns it compressed.
              Edits apply immediately — the next message continues from what you write here.
            </p>
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)} spellCheck={false} />
            <div className="kx-sp-actions">
              <button className="btn btn-outline btn-sm" onClick={() => setEditing(false)}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={save}>Save</button>
            </div>
          </div>
        </div>
      )}

      {openRound !== null && (
        <div className="kx-sp-scrim" onMouseDown={(e) => e.target === e.currentTarget && setOpenRound(null)}>
          <div className="kx-sp-card">
            <h3>Round {ROUNDS.length - openRound}</h3>
            <p>
              {ROUNDS[openRound].turns} turns compressed · {ROUNDS[openRound].pinned} pinned kept ·{" "}
              {ROUNDS[openRound].before} → {ROUNDS[openRound].after} tokens · {ROUNDS[openRound].ago}
            </p>
            <textarea
              readOnly
              spellCheck={false}
              value={`(read-only snapshot of what round ${ROUNDS.length - openRound} compressed — the live version the agent still uses is the working summary above)`}
            />
            <div className="kx-sp-actions">
              <button className="btn btn-primary btn-sm" onClick={() => setOpenRound(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
