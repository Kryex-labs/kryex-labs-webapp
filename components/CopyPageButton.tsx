"use client";

import { useState } from "react";
import * as I from "./Icons";

/* Copies the guide's own rendered text — not a separate markdown file
   that could drift from what's actually on the page. Reads
   #page-content at click time, same "read what's actually there, not a
   maintained copy" principle the Ask Assistant is built around. */
export default function CopyPageButton() {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const text = document.getElementById("page-content")?.innerText ?? "";
    try {
      await navigator.clipboard.writeText(text.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Clipboard permission denied — nothing to fall back to safely. */
    }
  };

  return (
    <button type="button" className="docs-copy-btn" onClick={copy}>
      {copied ? <I.Check className="ico ico-sm" /> : <I.Copy className="ico ico-sm" />}
      <span>{copied ? "Copied" : "Copy page"}</span>
    </button>
  );
}
