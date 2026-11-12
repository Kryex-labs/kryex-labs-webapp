"use client";

import { useEffect, useState, type ReactElement } from "react";

/* Footer: System / Light / Dark. The choice lives in localStorage
   "kryex-theme" (read before paint by the script in app/layout.tsx, so there
   is no flash); System removes it and follows the OS, live. Everything that
   watches data-theme on <html> (the hero's Kryex Code app, the artifact
   viewer) follows along. */

type Choice = "system" | "light" | "dark";
const KEY = "kryex-theme";

const osTheme = () => (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");

function apply(choice: Choice) {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* private mode: still switches for this visit */
  }
  document.documentElement.setAttribute("data-theme", choice === "system" ? osTheme() : choice);
}

const ICONS: Record<Choice, ReactElement> = {
  system: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>
  ),
  light: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
  ),
  dark: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg>
  ),
};
const LABELS: Record<Choice, string> = { system: "Use system theme", light: "Light theme", dark: "Dark theme" };

export default function ThemeSwitch() {
  const [choice, setChoice] = useState<Choice>("system");

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* ignore */ }
    setChoice(saved === "light" || saved === "dark" ? saved : "system");
  }, []);

  useEffect(() => {
    if (choice !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const on = () => apply("system");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [choice]);

  return (
    <div className="theme-switch" role="radiogroup" aria-label="Theme">
      {(["system", "light", "dark"] as Choice[]).map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={choice === c}
          aria-label={LABELS[c]}
          title={LABELS[c]}
          className={choice === c ? "on" : ""}
          onClick={() => { setChoice(c); apply(c); }}
        >
          {ICONS[c]}
        </button>
      ))}
    </div>
  );
}
