"use client";

import { useState } from "react";
import * as I from "./Icons";
import { useDismiss } from "./useDismiss";

/* ═══════════════════════════════════════════════════════════════════════
   Context-window breakdown — the composer's token chip, opened. Ported
   from the real app's #context-menu (prototype/js/chat-actions.js:
   renderBreakdown + renderBreakdownDetail), v2: a collapsed summary
   (Model window / Current usage / Active messages / Available /
   Compression) plus a "Full breakdown" toggle that reveals the real
   categorized view — a stacked proportion bar and one row per category
   (Messages, System tools, System prompt, Skills, MCP tools, Memory
   files, Free space), same colors and ordering the app itself uses.

   This demo has no live backend to ask, so every number here is derived
   from the one real figure the rest of the window already computes —
   `tokens` (the composer chip's own "Xk / 200k") — split by the same
   proportions the real app's own numbers happened to show (System tools
   ~40%, System prompt ~39%, conversation ~16%, MCP tools ~5%, memory
   files ~1%). Skills stays genuinely 0 — "none loaded yet" is the real
   app's own honest default until a skill is actually used, and this demo
   never calls one. Never a second, independent fake number from the one
   the chip already shows. ═══════════════════════════════════════════ */

const WINDOW_K = 200;

/* Matches CTX_CAT_COLORS in the real app's chat-actions.js exactly. */
const CAT_COLORS = {
  messages: "#3fa9f5",
  sysTools: "#f0883e",
  prompt: "#3fb950",
  skills: "#d29922",
  mcp: "#8b8fa8",
  memoryFiles: "#a371f7",
  free: "#39404d",
};

function fmt(n: number) {
  return n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(Math.round(n));
}
function pct1(n: number) {
  return `${n.toFixed(1)}%`;
}

