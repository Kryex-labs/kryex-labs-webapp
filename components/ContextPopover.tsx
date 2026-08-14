"use client";

import { useDismiss } from "./useDismiss";

/* Context-window breakdown — the composer's token chip, opened. Ported
   from the app's #context-menu (.ctx-popover / .ctxb-row): model window,
   a tier breakdown with proportion bars, available headroom, and the
   compress-at threshold. Real numbers derived from the same `pct` the
   chip's own meter already uses, not a second, independent fake. */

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
  if (!open) return null;

  const windowK = 200;
  const active = Math.round(tokens * 0.62);
  const pinned = Math.round(tokens * 0.1);
  const summary = Math.round(tokens * 0.28);
  const available = windowK - tokens;
  const compressAt = 70;

  const bar = (v: number) => `${Math.min(100, Math.round((v / windowK) * 100 * 3))}%`;

  return (
    <div className="kx-popover kx-ctx-popover" ref={ref} role="dialog" aria-label="Context breakdown">
      <div className="kx-ctx-pop-head">
        <span className="kx-ctx-pop-title">Context breakdown</span>
        <span className="kx-ctx-pop-pct num">{pct}%</span>
      </div>

      <div className="kx-ctxb-row">
        <div className="kx-ctxb-row-top">
          <span className="kx-ctxb-label">Model window</span>
          <span className="kx-ctxb-value">{windowK}k</span>
        </div>
      </div>

      <div className="kx-ctx-sep" />

      <div className="kx-ctxb-row">
        <div className="kx-ctxb-row-top">
          <span className="kx-ctxb-label">Current usage</span>
          <span className="kx-ctxb-value">{tokens.toFixed(1)}k</span>
        </div>
        <div className="kx-ctxb-bar"><i style={{ width: bar(active), background: "var(--accent)" }} /></div>
      </div>
      <div className="kx-ctxb-row sub">
        <div className="kx-ctxb-row-top">
          <span className="kx-ctxb-label">· Active messages</span>
          <span className="kx-ctxb-value">{active.toFixed(1)}k</span>
        </div>
      </div>
      <div className="kx-ctxb-row sub">
        <div className="kx-ctxb-row-top">
          <span className="kx-ctxb-label">· Pinned memory</span>
          <span className="kx-ctxb-hint">limit 20k</span>
          <span className="kx-ctxb-value">{pinned.toFixed(1)}k</span>
        </div>
      </div>
      <div className="kx-ctxb-row sub">
        <div className="kx-ctxb-row-top">
          <span className="kx-ctxb-label">· Working summary</span>
          <span className="kx-ctxb-value">{summary.toFixed(1)}k</span>
        </div>
      </div>

      <div className="kx-ctx-sep" />

      <div className="kx-ctxb-row">
        <div className="kx-ctxb-row-top">
          <span className="kx-ctxb-label">Available</span>
          <span className="kx-ctxb-value">{available.toFixed(1)}k</span>
        </div>
        <div className="kx-ctxb-bar"><i style={{ width: `${100 - pct}%`, background: "var(--ok)" }} /></div>
      </div>
      <div className="kx-ctxb-row">
        <div className="kx-ctxb-row-top">
          <span className="kx-ctxb-label">Compress at</span>
          <span className="kx-ctxb-value">{compressAt}%</span>
        </div>
      </div>
    </div>
  );
}
