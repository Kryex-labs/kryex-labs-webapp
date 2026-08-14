"use client";

import { useEffect, type ReactNode } from "react";
import * as I from "./Icons";
import { useDismiss } from "./useDismiss";

/* ═══════════════════════════════════════════════════════════════════════
   The two composer menus, ported from the desktop app.

   PERMISSION MODE is the app's real list (prototype/js/permissions.js) —
   five modes, least → most autonomy, with Bypass carrying the amber
   high-risk treatment.

   MODELS is a display list. Kryex is bring-your-own-model, so the picker
   shows the range a customer can point it at. On this marketing page the
   demo replies are all served by one small model regardless of what's
   selected here — see MODEL_NOTE, which is shown in the menu rather than
   left implied.
   ═══════════════════════════════════════════════════════════════════════ */

export type Mode = {
  id: string;
  label: string;
  desc: string;
  key: string;
  icon: ReactNode;
  risk?: boolean;
};

export const MODES: Mode[] = [
  {
    id: "manual",
    label: "Manual",
    key: "1",
    icon: <I.Shield className="ico ico-sm" />,
    desc: "Ask before every action — allow once, for the session, or deny.",
  },
  {
    id: "accept_edits",
    label: "Accept edits",
    key: "2",
    icon: <I.Check className="ico ico-sm" />,
    desc: "Auto-approve file edits. Still ask for terminal commands & everything else.",
  },
  {
    id: "plan",
    label: "Plan",
    key: "3",
    icon: <I.List className="ico ico-sm" />,
    desc: "Clarify first, build a step-by-step plan, then follow it.",
  },
  {
    id: "auto",
    label: "Auto",
    key: "4",
    icon: <I.Spark className="ico ico-sm ico-fill" />,
    desc: "The agent decides — runs safe, reversible actions and asks for risky ones.",
  },
  {
    id: "bypass",
    label: "Bypass permissions",
    key: "5",
    risk: true,
    icon: <I.Alert className="ico ico-sm" />,
    desc: "Run everything without asking. Full autonomy — use with care.",
  },
];

export type Model = { id: string; label: string; ctx: string; vendor: string };

export const MODEL_GROUPS: { vendor: string; models: Model[] }[] = [
  {
    vendor: "Anthropic",
    models: [
      { id: "claude-opus-4-5", label: "claude-opus-4.5", ctx: "200k", vendor: "Anthropic" },
      { id: "claude-sonnet-4-5", label: "claude-sonnet-4.5", ctx: "200k", vendor: "Anthropic" },
      { id: "claude-haiku-4-5", label: "claude-haiku-4.5", ctx: "200k", vendor: "Anthropic" },
    ],
  },
  {
    vendor: "OpenAI",
    models: [
      { id: "gpt-5-2", label: "gpt-5.2", ctx: "256k", vendor: "OpenAI" },
      { id: "o4-mini", label: "o4-mini", ctx: "128k", vendor: "OpenAI" },
    ],
  },
  {
    vendor: "Google",
    models: [{ id: "gemini-2-5-pro", label: "gemini-2.5-pro", ctx: "1M", vendor: "Google" }],
  },
  {
    vendor: "Mistral",
    models: [
      { id: "mistral-large-2", label: "mistral-large-2", ctx: "128k", vendor: "Mistral" },
      { id: "open-mistral-7b", label: "open-mistral-7b", ctx: "32k", vendor: "Mistral" },
    ],
  },
  {
    vendor: "Open weights",
    models: [
      { id: "llama-4-70b", label: "llama-4-70b", ctx: "128k", vendor: "Meta" },
      { id: "deepseek-v3", label: "deepseek-v3", ctx: "128k", vendor: "DeepSeek" },
    ],
  },
];

export const ALL_MODELS = MODEL_GROUPS.flatMap((g) => g.models);
export const DEFAULT_MODEL = "claude-opus-4-5";
export const MODEL_NOTE = "Demo replies on this page are served by open-mistral-7b.";

export function ModeMenu({
  open,
  current,
  onPick,
  onClose,
}: {
  open: boolean;
  current: string;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const ref = useDismiss(open, onClose);

  /* Number shortcuts 1–5 while the menu is open, same as the app. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const m = MODES.find((x) => x.key === e.key);
      if (m) {
        e.preventDefault();
        onPick(m.id);
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onPick, onClose]);

  if (!open) return null;
  return (
    <div className="kx-popover kx-mode-menu" ref={ref} role="menu" aria-label="Permission mode">
      <div className="kx-menu-head">Permission mode</div>
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          role="menuitemradio"
          aria-checked={m.id === current}
          className={`kx-mode-item${m.id === current ? " selected" : ""}${m.risk ? " risk" : ""}`}
          onClick={() => {
            onPick(m.id);
            onClose();
          }}
        >
          <span className="kx-mode-item-ico">{m.icon}</span>
          <span className="kx-mode-item-body">
            <span className="kx-mode-item-title">
              {m.label} <kbd>{m.key}</kbd>
            </span>
            <span className="kx-mode-item-desc">{m.desc}</span>
          </span>
          <I.Check className="ico ico-sm kx-mode-item-check" />
        </button>
      ))}
    </div>
  );
}

export function ModelMenu({
  open,
  current,
  onPick,
  onClose,
}: {
  open: boolean;
  current: string;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const ref = useDismiss(open, onClose);
  if (!open) return null;
  return (
    <div className="kx-popover kx-model-menu" ref={ref} role="menu" aria-label="Model">
      <div className="kx-menu-head">Model</div>
      <div className="kx-model-scroll">
        {MODEL_GROUPS.map((g) => (
          <div className="kx-model-group" key={g.vendor}>
            <div className="kx-model-vendor">{g.vendor}</div>
            {g.models.map((m) => (
              <button
                key={m.id}
                type="button"
                role="menuitemradio"
                aria-checked={m.id === current}
                className={`kx-model-item${m.id === current ? " selected" : ""}`}
                onClick={() => {
                  onPick(m.id);
                  onClose();
                }}
              >
                <span className="kx-model-name">{m.label}</span>
                <span className="kx-model-ctx num">{m.ctx}</span>
                <I.Check className="ico ico-sm kx-model-check" />
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="kx-menu-foot">
        <I.Server className="ico ico-xs" />
        {MODEL_NOTE}
      </div>
    </div>
  );
}
