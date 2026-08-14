"use client";

import { useEffect, useMemo, useState } from "react";
import * as I from "./Icons";
import { WORKFLOWS, type Workflow } from "./workflows";

/* Command palette — Ctrl/Cmd+K or clicking the search pill. Ported from
   prototype/index.html's #palette: same anatomy (input row, filtered list,
   kbd hints), ownership of real actions where the demo has them, and a
   recent-sessions tail so a visitor can jump straight to a workflow. */

type Cmd = {
  label: string;
  icon: React.ReactNode;
  kbd?: string[];
  cat?: string;
  run: () => void;
};

export default function Palette({
  open,
  onClose,
  onNewSession,
  onToggleTerminal,
  onToggleBrowser,
  onToggleTheme,
  onSwitchModel,
  onPickWorkflow,
}: {
  open: boolean;
  onClose: () => void;
  onNewSession: () => void;
  onToggleTerminal: () => void;
  onToggleBrowser: () => void;
  onToggleTheme: () => void;
  onSwitchModel: () => void;
  onPickWorkflow: (w: Workflow) => void;
}) {
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState(0);

  useEffect(() => {
    if (open) {
      setQ("");
      setFocus(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const commands: Cmd[] = useMemo(
    () => [
      { label: "New session", icon: <I.Plus className="ico ico-sm" />, kbd: ["Ctrl", "N"], run: onNewSession },
      { label: "Toggle terminal", icon: <I.Terminal className="ico ico-sm" />, kbd: ["Ctrl", "J"], run: onToggleTerminal },
      { label: "Toggle browser", icon: <I.Globe className="ico ico-sm" />, kbd: ["Ctrl", "⇧", "B"], run: onToggleBrowser },
      { label: "Switch model…", icon: <I.Layers className="ico ico-sm" />, cat: "Composer", run: onSwitchModel },
      { label: "Toggle light/dark theme", icon: <I.Contrast className="ico ico-sm" />, run: onToggleTheme },
    ],
    [onNewSession, onToggleTerminal, onToggleBrowser, onSwitchModel, onToggleTheme],
  );

  const sessions: Cmd[] = useMemo(
    () =>
      WORKFLOWS.map((w) => ({
        label: `Session: ${w.short}`,
        icon: <I.Search className="ico ico-sm" style={{ opacity: 0.001 }} />,
        cat: w.category,
        run: () => onPickWorkflow(w),
      })),
    [onPickWorkflow],
  );

  const all = [...commands, ...sessions];
  const filtered = q.trim()
    ? all.filter((c) => c.label.toLowerCase().includes(q.trim().toLowerCase()))
    : all;

  const choose = (c: Cmd) => {
    c.run();
    onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocus((n) => Math.min(n + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocus((n) => Math.max(n - 1, 0));
    } else if (e.key === "Enter" && filtered[focus]) {
      e.preventDefault();
      choose(filtered[focus]);
    }
  };

  if (!open) return null;

  return (
    <div className="kx-palette-wrap" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="kx-palette">
        <div className="kx-palette-input">
          <I.Search className="ico" style={{ color: "var(--text-4)" }} />
          <input
            autoFocus
            placeholder="Search sessions, commands, settings…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setFocus(0);
            }}
            onKeyDown={onKeyDown}
          />
        </div>
        <div className="kx-palette-list">
          {filtered.length === 0 && <div className="kx-palette-empty">No matches</div>}
          {filtered.map((c, n) => (
            <button
              key={c.label}
              type="button"
              className={`kx-palette-item ${n === focus ? "focused" : ""}`}
              onMouseEnter={() => setFocus(n)}
              onClick={() => choose(c)}
            >
              <span className="kx-p-icon">{c.icon}</span>
              <span>{c.label}</span>
              {c.kbd && (
                <span className="kx-p-kbd">
                  {c.kbd.map((k) => (
                    <span className="kx-kbd" key={k}>{k}</span>
                  ))}
                </span>
              )}
              {c.cat && <span className="kx-p-cat">{c.cat}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
