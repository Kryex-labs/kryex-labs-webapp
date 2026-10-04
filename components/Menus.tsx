"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import * as I from "./Icons";
import * as BI from "./BrandIcons";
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

export type Model = { id: string; label: string; ctx: string; vendor: string; kryexManaged?: boolean };

export const MODEL_GROUPS: { vendor: string; models: Model[] }[] = [
  {
    vendor: "Anthropic",
    models: [
      /* 1M context: both now ship Anthropic's long-context tier. */
      { id: "claude-opus-4-5", label: "claude-opus-4.5", ctx: "1M", vendor: "Anthropic", kryexManaged: true },
      { id: "claude-sonnet-4-5", label: "claude-sonnet-4.5", ctx: "1M", vendor: "Anthropic" },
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
      { id: "mistral-large-2", label: "mistral-large-2", ctx: "1M", vendor: "Mistral" },
      { id: "open-mistral-7b", label: "open-mistral-7b", ctx: "32k", vendor: "Mistral", kryexManaged: true },
    ],
  },
  {
    vendor: "Open weights",
    models: [
      { id: "llama-4-70b", label: "llama-4-70b", ctx: "128k", vendor: "Meta" },
      { id: "deepseek-v3", label: "deepseek-v3", ctx: "128k", vendor: "DeepSeek", kryexManaged: true },
    ],
  },
];

export const ALL_MODELS = MODEL_GROUPS.flatMap((g) => g.models);
export const DEFAULT_MODEL = "claude-opus-4-5";
export const MODEL_NOTE = "Demo replies on this page are served by open-mistral-7b.";

/* One mark per vendor, shown on the composer chip and every row in the
   picker — the real app's own model-chip now leads with the provider's
   logo (prototype/index.html's #model-chip .model-mark), not just text.
   A Kryex-managed row is the one exception: the real app shows Kryex's
   OWN mark there instead of the underlying vendor's (models.js's own
   comment: "Kryex's own mark for a managed entry, the real underlying
   model's vendor mark otherwise") — see modelIcon below, which applies
   that rule; vendorIcon alone is for "My models" rows and the composer
   chip helper. */
const VENDOR_ICON: Record<string, (p: { className?: string }) => React.ReactElement> = {
  Anthropic: BI.Claude,
  OpenAI: BI.OpenAI,
  Google: BI.GoogleGemini,
  Mistral: BI.MistralAI,
  Meta: BI.Meta,
  DeepSeek: BI.DeepSeek,
};
export function vendorIcon(vendor: string) {
  return VENDOR_ICON[vendor];
}
export function modelIcon(m: Model) {
  return m.kryexManaged ? I.KryexMark : VENDOR_ICON[m.vendor];
}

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
  const [q, setQ] = useState("");

  const needle = q.trim().toLowerCase();
  const matches = (m: Model) => !needle || m.label.toLowerCase().includes(needle);

  /* Kryex-routed models get their own flat section up top — real rule
     from models.js: `db.models.filter(m => m.kryex_managed)` vs. `!m.kryex_managed`,
     so a managed model never also appears again under its own vendor's
     group below. */
  const managed = useMemo(() => ALL_MODELS.filter((m) => m.kryexManaged && matches(m)), [needle]);

  /* Groups that have no match disappear entirely rather than showing an
     empty vendor header — same as the real app's own search (models.js). */
  const ownGroups = useMemo(
    () =>
      MODEL_GROUPS.map((g) => ({
        ...g,
        models: g.models.filter((m) => !m.kryexManaged && (matches(m) || g.vendor.toLowerCase().includes(needle))),
      })).filter((g) => g.models.length > 0),
    [needle],
  );

  useEffect(() => {
    if (open) setQ("");
  }, [open]);

  if (!open) return null;

  const modelRow = (m: Model) => {
    const Icon = modelIcon(m);
    return (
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
        {Icon && <Icon className="kx-model-ico" />}
        <span className="kx-model-name">{m.label}</span>
        {m.kryexManaged && <span className="kx-model-free">Free</span>}
        <span className="kx-model-ctx num">{m.ctx}</span>
        <I.Check className="ico ico-sm kx-model-check" />
      </button>
    );
  };

  return (
    <div className="kx-popover kx-model-menu" ref={ref} role="menu" aria-label="Model">
      <label className="kx-model-search">
        <I.Search className="ico ico-xs" />
        <input
          type="text"
          placeholder="Search models"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
        />
      </label>
      <div className="kx-model-scroll">
        {managed.length === 0 && ownGroups.length === 0 && (
          <div className="kx-model-empty">No models match &ldquo;{q}&rdquo;.</div>
        )}
        {managed.length > 0 && (
          <div className="kx-model-group">
            <div className="kx-model-vendor">Kryex models</div>
            {managed.map(modelRow)}
          </div>
        )}
        {ownGroups.length > 0 && (
          <>
            <div className="kx-model-section-label">My models</div>
            {ownGroups.map((g) => (
              <div className="kx-model-group" key={g.vendor}>
                <div className="kx-model-vendor">{g.vendor}</div>
                {g.models.map(modelRow)}
              </div>
            ))}
          </>
        )}
      </div>
      <div className="kx-menu-foot">
        <I.Server className="ico ico-xs" />
        {MODEL_NOTE}
      </div>
    </div>
  );
}
