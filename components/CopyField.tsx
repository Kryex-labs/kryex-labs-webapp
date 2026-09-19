"use client";

import { useEffect, useRef, useState } from "react";
import * as I from "./Icons";

/* A read-only monospace value with a copy button. Clipboard access can be
   refused (insecure context, permissions policy), so a failed copy just
   leaves the button label unchanged — the value stays selectable text
   either way. */
export default function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      /* leave the label as-is */
    }
  };

  return (
    <div className="dl-field">
      <span className="dl-field-label">{label}</span>
      <div className="dl-field-row">
        <code className="dl-field-value">{value}</code>
        <button type="button" className="dl-copy" onClick={copy} aria-label={`Copy ${label}`}>
          {copied ? <I.Check className="ico" /> : <I.Copy className="ico" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
    </div>
  );
}