export default function ContextPopover({
  open,
  onClose,
  pct,
  tokens,
}: {
  open: boolean;
  onClose: () => void;
  pct: number;
  tokens: number;
}) {
  const ref = useDismiss(open, onClose);
  const [expanded, setExpanded] = useState(false);
  if (!open) return null;

  const usedK = tokens * 1000;
  const winK = WINDOW_K * 1000;

  /* The real categories, as a share of `usedK` — see file header. */
  const sysTools = usedK * 0.397;
  const sysPrompt = usedK * 0.386;
  const messages = usedK * 0.157;
  const mcp = usedK * 0.049;
  const memoryFiles = usedK * 0.011;
  const skills = 0;
  const free = Math.max(0, winK - usedK);

  const avail = free;
  const availPct = winK > 0 ? (avail / winK) * 100 : 100;
  const availCrit = availPct < 10;
  const availLow = availPct < 25;
  const availColor = availCrit ? "var(--danger)" : availLow ? "var(--warn)" : "var(--ok)";
  const availHint = availCrit ? "critical" : availLow ? "low" : undefined;
  const usedColor = availCrit ? "var(--danger)" : availLow ? "var(--warn)" : "var(--accent)";

  /* "uncharted" — nothing real to measure yet — until the demo/chat has
     actually produced its first token, same as the real app before its
     first live `usage` event. */
  const uncharted = tokens === 0;

  const segments = [
    { v: messages, color: CAT_COLORS.messages },
    { v: sysTools, color: CAT_COLORS.sysTools },
    { v: sysPrompt, color: CAT_COLORS.prompt },
    { v: skills, color: CAT_COLORS.skills },
    { v: mcp, color: CAT_COLORS.mcp },
    { v: memoryFiles, color: CAT_COLORS.memoryFiles },
    { v: free, color: CAT_COLORS.free },
  ].filter((s) => s.v > 0);

  return (
    <div className="kx-popover kx-ctx-popover" ref={ref} role="dialog" aria-label="Context breakdown">
      <div className="kx-ctx-pop-head">
        <span className="kx-ctx-pop-title">Context breakdown</span>
        <span className="kx-ctx-pop-pct num">{pct1(pct)}</span>
      </div>

      <button
        type="button"
        className={`kx-ctxb-expand ${expanded ? "open" : ""}`}
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
      >
        <I.ChevronDown className="ico ico-xs kx-ctxb-expand-chev" />
        <span>Full breakdown</span>
      </button>

      {expanded && (
        <div className="kx-ctxb2">
          <div className="kx-ctxb2-segbar">
            {segments.map((s, i) => (
              <i key={i} style={{ width: `${(s.v / winK) * 100}%`, background: s.color }} />
            ))}
          </div>
          <Ctx2Row color={CAT_COLORS.messages} label="Messages" value={fmt(messages)} pct={pct1((messages / winK) * 100)} />
          <Ctx2Row color={CAT_COLORS.sysTools} label="System tools" value={fmt(sysTools)} pct={pct1((sysTools / winK) * 100)} />
          <Ctx2Row color={CAT_COLORS.prompt} label="System prompt" value={fmt(sysPrompt)} pct={pct1((sysPrompt / winK) * 100)} />
          <Ctx2Row
            color={CAT_COLORS.skills}
            label="Skills"
            value={fmt(skills)}
            pct={pct1((skills / winK) * 100)}
            hint={skills === 0 ? "none loaded yet" : undefined}
          />
          <Ctx2Row
            color={CAT_COLORS.mcp}
            label="MCP tools"
            value={fmt(mcp)}
            pct={pct1((mcp / winK) * 100)}
            hint={mcp === 0 ? "no admin connections" : undefined}
          />
          {memoryFiles > 0 && (
            <Ctx2Row color={CAT_COLORS.memoryFiles} label="Memory files" value={fmt(memoryFiles)} pct={pct1((memoryFiles / winK) * 100)} />
          )}
          <Ctx2Row color={CAT_COLORS.free} label="Free space" value={fmt(free)} pct={pct1((free / winK) * 100)} />
        </div>
      )}

      <div className="kx-ctxb-row">
        <div className="kx-ctxb-row-top">
          <span className="kx-ctxb-label">Model window</span>
          <span className="kx-ctxb-hint">{uncharted ? "not measured yet" : "measured"}</span>
          <span className="kx-ctxb-value">{WINDOW_K}k</span>
        </div>
      </div>

      <div className="kx-ctxb-row">
        <div className="kx-ctxb-row-top">
          <span className="kx-ctxb-label">Current usage</span>
          <span className="kx-ctxb-value">{fmt(usedK)}</span>
        </div>
        <div className="kx-ctxb-bar"><i style={{ width: `${pct}%`, background: usedColor }} /></div>
      </div>
      {messages > 0 && (
        <div className="kx-ctxb-row sub">
          <div className="kx-ctxb-row-top">
            <span className="kx-ctxb-label">· Active messages</span>
            <span className="kx-ctxb-value">{fmt(messages)}</span>
          </div>
        </div>
      )}

      <div className="kx-ctx-sep" />

      <div className={`kx-ctxb-row ${availCrit ? "warn" : ""}`}>
        <div className="kx-ctxb-row-top">
          <span className="kx-ctxb-label">Available</span>
          {availHint && <span className="kx-ctxb-hint">{availHint}</span>}
          <span className="kx-ctxb-value">{fmt(avail)}</span>
        </div>
        <div className="kx-ctxb-bar"><i style={{ width: `${availPct}%`, background: availColor }} /></div>
      </div>
      <div className="kx-ctxb-row">
        <div className="kx-ctxb-row-top">
          <span className="kx-ctxb-label">Compression</span>
          <span className="kx-ctxb-hint">{uncharted ? "discovering" : "adapts to turn size"}</span>
          <span className="kx-ctxb-value">{uncharted ? "on first limit" : "predictive"}</span>
        </div>
      </div>
    </div>
  );
}

function Ctx2Row({
  color,
  label,
  value,
  pct,
  hint,
}: {
  color: string;
  label: string;
  value: string;
  pct: string;
  hint?: string;
}) {
  return (
    <div className="kx-ctxb2-row">
      <i className="kx-ctxb2-swatch" style={{ background: color }} />
      <span className="kx-ctxb2-label">{label}</span>
      {hint && <span className="kx-ctxb2-hint">{hint}</span>}
      <span className="kx-ctxb2-value num">{value}</span>
      <span className="kx-ctxb2-pct num">{pct}</span>
    </div>
  );
}
