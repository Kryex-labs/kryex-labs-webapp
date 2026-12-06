"use client";

import { useEffect, useRef, useState } from "react";
import * as I from "./Icons";

/* Copies the whole Agent Wrapped prompt (app/wrapped). Clipboard access can be
   refused (insecure context, permissions policy), so it falls back to a hidden
   textarea + execCommand; if that fails too, the label says so and the prompt
   stays readable and selectable on the page. */
export default function WrappedCopy({ text, label = "Copy the prompt", className = "btn btn-primary" }: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const copy = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    setState(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2200);
  };

  return (
    <button type="button" className={className} onClick={copy} aria-live="polite">
      {state === "copied" ? <I.Check className="ico" /> : <I.Copy className="ico" />}
      <span>{state === "copied" ? "Copied: now paste it into your agent" : state === "failed" ? "Couldn't copy: select the prompt below" : label}</span>
    </button>
  );
}
